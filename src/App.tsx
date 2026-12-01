import { useState } from 'react';
import NameFinderApp from './name-finder/App';
import PrivateDashboardApp from './private-dashboard/App';
import './name-finder/index.css';
import './private-dashboard/index.css';

type Workspace = 'finder' | 'dashboard';

export default function App() {
  const [workspace, setWorkspace] = useState<Workspace>('dashboard');
  return (
    <div className="min-h-screen">
      <div className="sticky top-0 z-[100] border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 font-bold text-sky-800">R</div>
            <div>
              <div className="font-display text-base font-bold text-slate-800">Retina Unified Workspace</div>
              <div className="text-xs text-slate-500">Private Result Dashboard · Student Name Finder</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 p-1">
            <button onClick={() => setWorkspace('dashboard')} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${workspace === 'dashboard' ? 'bg-white text-sky-800 shadow' : 'text-slate-600 hover:text-slate-900'}`}>Result Dashboard</button>
            <button onClick={() => setWorkspace('finder')} className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${workspace === 'finder' ? 'bg-white text-sky-800 shadow' : 'text-slate-600 hover:text-slate-900'}`}>Student Name Finder</button>
          </div>
        </div>
      </div>
      <main>
        {workspace === 'dashboard' ? <PrivateDashboardApp /> : <NameFinderApp />}
      </main>
    </div>
  );
}
