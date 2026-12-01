import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileSpreadsheet,
  Image as ImageIcon,
  Search,
  SlidersHorizontal,
  User,
} from 'lucide-react';
import type { PageId, RetinaSearchResult } from '../types';

interface RollSearchViewProps {
  currentResult: RetinaSearchResult | null;
  searching: boolean;
  error: { message: string; code?: string } | null;
  onSearch: (roll: string) => void;
  onNavigate: (page: PageId) => void;
}

export function RollSearchView({
  currentResult,
  searching,
  error,
  onSearch,
  onNavigate,
}: RollSearchViewProps) {
  const [rollInput, setRollInput] = useState(currentResult?.roll ?? '');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSearch(rollInput);
  };

  const omrCount =
    (currentResult?.lmsResults.filter((r) => r.omrImageUrl || r.processedImageUrl).length ?? 0) +
    (currentResult?.directResults.filter((r) => r.omrImageUrl || r.processedImageUrl).length ?? 0);

  const totalLms = currentResult?.pagination?.total ?? currentResult?.lmsResults.length ?? 0;
  const totalDirect = currentResult?.directResults.length ?? 0;

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#E5EAF0] rounded-xl p-6">
        <h2 className="text-lg font-semibold text-[#263445]">Student Roll Search</h2>
        <p className="text-sm text-slate-500 mt-1">
          Enter only the Student Roll Number. The backend automatically supplies your configured
          Retina master password to query student profile and exam results.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col sm:flex-row gap-3 max-w-2xl">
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
              placeholder="Student Roll Number (4–20 digits)"
              aria-label="Student Roll Number"
              autoFocus
              className="w-full rounded-lg border border-[#E5EAF0] bg-white pl-10 pr-4 py-2.5 text-sm font-mono tabular-nums text-[#263445] placeholder:font-sans placeholder:text-slate-400 focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#167DB5] hover:bg-[#126897] disabled:opacity-60 text-white text-sm font-medium px-6 py-2.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#167DB5]"
          >
            {searching ? 'Searching Retina...' : 'Search'}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </section>

      {error && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-rose-900">Search Failed</p>
              <p className="text-sm text-rose-700 mt-0.5">{error.message}</p>
            </div>
          </div>
          {(error.code === 'MISSING_MASTER_PASSWORD' || error.code === 'UNAUTHORIZED') && (
            <button
              type="button"
              onClick={() => onNavigate('api-settings')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-rose-200 text-sm font-medium text-[#263445] hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Check API Settings
            </button>
          )}
        </div>
      )}

      {searching && (
        <div className="bg-white border border-[#E5EAF0] rounded-xl p-6 space-y-4">
          <div className="h-6 w-56 bg-slate-100 rounded animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
          </div>
        </div>
      )}

      {!searching && currentResult && (
        <section className="bg-white border border-[#E5EAF0] rounded-xl p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E5EAF0]">
            <div>
              <p className="text-xs font-medium text-slate-500">Loaded Student Record</p>
              <h3 className="text-xl font-semibold text-[#263445] mt-0.5">
                {currentResult.profile?.name || `Roll ${currentResult.roll}`}
              </h3>
              <p className="text-sm text-slate-500 mt-1 tabular-nums">
                {[
                  `Roll ${currentResult.profile?.roll || currentResult.roll}`,
                  currentResult.profile?.batch && `Batch ${currentResult.profile.batch}`,
                  currentResult.profile?.branch,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F7F9FC] text-sm font-medium text-[#263445] transition-colors whitespace-nowrap"
              >
                <User className="w-4 h-4 text-[#167DB5]" />
                Student Profile
              </button>
              <button
                type="button"
                onClick={() => onNavigate('results')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#167DB5] hover:bg-[#126897] text-white text-sm font-medium transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                View Exam Results
              </button>
              <button
                type="button"
                onClick={() => onNavigate('omr')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F7F9FC] text-sm font-medium text-[#263445] transition-colors whitespace-nowrap"
              >
                <ImageIcon className="w-4 h-4 text-[#167DB5]" />
                OMR Viewer
              </button>
            </div>
          </div>

          {currentResult.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {currentResult.warnings.join(' ')}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="border border-[#E5EAF0] rounded-lg p-4 bg-[#F7F9FC]/60">
              <p className="text-xs text-slate-500">LMS Exam Records</p>
              <p className="text-2xl font-semibold text-[#263445] tabular-nums mt-1">
                {totalLms}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {currentResult.pagination
                  ? `Page ${currentResult.pagination.current_page} of ${currentResult.pagination.last_page}`
                  : 'Single page'}
              </p>
            </div>

            <div className="border border-[#E5EAF0] rounded-lg p-4 bg-[#F7F9FC]/60">
              <p className="text-xs text-slate-500">Class Test / Direct Records</p>
              <p className="text-2xl font-semibold text-[#263445] tabular-nums mt-1">
                {totalDirect}
              </p>
              <p className="text-xs text-slate-500 mt-1">Returned by direct results endpoint</p>
            </div>

            <div className="border border-[#E5EAF0] rounded-lg p-4 bg-[#F7F9FC]/60">
              <p className="text-xs text-slate-500">Available OMR Images</p>
              <p className="text-2xl font-semibold text-[#263445] tabular-nums mt-1">
                {omrCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">Loaded on current result view</p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
