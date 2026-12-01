import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound } from 'lucide-react';
import { api, ApiClientError } from '../api';

interface LoginViewProps {
  masterPasswordConfigured: boolean;
  onAuthenticated: (expiresAt: string) => void;
}

export function LoginView({ masterPasswordConfigured, onAuthenticated }: LoginViewProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password.trim()) {
      setError('Please enter your Retina master password.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.login(password);
      onAuthenticated(res.sessionExpiresAt);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#E5EAF0] rounded-xl p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold text-[#263445] tracking-tight">
              Retina Result Dashboard
            </h1>
            <p className="text-sm text-slate-500">
              Sign in with your Retina master password.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="master-password-login"
              className="block text-sm font-medium text-[#263445] mb-1.5"
            >
              Retina Master Password
            </label>
            <div className="relative">
              <input
                id="master-password-login"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                autoFocus
                required
                placeholder="Enter Retina master password"
                className="w-full rounded-lg border border-[#E5EAF0] bg-white px-3.5 py-2.5 pr-10 text-sm font-mono text-[#263445] placeholder:font-sans placeholder:text-slate-400 focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/40"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#263445] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#167DB5]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 rounded-lg bg-[#167DB5] hover:bg-[#126897] disabled:opacity-60 text-white font-medium text-sm px-4 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#167DB5]"
          >
            {submitting ? 'Verifying Master Password...' : 'Sign In'}
          </button>
        </form>

        <p className="mt-6 pt-5 border-t border-[#E5EAF0] text-xs text-slate-500 leading-relaxed">
          {masterPasswordConfigured
            ? 'Your session stays signed in until you sign out, and Roll Number searches automatically use your configured master password on the server.'
            : 'Enter your valid Retina master password to verify access and start your persistent dashboard session.'}
        </p>
      </div>
    </div>
  );
}
