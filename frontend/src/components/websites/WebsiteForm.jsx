import { useState, useEffect } from 'react';
import { Modal } from '../ui/Modal';

const DEFAULTS = {
  name: '',
  url: '',
  interval_minutes: 5,
  timeout_seconds: 10,
  degraded_threshold_ms: 1000,
  expected_keyword: '',
  is_public: false,
};

function validate(fields) {
  const errs = {};
  if (!fields.name.trim())    errs.name = 'Name is required';
  if (!fields.url.trim())     errs.url  = 'URL is required';
  else if (!/^https?:\/\/.+/.test(fields.url)) errs.url = 'Must start with http:// or https://';
  if (fields.interval_minutes < 5) errs.interval_minutes = 'Minimum interval is 5 minutes';
  if (fields.timeout_seconds  < 5 || fields.timeout_seconds  > 30) errs.timeout_seconds = 'Must be 5–30 seconds';
  if (fields.degraded_threshold_ms < 100) errs.degraded_threshold_ms = 'Minimum 100 ms';
  return errs;
}

/**
 * WebsiteForm  –  Modal form for add / edit website.
 * Phase 6: adds expected_keyword and is_public fields.
 */
export function WebsiteForm({ initial, onSave, onClose, loading, serverError }) {
  const [fields, setFields] = useState({ ...DEFAULTS, ...initial });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  useEffect(() => {
    if (initial) setFields({ ...DEFAULTS, ...initial, expected_keyword: initial.expected_keyword || '', is_public: !!initial.is_public });
  }, [initial]);

  function set(key, val) {
    setFields((f) => ({ ...f, [key]: val }));
    setTouched((t) => ({ ...t, [key]: true }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    const allTouched = Object.fromEntries(Object.keys(fields).map((k) => [k, true]));
    setTouched(allTouched);
    const errs = validate(fields);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSave({
      name: fields.name.trim(),
      url:  fields.url.trim(),
      interval_minutes:       Number(fields.interval_minutes),
      timeout_seconds:        Number(fields.timeout_seconds),
      degraded_threshold_ms:  Number(fields.degraded_threshold_ms),
      expected_keyword:       fields.expected_keyword.trim() || null,
      is_public:              !!fields.is_public,
    });
  }

  const liveErrors = touched ? validate(fields) : {};

  function field(key) {
    return {
      value:    fields[key],
      onChange: (e) => set(key, e.target.value),
      className: `form-input${touched[key] && liveErrors[key] ? ' error' : ''}`,
    };
  }

  const isEdit = !!initial?.id;

  return (
    <Modal
      title={isEdit ? 'Edit Website' : 'Add Website'}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" type="button" onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="website-form" disabled={loading}>
            {loading ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Website'}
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
        <div className="form-group">
          <label className="form-label" htmlFor="wf-name">Name</label>
          <input id="wf-name" type="text" placeholder="My Website" {...field('name')} />
          {touched.name && liveErrors.name && <span className="form-error">{liveErrors.name}</span>}
        </div>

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

        <div className="form-group">
          <label className="form-label" htmlFor="wf-degraded">Degraded threshold (ms)</label>
          <input id="wf-degraded" type="number" min="100" {...field('degraded_threshold_ms')} />
          <span className="form-hint">Response time above this is flagged as DEGRADED</span>
          {touched.degraded_threshold_ms && liveErrors.degraded_threshold_ms &&
            <span className="form-error">{liveErrors.degraded_threshold_ms}</span>}
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="wf-keyword">Expected keyword <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
          <input
            id="wf-keyword"
            type="text"
            placeholder="e.g. OK or some text that must appear"
            style={{ fontFamily: 'var(--font-mono)' }}
            value={fields.expected_keyword}
            onChange={(e) => set('expected_keyword', e.target.value)}
            className="form-input"
          />
          <span className="form-hint">If set, the page body must contain this exact text (case-sensitive). Missing keyword counts as DOWN.</span>
        </div>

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
            When enabled, this website's status appears on your public status page (no URL is revealed).
          </span>
        </div>
      </form>
    </Modal>
  );
}
