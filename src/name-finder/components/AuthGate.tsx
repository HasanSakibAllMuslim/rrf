import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { loginWithMasterPassword } from '../services/api';

interface AuthGateProps {
  onAuthenticated: () => void;
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!password.trim()) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithMasterPassword(password.trim());
      setPassword('');
      onAuthenticated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Sign in failed. Try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F9FC] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md bg-white border border-[#E5EAF0] rounded-2xl shadow-sm p-6 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <div
            className="w-11 h-11 rounded-xl bg-[#167DB5]/10 text-[#167DB5] flex items-center justify-center mb-4"
            aria-hidden="true"
          >
            <Lock className="w-5 h-5" />
          </div>
          <p className="text-xs font-semibold tracking-wider text-[#167DB5] mb-1">
            RETINA STUDENT NAME FINDER
          </p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#263445] text-balance">
            Sign In
          </h1>
          <p className="mt-2 text-sm text-[#5A6B7C] leading-relaxed">
            Enter your master password to look up student names and results.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="master-password"
              className="block text-sm font-medium text-[#263445] mb-1.5"
            >
              Master Password
            </label>
            <div className="relative">
              <input
                id="master-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                autoComplete="current-password"
                placeholder="Enter password"
                className="w-full h-12 pl-4 pr-12 rounded-xl border border-[#E5EAF0] bg-[#F7F9FC] text-[#263445] placeholder-[#7B8C9E] focus:bg-white focus:border-[#167DB5] focus:outline-none focus:ring-2 focus:ring-[#87CEEB]/50 transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-[#5A6B7C] hover:text-[#263445] hover:bg-[#E5EAF0]/60 transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-[#DC2626]/20 bg-[#DC2626]/5 px-4 py-3 text-sm text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] px-6 py-2.5 rounded-xl bg-[#167DB5] hover:bg-[#126999] text-white font-semibold text-sm sm:text-base transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
