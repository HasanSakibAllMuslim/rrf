import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Search,
  Server,
  SlidersHorizontal,
} from 'lucide-react';
import type { DashboardSummary, PageId } from '../types';

interface DashboardHomeProps {
  summary: DashboardSummary | null;
  loadingSummary: boolean;
  searching: boolean;
  sessionExpiresAt: string | null;
  onSearchRoll: (roll: string) => void;
  onNavigate: (page: PageId) => void;
  onRefreshSummary: () => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DashboardHome({
  summary,
  loadingSummary,
  searching,
  sessionExpiresAt,
  onSearchRoll,
  onNavigate,
}: DashboardHomeProps) {
  const [rollInput, setRollInput] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = rollInput.trim();
    if (!cleaned) return;
    onSearchRoll(cleaned);
  };

  const masterConfigured = summary?.apiConfig.masterPasswordConfigured ?? false;

  return (
    <div className="space-y-6">
      {summary && !masterConfigured && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#263445]">
                Retina Master Password Required
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Configure your Retina master password once in API Settings so Roll Number searches
                authenticate automatically on the server.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('api-settings')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#167DB5] hover:bg-[#126897] text-white text-sm font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Configure API Settings
          </button>
        </div>
      )}

      {/* Quick Roll Search Card */}
      <section className="bg-white border border-[#E5EAF0] rounded-xl p-6">
        <div className="max-w-2xl">
          <h2 className="text-lg font-semibold text-[#263445]">Quick Roll Search</h2>
          <p className="text-sm text-slate-500 mt-1">
            Enter a student Roll Number to fetch their Retina profile, exam results, and OMR
            sheets automatically.
          </p>

          <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                inputMode="numeric"
                value={rollInput}
                onChange={(e) => setRollInput(e.target.value)}
                placeholder="Enter Student Roll Number (e.g. 280528)"
                aria-label="Student Roll Number"
                className="w-full rounded-lg border border-[#E5EAF0] bg-white pl-10 pr-4 py-2.5 text-sm font-mono tabular-nums text-[#263445] placeholder:font-sans placeholder:text-slate-400 focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !rollInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#167DB5] hover:bg-[#126897] disabled:opacity-60 text-white text-sm font-medium px-6 py-2.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#167DB5]"
            >
              {searching ? 'Searching...' : 'Search Roll'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </section>

      {/* Factual Operational Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E5EAF0] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Searches Performed</span>
            <Search className="w-4 h-4 text-[#167DB5]" aria-hidden="true" />
          </div>
          {loadingSummary ? (
            <div className="h-8 w-20 bg-slate-100 rounded mt-3 animate-pulse" />
          ) : (
            <p className="text-2xl font-semibold text-[#263445] tabular-nums mt-2">
              {summary?.totalSearches ?? 0}
            </p>
          )}
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="mt-3 text-xs font-medium text-[#167DB5] hover:underline"
          >
            View search history
          </button>
        </div>

        <div className="bg-white border border-[#E5EAF0] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Retina API Connection</span>
            <Server className="w-4 h-4 text-[#167DB5]" aria-hidden="true" />
          </div>
          {loadingSummary ? (
            <div className="h-8 w-36 bg-slate-100 rounded mt-3 animate-pulse" />
          ) : (
            <>
              <div className="mt-2 flex items-center gap-2">
                {masterConfigured ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-base font-semibold text-[#263445]">
                      Credentials Ready
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-base font-semibold text-[#263445]">
                      Setup Required
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1 truncate font-mono">
                {summary?.apiConfig.baseUrl ?? 'https://api.result.retinabd.org'}
              </p>
            </>
          )}
          <button
            type="button"
            onClick={() => onNavigate('api-settings')}
            className="mt-3 text-xs font-medium text-[#167DB5] hover:underline"
          >
            Manage API settings
          </button>
        </div>

        <div className="bg-white border border-[#E5EAF0] rounded-xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Admin Session Status</span>
            <Clock className="w-4 h-4 text-[#167DB5]" aria-hidden="true" />
          </div>
          <p className="text-base font-semibold text-[#263445] mt-2">
            {sessionExpiresAt ? 'Active (Persistent)' : 'Active'}
          </p>
          <p className="text-xs text-slate-500 mt-1">Stays signed in until you sign out</p>
          <button
            type="button"
            onClick={() => onNavigate('security')}
            className="mt-3 text-xs font-medium text-[#167DB5] hover:underline"
          >
            Session &amp; password settings
          </button>
        </div>
      </div>

      {/* Recent Search History */}
      <section className="bg-white border border-[#E5EAF0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5EAF0] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#263445]">Recent Search History</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Latest student roll lookups executed from this dashboard.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-medium text-[#167DB5] hover:underline whitespace-nowrap shrink-0"
          >
            See all
          </button>
        </div>

        {loadingSummary ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : !summary || summary.recentSearches.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-[#263445]">No searches recorded yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Search a student Roll Number above to view results and populate recent history.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5EAF0] bg-[#F7F9FC] text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Roll</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Batch / Branch</th>
                  <th className="py-3 px-4 text-right">Records</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Searched At</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF0] text-sm">
                {summary.recentSearches.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F7F9FC]/70 transition-colors">
                    <td className="py-3 px-6 font-mono tabular-nums font-medium text-[#263445]">
                      {entry.roll}
                    </td>
                    <td className="py-3 px-4 text-[#263445]">
                      {entry.student_name || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-xs">
                      {[entry.batch, entry.branch].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-[#263445]">
                      {entry.result_count}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={
                          entry.status === 'success'
                            ? 'text-emerald-700 font-medium'
                            : 'text-rose-700 font-medium'
                        }
                      >
                        {entry.status === 'success'
                          ? 'Found'
                          : entry.status === 'not_found'
                            ? 'Not Found'
                            : 'Error'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(entry.searched_at)}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => onSearchRoll(entry.roll)}
                        disabled={searching}
                        className="text-xs font-medium text-[#167DB5] hover:underline whitespace-nowrap"
                      >
                        Open
                      </button>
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
