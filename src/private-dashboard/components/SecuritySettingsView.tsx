import { useEffect, useState } from 'react';
import { LogOut, Shield, Trash2 } from 'lucide-react';
import { api, ApiClientError } from '../api';
import type { SessionInfo } from '../types';

interface SecuritySettingsViewProps {
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onLogout: () => void;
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

export function SecuritySettingsView({ onNotify, onLogout }: SecuritySettingsViewProps) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const res = await api.getSessions();
      setSessions(res.sessions);
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Unable to load active sessions.',
      );
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const handleRevoke = async (id: string) => {
    try {
      await api.revokeSession(id);
      onNotify(
        'success',
        id === 'others' ? 'All other active sessions were signed out.' : 'Session revoked.',
      );
      void loadSessions();
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Unable to revoke session.',
      );
    }
  };

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="space-y-6 max-w-3xl">
      <section className="bg-white border border-[#E5EAF0] rounded-xl p-6 flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center shrink-0">
          <Shield className="w-4 h-4" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-[#263445]">Master Password Authentication</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            This dashboard uses your Retina master password directly for sign-in, with persistent
            server-side sessions that remain signed in until you sign out or revoke them below. To
            update your master password, visit API Settings.
          </p>
        </div>
      </section>

      <section className="bg-white border border-[#E5EAF0] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E5EAF0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#263445]">Active Persistent Sessions</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sessions stay active across visits and never expire automatically unless revoked.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {otherSessionsCount > 0 && (
              <button
                type="button"
                onClick={() => handleRevoke('others')}
                className="px-3 py-1.5 rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F7F9FC] text-xs font-medium text-[#263445]"
              >
                Sign Out Other Sessions ({otherSessionsCount})
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-medium text-rose-700"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out Current Session
            </button>
          </div>
        </div>

        {loadingSessions ? (
          <div className="p-6 space-y-3">
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
            <div className="h-10 bg-slate-100 rounded animate-pulse" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">No active sessions found.</div>
        ) : (
          <div className="divide-y divide-[#E5EAF0]">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#263445] truncate">
                    {s.isCurrent ? 'Current Browser Session' : 'Authenticated Session'}
                    {s.ip_address ? ` · ${s.ip_address}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {s.user_agent || 'Unknown client'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1 tabular-nums">
                    Created: {formatDateTime(s.created_at)} · Last active:{' '}
                    {formatDateTime(s.last_active_at)}
                  </p>
                </div>

                {!s.isCurrent && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(s.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E5EAF0] hover:border-rose-200 hover:text-rose-700 text-xs font-medium text-slate-600 self-start sm:self-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
