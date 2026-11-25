import { useCallback, useState } from 'react';
import { Plus, Pencil, Trash2, Send, Bell } from 'lucide-react';
import { Skeleton }         from '../components/ui/Skeleton';
import { EmptyState }       from '../components/ui/EmptyState';
import { ErrorState }       from '../components/ui/ErrorState';
import { ConfirmDialog }    from '../components/ui/ConfirmDialog';
import { Modal }            from '../components/ui/Modal';
import { useToast }         from '../components/ui/ToastContext';
import { useFetch }         from '../hooks/useFetch';
import { notificationChannelsApi } from '../services/notificationChannelsApi';

const TYPE_LABELS = { email: 'Email', telegram: 'Telegram', discord: 'Discord' };
const TYPES = ['email', 'telegram', 'discord'];

function validateTarget(type, target) {
  if (!target.trim()) return 'Target is required';
  if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target.trim()))
    return 'Must be a valid email address';
  if (type === 'telegram' && !/^-?\d+$/.test(target.trim()))
    return 'Must be a numeric chat ID (e.g. 123456789)';
  if (type === 'discord' &&
    !target.trim().startsWith('https://discord.com/api/webhooks/') &&
    !target.trim().startsWith('https://discordapp.com/api/webhooks/'))
    return 'Must start with https://discord.com/api/webhooks/';
  return '';
}

function ChannelModal({ initial, onSave, onClose, loading, serverError }) {
  const isEdit = !!initial;
  const [type,   setType]   = useState(initial?.type   || 'email');
  const [target, setTarget] = useState(''); // never pre-fill masked target
  const [touched, setTouch] = useState(false);

  const targetErr = touched ? validateTarget(type, target) : '';

  function handleSubmit(e) {
    e.preventDefault();
    setTouch(true);
    if (validateTarget(type, target)) return;
    onSave({ type, target: target.trim() });
  }

  const PLACEHOLDERS = {
    email:    'you@example.com',
    telegram: '123456789',
    discord:  'https://discord.com/api/webhooks/...',
  };

  const HELP = {
    telegram: (
      <>
        <strong>How to get your Telegram chat ID:</strong>
        <br />
        1. Message <strong>@BotFather</strong> → create a bot → note the token (goes in <code>TELEGRAM_BOT_TOKEN</code>).
        <br />
        2. Send any message to your bot, then visit<br />
        <code>https://api.telegram.org/bot&lt;TOKEN&gt;/getUpdates</code> — look for <code>"chat":{"id": ...}</code>.
      </>
    ),
    discord: (
      <>
        <strong>How to create a Discord webhook:</strong>
        <br />
        Server Settings → Integrations → Webhooks → New Webhook → Copy Webhook URL.
      </>
    ),
  };

  return (
    <Modal
      title={isEdit ? 'Edit Channel' : 'Add Notification Channel'}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" type="button" onClick={onClose} disabled={loading}>Cancel</button>
          <button className="btn btn-primary" type="submit" form="channel-form" disabled={loading}>
            {loading ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Channel'}
          </button>
        </>
      }
    >
      {serverError && (
        <div style={{
          background: 'var(--red-tint)', border: '1px solid rgba(220,38,38,.2)',
          borderRadius: 'var(--radius-sm)', padding: 'var(--space-3) var(--space-4)',
          color: 'var(--red)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-5)',
        }}>
          {serverError}
        </div>
      )}
      <form id="channel-form" onSubmit={handleSubmit} noValidate>
        {!isEdit && (
          <div className="form-group">
            <label className="form-label">Channel type</label>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              {TYPES.map((t) => (
                <button
                  key={t} type="button"
                  className={`btn ${type === t ? 'btn-primary' : 'btn-secondary'} btn-sm`}
                  onClick={() => setType(t)}
                >
                  {TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label" htmlFor="ch-target">
            {type === 'email'    ? 'Email address' :
             type === 'telegram' ? 'Telegram chat ID' :
             'Discord webhook URL'}
          </label>
          <input
            id="ch-target"
            type="text"
            className={`form-input${targetErr ? ' error' : ''}`}
            placeholder={PLACEHOLDERS[type]}
            value={target}
            onChange={(e) => { setTarget(e.target.value); setTouch(false); }}
            onBlur={() => setTouch(true)}
            style={type === 'discord' ? { fontFamily: 'var(--font-mono)', fontSize: 'var(--text-xs)' } : undefined}
          />
          {targetErr && <span className="form-error">{targetErr}</span>}
        </div>
        {HELP[type] && <div className="help-box">{HELP[type]}</div>}
      </form>
    </Modal>
  );
}

export default function NotificationChannels() {
  const toast = useToast();
  const [showModal,    setShowModal]    = useState(false);
  const [editTarget,   setEditTarget]   = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving,       setSaving]       = useState(false);
  const [deleting,     setDeleting]     = useState(false);
  const [testing,      setTesting]      = useState(null);
  const [serverErr,    setServerErr]    = useState('');

  const { data, loading, error, refetch } = useFetch(
    useCallback(() => notificationChannelsApi.list(), []),
    []
  );
  const channels = data?.channels || [];

  async function handleSave({ type, target }) {
    setSaving(true); setServerErr('');
    try {
      if (editTarget) {
        await notificationChannelsApi.update(editTarget.id, { target });
        toast.success('Channel updated');
      } else {
        await notificationChannelsApi.create({ type, target });
        toast.success('Channel added');
      }
      setShowModal(false); setEditTarget(null);
      await refetch();
    } catch (err) {
      setServerErr(err?.response?.data?.message || 'Save failed');
    } finally { setSaving(false); }
  }

  async function handleToggle(ch) {
    try {
      await notificationChannelsApi.update(ch.id, { is_enabled: !ch.is_enabled });
      await refetch();
    } catch {
      toast.error('Could not update channel');
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await notificationChannelsApi.remove(deleteTarget.id);
      toast.success('Channel deleted');
      setDeleteTarget(null);
      await refetch();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed');
    } finally { setDeleting(false); }
  }

  async function handleTest(ch) {
    setTesting(ch.id);
    try {
      await notificationChannelsApi.test(ch.id);
      toast.success(`Test message sent via ${ch.type}`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Test send failed');
    } finally { setTesting(null); }
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {[...Array(3)].map((_, i) => (
          <Skeleton key={i} style={{ height: 70, borderRadius: 'var(--radius-sm)' }} />
        ))}
      </div>
    );
  }

  if (error) return <ErrorState message={error} onRetry={refetch} />;

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 'var(--space-4)' }}>
        <button className="btn btn-primary btn-sm" onClick={() => { setEditTarget(null); setServerErr(''); setShowModal(true); }}>
          <Plus size={14} /> Add Channel
        </button>
      </div>

      {channels.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No channels yet"
          description="Add an email, Telegram or Discord channel to receive alerts."
        />
      ) : (
        <div className="channel-list">
          {channels.map((ch) => (
            <div key={ch.id} className="channel-row">
              <div className={`channel-type-badge ${ch.type}`}>
                {ch.type === 'email' ? '✉' : ch.type === 'telegram' ? '✈' : '🎮'}
              </div>
              <div className="channel-info">
                <div className="channel-name">{TYPE_LABELS[ch.type]}</div>
                <div className="channel-target" title={ch.target}>{ch.target}</div>
              </div>
              <div className="channel-actions">
                {/* Enable/disable toggle */}
                <label className="toggle" title={ch.is_enabled ? 'Enabled' : 'Disabled'}>
                  <input
                    type="checkbox"
                    checked={ch.is_enabled}
                    onChange={() => handleToggle(ch)}
                  />
                  <div className="toggle-track" />
                  <div className="toggle-thumb" />
                </label>

                <button
                  className="action-btn"
                  title="Send test message"
                  onClick={() => handleTest(ch)}
                  disabled={testing === ch.id}
                >
                  {testing === ch.id
                    ? <span style={{ fontSize: 11, color: 'var(--blue)' }}>…</span>
                    : <Send size={14} />
                  }
                </button>
                <button className="action-btn" title="Edit" onClick={() => { setEditTarget(ch); setServerErr(''); setShowModal(true); }}>
                  <Pencil size={14} />
                </button>
                <button className="action-btn danger" title="Delete" onClick={() => setDeleteTarget(ch)}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <ChannelModal
          initial={editTarget}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditTarget(null); }}
          loading={saving}
          serverError={serverErr}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete Channel"
          message={`Delete this ${deleteTarget.type} channel? You will stop receiving alerts on it.`}
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
          loading={deleting}
        />
      )}
    </>
  );
}
