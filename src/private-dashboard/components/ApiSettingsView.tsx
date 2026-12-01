import { useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { api, ApiClientError } from '../api';
import type { ConnectionTestResult, RetinaSettings } from '../types';

interface ApiSettingsViewProps {
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onSettingsUpdated: () => void;
}

export function ApiSettingsView({ onNotify, onSettingsUpdated }: ApiSettingsViewProps) {
  const [settings, setSettings] = useState<RetinaSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [apiBaseUrl, setApiBaseUrl] = useState('');
  const [masterPassword, setMasterPassword] = useState('');
  const [showMaster, setShowMaster] = useState(false);
  const [saving, setSaving] = useState(false);

  const [sampleRoll, setSampleRoll] = useState('280528');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await api.getSettings();
      setSettings(data);
      setApiBaseUrl(data.apiBaseUrl);
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Failed to load API settings.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateRetinaSettings({
        apiBaseUrl: apiBaseUrl.trim(),
        ...(masterPassword.trim() ? { masterPassword: masterPassword.trim() } : {}),
      });
      setMasterPassword('');
      setShowMaster(false);
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              apiBaseUrl: res.apiBaseUrl,
              masterPasswordConfigured: res.masterPasswordConfigured,
              masterPasswordSource: res.masterPasswordSource,
            }
          : prev,
      );
      onSettingsUpdated();
      onNotify('success', 'Retina API settings saved securely on the server.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Unable to save Retina API settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRevertToEnv = async () => {
    setSaving(true);
    try {
      const res = await api.updateRetinaSettings({ clearOverride: true });
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              apiBaseUrl: res.apiBaseUrl,
              masterPasswordConfigured: res.masterPasswordConfigured,
              masterPasswordSource: res.masterPasswordSource,
            }
          : prev,
      );
      onSettingsUpdated();
      onNotify('info', 'Reverted master password to server environment variable.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Unable to revert override.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testRetinaConnection(sampleRoll);
      setTestResult(res);
    } catch (err) {
      onNotify(
        'error',
        err instanceof ApiClientError ? err.message : 'Connection test failed.',
      );
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#E5EAF0] rounded-xl p-6 space-y-4">
        <div className="h-6 w-48 bg-slate-100 rounded animate-pulse" />
        <div className="h-24 bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  const sourceLabel =
    settings?.masterPasswordSource === 'database'
      ? 'Configured (Encrypted Server Store)'
      : settings?.masterPasswordSource === 'env'
        ? 'Configured (Environment Variable)'
        : 'Not Configured';

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Configuration Form */}
      <section className="bg-white border border-[#E5EAF0] rounded-xl p-6">
        <div className="flex items-start gap-3 pb-5 border-b border-[#E5EAF0]">
          <div className="w-9 h-9 rounded-lg bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-[#263445]">Retina API Settings</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Configure the upstream Retina API endpoint and your master password. Saved secrets
              remain encrypted on the server and are never exposed in browser code.
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="retina-api-url"
              className="block text-sm font-medium text-[#263445] mb-1.5"
            >
              API Base URL
            </label>
            <input
              id="retina-api-url"
              type="url"
              value={apiBaseUrl}
              onChange={(e) => setApiBaseUrl(e.target.value)}
              required
              placeholder="https://api.result.retinabd.org"
              className="w-full rounded-lg border border-[#E5EAF0] bg-white px-3.5 py-2.5 text-sm font-mono text-[#263445] focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="retina-master-password"
                className="block text-sm font-medium text-[#263445]"
              >
                Retina Master Password
              </label>
              <span
                className={`text-xs font-medium ${
                  settings?.masterPasswordConfigured ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {sourceLabel}
              </span>
            </div>

            <div className="relative">
              <input
                id="retina-master-password"
                type={showMaster ? 'text' : 'password'}
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                autoComplete="off"
                placeholder={
                  settings?.masterPasswordConfigured
                    ? 'Saved securely (enter a new value to replace)'
                    : 'Enter Retina master password'
                }
                className="w-full rounded-lg border border-[#E5EAF0] bg-white px-3.5 py-2.5 pr-10 text-sm font-mono text-[#263445] placeholder:font-sans placeholder:text-slate-400 focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
              />
              <button
                type="button"
                onClick={() => setShowMaster((v) => !v)}
                aria-label={showMaster ? 'Hide master password' : 'Show master password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#263445]"
              >
                {showMaster ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-1.5">
              The existing master password is never displayed after saving. Leave this field blank
              to keep the currently configured value.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#167DB5] hover:bg-[#126897] disabled:opacity-60 text-white text-sm font-medium px-5 py-2.5 transition-colors"
            >
              {saving ? 'Saving...' : 'Save API Settings'}
            </button>

            {settings?.masterPasswordSource === 'database' &&
              settings.envMasterPasswordAvailable && (
                <button
                  type="button"
                  onClick={handleRevertToEnv}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F7F9FC] text-sm font-medium text-[#263445] px-4 py-2.5 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  Use Environment Variable
                </button>
              )}
          </div>
        </form>
      </section>

      {/* Connection Diagnostic */}
      <section className="bg-white border border-[#E5EAF0] rounded-xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#263445]">Test API Connection</h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Verify connectivity and master password authorization against the live Retina API.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1 max-w-xs">
            <label
              htmlFor="test-sample-roll"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Verification Roll Number
            </label>
            <input
              id="test-sample-roll"
              type="text"
              inputMode="numeric"
              value={sampleRoll}
              onChange={(e) => setSampleRoll(e.target.value)}
              className="w-full rounded-lg border border-[#E5EAF0] bg-white px-3 py-2 text-sm font-mono tabular-nums text-[#263445] focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
            />
          </div>
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="rounded-lg border border-[#E5EAF0] bg-white hover:bg-[#F7F9FC] text-sm font-medium text-[#263445] px-4 py-2 whitespace-nowrap transition-colors"
          >
            {testing ? 'Testing Connection...' : 'Test API Connection'}
          </button>
        </div>

        {testResult && (
          <div
            role="status"
            className={`rounded-lg border p-4 flex items-start gap-3 ${
              testResult.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            )}
            <div className="text-sm space-y-1">
              <p className="font-semibold">
                {testResult.ok ? 'Connection Verified' : 'Connection Check Failed'}
              </p>
              <p>{testResult.message}</p>
              <p className="text-xs opacity-80 tabular-nums">
                Host: {testResult.baseUrl} · Teacher Access:{' '}
                {testResult.teacherAccess ? 'Granted' : 'No'} · Response Time:{' '}
                {testResult.latencyMs} ms
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
