/** SslPill — shows days_left with colour coding.
 * Props: days_left (number|null), valid_to (string|null)
 */
export function SslPill({ days_left, valid_to }) {
  if (days_left == null) return null;

  let bg, color, text;
  if (days_left <= 0) {
    bg = 'var(--red-tint)'; color = 'var(--red)';
    text = 'SSL EXPIRED';
  } else if (days_left <= 7) {
    bg = 'var(--red-tint)'; color = 'var(--red)';
    text = `SSL: ${days_left}d left`;
  } else if (days_left <= 30) {
    bg = 'var(--amber-tint)'; color = 'var(--amber)';
    text = `SSL: ${days_left}d left`;
  } else {
    bg = 'var(--green-tint)'; color = 'var(--green)';
    text = `SSL: ${days_left}d`;
  }

  const title = valid_to ? `Expires: ${new Date(valid_to).toLocaleDateString()}` : undefined;

  return (
    <span
      title={title}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '3px 8px',
        borderRadius: 'var(--radius-pill)',
        fontSize: 'var(--text-xs)',
        fontWeight: 600,
        background: bg,
        color,
        cursor: title ? 'help' : 'default',
        whiteSpace: 'nowrap',
      }}
    >
      🔒 {text}
    </span>
  );
}
