import { LogOut, Search } from 'lucide-react';

interface HeaderProps {
  onNavigateHome: () => void;
  onLogout: () => void;
  loggingOut: boolean;
}

export function Header({
  onNavigateHome,
  onLogout,
  loggingOut,
}: HeaderProps) {
  return (
    <header className="w-full bg-white border-b border-[#E5EAF0]">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
        >
          <span
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#167DB5]/10 text-[#167DB5] shrink-0"
            aria-hidden="true"
          >
            <Search className="w-4 h-4" />
          </span>
          <span className="text-xs sm:text-base font-bold tracking-tight text-[#263445] whitespace-nowrap truncate">
            RETINA STUDENT NAME FINDER
          </span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          disabled={loggingOut}
          aria-label="Sign out"
          className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-lg text-xs sm:text-sm font-medium text-[#263445] bg-[#F0F4F8] hover:bg-[#E5EAF0] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-[#5A6B7C]" aria-hidden="true" />
          <span>{loggingOut ? 'Signing out...' : 'Sign out'}</span>
        </button>
      </div>
    </header>
  );
}
