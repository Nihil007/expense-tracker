import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, WalletCards } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, clearAuthSession, getAccessToken, setAccessToken } from '../api/client';
import { login } from '../api/auth';
import { getProfile } from '../api/profile';
import type { UserProfile } from '../types/api';

type LocationState = { notice?: string };

export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const loadingRef = useRef(false);
  const notice = (location.state as LocationState | null)?.notice;

  useEffect(() => {
    if (getAccessToken()) navigate('/dashboard', { replace: true });
  }, [navigate]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loadingRef.current) return;
    setError('');
    loadingRef.current = true;
    setLoading(true);
    try {
      const response = await login(identifier.trim(), password, rememberMe);
      setAccessToken(response.access_token, rememberMe);
      const profile = await getProfile();
      window.dispatchEvent(new CustomEvent<UserProfile>('expense-tracker:profile-updated', { detail: profile }));
      navigate('/dashboard', { replace: true });
    } catch (requestError) {
      clearAuthSession();
      setError(requestError instanceof ApiError ? requestError.message : 'Could not sign in. Please try again.');
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  if (getAccessToken()) return <Navigate to="/dashboard" replace />;

  return <main className="auth-page">
    <section className="auth-panel" aria-labelledby="signin-title">
      <div className="auth-brand"><span><WalletCards size={20} aria-hidden="true" /></span><strong>Expense Tracker</strong></div>
      <p className="section-kicker">Welcome back</p>
      <h1 id="signin-title">Sign in</h1>
      <p className="auth-subtitle">Access your accounts and activity.</p>
      {notice && <p className="auth-notice" role="status">{notice}</p>}
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <label className="form-field" htmlFor="signin-identifier"><span>Username or Email</span><input id="signin-identifier" type="text" autoComplete="username" value={identifier} onChange={(event) => setIdentifier(event.target.value)} required disabled={loading} /></label>
        <label className="form-field" htmlFor="signin-password"><span>Password</span><span className="auth-password-input"><input id="signin-password" type={passwordVisible ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required disabled={loading} /><button className="auth-password-toggle" type="button" aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)} disabled={loading}>{passwordVisible ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>
        <label className="remember-me-field"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} disabled={loading}/><span>Remember me</span></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button-primary auth-submit" type="submit" disabled={loading || !identifier.trim() || !password}>{loading && <span className="button-spinner" aria-hidden="true"/>}{loading ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="auth-switch">New to Expense Tracker? <Link to="/signup">Sign up</Link></p>
    </section>
  </main>;
}
