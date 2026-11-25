/** Skeleton shimmer placeholder. Pass width/height as inline style if needed. */
export function Skeleton({ className = '', style = {} }) {
  return <div className={`skeleton ${className}`} style={style} aria-hidden="true" />;
}

export function SkeletonText({ width = '100%' }) {
  return <Skeleton className="skeleton-text" style={{ width }} />;
}

export function SkeletonTitle({ width = '60%' }) {
  return <Skeleton className="skeleton-title" style={{ width }} />;
}

export function SkeletonStat() {
  return <Skeleton className="skeleton-stat" style={{ width: '80px' }} />;
}

export function SkeletonRow() {
  return <Skeleton className="skeleton-row" style={{ width: '100%', marginBottom: '2px' }} />;
}

export function SkeletonChart({ height = 220 }) {
  return <Skeleton className="skeleton-chart" style={{ width: '100%', height }} />;
}
