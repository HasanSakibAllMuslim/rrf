import { useEffect, useState, type FormEvent } from 'react';
import { History, Search, Trash2 } from 'lucide-react';
import { api, ApiClientError } from '../api';
import type { SearchHistoryEntry } from '../types';

interface SearchHistoryViewProps {
  onSearchRoll: (roll: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onHistoryMutated: () => void;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SearchHistoryView({
  onSearchRoll,
  onNotify,
  onHistoryMutated,
}: SearchHistoryViewProps) {
  const [items, setItems] = useState<SearchHistoryEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const loadHistory = async (q = query) => {
    setLoading(true);
    try {
      const res = await api.getHistory(q, 100, 0);
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Unable to load search history.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory('');
  }, []);

  const handleFilterSubmit = (e: FormEvent) => {
    e.preventDefault();
    void loadHistory(query);
  };

  const handleDeleteOne = async (id: number) => {
    try {
      await api.deleteHistoryItem(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setTotal((prev) => Math.max(0, prev - 1));
      onHistoryMutated();
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Failed to remove history entry.',
      );
    }
  };

  const handleClearAll = async () => {
    try {
      await api.clearHistory();
      setItems([]);
      setTotal(0);
      setConfirmClear(false);
      onHistoryMutated();
      onNotify('success', 'Search history cleared.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Failed to clear search history.',
      );
    }
  };

  return (
    <div className="space-y-5">
      <section className="bg-white border border-[#E5EAF0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#263445]">Search History</h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {total} total roll lookup{total === 1 ? '' : 's'} logged
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleFilterSubmit} className="flex items-center gap-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by Roll or Name..."
                aria-label="Filter history by Roll or Name"
                className="w-48 sm:w-56 rounded-lg border border-[#E5EAF0] bg-white pl-8 pr-3 py-1.5 text-xs text-[#263445] placeholder:text-slate-400 focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F7F9FC] text-xs font-medium text-[#263445]"
            >
              Filter
            </button>
          </form>

          {items.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-medium text-rose-700"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear History
            </button>
          )}

          {confirmClear && (
            <div className="inline-flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearAll}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-medium text-white"
              >
                Confirm Clear All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1.5 rounded-lg border border-[#E5EAF0] bg-white text-xs font-medium text-[#263445]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="bg-white border border-[#E5EAF0] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-11 h-11 rounded-lg bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center mx-auto">
              <History className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-[#263445] mt-4">No History Found</h3>
            <p className="text-sm text-slate-500 mt-1">
              {query
                ? 'No search entries matched your filter.'
                : 'Completed Roll Number lookups will appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5EAF0] bg-[#F7F9FC] text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Roll</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Batch / Branch</th>
                  <th className="py-3 px-4 text-right">Exams</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF0] text-sm">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F7F9FC]/70 transition-colors">
                    <td className="py-3 px-6 font-mono tabular-nums font-medium text-[#263445]">
                      {item.roll}
                    </td>
                    <td className="py-3 px-4 text-[#263445]">
                      {item.student_name || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {[item.batch, item.branch].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-[#263445]">
                      {item.result_count}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          item.status === 'success'
                            ? 'text-emerald-700 font-medium'
                            : 'text-rose-700 font-medium'
                        }
                      >
                        {item.status === 'success'
                          ? 'Success'
                          : item.status === 'not_found'
                            ? 'Not Found'
                            : 'Error'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.searched_at)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onSearchRoll(item.roll)}
                          className="text-xs font-medium text-[#167DB5] hover:underline"
                        >
                          Search Again
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOne(item.id)}
                          aria-label={`Delete history entry ${item.roll}`}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
