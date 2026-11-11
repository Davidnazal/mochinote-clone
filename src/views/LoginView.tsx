import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/Button';

type AuthMode = 'signin' | 'signup';

export function LoginView() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading, signIn, signUp } = useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Redirect if already authenticated
  useEffect(() => {
    if (!loading && user) {
      const fromPath = location.state?.from?.pathname
        ? `${location.state.from.pathname}${location.state.from.search || ''}${location.state.from.hash || ''}`
        : typeof location.state?.from === 'string'
          ? location.state.from
          : '/';
      navigate(fromPath, { replace: true });
    }
  }, [user, loading, navigate, location.state]);

  const handleModeChange = (newMode: AuthMode) => {
    if (newMode !== mode) {
      setMode(newMode);
      setErrorMessage(null);
      setSuccessMessage(null);
      setPassword('');
      setConfirmPassword('');
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage('Silakan masukkan alamat email Anda.');
      return;
    }

    if (!password) {
      setErrorMessage('Silakan masukkan kata sandi Anda.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setErrorMessage('Kata sandi minimal harus 6 karakter.');
        return;
      }

      if (password !== confirmPassword) {
        setErrorMessage('Kata sandi konfirmasi tidak cocok.');
        return;
      }

      setIsSubmitting(true);
      try {
        const { error } = await signUp(trimmedEmail, password);
        if (error) {
          setErrorMessage(error.message);
        } else {
          setSuccessMessage('Pendaftaran berhasil! Silakan masuk dengan akun Anda.');
          setMode('signin');
          setPassword('');
          setConfirmPassword('');
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Terjadi kesalahan saat mendaftar.'
        );
      } finally {
        setIsSubmitting(false);
      }
    } else {
      setIsSubmitting(true);
      try {
        const { error } = await signIn(trimmedEmail, password);
        if (error) {
          setErrorMessage(error.message);
        } else {
          const fromPath = location.state?.from?.pathname
            ? `${location.state.from.pathname}${location.state.from.search || ''}${location.state.from.hash || ''}`
            : typeof location.state?.from === 'string'
              ? location.state.from
              : '/';
          navigate(fromPath, { replace: true });
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Terjadi kesalahan saat masuk.'
        );
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  if (loading) {
    return (
      <div
        className="min-h-[calc(100vh-140px)] flex items-center justify-center p-4"
        role="status"
        aria-live="polite"
      >
        <div className="glass-card border border-white/60 dark:border-white/10 rounded-2xl p-6 sm:p-8 max-w-sm w-full mx-auto flex flex-col items-center text-center space-y-4 shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
            <Loader2 className="w-6 h-6 animate-spin" />
          </div>
          <p className="text-sm font-semibold text-on-surface">Memeriksa sesi...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="glass-card border border-white/60 dark:border-white/10 rounded-2xl p-6 md:p-8 max-w-md w-full mx-auto my-auto shadow-xl backdrop-blur-xl transition-all">
        {/* Mochi Branding Header */}
        <div className="flex flex-col items-center text-center">
          <div className="w-14 h-14 rounded-2xl glass-subtle border border-white/60 dark:border-white/10 flex items-center justify-center shadow-sm mb-4">
            <span
              className="material-symbols-outlined text-primary text-4xl select-none"
              aria-hidden="true"
            >
              graphic_eq
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold font-headline-sm text-on-surface tracking-tight">
            Mochi Web Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant font-body-md mt-1">
            Asisten Catatan Rapat &amp; Standup Otomatis
          </p>
        </div>

        {/* Tab Switcher: Masuk vs Daftar Akun */}
        <div
          className="grid grid-cols-2 p-1 rounded-xl glass-subtle border border-surface-container-highest/60 my-6"
          role="tablist"
          aria-label="Mode Otentikasi"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            onClick={() => handleModeChange('signin')}
            className={`py-2 text-sm font-semibold rounded-lg transition-all ${
              mode === 'signin'
                ? 'glass-panel text-on-surface shadow-sm font-body-semibold'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            onClick={() => handleModeChange('signup')}
            className={`py-2 text-sm font-semibold rounded-lg transition-all ${
              mode === 'signup'
                ? 'glass-panel text-on-surface shadow-sm font-body-semibold'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Daftar Akun
          </button>
        </div>

        {/* Feedback Alert Banners */}
        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="mb-5 p-3.5 rounded-xl bg-error-container/40 border border-error/30 text-error flex items-start gap-2.5 text-xs sm:text-sm animate-in fade-in duration-200"
          >
            <AlertCircle
              className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 mt-0.5 text-error"
              aria-hidden="true"
            />
            <span className="flex-1 leading-relaxed">{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            aria-live="polite"
            className="mb-5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-start gap-2.5 text-xs sm:text-sm animate-in fade-in duration-200"
          >
            <CheckCircle2
              className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0 mt-0.5 text-emerald-500"
              aria-hidden="true"
            />
            <span className="flex-1 leading-relaxed">{successMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Email Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="block text-xs font-semibold text-on-surface tracking-wide"
            >
              Email
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="auth-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                required
                autoComplete="email"
                disabled={isSubmitting}
                className="w-full glass-panel pl-10 pr-4 py-2.5 rounded-xl text-on-surface font-body-md text-sm placeholder:text-outline/70 border border-surface-container-highest/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all disabled:opacity-50"
              />
            </div>
          </div>

          {/* Password Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-xs font-semibold text-on-surface tracking-wide"
            >
              Kata Sandi
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                disabled={isSubmitting}
                className="w-full glass-panel pl-10 pr-10 py-2.5 rounded-xl text-on-surface font-body-md text-sm placeholder:text-outline/70 border border-surface-container-highest/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-outline hover:text-on-surface transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Confirm Password Input (Sign Up Mode Only) */}
          {mode === 'signup' && (
            <div className="space-y-1.5 animate-in fade-in duration-200">
              <label
                htmlFor="auth-confirm-password"
                className="block text-xs font-semibold text-on-surface tracking-wide"
              >
                Konfirmasi Kata Sandi
              </label>
              <div className="relative">
                <Lock
                  className="w-4 h-4 text-outline absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="auth-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  className="w-full glass-panel pl-10 pr-10 py-2.5 rounded-xl text-on-surface font-body-md text-sm placeholder:text-outline/70 border border-surface-container-highest/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary transition-all disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={
                    showConfirmPassword
                      ? 'Sembunyikan konfirmasi kata sandi'
                      : 'Tampilkan konfirmasi kata sandi'
                  }
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-outline hover:text-on-surface transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Submit Button */}
          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSubmitting}
              className="w-full font-semibold shadow-md"
            >
              {mode === 'signin' ? 'Masuk ke Dashboard' : 'Daftar Sekarang'}
            </Button>
          </div>
        </form>

        {/* Footer info/prompt inside card */}
        <div className="mt-6 pt-4 border-t border-surface-container-highest/40 text-center">
          <p className="text-xs text-on-surface-variant">
            {mode === 'signin' ? 'Belum punya akun? ' : 'Sudah punya akun? '}
            <button
              type="button"
              onClick={() => handleModeChange(mode === 'signin' ? 'signup' : 'signin')}
              className="text-primary hover:underline font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
            >
              {mode === 'signin' ? 'Daftar di sini' : 'Masuk di sini'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

export default LoginView;
