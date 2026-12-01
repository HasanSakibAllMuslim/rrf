import { Fragment, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileSpreadsheet,
  Image as ImageIcon,
  Search,
} from 'lucide-react';
import type { NormalizedExamRecord, PageId, RetinaSearchResult } from '../types';

interface ExamResultsViewProps {
  result: RetinaSearchResult | null;
  searching: boolean;
  onPageChange: (page: number) => void;
  onOpenOmr: (examId: string) => void;
  onNavigate: (page: PageId) => void;
}

type SortKey =
  | 'default'
  | 'title'
  | 'subject'
  | 'marks'
  | 'negative'
  | 'batchRank'
  | 'centralRank'
  | 'publishedAt';

function formatNum(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return Number.isInteger(val) ? String(val) : val.toFixed(2);
}

function formatRank(rank: number | null | undefined, total: number | null | undefined): string {
  if (rank === null || rank === undefined || !Number.isFinite(rank)) return '—';
  if (total !== null && total !== undefined && Number.isFinite(total)) {
    return `${rank} / ${total}`;
  }
  return String(rank);
}

function formatDate(val: string | null | undefined): string {
  if (!val) return '—';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTime(val: string | null | undefined): string {
  if (!val) return '—';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(val)) return val;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildExtraDetails(exam: NormalizedExamRecord): Array<{ label: string; value: string; mono?: boolean }> {
  const details: Array<{ label: string; value: string; mono?: boolean }> = [];

  if (exam.obtainedMarks !== null && exam.totalMarks !== null && exam.totalMarks > 0) {
    const pct = ((exam.obtainedMarks / exam.totalMarks) * 100).toFixed(1);
    details.push({ label: 'Score Percentage', value: `${pct}%`, mono: true });
  }
  if (exam.obtainedMarks !== null && exam.passMarks !== null) {
    details.push({
      label: 'Pass Status',
      value: exam.obtainedMarks >= exam.passMarks ? 'Passed' : 'Below Pass Mark',
    });
  }
  if (exam.durationMinutes !== null) {
    details.push({ label: 'Duration', value: `${exam.durationMinutes} min`, mono: true });
  }
  if (exam.negativeMarkPerQuestion !== null) {
    details.push({
      label: 'Negative Mark / Question',
      value: String(exam.negativeMarkPerQuestion),
      mono: true,
    });
  }
  if (exam.negativeMarks !== null && exam.negativeMarkPerQuestion && exam.negativeMarkPerQuestion > 0) {
    const wrongCount = Math.round(exam.negativeMarks / exam.negativeMarkPerQuestion);
    details.push({ label: 'Estimated Wrong Answers', value: String(wrongCount), mono: true });
  }
  if (exam.groupName) details.push({ label: 'Group', value: exam.groupName });
  if (exam.paperCode) details.push({ label: 'Paper Code', value: exam.paperCode, mono: true });
  if (exam.setCode) details.push({ label: 'Set Code', value: exam.setCode, mono: true });
  if (exam.resultType) details.push({ label: 'Result Type', value: exam.resultType });
  if (exam.mode) details.push({ label: 'Exam Mode', value: exam.mode });
  if (exam.status) details.push({ label: 'Publication Status', value: exam.status });
  if (exam.isPracticeExam !== null) {
    details.push({ label: 'Practice Exam', value: exam.isPracticeExam ? 'Yes' : 'No' });
  }
  if (exam.isAssessed !== null) {
    details.push({ label: 'Assessed', value: exam.isAssessed ? 'Yes' : 'No' });
  }
  if (exam.overallRank !== null) {
    details.push({ label: 'Overall Rank', value: String(exam.overallRank), mono: true });
  }
  if (exam.legacyPosition !== null) {
    details.push({ label: 'Legacy Position', value: String(exam.legacyPosition), mono: true });
  }
  if (exam.startsAt) {
    details.push({ label: 'Exam Window Starts', value: formatDateTime(exam.startsAt), mono: true });
  }
  if (exam.endsAt) {
    details.push({ label: 'Exam Window Ends', value: formatDateTime(exam.endsAt), mono: true });
  }
  if (exam.submittedAt) {
    details.push({ label: 'Submitted / Created At', value: formatDateTime(exam.submittedAt), mono: true });
  }
  if (exam.publishedAt) {
    details.push({ label: 'Published At', value: formatDateTime(exam.publishedAt), mono: true });
  }
  if (exam.rankingGeneratedAt) {
    details.push({
      label: 'Ranking Generated At',
      value: formatDateTime(exam.rankingGeneratedAt),
      mono: true,
    });
  }
  if (exam.centralRankingUpdated) {
    details.push({
      label: 'Central Ranking Updated',
      value: formatDateTime(exam.centralRankingUpdated),
      mono: true,
    });
  }
  if (exam.uploadedBy || exam.uploadedByEmail) {
    details.push({
      label: 'Uploaded By',
      value: [exam.uploadedBy, exam.uploadedByEmail].filter(Boolean).join(' · '),
    });
  }
  if (exam.publishedBy || exam.publishedByEmail) {
    details.push({
      label: 'Published By',
      value: [exam.publishedBy, exam.publishedByEmail].filter(Boolean).join(' · '),
    });
  }
  if (exam.examId) details.push({ label: 'Exam ID', value: exam.examId, mono: true });
  if (exam.finalResultId) {
    details.push({ label: 'Final Result ID', value: exam.finalResultId, mono: true });
  }
  if (exam.questionPaperId) {
    details.push({ label: 'Question Paper ID', value: exam.questionPaperId, mono: true });
  }
  if (exam.questionPaperSetId) {
    details.push({ label: 'Paper Set ID', value: exam.questionPaperSetId, mono: true });
  }

  return details;
}

export function ExamResultsView({
  result,
  searching,
  onPageChange,
  onOpenOmr,
  onNavigate,
}: ExamResultsViewProps) {
  const [activeDataset, setActiveDataset] = useState<'lms' | 'direct'>('lms');
  const [filterText, setFilterText] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expandedExamId, setExpandedExamId] = useState<string | null>(null);

  const lmsList = Array.isArray(result?.lmsResults) ? result.lmsResults : [];
  const directList = Array.isArray(result?.directResults) ? result.directResults : [];
  const hasLms = lmsList.length > 0 || Boolean(result?.pagination);
  const hasDirect = directList.length > 0;

  const effectiveDataset: 'lms' | 'direct' =
    activeDataset === 'lms' && !hasLms && hasDirect
      ? 'direct'
      : activeDataset === 'direct' && !hasDirect && hasLms
        ? 'lms'
        : activeDataset;

  const activeRows = useMemo(() => {
    if (!result) return [];
    const base = effectiveDataset === 'lms' ? lmsList : directList;
    const q = filterText.trim().toLowerCase();
    const filtered = q
      ? base.filter((row) =>
          [row.examTitle, row.subject, row.paper, row.set, row.examDate, row.groupName]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(q)),
        )
      : base;

    if (sortKey === 'default') return filtered;

    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      switch (sortKey) {
        case 'title':
          return a.examTitle.localeCompare(b.examTitle) * mul;
        case 'subject':
          return (a.subject || '').localeCompare(b.subject || '') * mul;
        case 'marks':
          return ((a.obtainedMarks ?? -Infinity) - (b.obtainedMarks ?? -Infinity)) * mul;
        case 'negative':
          return ((a.negativeMarks ?? -Infinity) - (b.negativeMarks ?? -Infinity)) * mul;
        case 'batchRank':
          return ((a.batchRank ?? Infinity) - (b.batchRank ?? Infinity)) * mul;
        case 'centralRank':
          return (
            ((a.centralRank ?? a.nationalRank ?? Infinity) -
              (b.centralRank ?? b.nationalRank ?? Infinity)) *
            mul
          );
        case 'publishedAt': {
          const ta = a.publishedAt ? new Date(a.publishedAt).getTime() : 0;
          const tb = b.publishedAt ? new Date(b.publishedAt).getTime() : 0;
          return (ta - tb) * mul;
        }
        default:
          return 0;
      }
    });
  }, [result, lmsList, directList, effectiveDataset, filterText, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'batchRank' || key === 'centralRank' || key === 'title' ? 'asc' : 'desc');
    }
  };

  if (searching) {
    return (
      <div className="bg-white border border-[#E5EAF0] rounded-xl p-6 space-y-3">
        <div className="h-7 w-48 bg-slate-100 rounded animate-pulse" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
        ))}
      </div>
    );
  }

  if (!result) {
    return (
      <div className="bg-white border border-[#E5EAF0] rounded-xl p-12 text-center">
        <div className="w-11 h-11 rounded-lg bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center mx-auto">
          <FileSpreadsheet className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-[#263445] mt-4">No Exam Results Loaded</h2>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          Search a student Roll Number to view their exam scores, rankings, and OMR sheets.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('search')}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#167DB5] hover:bg-[#126897] text-white text-sm font-medium transition-colors"
        >
          <Search className="w-4 h-4" />
          Go to Roll Search
        </button>
      </div>
    );
  }

  const pagination = result.pagination;

  const renderOmrAction = (exam: NormalizedExamRecord) => {
    const hasImage = Boolean(exam.omrImageUrl || exam.processedImageUrl);
    if (!hasImage) {
      return <span className="text-xs text-slate-400">None</span>;
    }
    return (
      <button
        type="button"
        onClick={() => onOpenOmr(exam.id)}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#E5EAF0] bg-white hover:border-[#167DB5] hover:text-[#167DB5] text-xs font-medium text-[#263445] whitespace-nowrap transition-colors"
      >
        <ImageIcon className="w-3.5 h-3.5 text-[#167DB5]" />
        View OMR
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <section className="bg-white border border-[#E5EAF0] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#263445]">
            Exam Results · {result.profile?.name || `Roll ${result.roll}`}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Roll {result.roll}
            {pagination
              ? ` · Showing ${pagination.from ?? 0}–${pagination.to ?? 0} of ${pagination.total} LMS exams (Page ${pagination.current_page}/${pagination.last_page})`
              : ''}
            {hasDirect ? ` · ${directList.length} Class Test / Direct records` : ''}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          {hasLms && hasDirect && (
            <div className="inline-flex items-center p-1 bg-[#F7F9FC] border border-[#E5EAF0] rounded-lg">
              <button
                type="button"
                onClick={() => setActiveDataset('lms')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  effectiveDataset === 'lms'
                    ? 'bg-white text-[#263445] shadow-sm'
                    : 'text-slate-600 hover:text-[#263445]'
                }`}
              >
                LMS Exams ({pagination?.total ?? lmsList.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveDataset('direct')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                  effectiveDataset === 'direct'
                    ? 'bg-white text-[#263445] shadow-sm'
                    : 'text-slate-600 hover:text-[#263445]'
                }`}
              >
                Class Tests ({directList.length})
              </button>
            </div>
          )}

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter loaded exams..."
              aria-label="Filter loaded exams"
              className="w-full sm:w-56 rounded-lg border border-[#E5EAF0] bg-white pl-8 pr-3 py-1.5 text-xs text-[#263445] placeholder:text-slate-400 focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
            />
          </div>
        </div>
      </section>

      {/* Results Table (Desktop) & Cards (Mobile) */}
      {activeRows.length === 0 ? (
        <div className="bg-white border border-[#E5EAF0] rounded-xl p-10 text-center">
          <p className="text-sm font-medium text-[#263445]">No matching exam records</p>
          <p className="text-xs text-slate-500 mt-1">
            {filterText
              ? 'Clear your filter text to view all loaded records.'
              : 'Retina API returned zero exam records in this view.'}
          </p>
        </div>
      ) : (
        <section className="bg-white border border-[#E5EAF0] rounded-xl overflow-hidden">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5EAF0] bg-[#F7F9FC] text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('title')}
                      className="inline-flex items-center gap-1 hover:text-[#263445]"
                    >
                      Exam &amp; Paper
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('subject')}
                      className="inline-flex items-center gap-1 hover:text-[#263445]"
                    >
                      Subject
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('marks')}
                      className="inline-flex items-center gap-1 hover:text-[#263445]"
                    >
                      Marks
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('negative')}
                      className="inline-flex items-center gap-1 hover:text-[#263445]"
                    >
                      Negative
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('batchRank')}
                      className="inline-flex items-center gap-1 hover:text-[#263445]"
                    >
                      Batch Rank
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">Branch Rank</th>
                  <th className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('centralRank')}
                      className="inline-flex items-center gap-1 hover:text-[#263445]"
                    >
                      National Rank
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-3 text-right">Highest</th>
                  <th className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('publishedAt')}
                      className="inline-flex items-center gap-1 hover:text-[#263445]"
                    >
                      Dates
                      <ArrowDownUp className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF0] text-sm">
                {activeRows.map((exam) => {
                  const highestParts = [
                    exam.branchHighest !== null ? `Br: ${formatNum(exam.branchHighest)}` : null,
                    exam.nationalHighest !== null
                      ? `Nat: ${formatNum(exam.nationalHighest)}`
                      : null,
                  ].filter(Boolean);
                  const isExpanded = expandedExamId === exam.id;
                  const pct =
                    exam.obtainedMarks !== null && exam.totalMarks !== null && exam.totalMarks > 0
                      ? `${((exam.obtainedMarks / exam.totalMarks) * 100).toFixed(1)}%`
                      : null;

                  return (
                    <Fragment key={exam.id}>
                      <tr className="hover:bg-[#F7F9FC]/70 transition-colors align-top">
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-[#263445]">{exam.examTitle}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {[
                              exam.paper,
                              exam.set && `Set ${exam.set}`,
                              exam.durationMinutes !== null && `${exam.durationMinutes} min`,
                              exam.mode,
                            ]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </div>
                          {exam.uploadedBy && (
                            <div className="text-xs text-slate-400 mt-0.5">
                              Uploaded: {exam.uploadedBy}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-slate-600 text-xs">
                          {exam.subject || '—'}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums">
                          <div className="font-semibold text-[#263445]">
                            {formatNum(exam.obtainedMarks)}
                            {exam.totalMarks !== null ? (
                              <span className="text-slate-400 font-normal">
                                {' '}
                                / {formatNum(exam.totalMarks)}
                              </span>
                            ) : null}
                          </div>
                          {(pct || exam.passMarks !== null || exam.cqMarks !== null) && (
                            <div className="text-xs text-slate-400 mt-0.5">
                              {[
                                pct,
                                exam.passMarks !== null && `Pass ${formatNum(exam.passMarks)}`,
                                exam.cqMarks !== null && `CQ ${formatNum(exam.cqMarks)}`,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-rose-700">
                          <div>{formatNum(exam.negativeMarks)}</div>
                          {exam.negativeMarkPerQuestion !== null && (
                            <div className="text-xs text-slate-400 mt-0.5">
                              -{formatNum(exam.negativeMarkPerQuestion)}/Q
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#263445]">
                          {formatRank(exam.batchRank, exam.batchTotal)}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#263445]">
                          {formatRank(exam.branchRank, exam.branchTotal)}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-[#263445]">
                          {formatRank(exam.centralRank ?? exam.nationalRank, exam.nationalTotal)}
                        </td>
                        <td className="py-3.5 px-3 text-right tabular-nums text-xs text-slate-600">
                          {highestParts.length > 0 ? highestParts.join(' · ') : '—'}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          <div>
                            {exam.publishedAt
                              ? `Pub: ${formatDate(exam.publishedAt)}`
                              : exam.examDate
                                ? `Date: ${formatDate(exam.examDate)}`
                                : '—'}
                          </div>
                          {exam.submittedAt && (
                            <div className="text-slate-400 mt-0.5">
                              Sub: {formatDate(exam.submittedAt)}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2 justify-end">
                            {renderOmrAction(exam)}
                            <button
                              type="button"
                              onClick={() => setExpandedExamId(isExpanded ? null : exam.id)}
                              aria-expanded={isExpanded}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E5EAF0] bg-white hover:bg-[#F7F9FC] text-xs font-medium text-[#263445] whitespace-nowrap transition-colors"
                            >
                              Details
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-[#F7F9FC]">
                          <td colSpan={10} className="px-6 py-4">
                            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3 text-xs">
                              {buildExtraDetails(exam).map((detail) => (
                                <div key={detail.label}>
                                  <dt className="text-slate-500">{detail.label}</dt>
                                  <dd
                                    className={`mt-0.5 font-medium text-[#263445] break-all ${
                                      detail.mono ? 'font-mono tabular-nums' : ''
                                    }`}
                                  >
                                    {detail.value}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout */}
          <div className="md:hidden divide-y divide-[#E5EAF0]">
            {activeRows.map((exam) => {
              const isExpanded = expandedExamId === exam.id;
              return (
                <div key={exam.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#263445]">{exam.examTitle}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {[
                          exam.subject,
                          exam.paper,
                          exam.set && `Set ${exam.set}`,
                          exam.durationMinutes !== null && `${exam.durationMinutes} min`,
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {renderOmrAction(exam)}
                      <button
                        type="button"
                        onClick={() => setExpandedExamId(isExpanded ? null : exam.id)}
                        className="px-2.5 py-1.5 rounded-md border border-[#E5EAF0] bg-white text-xs font-medium text-[#263445]"
                      >
                        {isExpanded ? 'Hide' : 'Details'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500 block">Marks</span>
                      <span className="font-semibold text-[#263445] tabular-nums">
                        {formatNum(exam.obtainedMarks)}
                        {exam.totalMarks !== null ? ` / ${formatNum(exam.totalMarks)}` : ''}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Negative</span>
                      <span className="font-medium text-rose-700 tabular-nums">
                        {formatNum(exam.negativeMarks)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Batch Rank</span>
                      <span className="font-medium text-[#263445] tabular-nums">
                        {formatRank(exam.batchRank, exam.batchTotal)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Branch Rank</span>
                      <span className="font-medium text-[#263445] tabular-nums">
                        {formatRank(exam.branchRank, exam.branchTotal)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">National Rank</span>
                      <span className="font-medium text-[#263445] tabular-nums">
                        {formatRank(exam.centralRank ?? exam.nationalRank, exam.nationalTotal)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Published</span>
                      <span className="font-medium text-[#263445] tabular-nums">
                        {formatDate(exam.publishedAt ?? exam.examDate)}
                      </span>
                    </div>
                  </div>

                  {isExpanded && (
                    <dl className="pt-3 border-t border-[#E5EAF0] grid grid-cols-2 gap-3 text-xs">
                      {buildExtraDetails(exam).map((detail) => (
                        <div key={detail.label}>
                          <dt className="text-slate-500">{detail.label}</dt>
                          <dd
                            className={`mt-0.5 font-medium text-[#263445] break-all ${
                              detail.mono ? 'font-mono tabular-nums' : ''
                            }`}
                          >
                            {detail.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              );
            })}
          </div>

          {/* API-Driven Pagination Footer for LMS Results */}
          {effectiveDataset === 'lms' && pagination && pagination.last_page > 1 && (
            <div className="px-5 py-3.5 border-t border-[#E5EAF0] bg-[#F7F9FC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-600 tabular-nums">
                Showing {pagination.from ?? 0} to {pagination.to ?? 0} of {pagination.total}{' '}
                results
              </p>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={pagination.current_page <= 1}
                  onClick={() => onPageChange(pagination.current_page - 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E5EAF0] bg-white text-xs font-medium text-[#263445] hover:bg-slate-50 disabled:opacity-40 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>

                {Array.from({ length: pagination.last_page }, (_, idx) => idx + 1).map(
                  (pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => onPageChange(pageNum)}
                      aria-current={pageNum === pagination.current_page ? 'page' : undefined}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium tabular-nums transition-colors ${
                        pageNum === pagination.current_page
                          ? 'bg-[#167DB5] text-white'
                          : 'border border-[#E5EAF0] bg-white text-[#263445] hover:bg-slate-50'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ),
                )}

                <button
                  type="button"
                  disabled={pagination.current_page >= pagination.last_page}
                  onClick={() => onPageChange(pagination.current_page + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[#E5EAF0] bg-white text-xs font-medium text-[#263445] hover:bg-slate-50 disabled:opacity-40 transition-colors"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
