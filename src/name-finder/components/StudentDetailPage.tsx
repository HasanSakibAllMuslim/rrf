import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { ApiRequestError, getStudentFullDetails } from '../services/api';
import type { StudentFullDetails } from '../types';

interface StudentDetailPageProps {
  roll: string;
  onBack: () => void;
  onAuthExpired: () => void;
}

export function StudentDetailPage({
  roll,
  onBack,
  onAuthExpired,
}: StudentDetailPageProps) {
  const [loading, setLoading] = useState(true);
  const [details, setDetails] = useState<StudentFullDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    getStudentFullDetails(roll, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setDetails(data);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiRequestError && err.code === 'AUTH_REQUIRED') {
          onAuthExpired();
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load full result for this student.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [roll, reloadNonce, onAuthExpired]);

  const results = details?.results ?? [];
  const highestMark =
    results.length > 0 ? Math.max(...results.map((r) => r.mark)) : null;
  const positions = results
    .map((r) => r.position)
    .filter((p): p is number => typeof p === 'number' && p > 0);
  const bestPosition = positions.length > 0 ? Math.min(...positions) : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl border border-[#E5EAF0] bg-white hover:bg-[#F0F4F8] text-sm font-medium text-[#263445] transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 text-[#5A6B7C]" aria-hidden="true" />
          <span>Back to Student List</span>
        </button>
      </div>

      {loading ? (
        <section
          aria-label="Loading student result"
          aria-busy="true"
          className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm p-6 sm:p-8 space-y-6"
        >
          <div className="animate-pulse space-y-3">
            <div className="h-3.5 w-24 rounded bg-[#E5EAF0]" />
            <div className="h-9 w-64 rounded-lg bg-[#E5EAF0]" />
            <div className="h-4 w-48 rounded bg-[#F0F4F8]" />
          </div>
          <div className="animate-pulse space-y-3 pt-4 border-t border-[#E5EAF0]">
            <div className="h-10 w-full rounded-lg bg-[#F0F4F8]" />
            <div className="h-10 w-full rounded-lg bg-[#F0F4F8]" />
            <div className="h-10 w-full rounded-lg bg-[#F0F4F8]" />
          </div>
        </section>
      ) : error ? (
        <section
          role="alert"
          className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm p-6 sm:p-8"
        >
          <div className="flex items-start gap-4">
            <div
              className="w-10 h-10 rounded-xl bg-[#DC2626]/10 text-[#DC2626] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="text-lg font-semibold text-[#263445]">
                Could Not Load Full Result
              </h2>
              <p className="mt-1 text-sm sm:text-base text-[#5A6B7C]">{error}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#167DB5] hover:bg-[#126999] text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Try Again</span>
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#F0F4F8] hover:bg-[#E5EAF0] text-sm font-medium text-[#263445] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Return to List</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      ) : details ? (
        <>
          <section
            aria-label="Student profile"
            className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm p-6 sm:p-8"
          >
            <p className="text-xs font-semibold tracking-wider text-[#167DB5]">
              Full Student Result
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-[#263445] break-words">
              {details.name}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#5A6B7C]">
              <span className="font-mono font-medium text-[#263445] tabular-nums">
                Roll: {details.roll}
              </span>
              {details.batch && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Batch: {details.batch}</span>
                </>
              )}
              {details.college && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{details.college}</span>
                </>
              )}
            </div>

            {results.length > 0 && (
              <div className="mt-6 pt-6 border-t border-[#E5EAF0] grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <p className="text-xs text-[#5A6B7C]">Published Exams</p>
                  <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#263445]">
                    {results.length}
                  </p>
                </div>
                {highestMark !== null && (
                  <div>
                    <p className="text-xs text-[#5A6B7C]">Highest Mark</p>
                    <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#167DB5]">
                      {highestMark}
                    </p>
                  </div>
                )}
                {bestPosition !== null && (
                  <div>
                    <p className="text-xs text-[#5A6B7C]">Best Position</p>
                    <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#263445]">
                      #{bestPosition}
                    </p>
                  </div>
                )}
              </div>
            )}
          </section>

          <section
            aria-label="Exam results"
            className="bg-white border border-[#E5EAF0] rounded-2xl shadow-sm overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E5EAF0] flex items-center justify-between gap-4">
              <h2 className="text-sm sm:text-base font-semibold text-[#263445]">
                Exam Results
              </h2>
              <span className="text-xs font-mono text-[#5A6B7C] tabular-nums">
                {results.length} {results.length === 1 ? 'record' : 'records'}
              </span>
            </div>

            {results.length === 0 ? (
              <div className="p-8 text-center">
                <div
                  className="w-11 h-11 rounded-xl bg-[#F0F4F8] text-[#5A6B7C] flex items-center justify-center mx-auto mb-3"
                  aria-hidden="true"
                >
                  <Award className="w-5 h-5" />
                </div>
                <p className="text-base font-medium text-[#263445]">
                  No Exam Results Found
                </p>
                <p className="mt-1 text-sm text-[#5A6B7C]">
                  No published exam scores are available for roll {details.roll} yet.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5EAF0] bg-[#F7F9FC] text-xs font-semibold text-[#5A6B7C]">
                      <th className="py-3 pl-6 pr-3">Subject</th>
                      <th className="py-3 px-3 whitespace-nowrap">Date</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Mark</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Neg</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">CQ</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Position</th>
                      <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">Central</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5EAF0] text-sm">
                    {results.map((exam) => (
                      <tr
                        key={exam.id}
                        className="hover:bg-[#F7F9FC] transition-colors"
                      >
                        <td className="py-3.5 pl-6 pr-3 min-w-[180px]">
                          <div className="font-semibold text-[#263445]">
                            {exam.subject}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#5A6B7C]">
                            {exam.branch && <span>{exam.branch}</span>}
                            {exam.omrImageUrl && (
                              <a
                                href={exam.omrImageUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#167DB5] hover:underline font-medium"
                              >
                                <span>OMR</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-xs text-[#5A6B7C] tabular-nums whitespace-nowrap">
                          {exam.date}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-semibold text-[#167DB5] tabular-nums whitespace-nowrap">
                          {exam.mark}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-[#5A6B7C] tabular-nums whitespace-nowrap">
                          {exam.negative}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-[#5A6B7C] tabular-nums whitespace-nowrap">
                          {exam.cq}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-medium text-[#263445] tabular-nums whitespace-nowrap">
                          {exam.position !== null ? `#${exam.position}` : '—'}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right font-mono text-[#5A6B7C] tabular-nums whitespace-nowrap">
                          {exam.centralPosition !== null
                            ? `#${exam.centralPosition}`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
