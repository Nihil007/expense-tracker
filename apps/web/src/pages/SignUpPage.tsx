import { useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, WalletCards } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ApiError, getAccessToken } from '../api/client';
import { register } from '../api/auth';

export function SignUpPage() {
  const navigate = useNavigate();
  const [firstName, setFirstName] = useState('');
  const [secondName, setSecondName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const loadingRef = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loadingRef.current) return;
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirmation do not match.');
      return;
    }
    loadingRef.current = true;
    setLoading(true);
    try {
      await register({ username: username.trim(), first_name: firstName.trim(), second_name: secondName.trim(), email: email.trim(), phone_number: phoneNumber.trim(), password, confirm_password: confirmPassword });
      navigate('/signin', { replace: true, state: { notice: 'Registration successful. Sign in with your email and password.' } });
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Could not create your account. Please try again.');
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }

  if (getAccessToken()) return <Navigate to="/dashboard" replace />;

  return <main className="auth-page auth-page-signup">
    <section className="auth-panel auth-panel-signup" aria-labelledby="signup-title">
      <div className="auth-brand"><span><WalletCards size={20} aria-hidden="true" /></span><strong>Expense Tracker</strong></div>
      <p className="section-kicker">Create your account</p>
      <h1 id="signup-title">Sign up</h1>
      <p className="auth-subtitle">Start keeping your finances in one place.</p>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        <div className="auth-name-grid">
          <label className="form-field" htmlFor="signup-first-name"><span>First Name</span><input id="signup-first-name" type="text" autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} required disabled={loading} /></label>
          <label className="form-field" htmlFor="signup-second-name"><span>Second Name</span><input id="signup-second-name" type="text" autoComplete="additional-name" value={secondName} onChange={(event) => setSecondName(event.target.value)} required disabled={loading} /></label>
        </div>
        <label className="form-field" htmlFor="signup-username"><span>Username</span><input id="signup-username" type="text" autoComplete="username" minLength={3} maxLength={50} pattern="[A-Za-z0-9_.-]+" title="Use 3–50 letters, numbers, periods, underscores, or hyphens." value={username} onChange={(event) => setUsername(event.target.value)} required disabled={loading} /></label>
        <label className="form-field" htmlFor="signup-email"><span>Email Address</span><input id="signup-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={loading} /></label>
        <label className="form-field" htmlFor="signup-phone"><span>Phone Number</span><input id="signup-phone" type="tel" inputMode="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} required disabled={loading} /></label>
        <label className="form-field" htmlFor="signup-password"><span>Password</span><span className="auth-password-input"><input id="signup-password" type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} required disabled={loading} /><button className="auth-password-toggle" type="button" aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)} disabled={loading}>{passwordVisible ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>
        <label className="form-field" htmlFor="signup-confirm-password"><span>Confirm Password</span><span className="auth-password-input"><input id="signup-confirm-password" type={confirmVisible ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required disabled={loading} /><button className="auth-password-toggle" type="button" aria-label={confirmVisible ? 'Hide confirmation password' : 'Show confirmation password'} aria-pressed={confirmVisible} onClick={() => setConfirmVisible((visible) => !visible)} disabled={loading}>{confirmVisible ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="button-primary auth-submit" type="submit" disabled={loading || !firstName.trim() || !secondName.trim() || !username.trim() || !email.trim() || !phoneNumber.trim() || !password || !confirmPassword}>{loading && <span className="button-spinner" aria-hidden="true"/>}{loading ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="auth-switch">Already have an account? <Link to="/signin">Sign in</Link></p>
    </section>
  </main>;
}
