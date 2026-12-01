import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  Image as ImageIcon,
  RotateCcw,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { NormalizedExamRecord, PageId, RetinaSearchResult } from '../types';

interface OmrViewerViewProps {
  result: RetinaSearchResult | null;
  selectedExamId: string | null;
  onSelectExam: (examId: string) => void;
  onNavigate: (page: PageId) => void;
}

interface ImageFrameProps {
  title: string;
  url: string;
  zoom: number;
}

function ImageFrame({ title, url, zoom }: ImageFrameProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  useEffect(() => {
    setStatus('loading');
  }, [url]);

  return (
    <div className="border border-[#E5EAF0] rounded-xl bg-white overflow-hidden flex flex-col">
      <div className="px-4 py-3 border-b border-[#E5EAF0] bg-[#F7F9FC] flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#263445]">{title}</span>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#167DB5] hover:underline whitespace-nowrap"
        >
          Open Original Image
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </div>

      <div className="relative bg-slate-50 min-h-[420px] max-h-[75vh] overflow-auto flex items-start justify-center p-4">
        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50 z-10 p-6">
            <div className="w-full max-w-md h-64 bg-slate-200/70 rounded-lg animate-pulse" />
            <p className="text-xs text-slate-500 mt-3">Loading OMR sheet image...</p>
          </div>
        )}

        {status === 'error' ? (
          <div className="flex flex-col items-center justify-center text-center py-16 px-6">
            <AlertCircle className="w-8 h-8 text-rose-500 mb-2" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#263445]">Unable to load image preview</p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm">
              The remote OMR image URL could not be rendered inline. You can try opening the
              original link directly.
            </p>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5EAF0] bg-white text-xs font-medium text-[#167DB5] hover:bg-slate-50"
            >
              Open Original Image
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        ) : (
          <img
            src={url}
            alt={title}
            referrerPolicy="no-referrer"
            onLoad={() => setStatus('loaded')}
            onError={() => setStatus('error')}
            style={{
              width: `${zoom}%`,
              maxWidth: 'none',
            }}
            className="h-auto rounded border border-[#E5EAF0] shadow-xs transition-[width] duration-150"
          />
        )}
      </div>
    </div>
  );
}

export function OmrViewerView({
  result,
  selectedExamId,
  onSelectExam,
  onNavigate,
}: OmrViewerViewProps) {
  const [zoom, setZoom] = useState(100);
  const [viewMode, setViewMode] = useState<'both' | 'original' | 'processed'>('both');

  const examsWithOmr: NormalizedExamRecord[] = useMemo(() => {
    if (!result) return [];
    const combined = [...result.lmsResults, ...result.directResults];
    return combined.filter((e) => Boolean(e.omrImageUrl || e.processedImageUrl));
  }, [result]);

  const activeExam = useMemo(() => {
    if (examsWithOmr.length === 0) return null;
    if (selectedExamId) {
      const found = examsWithOmr.find((e) => e.id === selectedExamId);
      if (found) return found;
    }
    return examsWithOmr[0];
  }, [examsWithOmr, selectedExamId]);

  if (!result) {
    return (
      <div className="bg-white border border-[#E5EAF0] rounded-xl p-12 text-center">
        <div className="w-11 h-11 rounded-lg bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center mx-auto">
          <ImageIcon className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-[#263445] mt-4">No Student Loaded</h2>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          Search a student Roll Number first to inspect their Original and Processed OMR sheets.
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

  if (examsWithOmr.length === 0 || !activeExam) {
    return (
      <div className="bg-white border border-[#E5EAF0] rounded-xl p-12 text-center">
        <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
          <ImageIcon className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-[#263445] mt-4">Missing OMR Images</h2>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          None of the loaded exam records for Roll {result.roll} include OMR image URLs. If the
          student has additional pages in LMS results, check other pages in Exam Results.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('results')}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F7F9FC] text-sm font-medium text-[#263445]"
        >
          Back to Exam Results
        </button>
      </div>
    );
  }

  const hasOrig = Boolean(activeExam.omrImageUrl);
  const hasProc = Boolean(activeExam.processedImageUrl);
  const showOrig = hasOrig && (viewMode === 'both' || viewMode === 'original' || !hasProc);
  const showProc = hasProc && (viewMode === 'both' || viewMode === 'processed' || !hasOrig);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <section className="bg-white border border-[#E5EAF0] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <label htmlFor="omr-exam-select" className="block text-xs font-medium text-slate-500 mb-1">
            Select Exam with OMR ({examsWithOmr.length} available on current view)
          </label>
          <select
            id="omr-exam-select"
            value={activeExam.id}
            onChange={(e) => onSelectExam(e.target.value)}
            className="w-full max-w-md rounded-lg border border-[#E5EAF0] bg-white px-3 py-2 text-sm font-medium text-[#263445] focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
          >
            {examsWithOmr.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {[exam.examTitle, exam.paper, exam.subject].filter(Boolean).join(' — ')}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {hasOrig && hasProc && (
            <div className="inline-flex items-center p-1 bg-[#F7F9FC] border border-[#E5EAF0] rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('both')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  viewMode === 'both'
                    ? 'bg-white text-[#263445] shadow-sm'
                    : 'text-slate-600 hover:text-[#263445]'
                }`}
              >
                Side-by-Side
              </button>
              <button
                type="button"
                onClick={() => setViewMode('original')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  viewMode === 'original'
                    ? 'bg-white text-[#263445] shadow-sm'
                    : 'text-slate-600 hover:text-[#263445]'
                }`}
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setViewMode('processed')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  viewMode === 'processed'
                    ? 'bg-white text-[#263445] shadow-sm'
                    : 'text-slate-600 hover:text-[#263445]'
                }`}
              >
                Processed
              </button>
            </div>
          )}

          <div className="inline-flex items-center gap-1 border border-[#E5EAF0] rounded-lg p-1 bg-white">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(50, z - 25))}
              aria-label="Zoom out"
              className="p-1.5 rounded text-slate-600 hover:bg-[#F7F9FC] hover:text-[#263445]"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums text-[#263445] min-w-[3.25rem] text-center">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(250, z + 25))}
              aria-label="Zoom in"
              className="p-1.5 rounded text-slate-600 hover:bg-[#F7F9FC] hover:text-[#263445]"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(100)}
              aria-label="Reset zoom to 100%"
              className="p-1.5 rounded text-slate-600 hover:bg-[#F7F9FC] hover:text-[#263445]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* OMR Image Panels */}
      <div
        className={`grid gap-5 ${
          showOrig && showProc ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {showOrig && activeExam.omrImageUrl && (
          <ImageFrame title="Original OMR Sheet" url={activeExam.omrImageUrl} zoom={zoom} />
        )}
        {showProc && activeExam.processedImageUrl && (
          <ImageFrame
            title="Processed OMR Sheet"
            url={activeExam.processedImageUrl}
            zoom={zoom}
          />
        )}
      </div>
    </div>
  );
}
