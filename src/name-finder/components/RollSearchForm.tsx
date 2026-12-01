import { type FormEvent, type RefObject } from 'react';
import { Clock, Loader2, Search, Square, X } from 'lucide-react';
import { MAX_ROLL_RANGE, validateRollRangeMeta } from '../lib/validation';

interface RollSearchFormProps {
  startRoll: string;
  endRoll: string;
  onStartRollChange: (value: string) => void;
  onEndRollChange: (value: string) => void;
  onRangePaste: (start: string, end: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
  onClearInputs: () => void;
  loading: boolean;
  cooldownSeconds: number | null;
  nextRollSeconds: number | null;
  validationError: string | null;
  startInputRef: RefObject<HTMLInputElement | null>;
}

export function RollSearchForm({
  startRoll,
  endRoll,
  onStartRollChange,
  onEndRollChange,
  onRangePaste,
  onSubmit,
  onCancel,
  onClearInputs,
  loading,
  cooldownSeconds,
  nextRollSeconds,
  validationError,
  startInputRef,
}: RollSearchFormProps) {
  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) {
      onCancel();
      return;
    }
    onSubmit();
  }

  function handleStartChange(raw: string) {
    const match = raw.match(/^\s*(\d{1,20})\s*[-–]\s*(\d{0,20})\s*$/);
    if (match) {
      onRangePaste(match[1], match[2]);
      return;
    }
    onStartRollChange(raw);
  }

  let rangeHint: string | null = null;
  if (startRoll.trim().length > 0) {
    const preview = validateRollRangeMeta(startRoll, endRoll);
    if (preview.ok) {
      const count = preview.value.count;
      rangeHint =
        count === 1
          ? `1 roll selected (${preview.value.startRoll})`
          : `${count.toLocaleString()} rolls selected (${preview.value.startRoll} – ${preview.value.endRoll}) · 10 rolls/sec`;
    }
  }

  const hasInputs = startRoll.length > 0 || endRoll.length > 0;

  return (
    <section
      aria-label="Student roll range search"
      className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm p-6 sm:p-8"
    >
      <form onSubmit={handleFormSubmit} noValidate>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-sm font-semibold text-[#263445]">
            Roll Number Range
          </span>
          <span className="text-xs text-[#5A6B7C] font-mono tabular-nums">
            Max {MAX_ROLL_RANGE.toLocaleString()} rolls
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-3 items-stretch">
          <div>
            <label
              htmlFor="start-roll-input"
              className="block text-xs font-medium text-[#5A6B7C] mb-1.5"
            >
              From Roll
            </label>
            <input
              ref={startInputRef}
              id="start-roll-input"
              type="text"
              inputMode="numeric"
              enterKeyHint="next"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              disabled={loading}
              value={startRoll}
              onChange={(e) => handleStartChange(e.target.value)}
              placeholder="e.g. 612411"
              aria-invalid={Boolean(validationError)}
              className="w-full h-14 px-4 rounded-xl border border-[#E5EAF0] bg-[#F7F9FC] font-mono text-lg sm:text-xl font-medium tracking-wide text-[#263445] placeholder-[#8A99AA] focus:bg-white focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/60 transition-colors disabled:opacity-60"
            />
          </div>

          <div className="relative">
            <label
              htmlFor="end-roll-input"
              className="block text-xs font-medium text-[#5A6B7C] mb-1.5"
            >
              To Roll
            </label>
            <div className="relative">
              <input
                id="end-roll-input"
                type="text"
                inputMode="numeric"
                enterKeyHint="search"
                autoComplete="off"
                spellCheck={false}
                disabled={loading}
                value={endRoll}
                onChange={(e) => onEndRollChange(e.target.value)}
                placeholder="e.g. 612527"
                aria-invalid={Boolean(validationError)}
                className="w-full h-14 pl-4 pr-11 rounded-xl border border-[#E5EAF0] bg-[#F7F9FC] font-mono text-lg sm:text-xl font-medium tracking-wide text-[#263445] placeholder-[#8A99AA] focus:bg-white focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/60 transition-colors disabled:opacity-60"
              />
              {hasInputs && !loading && (
                <button
                  type="button"
                  onClick={onClearInputs}
                  aria-label="Clear roll range"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[#5A6B7C] hover:text-[#263445] hover:bg-[#E5EAF0]/70 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-end">
            {loading ? (
              <button
                key="stop-btn"
                type="submit"
                className="inline-flex items-center justify-center gap-2 h-14 px-6 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Square className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                key="search-btn"
                type="submit"
                className="inline-flex items-center justify-center gap-2 h-14 px-7 rounded-xl bg-[#167DB5] hover:bg-[#126999] text-white font-semibold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Search className="w-5 h-5" aria-hidden="true" />
                <span>Search Range</span>
              </button>
            )}
          </div>
        </div>

        {validationError ? (
          <p
            role="alert"
            className="mt-3 text-sm font-medium text-[#DC2626]"
          >
            {validationError}
          </p>
        ) : loading ? (
          cooldownSeconds !== null ? (
            <p className="mt-3 text-xs font-medium text-[#B45309] flex items-center gap-2 tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Temporarily paused — saved all found names. Retrying in{' '}
                {cooldownSeconds}s...
              </span>
            </p>
          ) : nextRollSeconds !== null ? (
            <p className="mt-3 text-xs font-medium text-[#167DB5] flex items-center gap-2 tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Searching 10 rolls per second...</span>
            </p>
          ) : (
            <p className="mt-3 text-xs font-medium text-[#167DB5] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Searching 10 rolls per second...</span>
            </p>
          )
        ) : (
          <p className="mt-3 text-xs text-[#5A6B7C] font-mono tabular-nums">
            {rangeHint ??
              'Searches 10 rolls per second (type e.g. 612411-612527).'}
          </p>
        )}
      </form>
    </section>
  );
}
