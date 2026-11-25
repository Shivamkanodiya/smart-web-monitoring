import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Globe } from 'lucide-react';
import { authApi } from '../services/authApi';
import { useAuth } from '../contexts/AuthContext';
import { setAccessToken } from '../services/api';

export default function Signup() {
  const { login } = useAuth();
  const navigate  = useNavigate();
  const [form,     setForm]     = useState({ name: '', email: '', password: '' });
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
    if (!f.name.trim())    e.name     = 'Name is required';
    if (!f.email.trim())   e.email    = 'Email is required';
    else if (!/\S+@\S+\.\S+/.test(f.email)) e.email = 'Invalid email';
    if (!f.password)       e.password = 'Password is required';
    else if (f.password.length < 8) e.password = 'At least 8 characters';
    return e;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setTouched({ name: true, email: true, password: true });
    const errs = validate(form);
    if (Object.keys(errs).length) return;
    setLoading(true);
    setServerErr('');
    try {
      await authApi.signup(form.name, form.email, form.password);
      // After signup, do a full login to populate AuthContext user
      await login(form.email, form.password);
      navigate('/overview', { replace: true });
    } catch (err) {
      setServerErr(err?.response?.data?.message || 'Signup failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const liveErrors = validate(form);

  return (
    <div className="auth-page">
      <div className="auth-brand">
        <div className="auth-brand-logo">
          <div className="auth-brand-logo-icon">
            <Globe size={22} strokeWidth={2.5} />
          </div>
          <span className="auth-brand-name">WebMonitor</span>
        </div>
        <h2 className="auth-brand-tagline">Monitor everything. Miss nothing.</h2>
        <p className="auth-brand-sub">
          Get instant alerts when any of your sites go down — via email,
          Telegram, or Discord. Set up takes under 2 minutes.
        </p>
      </div>

      <div className="auth-form-side">
        <div className="auth-form-card">
          <h1 className="auth-form-title">Create your account</h1>
          <p className="auth-form-sub">Start monitoring for free</p>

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
            {[
              { key: 'name',  label: 'Full name',  type: 'text',  ph: 'Jane Smith',       auto: 'name'  },
              { key: 'email', label: 'Email',       type: 'email', ph: 'you@example.com',  auto: 'email' },
            ].map(({ key, label, type, ph, auto }) => (
              <div className="form-group" key={key}>
                <label className="form-label" htmlFor={`su-${key}`}>{label}</label>
                <input
                  id={`su-${key}`}
                  type={type}
                  className={`form-input${touched[key] && liveErrors[key] ? ' error' : ''}`}
                  placeholder={ph}
                  value={form[key]}
                  onChange={(e) => set(key, e.target.value)}
                  autoComplete={auto}
                />
                {touched[key] && liveErrors[key] &&
                  <span className="form-error">{liveErrors[key]}</span>}
              </div>
            ))}

            <div className="form-group">
              <label className="form-label" htmlFor="su-pass">Password</label>
              <div className="password-wrap">
                <input
                  id="su-pass"
                  type={showPass ? 'text' : 'password'}
                  className={`form-input${touched.password && liveErrors.password ? ' error' : ''}`}
                  placeholder="At least 8 characters"
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  autoComplete="new-password"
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
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <div className="auth-footer">
            Already have an account?{' '}
            <Link to="/login" className="auth-link">Sign in</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
