import { ArrowRight, FileSpreadsheet, Search, User } from 'lucide-react';
import type { PageId, RetinaSearchResult } from '../types';

interface StudentProfileViewProps {
  result: RetinaSearchResult | null;
  searching: boolean;
  onNavigate: (page: PageId) => void;
}

export function StudentProfileView({
  result,
  searching,
  onNavigate,
}: StudentProfileViewProps) {
  if (searching) {
    return (
      <div className="bg-white border border-[#E5EAF0] rounded-xl p-6 space-y-4">
        <div className="h-7 w-64 bg-slate-100 rounded animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {Array.from({ length: 9 }).map((_, idx) => (
            <div key={idx} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!result || !result.profile) {
    return (
      <div className="bg-white border border-[#E5EAF0] rounded-xl p-12 text-center">
        <div className="w-11 h-11 rounded-lg bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center mx-auto">
          <User className="w-5 h-5" />
        </div>
        <h2 className="text-base font-semibold text-[#263445] mt-4">
          {result ? 'Missing Student Profile' : 'No Student Selected'}
        </h2>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          {result
            ? `Retina API did not return profile metadata for Roll ${result.roll}.`
            : 'Search a student Roll Number first to inspect their complete Retina profile.'}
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

  const p = result.profile;

  const coreFields: Array<{ label: string; value: string | number | null; mono?: boolean }> = [
    { label: 'Student Name', value: p.name },
    { label: 'Roll Number', value: p.roll, mono: true },
    { label: 'Program Code', value: p.programCode, mono: true },
    { label: 'Batch', value: p.batch },
    { label: 'SID', value: p.sid, mono: true },
    { label: 'Username', value: p.username, mono: true },
    { label: 'College', value: p.college },
    { label: 'Branch', value: p.branch },
    { label: 'Session', value: p.session, mono: true },
    { label: 'Admission Course', value: p.courseName },
    { label: 'Admission Status', value: p.admissionStatus },
    { label: 'SSC Result', value: p.ssc, mono: true },
    { label: 'HSC Result', value: p.hsc, mono: true },
    { label: 'Attempt', value: p.attempt, mono: true },
    { label: 'Primary Mobile (On File)', value: p.studentMobile, mono: true },
    { label: 'Secondary Mobile (On File)', value: p.studentMobile2, mono: true },
    { label: 'Student Record ID', value: p.studentId, mono: true },
    { label: 'Admission Record ID', value: p.admissionId, mono: true },
    { label: 'Course ID', value: p.courseId, mono: true },
    { label: 'Branch ID', value: p.branchId, mono: true },
    ...(Array.isArray(p.extraFields)
      ? p.extraFields.map((f) => ({ label: f.label, value: f.value }))
      : []),
  ].filter(
    (item) => item.value !== null && item.value !== undefined && String(item.value).trim() !== '',
  );

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#E5EAF0] rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-[#E5EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Student Profile</p>
            <h2 className="text-xl font-semibold text-[#263445] mt-0.5">
              {p.name || `Roll ${p.roll}`}
            </h2>
            <p className="text-sm text-slate-500 mt-1 tabular-nums">
              {[
                `Roll ${p.roll}`,
                p.batch && `Batch ${p.batch}`,
                p.session && `Session ${p.session}`,
                p.admissionStatus && p.admissionStatus,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('results')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#167DB5] hover:bg-[#126897] text-white text-sm font-medium whitespace-nowrap shrink-0 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Exam Results
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-[#E5EAF0]">
          {coreFields.map((field) => (
            <div key={field.label} className="bg-white px-6 py-4">
              <dt className="text-xs font-medium text-slate-500">{field.label}</dt>
              <dd
                className={`mt-1 text-sm font-medium text-[#263445] break-words ${
                  field.mono ? 'font-mono tabular-nums' : ''
                }`}
              >
                {String(field.value)}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
