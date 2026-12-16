import { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';

/** Shared defaults */
const BASE_DEFAULTS = {
  name:                   '',
  type:                   'http',
  url:                    '',
  host:                   '',
  port:                   '',
  interval_minutes:       5,
  timeout_seconds:        10,
  degraded_threshold_ms:  1000,
  expected_keyword:       '',
  is_public:              false,
  // api extras
  method:                 'GET',
  headers:                '',   // JSON text
  body:                   '',
  expected_status:        '',
  // heartbeat
  heartbeat_grace_minutes: 5,
};

const VALID_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];

function validate(fields) {
  const e = {};
  if (!fields.name.trim()) e.name = 'Name is required';

  if (fields.type === 'http' || fields.type === 'api') {
    if (!fields.url.trim()) e.url = 'URL is required';
    else if (!/^https?:\/\/.+/.test(fields.url)) e.url = 'Must start with http:// or https://';
  }

  if (fields.type === 'tcp') {
    if (!fields.host.trim()) e.host = 'Host is required';
    if (!fields.port || isNaN(Number(fields.port))) e.port = 'Port is required';
    else {
      const p = Number(fields.port);
      if (!Number.isInteger(p) || p < 1 || p > 65535) e.port = 'Port must be 1-65535';
    }
  }

  if (fields.type !== 'heartbeat') {
    if (fields.interval_minutes < 5) e.interval_minutes = 'Minimum 5 minutes';
    if (fields.timeout_seconds < 5 || fields.timeout_seconds > 30)
      e.timeout_seconds = 'Must be 5–30 seconds';
  }

  if (fields.type === 'http' || fields.type === 'api') {
    if (fields.degraded_threshold_ms < 100)
      e.degraded_threshold_ms = 'Minimum 100 ms';
  }

  if (fields.type === 'api' && fields.headers.trim()) {
    try {
      const parsed = JSON.parse(fields.headers);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        e.headers = 'Must be a JSON object (e.g. {"X-Key":"value"})';
      }
    } catch { e.headers = 'Must be valid JSON object (e.g. {"X-Key":"value"})'; }
  }

  if (fields.type === 'api' && fields.expected_status !== '') {
    const s = Number(fields.expected_status);
    if (!Number.isInteger(s) || s < 100 || s > 599)
      e.expected_status = 'Must be 100–599';
  }

  return e;
}

/**
 * WebsiteForm — Modal form for add / edit website.
 * Phase 7: adds type selector (http, api, tcp, heartbeat) with dynamic fields.
 */
export function WebsiteForm({ initial, onSave, onClose, loading, serverError }) {
  const [fields, setFields] = useState({ ...BASE_DEFAULTS });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  useEffect(() => {
    if (initial) {
      setFields({
        ...BASE_DEFAULTS,
        ...initial,
        expected_keyword: initial.expected_keyword || '',
        is_public: !!initial.is_public,
        method: initial.method || 'GET',
        headers: '', // never pre-fill encrypted header values; user must re-enter
        body: initial.body || '',
        expected_status: initial.expected_status ?? '',
        host: initial.type === 'tcp' ? (initial.url || '') : '', // TCP host stored in url
        heartbeat_grace_minutes: initial.heartbeat_grace_minutes || 5,
        type: initial.type || 'http',
      });
    }
  }, [initial]);

  function set(key, val) {
    setFields((f) => ({ ...f, [key]: val }));
    setTouched((t) => ({ ...t, [key]: true }));
  }

  function handleTypeChange(newType) {
    setFields((f) => ({ ...f, type: newType }));
    setErrors({});
    setTouched({});
  }

  function handleSubmit(e) {
    e.preventDefault();
    const allTouched = Object.fromEntries(Object.keys(fields).map((k) => [k, true]));
    setTouched(allTouched);
    const errs = validate(fields);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const payload = {
      name: fields.name.trim(),
      type: fields.type,
      interval_minutes: Number(fields.interval_minutes),
      timeout_seconds: Number(fields.timeout_seconds),
      is_public: !!fields.is_public,
    };

    if (fields.type === 'http') {
      payload.url = fields.url.trim();
      payload.degraded_threshold_ms = Number(fields.degraded_threshold_ms);
      payload.expected_keyword = fields.expected_keyword.trim() || null;
    }

    if (fields.type === 'api') {
      payload.url = fields.url.trim();
      payload.degraded_threshold_ms = Number(fields.degraded_threshold_ms);
      payload.method = fields.method;
      payload.expected_status = fields.expected_status !== '' ? Number(fields.expected_status) : null;
      payload.body = fields.body.trim() || null;
      if (fields.headers.trim()) {
        try {
          payload.headers = JSON.parse(fields.headers);
        } catch { /* validated already */ }
      }
    }

    if (fields.type === 'tcp') {
      payload.host = fields.host.trim();
      payload.port = Number(fields.port);
    }

    if (fields.type === 'heartbeat') {
      payload.heartbeat_grace_minutes = Number(fields.heartbeat_grace_minutes);
    }

    onSave(payload);
  }

  const liveErrors = Object.keys(touched).length ? validate(fields) : {};

  function field(key, type = 'text') {
    return {
      value: fields[key],
      onChange: (e) => set(key, type === 'checkbox' ? e.target.checked : e.target.value),
      className: `form-input${touched[key] && liveErrors[key] ? ' error' : ''}`,
    };
  }

  const isEdit = !!initial?.id;
  const type   = fields.type;

  return (
    <Modal
      title={isEdit ? 'Edit Monitor' : 'Add Monitor'}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" type="button" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="website-form" disabled={loading}>
            {loading ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Monitor'}
          </button>
        </>
      }
    >
      {serverError && (
        <div style={{
          background: 'var(--red-tint)',
          border: '1px solid rgba(220,38,38,.2)',
          borderRadius: 'var(--radius-sm)',
          padding: 'var(--space-3) var(--space-4)',
          color: 'var(--red)',
          fontSize: 'var(--text-sm)',
          marginBottom: 'var(--space-5)',
        }}>
          {serverError}
        </div>
      )}

      <form id="website-form" onSubmit={handleSubmit} noValidate>

        {/* Monitor type selector */}
        <div className="form-group">
          <label className="form-label">Monitor type</label>
          <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
            {['http', 'api', 'tcp', 'heartbeat'].map((t) => (
              <button
                key={t}
                type="button"
                className={`btn btn-sm ${type === t ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => handleTypeChange(t)}
                disabled={isEdit} // cannot change type after creation
              >
                {t.toUpperCase()}
              </button>
            ))}
          </div>
          {isEdit && (
            <span className="form-hint">Monitor type cannot be changed after creation.</span>
          )}
        </div>

        {/* Name */}
        <div className="form-group">
          <label className="form-label" htmlFor="wf-name">Name</label>
          <input id="wf-name" type="text" placeholder="My Monitor" {...field('name')} />
          {touched.name && liveErrors.name && <span className="form-error">{liveErrors.name}</span>}
        </div>

        {/* HTTP / API: URL */}
        {(type === 'http' || type === 'api') && (
          <div className="form-group">
            <label className="form-label" htmlFor="wf-url">URL</label>
            <input
              id="wf-url"
              type="url"
              placeholder="https://example.com"
              {...field('url')}
              style={{ fontFamily: 'var(--font-mono)' }}
            />
            {touched.url && liveErrors.url && <span className="form-error">{liveErrors.url}</span>}
          </div>
        )}

        {/* TCP: host + port */}
        {type === 'tcp' && (
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="wf-host">Host</label>
              <input
                id="wf-host"
                type="text"
                placeholder="example.com"
                {...field('host')}
                style={{ fontFamily: 'var(--font-mono)' }}
              />
              {touched.host && liveErrors.host && <span className="form-error">{liveErrors.host}</span>}
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="wf-port">Port</label>
              <input id="wf-port" type="number" min="1" max="65535" placeholder="443" {...field('port')} />
              {touched.port && liveErrors.port && <span className="form-error">{liveErrors.port}</span>}
            </div>
          </div>
        )}

        {/* API: Method, Headers, Body, Expected Status */}
        {type === 'api' && (
          <>
            <div className="form-group">
              <label className="form-label" htmlFor="wf-method">HTTP Method</label>
              <select
                id="wf-method"
                className="form-input"
                value={fields.method}
                onChange={(e) => set('method', e.target.value)}
              >
                {VALID_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="wf-expected-status">
                Expected status code <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
              </label>
              <input
                id="wf-expected-status"
                type="number"
                min="100"
                max="599"
                placeholder="Leave blank for any 2xx/3xx"
                {...field('expected_status')}
                style={{ fontFamily: 'var(--font-mono)' }}
              />
              {touched.expected_status && liveErrors.expected_status &&
                <span className="form-error">{liveErrors.expected_status}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="wf-headers">
                Request headers <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(JSON, optional)</span>
              </label>
              <textarea
                id="wf-headers"
                className={`form-input${touched.headers && liveErrors.headers ? ' error' : ''}`}
                rows={3}
                placeholder={'{"Authorization": "Bearer token", "X-Custom": "value"}'}
                value={fields.headers}
                onChange={(e) => set('headers', e.target.value)}
                style={{ fontFamily: 'var(--font-mono)', resize: 'vertical' }}
              />
              {isEdit && (
                <span className="form-hint">
                  Header values are stored encrypted. Enter new values to replace; leave blank to keep existing.
                </span>
              )}
              {touched.headers && liveErrors.headers && <span className="form-error">{liveErrors.headers}</span>}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="wf-body">
                Request body <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
              </label>
              <textarea
                id="wf-body"
                className="form-input"
                rows={3}
                placeholder='{"key": "value"}'
                value={fields.body}
                onChange={(e) => set('body', e.target.value)}
                style={{ fontFamily: 'var(--font-mono)', resize: 'vertical' }}
              />
            </div>
          </>
        )}

        {/* Interval + Timeout (not for heartbeat) */}
        {type !== 'heartbeat' && (
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="wf-interval">Check interval (min)</label>
              <input id="wf-interval" type="number" min="5" max="1440" {...field('interval_minutes')} />
              {touched.interval_minutes && liveErrors.interval_minutes &&
                <span className="form-error">{liveErrors.interval_minutes}</span>}
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="wf-timeout">Timeout (sec)</label>
              <input id="wf-timeout" type="number" min="5" max="30" {...field('timeout_seconds')} />
              {touched.timeout_seconds && liveErrors.timeout_seconds &&
                <span className="form-error">{liveErrors.timeout_seconds}</span>}
            </div>
          </div>
        )}

        {/* Heartbeat grace period */}
        {type === 'heartbeat' && (
          <div className="form-group">
            <label className="form-label" htmlFor="wf-grace">Grace period (minutes)</label>
            <input id="wf-grace" type="number" min="1" max="60" {...field('heartbeat_grace_minutes')} />
            <span className="form-hint">
              How long after a missed ping before the monitor is considered DOWN.
            </span>
          </div>
        )}

        {/* Degraded threshold (http/api only) */}
        {(type === 'http' || type === 'api') && (
          <div className="form-group">
            <label className="form-label" htmlFor="wf-degraded">Degraded threshold (ms)</label>
            <input id="wf-degraded" type="number" min="100" {...field('degraded_threshold_ms')} />
            <span className="form-hint">Response time above this is flagged as DEGRADED.</span>
            {touched.degraded_threshold_ms && liveErrors.degraded_threshold_ms &&
              <span className="form-error">{liveErrors.degraded_threshold_ms}</span>}
          </div>
        )}

        {/* Keyword (http only) */}
        {type === 'http' && (
          <div className="form-group">
            <label className="form-label" htmlFor="wf-keyword">
              Expected keyword <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span>
            </label>
            <input
              id="wf-keyword"
              type="text"
              placeholder="e.g. OK or some text that must appear"
              style={{ fontFamily: 'var(--font-mono)' }}
              value={fields.expected_keyword}
              onChange={(e) => set('expected_keyword', e.target.value)}
              className="form-input"
            />
            <span className="form-hint">
              If set, the page body must contain this exact text (case-sensitive). Missing keyword counts as DOWN.
            </span>
          </div>
        )}

        {/* Public toggle */}
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-toggle-row" htmlFor="wf-public">
            <input
              id="wf-public"
              type="checkbox"
              checked={!!fields.is_public}
              onChange={(e) => set('is_public', e.target.checked)}
            />
            <span className="form-toggle-label">Show on public status page</span>
          </label>
          <span className="form-hint" style={{ marginLeft: 28 }}>
            When enabled, this monitor's status appears on your public status page (no URL is revealed).
          </span>
        </div>
      </form>
    </Modal>
  );
}
