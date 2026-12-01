import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Clock,
  Copy,
  List,
  Play,
  RotateCcw,
  Search,
  UserX,
  WifiOff,
  X,
} from 'lucide-react';
import { filterFoundStudents, filterRangeEntries } from '../lib/rangeRunner';
import type { LookupErrorState, RangeSearchResult } from '../types';

interface ResultCardProps {
  result: RangeSearchResult | null;
  error: LookupErrorState | null;
  onSelectStudent: (roll: string) => void;
  onResumeSearch: () => void;
  onSearchAnother: () => void;
}

export function ResultCard({
  result,
  error,
  onSelectStudent,
  onResumeSearch,
  onSearchAnother,
}: ResultCardProps) {
  const [filterMode, setFilterMode] = useState<'found' | 'all'>('found');
  const [nameQuery, setNameQuery] = useState('');
  const [copiedRoll, setCopiedRoll] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  useEffect(() => {
    setCopiedRoll(null);
    setCopiedAll(false);
    setNameQuery('');
  }, [result?.startRoll, result?.endRoll]);

  async function writeClipboard(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  }

  async function handleCopyRow(roll: string, name: string) {
    await writeClipboard(name);
    setCopiedRoll(roll);
    setTimeout(() => {
      setCopiedRoll((cur) => (cur === roll ? null : cur));
    }, 1800);
  }

  async function handleCopyAll(items: Array<{ roll: string; name: string }>) {
    const formatted = items.map((item) => `${item.roll} - ${item.name}`).join('\n');
    await writeClipboard(formatted);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  }

  if (error) {
    let title = 'Lookup Error';
    let Icon = AlertCircle;

    if (error.code === 'NOT_FOUND') {
      title = 'No Students Found';
      Icon = UserX;
    } else if (error.code === 'INVALID_ROLL') {
      title = 'Invalid Roll Range';
      Icon = AlertCircle;
    } else if (
      error.code === 'NETWORK_ERROR' ||
      error.code === 'TIMEOUT' ||
      error.code === 'UPSTREAM_ERROR'
    ) {
      title = 'Connection Error';
      Icon = WifiOff;
    } else if (error.code === 'RATE_LIMITED') {
      title = 'Too Many Requests';
      Icon = AlertCircle;
    }

    return (
      <section
        role="alert"
        aria-label="Search error"
        className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm p-6 sm:p-8"
      >
        <div className="flex items-start gap-4">
          <div
            className="w-10 h-10 rounded-xl bg-[#DC2626]/10 text-[#DC2626] flex items-center justify-center shrink-0 mt-0.5"
            aria-hidden="true"
          >
            <Icon className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-semibold text-[#263445]">{title}</h2>
            <p className="mt-1 text-sm sm:text-base text-[#5A6B7C] leading-relaxed">
              {error.message}
            </p>
            <div className="mt-5">
              <button
                type="button"
                onClick={onSearchAnother}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#F0F4F8] hover:bg-[#E5EAF0] text-sm font-medium text-[#263445] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-[#5A6B7C]" aria-hidden="true" />
                <span>Search another range</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (result) {
    const isSingle = result.startRoll === result.endRoll;
    const rangeLabel = isSingle
      ? `Roll ${result.startRoll}`
      : `Rolls ${result.startRoll} – ${result.endRoll}`;

    const foundItems = result.results;
    const allItems = result.entries;
    const hasQuery = nameQuery.trim().length > 0;
    const visibleFoundItems = filterFoundStudents(foundItems, nameQuery);
    const visibleAllItems = filterRangeEntries(allItems, nameQuery);
    const progressPercent =
      result.total > 0
        ? Math.min(100, Math.round((result.completed / result.total) * 100))
        : 0;

    return (
      <section
        aria-label="Student list results"
        aria-live="polite"
        data-testid="student-results-list"
        className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm overflow-hidden"
      >
        <div className="p-6 border-b border-[#E5EAF0] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#167DB5]">
                Student List · Click any name for full result
              </p>
              <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-[#263445] font-mono tabular-nums">
                {rangeLabel}
              </h1>
              <div className="mt-1 flex items-center gap-2 text-xs sm:text-sm text-[#5A6B7C] tabular-nums">
                <span>
                  {foundItems.length}{' '}
                  {foundItems.length === 1 ? 'student' : 'students'} found
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {result.completed} of {result.total} checked
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {result.resumeFromIndex !== null && !result.inProgress && (
                <button
                  type="button"
                  onClick={onResumeSearch}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#167DB5] hover:bg-[#126999] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Resume Search</span>
                </button>
              )}

              {(hasQuery ? visibleFoundItems : foundItems).length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    handleCopyAll(hasQuery ? visibleFoundItems : foundItems)
                  }
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#167DB5] hover:bg-[#126999] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedAll ? (
                    <>
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Copied List</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {hasQuery
                          ? `Copy Matched (${visibleFoundItems.length})`
                          : 'Copy All Names'}
                      </span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onSearchAnother}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#F0F4F8] hover:bg-[#E5EAF0] text-[#263445] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4 text-[#5A6B7C]" aria-hidden="true" />
                <span>New Search</span>
              </button>
            </div>
          </div>

          {result.inProgress && (
            <div className="w-full h-1.5 rounded-full bg-[#F0F4F8] overflow-hidden">
              <div
                className="h-full bg-[#167DB5] transition-all duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          )}

          {result.cooldownSeconds !== null && (
            <div
              role="status"
              className="rounded-xl border border-[#D97706]/25 bg-[#D97706]/5 px-4 py-3 flex items-center gap-2.5 text-sm text-[#92400E] tabular-nums"
            >
              <Clock className="w-4 h-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <span>
                Temporarily paused — {foundItems.length} found{' '}
                {foundItems.length === 1 ? 'name is' : 'names are'} saved.
                Retrying automatically in {result.cooldownSeconds}s...
              </span>
            </div>
          )}

          {result.pausedMessage && result.cooldownSeconds === null && (
            <div
              role="status"
              className="rounded-xl border border-[#D97706]/25 bg-[#D97706]/5 px-4 py-3 text-sm text-[#92400E]"
            >
              {result.pausedMessage}
            </div>
          )}

          {allItems.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F0F4F8] rounded-xl self-start">
                <button
                  type="button"
                  onClick={() => setFilterMode('found')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    filterMode === 'found'
                      ? 'bg-white text-[#263445] shadow-xs'
                      : 'text-[#5A6B7C] hover:text-[#263445]'
                  }`}
                >
                  Found ({foundItems.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    filterMode === 'all'
                      ? 'bg-white text-[#263445] shadow-xs'
                      : 'text-[#5A6B7C] hover:text-[#263445]'
                  }`}
                >
                  All Checked ({allItems.length})
                </button>
              </div>

              {(foundItems.length > 0 || allItems.length > 0) && (
                <div className="relative flex-1 sm:max-w-xs">
                  <Search
                    className="w-4 h-4 text-[#7B8C9E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="filter-found-names"
                    type="text"
                    value={nameQuery}
                    onChange={(e) => setNameQuery(e.target.value)}
                    placeholder="Search found names..."
                    aria-label="Search found names"
                    autoComplete="off"
                    spellCheck={false}
                    className="w-full h-10 pl-9 pr-9 rounded-xl border border-[#E5EAF0] bg-[#F7F9FC] text-sm text-[#263445] placeholder-[#8A99AA] focus:bg-white focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/50 transition-colors"
                  />
                  {hasQuery && (
                    <button
                      type="button"
                      onClick={() => setNameQuery('')}
                      aria-label="Clear name search"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center rounded-lg text-[#5A6B7C] hover:text-[#263445] hover:bg-[#E5EAF0]/70 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {filterMode === 'found' ? (
          foundItems.length === 0 ? (
            <div className="p-8 text-center">
              {result.inProgress ? (
                <p className="text-sm text-[#5A6B7C]">
                  {result.cooldownSeconds !== null
                    ? `Waiting ${result.cooldownSeconds}s before retrying...`
                    : `Checking roll range (${result.completed} of ${result.total} checked)...`}
                </p>
              ) : (
                <>
                  <p className="text-base font-medium text-[#263445]">
                    No students found in this roll range
                  </p>
                  <p className="mt-1 text-sm text-[#5A6B7C]">
                    Checked {result.completed}{' '}
                    {result.completed === 1 ? 'roll' : 'rolls'} ({rangeLabel}).
                  </p>
                </>
              )}
            </div>
          ) : visibleFoundItems.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm sm:text-base font-medium text-[#263445]">
                No matching name found for &ldquo;{nameQuery.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setNameQuery('')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F0F4F8] hover:bg-[#E5EAF0] text-xs font-medium text-[#263445] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear search</span>
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#E5EAF0]">
              {visibleFoundItems.map((student) => (
                <li
                  key={student.roll}
                  className="flex items-center justify-between gap-2 px-4 sm:px-6 py-2 hover:bg-[#F7F9FC] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectStudent(student.roll)}
                    aria-label={`View full result for ${student.name} (${student.roll})`}
                    className="flex-1 min-w-0 py-2 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-5 text-left cursor-pointer group"
                  >
                    <span className="font-mono text-sm sm:text-base font-medium text-[#167DB5] tabular-nums shrink-0 sm:w-28">
                      {student.roll}
                    </span>
                    <span className="text-base sm:text-lg font-semibold text-[#263445] group-hover:text-[#167DB5] transition-colors break-words flex items-center gap-1.5">
                      <span>{student.name}</span>
                      <ChevronRight
                        className="w-4 h-4 text-[#8A99AA] group-hover:text-[#167DB5] group-hover:translate-x-0.5 transition-all shrink-0"
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyRow(student.roll, student.name)}
                    aria-label={`Copy ${student.name}`}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F0F4F8] text-xs font-medium text-[#263445] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedRoll === student.roll ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#5A6B7C]" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : visibleAllItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm sm:text-base font-medium text-[#263445]">
              No matching records found for &ldquo;{nameQuery.trim()}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setNameQuery('')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F0F4F8] hover:bg-[#E5EAF0] text-xs font-medium text-[#263445] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear search</span>
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-[#E5EAF0]">
            {visibleAllItems.map((entry) => (
              <li
                key={entry.roll}
                className="px-4 sm:px-6 py-2 flex items-center justify-between gap-2"
              >
                {entry.status === 'found' && entry.name ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectStudent(entry.roll)}
                      aria-label={`View full result for ${entry.name} (${entry.roll})`}
                      className="flex-1 min-w-0 py-1.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-5 text-left cursor-pointer group"
                    >
                      <span className="font-mono text-sm font-medium text-[#167DB5] tabular-nums shrink-0 sm:w-28">
                        {entry.roll}
                      </span>
                      <span className="text-base font-semibold text-[#263445] group-hover:text-[#167DB5] transition-colors break-words flex items-center gap-1.5">
                        <span>{entry.name}</span>
                        <ChevronRight
                          className="w-4 h-4 text-[#8A99AA] group-hover:text-[#167DB5] transition-colors shrink-0"
                          aria-hidden="true"
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyRow(entry.roll, entry.name!)}
                      aria-label={`Copy ${entry.name}`}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F0F4F8] text-xs font-medium text-[#263445] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedRoll === entry.roll ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#16A34A]" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#5A6B7C]" aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <div className="py-1.5 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-5 min-w-0">
                    <span className="font-mono text-sm font-medium text-[#5A6B7C] tabular-nums shrink-0 sm:w-28">
                      {entry.roll}
                    </span>
                    {entry.status === 'not_found' ? (
                      <span className="text-sm text-[#7B8C9E]">Not found</span>
                    ) : (
                      <span className="text-sm text-[#DC2626]">
                        {entry.errorMessage ?? 'Lookup paused'}
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Ready to search"
      className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm p-8 text-center"
    >
      <div
        className="w-11 h-11 rounded-xl bg-[#87CEEB]/20 text-[#167DB5] flex items-center justify-center mx-auto mb-3"
        aria-hidden="true"
      >
        <List className="w-5 h-5" />
      </div>
      <p className="text-base font-medium text-[#263445]">
        Ready for Roll Range Lookup
      </p>
      <p className="mt-1 text-sm text-[#5A6B7C]">
        Enter a starting and ending roll number above to check 10 rolls per second and list matching student names. Click any name to view their full result.
      </p>
    </section>
  );
}
