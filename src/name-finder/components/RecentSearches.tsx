import { Trash2 } from 'lucide-react';
import type { RangeHistoryEntry } from '../types';

interface RecentSearchesProps {
  items: RangeHistoryEntry[];
  activeKey: string | null;
  onSelect: (item: RangeHistoryEntry) => void;
  onClear: () => void;
  clearing: boolean;
}

export function RecentSearches({
  items,
  activeKey,
  onSelect,
  onClear,
  clearing,
}: RecentSearchesProps) {
  if (items.length === 0) {
    return (
      <section
        aria-label="Recent searches"
        className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm p-6"
      >
        <h2 className="text-sm font-semibold text-[#263445]">
          Recent Searches
        </h2>
        <p className="mt-2 text-sm text-[#5A6B7C]">
          Completed roll range lookups will appear here for quick repeat access.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="Recent searches"
      className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-[#E5EAF0] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm">
          <h2 className="font-semibold text-[#263445]">Recent Searches</h2>
          <span className="text-[#7B8C9E]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono text-xs text-[#5A6B7C] tabular-nums">
            {items.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onClear}
          disabled={clearing}
          className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#5A6B7C] hover:text-[#DC2626] hover:bg-[#F7F9FC] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{clearing ? 'Clearing...' : 'Clear history'}</span>
        </button>
      </div>

      <ul className="divide-y divide-[#E5EAF0]" data-testid="recent-searches-list">
        {items.map((item) => {
          const key = `${item.startRoll}-${item.endRoll}`;
          const isActive = activeKey === key;
          const rangeText =
            item.startRoll === item.endRoll
              ? item.startRoll
              : `${item.startRoll} – ${item.endRoll}`;

          return (
            <li key={key}>
              <button
                type="button"
                onClick={() => onSelect(item)}
                className={`w-full px-6 py-3.5 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer min-h-[48px] ${
                  isActive
                    ? 'bg-[#87CEEB]/15 text-[#263445]'
                    : 'hover:bg-[#F7F9FC] text-[#263445]'
                }`}
              >
                <span className="font-mono font-medium text-sm sm:text-base tabular-nums truncate">
                  {rangeText}
                </span>
                <span className="text-xs sm:text-sm text-[#5A6B7C] tabular-nums shrink-0">
                  {item.foundCount}{' '}
                  {item.foundCount === 1 ? 'student' : 'students'}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
