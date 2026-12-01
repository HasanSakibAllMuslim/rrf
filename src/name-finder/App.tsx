import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { Header } from './components/Header';
import { RecentSearches } from './components/RecentSearches';
import { ResultCard } from './components/ResultCard';
import { RollSearchForm } from './components/RollSearchForm';
import { StudentDetailPage } from './components/StudentDetailPage';
import {
  BATCH_INTERVAL_MS,
  BATCH_SIZE,
  computeBatchWaitMs,
  isMissingStudentCode,
  isRetryableRejection,
  MAX_CONSECUTIVE_REJECTIONS,
  mergeFoundStudent,
  mergeRangeEntries,
  REJECTION_COOLDOWN_MS,
} from './lib/rangeRunner';
import { validateRollRange } from './lib/validation';
import {
  ApiRequestError,
  clearRecentHistory,
  getAuthSession,
  getRecentHistory,
  logoutAdmin,
  lookupSingleStudent,
  saveRangeProgress,
} from './services/api';
import type {
  AuthSessionState,
  LookupErrorState,
  RangeHistoryEntry,
  RangeRollEntry,
  RangeSearchResult,
  StudentRecord,
} from './types';

function extractStudentRollFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/student\/(\d{1,20})\/?$/);
  return match ? match[1] : null;
}

function waitWithCountdown(
  totalMs: number,
  signal: AbortSignal,
  onSecondTick: (secondsLeft: number) => void,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }

    if (totalMs < 1000) {
      onSecondTick(Number((totalMs / 1000).toFixed(1)));
      const timeout = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve(true);
      }, totalMs);
      const onAbort = () => {
        clearTimeout(timeout);
        resolve(false);
      };
      signal.addEventListener('abort', onAbort, { once: true });
      return;
    }

    const start = Date.now();
    let lastShown = Math.ceil(totalMs / 1000);
    onSecondTick(lastShown);

    const interval = setInterval(() => {
      if (signal.aborted) {
        clearInterval(interval);
        resolve(false);
        return;
      }

      const elapsed = Date.now() - start;
      const remainingMs = totalMs - elapsed;
      if (remainingMs <= 0) {
        clearInterval(interval);
        resolve(true);
        return;
      }

      const nextSec = Math.ceil(remainingMs / 1000);
      if (nextSec !== lastShown) {
        lastShown = nextSec;
        onSecondTick(nextSec);
      }
    }, 250);

    const onAbort = () => {
      clearInterval(interval);
      resolve(false);
    };

    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export default function App() {
  const [session, setSession] = useState<AuthSessionState | null>(null);
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname);
  const [startRoll, setStartRoll] = useState('');
  const [endRoll, setEndRoll] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<RangeSearchResult | null>(null);
  const [lookupError, setLookupError] = useState<LookupErrorState | null>(null);
  const [history, setHistory] = useState<RangeHistoryEntry[]>([]);
  const [loggingOut, setLoggingOut] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);

  const startInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeRollsRef = useRef<string[]>([]);

  const selectedStudentRoll = extractStudentRollFromPath(currentPath);

  const focusStartInput = useCallback(() => {
    requestAnimationFrame(() => {
      startInputRef.current?.focus();
    });
  }, []);

  const navigateTo = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const loadDashboardData = useCallback(async () => {
    try {
      const historyItems = await getRecentHistory();
      setHistory(historyItems);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'AUTH_REQUIRED') {
        setSession({ authenticated: false });
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    getAuthSession()
      .then((state) => {
        if (!active) return;
        setSession(state);
        if (state.authenticated) {
          void loadDashboardData();
        }
      })
      .catch(() => {
        if (active) {
          setSession({ authenticated: false });
        }
      });

    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, [loadDashboardData]);

  useEffect(() => {
    if (session?.authenticated && !selectedStudentRoll) {
      focusStartInput();
    }
  }, [session?.authenticated, selectedStudentRoll, focusStartInput]);

  async function handleAuthenticated() {
    setSession({ authenticated: true });
    await loadDashboardData();
    if (!selectedStudentRoll) {
      focusStartInput();
    }
  }

  async function handleLogout() {
    abortRef.current?.abort();
    setLoggingOut(true);
    try {
      await logoutAdmin();
    } finally {
      setLoggingOut(false);
      setResult(null);
      setLookupError(null);
      setStartRoll('');
      setEndRoll('');
      setValidationError(null);
      setHistory([]);
      navigateTo('/');
      setSession({ authenticated: false });
    }
  }

  async function persistProgress(
    cleanStart: string,
    cleanEnd: string,
    totalCount: number,
    foundResults: StudentRecord[],
  ) {
    if (foundResults.length === 0) return;
    await saveRangeProgress({
      startRoll: cleanStart,
      endRoll: cleanEnd,
      totalCount,
      results: foundResults,
    }).catch(() => {});
    const updated = await getRecentHistory().catch(() => null);
    if (updated) {
      setHistory(updated);
    }
  }

  async function runBatchedRange(
    rolls: string[],
    startIndex: number,
    initialFound: StudentRecord[],
    initialEntries: RangeRollEntry[],
  ) {
    const cleanStart = rolls[0];
    const cleanEnd = rolls[rolls.length - 1];
    const total = rolls.length;

    activeRollsRef.current = rolls;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let foundList = [...initialFound];
    let entriesList = [...initialEntries];
    const settledSet = new Set(entriesList.map((e) => e.roll));

    setSearching(true);
    setLookupError(null);
    setResult({
      startRoll: cleanStart,
      endRoll: cleanEnd,
      total,
      completed: entriesList.length,
      inProgress: true,
      cooldownSeconds: null,
      nextRollSeconds: null,
      pausedMessage: null,
      resumeFromIndex: null,
      results: foundList,
      entries: entriesList,
    });

    type BatchOutcome =
      | { type: 'found'; student: StudentRecord }
      | { type: 'not_found'; roll: string }
      | { type: 'auth_required' }
      | { type: 'retryable'; roll: string }
      | { type: 'fatal'; roll: string; code: ApiRequestError['code']; message: string }
      | { type: 'aborted' };

    let index = startIndex;
    let pendingRolls: string[] = [];
    let consecutiveRejections = 0;

    try {
      while ((pendingRolls.length > 0 || index < total) && !controller.signal.aborted) {
        let currentBatch: string[];
        if (pendingRolls.length > 0) {
          currentBatch = pendingRolls;
        } else {
          const slice = rolls
            .slice(index, Math.min(total, index + BATCH_SIZE))
            .filter((r) => !settledSet.has(r));
          if (slice.length === 0) {
            index = Math.min(total, index + BATCH_SIZE);
            continue;
          }
          currentBatch = slice;
        }

        setResult((prev) =>
          prev
            ? {
                ...prev,
                inProgress: true,
                cooldownSeconds: null,
                nextRollSeconds: null,
                pausedMessage: null,
              }
            : null,
        );

        const batchStart = Date.now();
        const outcomes: BatchOutcome[] = await Promise.all(
          currentBatch.map(async (roll): Promise<BatchOutcome> => {
            try {
              const student = await lookupSingleStudent(roll, controller.signal);
              return { type: 'found', student };
            } catch (err) {
              if (err instanceof Error && err.name === 'AbortError') {
                return { type: 'aborted' };
              }
              if (err instanceof ApiRequestError) {
                if (err.code === 'AUTH_REQUIRED') {
                  return { type: 'auth_required' };
                }
                if (isMissingStudentCode(err.code)) {
                  return { type: 'not_found', roll };
                }
                if (isRetryableRejection(err.code)) {
                  return { type: 'retryable', roll };
                }
                return {
                  type: 'fatal',
                  roll,
                  code: err.code,
                  message: err.message,
                };
              }
              return { type: 'retryable', roll };
            }
          }),
        );

        if (controller.signal.aborted || outcomes.some((o) => o.type === 'aborted')) {
          return;
        }

        if (outcomes.some((o) => o.type === 'auth_required')) {
          await persistProgress(cleanStart, cleanEnd, total, foundList);
          setSession({ authenticated: false });
          return;
        }

        const newEntries: RangeRollEntry[] = [];
        let foundInBatch = 0;

        for (const outcome of outcomes) {
          if (outcome.type === 'found') {
            foundInBatch++;
            foundList = mergeFoundStudent(foundList, outcome.student);
            settledSet.add(outcome.student.roll);
            newEntries.push({
              roll: outcome.student.roll,
              status: 'found',
              name: outcome.student.name,
            });
          } else if (outcome.type === 'not_found') {
            settledSet.add(outcome.roll);
            newEntries.push({
              roll: outcome.roll,
              status: 'not_found',
            });
          }
        }

        if (newEntries.length > 0) {
          entriesList = mergeRangeEntries(entriesList, newEntries);
        }

        const retryableRolls = outcomes
          .filter((o): o is { type: 'retryable'; roll: string } => o.type === 'retryable')
          .map((o) => o.roll);

        const fatalOutcome = outcomes.find(
          (
            o,
          ): o is {
            type: 'fatal';
            roll: string;
            code: ApiRequestError['code'];
            message: string;
          } => o.type === 'fatal',
        );

        if (retryableRolls.length > 0) {
          await persistProgress(cleanStart, cleanEnd, total, foundList);
          consecutiveRejections++;
          pendingRolls = retryableRolls;

          setResult({
            startRoll: cleanStart,
            endRoll: cleanEnd,
            total,
            completed: entriesList.length,
            inProgress: true,
            cooldownSeconds: null,
            nextRollSeconds: null,
            pausedMessage: null,
            resumeFromIndex: null,
            results: foundList,
            entries: entriesList,
          });

          if (consecutiveRejections <= MAX_CONSECUTIVE_REJECTIONS) {
            const ok = await waitWithCountdown(
              REJECTION_COOLDOWN_MS,
              controller.signal,
              (sec) => {
                setResult((prev) =>
                  prev
                    ? {
                        ...prev,
                        inProgress: true,
                        cooldownSeconds: sec,
                        nextRollSeconds: null,
                      }
                    : null,
                );
              },
            );
            if (!ok) return;
            continue;
          }

          setResult({
            startRoll: cleanStart,
            endRoll: cleanEnd,
            total,
            completed: entriesList.length,
            inProgress: false,
            cooldownSeconds: null,
            nextRollSeconds: null,
            pausedMessage: `Paused at roll ${retryableRolls[0]} after repeated rejections. All ${foundList.length} found names are saved.`,
            resumeFromIndex: index,
            results: foundList,
            entries: entriesList,
          });
          return;
        }

        if (fatalOutcome) {
          await persistProgress(cleanStart, cleanEnd, total, foundList);
          if (foundList.length > 0 || entriesList.length > 0) {
            setResult({
              startRoll: cleanStart,
              endRoll: cleanEnd,
              total,
              completed: entriesList.length,
              inProgress: false,
              cooldownSeconds: null,
              nextRollSeconds: null,
              pausedMessage: fatalOutcome.message,
              resumeFromIndex: index,
              results: foundList,
              entries: entriesList,
            });
          } else {
            setResult(null);
            setLookupError({
              code: fatalOutcome.code,
              message: fatalOutcome.message,
            });
          }
          return;
        }

        // Batch settled cleanly
        consecutiveRejections = 0;
        pendingRolls = [];
        index = Math.min(total, index + BATCH_SIZE);

        setResult({
          startRoll: cleanStart,
          endRoll: cleanEnd,
          total,
          completed: entriesList.length,
          inProgress: index < total,
          cooldownSeconds: null,
          nextRollSeconds: null,
          pausedMessage: null,
          resumeFromIndex: null,
          results: foundList,
          entries: entriesList,
        });

        if (foundInBatch > 0 && (foundList.length <= 200 || index % 50 === 0)) {
          void persistProgress(cleanStart, cleanEnd, total, foundList);
        }

        if (index < total && !controller.signal.aborted) {
          const waitMs = computeBatchWaitMs(
            Date.now() - batchStart,
            BATCH_INTERVAL_MS,
          );
          if (waitMs > 0) {
            const ok = await waitWithCountdown(
              waitMs,
              controller.signal,
              (sec) => {
                setResult((prev) =>
                  prev
                    ? { ...prev, nextRollSeconds: sec, cooldownSeconds: null }
                    : null,
                );
              },
            );
            if (!ok) return;
          }
        }
      }

      if (!controller.signal.aborted) {
        await persistProgress(cleanStart, cleanEnd, total, foundList);
        setResult({
          startRoll: cleanStart,
          endRoll: cleanEnd,
          total,
          completed: entriesList.length,
          inProgress: false,
          cooldownSeconds: null,
          nextRollSeconds: null,
          pausedMessage: null,
          resumeFromIndex: null,
          results: foundList,
          entries: entriesList,
        });
      }
    } finally {
      if (abortRef.current === controller) {
        setSearching(false);
        focusStartInput();
      }
    }
  }

  function handleCancelSearch() {
    abortRef.current?.abort();
    setSearching(false);
    setResult((prev) => {
      if (!prev) return null;
      const resumeIdx =
        prev.completed < prev.total ? 0 : null;
      if (prev.results.length > 0) {
        void persistProgress(
          prev.startRoll,
          prev.endRoll,
          prev.total,
          prev.results,
        );
      }
      return {
        ...prev,
        inProgress: false,
        cooldownSeconds: null,
        nextRollSeconds: null,
        pausedMessage:
          resumeIdx !== null
            ? `Stopped at ${prev.completed} of ${prev.total} rolls. ${prev.results.length} found names saved.`
            : null,
        resumeFromIndex: resumeIdx,
      };
    });
    focusStartInput();
  }

  function handleSearch() {
    const check = validateRollRange(startRoll, endRoll);
    if (!check.ok) {
      setValidationError(check.error);
      focusStartInput();
      return;
    }

    const { startRoll: cleanStart, endRoll: cleanEnd, rolls } = check.value;
    setStartRoll(cleanStart);
    setEndRoll(cleanStart === cleanEnd ? '' : cleanEnd);
    setValidationError(null);

    void runBatchedRange(rolls, 0, [], []);
  }

  function handleResumeSearch() {
    if (!result || result.resumeFromIndex === null) return;
    const rolls = activeRollsRef.current;
    if (rolls.length === 0) return;
    void runBatchedRange(
      rolls,
      result.resumeFromIndex,
      result.results,
      result.entries,
    );
  }

  function handleSearchAnother() {
    abortRef.current?.abort();
    setSearching(false);
    setStartRoll('');
    setEndRoll('');
    setValidationError(null);
    setLookupError(null);
    focusStartInput();
  }

  function handleSelectRecent(item: RangeHistoryEntry) {
    abortRef.current?.abort();
    setSearching(false);
    setValidationError(null);
    setLookupError(null);
    setStartRoll(item.startRoll);
    setEndRoll(item.endRoll === item.startRoll ? '' : item.endRoll);
    setResult({
      startRoll: item.startRoll,
      endRoll: item.endRoll,
      total: item.totalCount,
      completed: item.totalCount,
      inProgress: false,
      cooldownSeconds: null,
      nextRollSeconds: null,
      pausedMessage: null,
      resumeFromIndex: null,
      results: item.results,
      entries: item.results.map((r) => ({
        roll: r.roll,
        status: 'found',
        name: r.name,
      })),
    });
    focusStartInput();
  }

  async function handleClearHistory() {
    setClearingHistory(true);
    try {
      await clearRecentHistory();
      setHistory([]);
    } catch (err) {
      if (err instanceof ApiRequestError && err.code === 'AUTH_REQUIRED') {
        setSession({ authenticated: false });
      }
    } finally {
      setClearingHistory(false);
      focusStartInput();
    }
  }

  if (session === null) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center px-4">
        <p className="text-sm font-medium text-[#5A6B7C]">
          Loading...
        </p>
      </div>
    );
  }

  if (!session.authenticated) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  const activeHistoryKey = result ? `${result.startRoll}-${result.endRoll}` : null;

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#263445] flex flex-col">
      <Header
        onNavigateHome={() => navigateTo('/')}
        onLogout={handleLogout}
        loggingOut={loggingOut}
      />

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {selectedStudentRoll ? (
          <StudentDetailPage
            roll={selectedStudentRoll}
            onBack={() => navigateTo('/')}
            onAuthExpired={() => setSession({ authenticated: false })}
          />
        ) : (
          <>
            <RollSearchForm
              startRoll={startRoll}
              endRoll={endRoll}
              onStartRollChange={(val) => {
                setStartRoll(val);
                if (validationError) setValidationError(null);
              }}
              onEndRollChange={(val) => {
                setEndRoll(val);
                if (validationError) setValidationError(null);
              }}
              onRangePaste={(start, end) => {
                setStartRoll(start);
                setEndRoll(end);
                if (validationError) setValidationError(null);
              }}
              onSubmit={handleSearch}
              onCancel={handleCancelSearch}
              onClearInputs={() => {
                setStartRoll('');
                setEndRoll('');
                setValidationError(null);
                focusStartInput();
              }}
              loading={searching}
              cooldownSeconds={result?.cooldownSeconds ?? null}
              nextRollSeconds={result?.nextRollSeconds ?? null}
              validationError={validationError}
              startInputRef={startInputRef}
            />

            <ResultCard
              result={result}
              error={lookupError}
              onSelectStudent={(roll) => navigateTo(`/student/${roll}`)}
              onResumeSearch={handleResumeSearch}
              onSearchAnother={handleSearchAnother}
            />

            <RecentSearches
              items={history}
              activeKey={activeHistoryKey}
              onSelect={handleSelectRecent}
              onClear={handleClearHistory}
              clearing={clearingHistory}
            />
          </>
        )}
      </main>
    </div>
  );
}
