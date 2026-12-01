import { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  History,
  Home,
  Image as ImageIcon,
  LogOut,
  Menu,
  Search,
  Shield,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import { api, ApiClientError, clearMemorySessionToken } from './api';
import { ApiSettingsView } from './components/ApiSettingsView';
import { DashboardHome } from './components/DashboardHome';
import { ExamResultsView } from './components/ExamResultsView';
import { LoginView } from './components/LoginView';
import { OmrViewerView } from './components/OmrViewerView';
import { RollSearchView } from './components/RollSearchView';
import { SearchHistoryView } from './components/SearchHistoryView';
import { SecuritySettingsView } from './components/SecuritySettingsView';
import { StudentProfileView } from './components/StudentProfileView';
import { ToastContainer, type ToastMessage } from './components/Toast';
import type { AuthStatus, DashboardSummary, PageId, RetinaSearchResult } from './types';

interface NavItem {
  id: PageId;
  label: string;
  icon: typeof Home;
  section: 'lookup' | 'student' | 'admin';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Dashboard Home', icon: Home, section: 'lookup' },
  { id: 'search', label: 'Roll Search', icon: Search, section: 'lookup' },
  { id: 'history', label: 'Search History', icon: History, section: 'lookup' },
  { id: 'profile', label: 'Student Profile', icon: User, section: 'student' },
  { id: 'results', label: 'Exam Results', icon: FileSpreadsheet, section: 'student' },
  { id: 'omr', label: 'OMR Viewer', icon: ImageIcon, section: 'student' },
  { id: 'api-settings', label: 'API Settings', icon: SlidersHorizontal, section: 'admin' },
  { id: 'security', label: 'Sessions & Access', icon: Shield, section: 'admin' },
];

const PAGE_TITLES: Record<PageId, string> = {
  home: 'Dashboard Home',
  search: 'Roll Search',
  profile: 'Student Profile',
  results: 'Exam Results',
  omr: 'OMR Viewer',
  history: 'Search History',
  'api-settings': 'API Settings',
  security: 'Sessions & Access',
};

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authLoadError, setAuthLoadError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<PageId>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  const [currentResult, setCurrentResult] = useState<RetinaSearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<{ message: string; code?: string } | null>(null);
  const [selectedOmrExamId, setSelectedOmrExamId] = useState<string | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadAuthStatus = useCallback(async () => {
    setAuthLoading(true);
    setAuthLoadError(null);
    try {
      const status = await api.getAuthStatus();
      setAuthStatus(status);
    } catch (err) {
      setAuthLoadError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to connect to the dashboard backend.',
      );
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const loadSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const data = await api.getDashboardSummary();
      setSummary(data);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        clearMemorySessionToken();
        setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
        notify('error', 'Session could not be verified. Please sign in again.');
      }
    } finally {
      setLoadingSummary(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  useEffect(() => {
    if (authStatus?.authenticated) {
      void loadSummary();
    }
  }, [authStatus?.authenticated, loadSummary]);

  const handleAuthenticated = (expiresAt: string) => {
    setAuthStatus({
      authenticated: true,
      masterPasswordConfigured: true,
      sessionExpiresAt: expiresAt,
    });
    setActivePage('home');
    notify('success', 'Signed in to Retina Result Dashboard.');
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Clear local UI state regardless
    }
    clearMemorySessionToken();
    setCurrentResult(null);
    setSummary(null);
    setSearchError(null);
    setSelectedOmrExamId(null);
    setAuthStatus((prev) =>
      prev ? { ...prev, authenticated: false, sessionExpiresAt: null } : prev,
    );
    notify('info', 'Signed out successfully.');
  };

  const executeRollSearch = async (rawRoll: string, page = 1, navigateTo?: PageId) => {
    const cleaned = rawRoll.trim();
    if (!cleaned) {
      setSearchError({ message: 'Please enter a Student Roll Number.', code: 'INVALID_ROLL' });
      return;
    }

    setSearching(true);
    setSearchError(null);
    if (navigateTo) {
      setActivePage(navigateTo);
    }

    try {
      const data = await api.searchRoll(cleaned, page, page === 1);
      setCurrentResult(data);
      setSelectedOmrExamId(null);
      if (page === 1) {
        void loadSummary();
      }
      if (!navigateTo && activePage === 'home') {
        setActivePage('search');
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 401 && !err.code) {
          clearMemorySessionToken();
          setAuthStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
          notify('error', 'Your session expired. Please sign in again.');
          return;
        }
        setSearchError({ message: err.message, code: err.code });
        notify('error', err.message);
        if (activePage === 'home') {
          setActivePage('search');
        }
      } else {
        const msg = 'Unexpected network error while searching.';
        setSearchError({ message: msg });
        notify('error', msg);
      }
    } finally {
      setSearching(false);
    }
  };

  const handlePageChange = (newPage: number) => {
    if (!currentResult) return;
    void executeRollSearch(currentResult.roll, newPage, 'results');
  };

  const handleOpenOmr = (examId: string) => {
    setSelectedOmrExamId(examId);
    setActivePage('omr');
  };

  const navigateTo = (page: PageId) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center px-4">
        <div className="w-64 space-y-3 text-center">
          <div className="h-5 bg-slate-200 rounded animate-pulse" />
          <p className="text-xs text-slate-500">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (authLoadError || !authStatus) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center px-4">
        <div className="w-full max-w-md bg-white border border-[#E5EAF0] rounded-xl p-6 text-center space-y-4">
          <h1 className="text-base font-semibold text-[#263445]">Unable to Load Dashboard</h1>
          <p className="text-sm text-slate-600">
            {authLoadError || 'Could not verify server status.'}
          </p>
          <button
            type="button"
            onClick={() => void loadAuthStatus()}
            className="inline-flex items-center justify-center rounded-lg bg-[#167DB5] hover:bg-[#126897] text-white text-sm font-medium px-5 py-2.5 transition-colors"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!authStatus.authenticated) {
    return (
      <>
        <LoginView
          masterPasswordConfigured={authStatus.masterPasswordConfigured}
          onAuthenticated={handleAuthenticated}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const renderNavSection = (title: string, section: NavItem['section']) => (
    <div className="space-y-1">
      <p className="px-3 text-xs font-medium text-slate-400">{title}</p>
      {NAV_ITEMS.filter((item) => item.section === section).map((item) => {
        const Icon = item.icon;
        const active = activePage === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => navigateTo(item.id)}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              active
                ? 'bg-[#167DB5]/10 text-[#167DB5]'
                : 'text-slate-600 hover:bg-[#F7F9FC] hover:text-[#263445]'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#263445] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#E5EAF0]">
        <div className="h-16 px-6 border-b border-[#E5EAF0] flex items-center">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="text-base font-bold tracking-tight text-[#263445] whitespace-nowrap shrink-0 text-left"
          >
            Retina Result Console
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-6 overflow-y-auto" aria-label="Dashboard navigation">
          {renderNavSection('Lookup', 'lookup')}
          {renderNavSection('Student Data', 'student')}
          {renderNavSection('Administration', 'admin')}
        </nav>

        <div className="p-3 border-t border-[#E5EAF0]">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-white border-r border-[#E5EAF0] flex flex-col">
            <div className="h-16 px-5 border-b border-[#E5EAF0] flex items-center justify-between">
              <span className="text-base font-bold tracking-tight text-[#263445] whitespace-nowrap">
                Retina Result Console
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-[#F7F9FC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-5 space-y-6 overflow-y-auto">
              {renderNavSection('Lookup', 'lookup')}
              {renderNavSection('Student Data', 'student')}
              {renderNavSection('Administration', 'admin')}
            </nav>
            <div className="p-3 border-t border-[#E5EAF0]">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-[#E5EAF0] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-[#F7F9FC]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-[#263445] truncate">
              {PAGE_TITLES[activePage]}
            </h1>
            {currentResult &&
              (activePage === 'profile' ||
                activePage === 'results' ||
                activePage === 'omr') && (
                <span className="hidden sm:inline text-xs text-slate-500 tabular-nums truncate">
                  · Roll {currentResult.roll}
                </span>
              )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activePage !== 'search' && (
              <button
                type="button"
                onClick={() => navigateTo('search')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#167DB5] hover:bg-[#126897] text-white text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                Roll Search
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">
          {activePage === 'home' && (
            <DashboardHome
              summary={summary}
              loadingSummary={loadingSummary}
              searching={searching}
              sessionExpiresAt={authStatus.sessionExpiresAt}
              onSearchRoll={(roll) => executeRollSearch(roll, 1, 'search')}
              onNavigate={navigateTo}
              onRefreshSummary={() => void loadSummary()}
            />
          )}

          {activePage === 'search' && (
            <RollSearchView
              currentResult={currentResult}
              searching={searching}
              error={searchError}
              onSearch={(roll) => executeRollSearch(roll, 1)}
              onNavigate={navigateTo}
            />
          )}

          {activePage === 'profile' && (
            <StudentProfileView
              result={currentResult}
              searching={searching}
              onNavigate={navigateTo}
            />
          )}

          {activePage === 'results' && (
            <ExamResultsView
              result={currentResult}
              searching={searching}
              onPageChange={handlePageChange}
              onOpenOmr={handleOpenOmr}
              onNavigate={navigateTo}
            />
          )}

          {activePage === 'omr' && (
            <OmrViewerView
              result={currentResult}
              selectedExamId={selectedOmrExamId}
              onSelectExam={setSelectedOmrExamId}
              onNavigate={navigateTo}
            />
          )}

          {activePage === 'history' && (
            <SearchHistoryView
              onSearchRoll={(roll) => executeRollSearch(roll, 1, 'search')}
              onNotify={notify}
              onHistoryMutated={() => void loadSummary()}
            />
          )}

          {activePage === 'api-settings' && (
            <ApiSettingsView
              onNotify={notify}
              onSettingsUpdated={() => void loadSummary()}
            />
          )}

          {activePage === 'security' && (
            <SecuritySettingsView
              onNotify={notify}
              onLogout={() => void handleLogout()}
            />
          )}
        </main>
      </div>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
