import { useState, useCallback } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Eye, EyeOff, LogOut, Copy, Check, ExternalLink } from 'lucide-react';
import { Header }     from '../components/layout/Header';
import { Skeleton }   from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { useAuth }    from '../contexts/AuthContext';
import { useToast }   from '../components/ui/ToastContext';
import { useFetch }   from '../hooks/useFetch';
import { meApi }      from '../services/meApi';
import { websitesApi } from '../services/websitesApi';
import { formatLocalTime } from '../utils/formatters';

function EditNameForm({ currentName, onSaved }) {
  const toast = useToast();
  const [name,    setName]    = useState(currentName || '');
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) { setError('Name is required'); return; }
    setSaving(true); setError('');
    try {
      await meApi.updateName(name.trim());
      toast.success('Name updated');
      onSaved(name.trim());
    } catch (err) {
      setError(err?.response?.data?.message || 'Update failed');
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-start' }}>
      <div style={{ flex: 1 }}>
        <input
          type="text"
          className={`form-input${error ? ' error' : ''}`}
          value={name}
          onChange={(e) => { setName(e.target.value); setError(''); }}
          placeholder="Your name"
          maxLength={100}
        />
        {error && <span className="form-error">{error}</span>}
      </div>
      <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
        {saving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}

function ChangePasswordForm() {
  const toast = useToast();
  const [fields,    setFields]    = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [touched,   setTouched]   = useState({});
  const [showPass,  setShowPass]  = useState({});
  const [saving,    setSaving]    = useState(false);
  const [serverErr, setServerErr] = useState('');

  function set(k, v) {
    setFields((f) => ({ ...f, [k]: v }));
    setTouched((t) => ({ ...t, [k]: true }));
  }

  function validate(f) {
    const e = {};
    if (!f.currentPassword)         e.currentPassword = 'Required';
    if (!f.newPassword)             e.newPassword     = 'Required';
    else if (f.newPassword.length < 8) e.newPassword  = 'At least 8 characters';
    if (f.confirm !== f.newPassword) e.confirm        = 'Passwords do not match';
    return e;
  }

  const liveErrors = validate(fields);

  async function handleSubmit(e) {
    e.preventDefault();
    setTouched({ currentPassword: true, newPassword: true, confirm: true });
    if (Object.keys(validate(fields)).length) return;
    setSaving(true); setServerErr('');
    try {
      await meApi.changePassword(fields.currentPassword, fields.newPassword);
      toast.success('Password changed successfully');
      setFields({ currentPassword: '', newPassword: '', confirm: '' });
      setTouched({});
    } catch (err) {
      setServerErr(err?.response?.data?.message || 'Password change failed');
    } finally { setSaving(false); }
  }

  function fieldProps(key, label, placeholder) {
    return {
      id: `cp-${key}`,
      type: showPass[key] ? 'text' : 'password',
      className: `form-input${touched[key] && liveErrors[key] ? ' error' : ''}`,
      value: fields[key],
      onChange: (e) => set(key, e.target.value),
      placeholder,
      autoComplete: key === 'currentPassword' ? 'current-password' : 'new-password',
    };
  }

  const FIELDS = [
    { key: 'currentPassword', label: 'Current password',  ph: '••••••••' },
    { key: 'newPassword',     label: 'New password',      ph: 'At least 8 characters' },
    { key: 'confirm',         label: 'Confirm new password', ph: 'Repeat new password' },
  ];

  return (
    <form onSubmit={handleSubmit} noValidate>
      {serverErr && (
        <div style={{
          background: 'var(--red-tint)', border: '1px solid rgba(220,38,38,.2)',
          borderRadius: 'var(--radius-sm)', padding: 'var(--space-3) var(--space-4)',
          color: 'var(--red)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-5)',
        }}>
          {serverErr}
        </div>
      )}

      {FIELDS.map(({ key, label, ph }) => (
        <div className="form-group" key={key}>
          <label className="form-label" htmlFor={`cp-${key}`}>{label}</label>
          <div className="password-wrap">
            <input {...fieldProps(key, label, ph)} />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPass((s) => ({ ...s, [key]: !s[key] }))}
              aria-label={showPass[key] ? 'Hide' : 'Show'}
            >
              {showPass[key] ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          {touched[key] && liveErrors[key] && <span className="form-error">{liveErrors[key]}</span>}
        </div>
      ))}

      <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
        {saving ? 'Updating…' : 'Change password'}
      </button>
    </form>
  );
}

export default function Settings() {
  const { onMenuClick } = useOutletContext();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const toast    = useToast();
  const [displayName, setDisplayName] = useState(user?.name || '');
  const [copied, setCopied] = useState(false);

  const { data: wsData } = useFetch(useCallback(() => websitesApi.list(), []), []);
  const wsCount = wsData?.length ?? null;

  const statusSlug = user?.status_slug;
  const publicUrl  = statusSlug ? `${window.location.origin}/status/${statusSlug}` : null;

  async function copyUrl() {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  }

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <>
      <Header title="Settings" subtitle="Manage your account" onMenuClick={onMenuClick} />

      <div className="app-content">
        <div className="settings-section">

          {/* Profile */}
          <h2 className="settings-title">Profile</h2>

          <div className="settings-meta">
            <div className="settings-meta-row">
              <span className="settings-meta-label">Email</span>
              <span className="settings-meta-val">{user?.email || '—'}</span>
            </div>
            <div className="settings-meta-row">
              <span className="settings-meta-label">Member since</span>
              <span className="settings-meta-val">{formatLocalTime(user?.created_at)}</span>
            </div>
            <div className="settings-meta-row">
              <span className="settings-meta-label">Websites monitored</span>
              <span className="settings-meta-val">
                {wsCount != null ? wsCount : <Skeleton style={{ height: 16, width: 30, display: 'inline-block' }} />}
              </span>
            </div>
          </div>

          {/* Edit name */}
          <div className="form-group">
            <label className="form-label">Display name</label>
            <EditNameForm
              currentName={displayName}
              onSaved={(n) => setDisplayName(n)}
            />
          </div>
        </div>

        {/* Change password */}
        <div className="settings-section">
          <h2 className="settings-title">Change Password</h2>
          <ChangePasswordForm />
        </div>

        {/* Public status page */}
        <div className="settings-section">
          <h2 className="settings-title">Public Status Page</h2>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
            Share this link so anyone can see the uptime of your public websites — no login required.
            Mark a website as public in its Add/Edit form.
          </p>
          {publicUrl ? (
            <div className="share-link-row">
              <span className="share-link-url">{publicUrl}</span>
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
                title="Open in new tab"
                style={{ display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <ExternalLink size={13} />
              </a>
              <button
                className="btn btn-secondary btn-sm"
                onClick={copyUrl}
                style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 72 }}
              >
                {copied ? <><Check size={13} /> Copied!</> : <><Copy size={13} /> Copy</>}
              </button>
            </div>
          ) : (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
              Status page URL not available yet.
            </p>
          )}
        </div>

        {/* Danger zone */}
        <div className="settings-section">
          <h2 className="settings-title">Account</h2>
          <button className="btn btn-secondary" onClick={handleLogout} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </div>
    </>
  );
}
