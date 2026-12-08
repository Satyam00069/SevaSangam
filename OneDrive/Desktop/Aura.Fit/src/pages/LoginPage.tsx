import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Activity, AlertCircle, ArrowRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export function LoginPage() {
  const { user, isSupabaseReady, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (user) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await signIn(email, password);
        if (res.error) {
          setError(res.error);
        } else {
          navigate(redirectTo, { replace: true });
        }
      } else {
        const res = await signUp(username, email, password);
        if (res.error) {
          setError(res.error);
        } else if (res.requiresEmailConfirmation) {
          setNotice(
            'Account created. Check your email inbox to confirm your address before signing in.'
          );
        } else {
          navigate(redirectTo, { replace: true });
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-bg text-text">
      {/* Left Brand Column */}
      <div className="hidden lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:border-r lg:border-border lg:bg-surface-subtle lg:p-12">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-control bg-primary text-bg">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-xl font-bold tracking-tight">
              AURA<span className="text-primary">.FIT</span>
            </span>
          </div>

          <h1 className="mt-14 max-w-lg text-4xl font-bold leading-tight tracking-tight text-text">
            Move better. Get stronger.{' '}
            <span className="text-primary">Know your form.</span>
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-muted">
            On-device AI computer vision evaluates every repetition—measuring joint depth,
            alignment, stability, and tempo directly in your browser.
          </p>
        </div>

        <div className="space-y-4">
          <div className="aura-card p-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-text">Private by architecture</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Pose landmarks are processed locally on your machine via MediaPipe. Raw webcam
                  video is never recorded or uploaded.
                </p>
              </div>
            </div>
          </div>
          <p className="text-xs text-muted">
            Desktop-first experience tuned for Chrome, Edge, and Firefox webcams.
          </p>
        </div>
      </div>

      {/* Right Auth Column */}
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-control bg-primary text-bg">
              <Activity className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">
              AURA<span className="text-primary">.FIT</span>
            </span>
          </div>

          <div className="aura-panel p-7">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-text">
                  {mode === 'login' ? 'Sign in to AURA.FIT' : 'Create your account'}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {mode === 'login'
                    ? 'Access your saved sessions, rep scores, and form trends.'
                    : 'Track rep-by-rep form quality and progression over time.'}
                </p>
              </div>
              <Lock className="h-5 w-5 text-muted" aria-hidden="true" />
            </div>

            {!isSupabaseReady && (
              <div
                role="status"
                className="mt-5 rounded-control border border-warning/30 bg-warning/10 p-3.5 text-xs text-warning"
              >
                <p className="font-semibold">Supabase environment keys not configured</p>
                <p className="mt-1 text-muted">
                  Add <code className="text-text">VITE_SUPABASE_URL</code> and{' '}
                  <code className="text-text">VITE_SUPABASE_ANON_KEY</code> to{' '}
                  <code className="text-text">.env</code> to enable cloud authentication, or
                  continue in local browser mode.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard')}
                  className="mt-3 inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                >
                  Continue in Local Browser Mode
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-2 rounded-control bg-surface-subtle p-1 border border-border">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-[9px] py-2 text-xs font-semibold transition-colors ${
                  mode === 'login'
                    ? 'bg-surface-elevated text-text shadow-sm'
                    : 'text-muted hover:text-text'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                  setNotice(null);
                }}
                className={`rounded-[9px] py-2 text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-surface-elevated text-text shadow-sm'
                    : 'text-muted hover:text-text'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {mode === 'signup' && (
                <div>
                  <label htmlFor="username" className="block text-xs font-medium text-text mb-1.5">
                    Username
                  </label>
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. alex_athlete"
                    className="aura-input"
                  />
                </div>
              )}

              <div>
                <label htmlFor="email" className="block text-xs font-medium text-text mb-1.5">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="aura-input"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-xs font-medium text-text mb-1.5">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'signup' ? 'Minimum 8 characters' : 'Enter your password'}
                  className="aura-input"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-control border border-error/35 bg-error/10 p-3 text-xs text-error"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-control border border-success/35 bg-success/10 p-3 text-xs text-success"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !isSupabaseReady}
                className="aura-btn-primary w-full"
              >
                {submitting
                  ? mode === 'login'
                    ? 'Signing in…'
                    : 'Creating account…'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
