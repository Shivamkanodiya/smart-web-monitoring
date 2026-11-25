import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Globe } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const [form,     setForm]     = useState({ email: '', password: '' });
  const [errors,   setErrors]   = useState({});
  const [touched,  setTouched]  = useState({});
  const [showPass, setShowPass] = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [serverErr,setServerErr]= useState('');

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
    setTouched((t) => ({ ...t, [k]: true }));
  }

  function validate(f) {
    const e = {};
    if (!f.email.trim())   e.email    = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(f.email)) e.email = 'Invalid email';
    if (!f.password)       e.password = 'Password is required';
    return e;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setTouched({ email: true, password: true });
    const errs = validate(form);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setLoading(true);
    setServerErr('');
    try {
      await login(form.email, form.password);
      navigate('/overview', { replace: true });
    } catch (err) {
      setServerErr(err?.response?.data?.message || 'Login failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  }

  const liveErrors = validate(form);

  return (
    <div className="auth-page">
      {/* Brand panel */}
      <div className="auth-brand">
        <div className="auth-brand-logo">
          <div className="auth-brand-logo-icon">
            <Globe size={22} strokeWidth={2.5} />
          </div>
          <span className="auth-brand-name">WebMonitor</span>
        </div>
        <h2 className="auth-brand-tagline">Know before your users do.</h2>
        <p className="auth-brand-sub">
          Real-time uptime monitoring, incident tracking, and instant alerts —
          so your sites stay up and your team stays informed.
        </p>
      </div>

      {/* Form side */}
      <div className="auth-form-side">
        <div className="auth-form-card">
          <h1 className="auth-form-title">Welcome back</h1>
          <p className="auth-form-sub">Sign in to your account</p>

          {serverErr && (
            <div style={{
              background: 'var(--red-tint)', border: '1px solid rgba(220,38,38,.2)',
              borderRadius: 'var(--radius-sm)', padding: 'var(--space-3) var(--space-4)',
              color: 'var(--red)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-5)',
            }}>
              {serverErr}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="login-email">Email</label>
              <input
                id="login-email"
                type="email"
                className={`form-input${touched.email && liveErrors.email ? ' error' : ''}`}
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => set('email', e.target.value)}
                autoComplete="email"
              />
              {touched.email && liveErrors.email &&
                <span className="form-error">{liveErrors.email}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-pass">Password</label>
              <div className="password-wrap">
                <input
                  id="login-pass"
                  type={showPass ? 'text' : 'password'}
                  className={`form-input${touched.password && liveErrors.password ? ' error' : ''}`}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {touched.password && liveErrors.password &&
                <span className="form-error">{liveErrors.password}</span>}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center' }}
              disabled={loading}
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <div className="auth-footer">
            Don't have an account?{' '}
            <Link to="/signup" className="auth-link">Create one</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
