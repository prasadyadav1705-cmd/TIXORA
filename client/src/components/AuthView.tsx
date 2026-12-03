import { FormEvent, useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, UserPlus, Eye, EyeOff } from 'lucide-react';
import { UserRole } from '../types';

interface AuthViewProps {
  mode: 'login' | 'signup';
  loading: boolean;
  error: string;
  onModeChange: (mode: 'login' | 'signup') => void;
  onLogin: (email: string, password: string, remember: boolean) => void;
  onGoogleLogin: () => void;
  onSignup: (payload: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    role: Extract<UserRole, 'USER' | 'ORGANISER'>;
  }) => void;
}

export function AuthView({
  mode,
  loading,
  error,
  onModeChange,
  onLogin,
  onGoogleLogin,
  onSignup,
}: AuthViewProps) {
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showLoginPass, setShowLoginPass] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<'USER' | 'ORGANISER'>('USER');
  const [showSignupPass, setShowSignupPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  function submitLogin(e: FormEvent) {
    e.preventDefault();
    onLogin(loginEmail, loginPassword, rememberMe);
  }

  function submitSignup(e: FormEvent) {
    e.preventDefault();
    onSignup({ name, email, password, confirmPassword, role });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      style={{ maxWidth: 470, margin: '44px auto' }}
    >
      <div className="glass-card glass-card-glow">
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 26 }}>
            {mode === 'login' ? 'Welcome Back to TIXORA' : 'Create Your TIXORA Account'}
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            {mode === 'login'
              ? 'Sign in to discover events and manage your bookings.'
              : 'Every Seat. Every Moment. Register as a User or Organiser.'}
          </p>
        </div>

        <div className="grid-2" style={{ gap: 8, marginBottom: 20 }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'login' ? 'btn-gradient' : 'btn-glass'}`}
            onClick={() => onModeChange('login')}
          >
            <Lock size={14} /> Login
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'signup' ? 'btn-gradient' : 'btn-glass'}`}
            onClick={() => onModeChange('signup')}
          >
            <UserPlus size={14} /> Sign Up
          </button>
        </div>

        {mode === 'login' ? (
          <form className="form" onSubmit={submitLogin} noValidate>
            <div className="field">
              <label htmlFor="auth-login-email">Email</label>
              <input
                id="auth-login-email"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label htmlFor="auth-login-pass">Password</label>
              <div className="password-wrap">
                <input
                  id="auth-login-pass"
                  type={showLoginPass ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="password-eye-btn"
                  aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                  onClick={() => setShowLoginPass((v) => !v)}
                >
                  {showLoginPass ? <EyeOff size={18} color="currentColor" /> : <Eye size={18} color="currentColor" />}
                </button>
              </div>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                style={{ width: 16, height: 16 }}
              />
              Remember me on this device
            </label>
            <button type="submit" className="btn btn-gradient" disabled={loading}>
              {loading ? 'Signing in...' : 'Login to TIXORA'}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '4px 0' }}>
              <div style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
              <span className="muted" style={{ fontSize: 12 }}>or</span>
              <div style={{ flex: 1, height: 1, background: 'var(--border-subtle)' }} />
            </div>

            <button
              type="button"
              className="btn btn-glass"
              disabled={loading}
              onClick={onGoogleLogin}
              style={{ background: '#ffffff', color: '#111827', border: '1px solid rgba(255,255,255,0.2)' }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
              </svg>
              Sign in with Google
            </button>

            <div className="capacity-box" style={{ marginTop: 4 }}>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
                Quick Demo Logins (1-Click Fill):
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-glass btn-sm"
                  onClick={() => {
                    setLoginEmail('user@tixora.com');
                    setLoginPassword('User@123456');
                  }}
                >
                  User
                </button>
                <button
                  type="button"
                  className="btn btn-glass btn-sm"
                  onClick={() => {
                    setLoginEmail('organiser@tixora.com');
                    setLoginPassword('Organiser@123456');
                  }}
                >
                  Organiser
                </button>
                <button
                  type="button"
                  className="btn btn-glass btn-sm"
                  onClick={() => {
                    setLoginEmail('admin@tixora.com');
                    setLoginPassword('Admin@123456');
                  }}
                >
                  Admin
                </button>
              </div>
            </div>

            <p className="muted" style={{ fontSize: 12.5, textAlign: 'center', margin: 0 }}>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => onModeChange('signup')}
                style={{ background: 'none', border: 'none', color: '#a78bfa', cursor: 'pointer', fontWeight: 600, padding: 0 }}
              >
                Sign Up
              </button>
            </p>
          </form>
        ) : (
          <form className="form" onSubmit={submitSignup} noValidate>
            <div className="field">
              <label htmlFor="auth-signup-name">Full Name</label>
              <input
                id="auth-signup-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
              />
            </div>
            <div className="field">
              <label htmlFor="auth-signup-email">Email Address</label>
              <input
                id="auth-signup-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="field">
              <label htmlFor="auth-signup-role">Account Role</label>
              <select
                id="auth-signup-role"
                value={role}
                onChange={(e) => setRole(e.target.value as 'USER' | 'ORGANISER')}
              >
                <option value="USER">User (Browse &amp; Book Tickets)</option>
                <option value="ORGANISER">Organiser (Create &amp; Manage Events)</option>
              </select>
            </div>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="auth-signup-pass">Password</label>
                <div className="password-wrap">
                  <input
                    id="auth-signup-pass"
                    type={showSignupPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 chars"
                  />
                  <button
                    type="button"
                    className="password-eye-btn"
                    aria-label={showSignupPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowSignupPass((v) => !v)}
                  >
                    {showSignupPass ? <EyeOff size={17} color="currentColor" /> : <Eye size={17} color="currentColor" />}
                  </button>
                </div>
              </div>
              <div className="field">
                <label htmlFor="auth-signup-confirm">Confirm Password</label>
                <div className="password-wrap">
                  <input
                    id="auth-signup-confirm"
                    type={showConfirmPass ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat"
                  />
                  <button
                    type="button"
                    className="password-eye-btn"
                    aria-label={showConfirmPass ? 'Hide password' : 'Show password'}
                    onClick={() => setShowConfirmPass((v) => !v)}
                  >
                    {showConfirmPass ? <EyeOff size={17} color="currentColor" /> : <Eye size={17} color="currentColor" />}
                  </button>
                </div>
              </div>
            </div>
            <button type="submit" className="btn btn-gradient" disabled={loading}>
              {loading ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        {error && <p className="error-text">{error}</p>}
      </div>
    </motion.div>
  );
}
