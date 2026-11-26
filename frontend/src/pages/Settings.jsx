import { useState, useCallback } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Eye, EyeOff, LogOut, Copy, Check, ExternalLink, Plus, Trash2, Key } from 'lucide-react';
import { Header }     from '../components/layout/Header';
import { Skeleton }   from '../components/ui/Skeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal }      from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useAuth }    from '../contexts/AuthContext';
import { useToast }   from '../components/ui/ToastContext';
import { useFetch }   from '../hooks/useFetch';
import { meApi }      from '../services/meApi';
import { websitesApi } from '../services/websitesApi';
import { apiKeysApi } from '../services/apiKeysApi';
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

/** API Keys section */
function ApiKeysSection() {
  const toast = useToast();
  const [showCreate, setShowCreate] = useState(false);
  const [label, setLabel]           = useState('');
  const [creating, setCreating]     = useState(false);
  const [newKey, setNewKey]         = useState(null); // shown once after creation
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking]     = useState(false);
  const [keyCopied, setKeyCopied]   = useState(false);

  const { data, loading, error, refetch } = useFetch(
    useCallback(() => apiKeysApi.list(), []), []
  );
  const keys = data?.keys || [];

  async function handleCreate(e) {
    e.preventDefault();
    if (!label.trim()) return;
    setCreating(true);
    try {
      const result = await apiKeysApi.create(label.trim());
      setNewKey(result.key);  // show once
      setLabel('');
      setShowCreate(false);
      await refetch();
      toast.success('API key created');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create key');
    } finally { setCreating(false); }
  }

  async function handleRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await apiKeysApi.revoke(revokeTarget.id);
      toast.success('API key revoked');
      setRevokeTarget(null);
      await refetch();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to revoke key');
    } finally { setRevoking(false); }
  }

  async function copyKey(text) {
    try {
      await navigator.clipboard.writeText(text);
      setKeyCopied(true);
      setTimeout(() => setKeyCopied(false), 2000);
    } catch { toast.error('Could not copy'); }
  }

  return (
    <div className="settings-section">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-4)' }}>
        <h2 className="settings-title" style={{ marginBottom: 0 }}>API Keys</h2>
        <button
          className="btn btn-secondary btn-sm"
          style={{ display: 'flex', alignItems: 'center', gap: 4 }}
          onClick={() => setShowCreate(true)}
        >
          <Plus size={14} /> New key
        </button>
      </div>
      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
        API keys allow read-only access to your data via the <code style={{ fontFamily: 'var(--font-mono)' }}>x-api-key</code> header.
        Keys are shown only once at creation — save them securely.
      </p>

      {loading && <Skeleton style={{ height: 48 }} />}
      {error   && <ErrorState message={error} />}

      {!loading && keys.length === 0 && (
        <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>No API keys yet.</p>
      )}

      {keys.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Label</th>
                <th>Prefix</th>
                <th>Created</th>
                <th>Last used</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id}>
                  <td style={{ fontWeight: 600 }}>{k.label}</td>
                  <td>
                    <code style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                      {k.key_prefix}…
                    </code>
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                    {formatLocalTime(k.created_at)}
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                    {k.last_used_at ? formatLocalTime(k.last_used_at) : 'Never'}
                  </td>
                  <td>
                    <button
                      className="action-btn danger"
                      title="Revoke key"
                      onClick={() => setRevokeTarget(k)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create key modal */}
      {showCreate && (
        <Modal
          title="Create API Key"
          onClose={() => setShowCreate(false)}
          footer={
            <>
              <button className="btn btn-secondary" type="button" onClick={() => setShowCreate(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" type="submit" form="api-key-form" disabled={creating}>
                {creating ? 'Creating…' : 'Create'}
              </button>
            </>
          }
        >
          <form id="api-key-form" onSubmit={handleCreate}>
            <div className="form-group">
              <label className="form-label" htmlFor="ak-label">Label</label>
              <input
                id="ak-label"
                type="text"
                className="form-input"
                placeholder="e.g. My CI pipeline"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={80}
                required
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Show new key once */}
      {newKey && (
        <Modal
          title="API Key Created"
          onClose={() => setNewKey(null)}
          footer={
            <button className="btn btn-primary" onClick={() => setNewKey(null)}>Done</button>
          }
        >
          <div style={{
            background: 'var(--amber-tint)', border: '1px solid rgba(245,158,11,.3)',
            borderRadius: 'var(--radius-sm)', padding: 'var(--space-3) var(--space-4)',
            color: 'var(--amber)', fontSize: 'var(--text-sm)',
            marginBottom: 'var(--space-4)',
          }}>
            ⚠️ Save this key now — it will not be shown again.
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
            <code style={{
              flex: 1, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)',
              background: 'var(--bg-secondary)', padding: '8px 12px',
              borderRadius: 'var(--radius-sm)', wordBreak: 'break-all',
              border: '1px solid var(--border)',
            }}>
              {newKey}
            </code>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => copyKey(newKey)}
              style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}
            >
              {keyCopied ? <><Check size={12} /> Copied!</> : <><Copy size={12} /> Copy</>}
            </button>
          </div>
        </Modal>
      )}

      {/* Revoke confirm */}
      {revokeTarget && (
        <ConfirmDialog
          title="Revoke API Key"
          message={`Revoke "${revokeTarget.label}" (${revokeTarget.key_prefix}…)? This cannot be undone.`}
          onConfirm={handleRevoke}
          onClose={() => setRevokeTarget(null)}
          loading={revoking}
        />
      )}
    </div>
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
        <ApiKeysSection />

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
