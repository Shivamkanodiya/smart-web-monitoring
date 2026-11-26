import { useParams } from 'react-router-dom';
import { useCallback, useState } from 'react';
import { CheckCircle, AlertTriangle, AlertOctagon, Activity } from 'lucide-react';
import { StatusPill }  from '../components/ui/StatusPill';
import { Skeleton }    from '../components/ui/Skeleton';
import { useFetch }    from '../hooks/useFetch';
import { publicApi }   from '../services/publicApi';

/** One segment of the 30-day uptime bar. */
function BarSegment({ bucket }) {
  const cls = bucket.status; // 'up' | 'degraded' | 'down' | 'maintenance' | 'no_data'
  const label = bucket.date
    ? `${bucket.date}: ${cls}`
    : cls;
  return (
    <div
      className={`uptime-bar-seg ${cls}`}
      title={label}
      role="img"
      aria-label={label}
    />
  );
}

function OverallBanner({ overall }) {
  if (overall === 'operational') {
    return (
      <div className="public-banner operational">
        <CheckCircle size={24} />
        All Systems Operational
      </div>
    );
  }
  if (overall === 'degraded') {
    return (
      <div className="public-banner degraded">
        <AlertTriangle size={24} />
        Degraded Performance
      </div>
    );
  }
  return (
    <div className="public-banner down">
      <AlertOctagon size={24} />
      Some Systems Are Down
    </div>
  );
}

/**
 * PublicStatusPage  –  No auth, no sidebar, premium look.
 * Route: /status/:slug
 * NEVER shows URL, email, incident details or error text.
 */
export default function PublicStatusPage() {
  const { slug } = useParams();
  const [is404, setIs404] = useState(false);

  const { data, loading, error } = useFetch(
    useCallback(() =>
      publicApi.getStatus(slug).catch((err) => {
        if (err?.response?.status === 404) setIs404(true);
        throw err;
      }),
      [slug]
    ),
    [slug]
  );

  return (
    <div className="public-page">
      {/* Header bar */}
      <div className="public-header">
        <div className="public-header-brand">
          <Activity size={22} />
          Status Page
        </div>
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ maxWidth: 860, margin: '40px auto', padding: '0 24px' }}>
          {[...Array(3)].map((_, i) => (
            <div key={i} style={{ marginBottom: 16 }}>
              <Skeleton style={{ height: 100, borderRadius: 16 }} />
            </div>
          ))}
        </div>
      )}

      {/* 404 */}
      {!loading && is404 && (
        <div style={{ maxWidth: 860, margin: '80px auto', padding: '0 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>🔍</div>
          <h2 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8, color: 'var(--text-primary)' }}>
            Status page not found
          </h2>
          <p style={{ color: 'var(--text-muted)', marginBottom: 24 }}>
            This status page doesn't exist or the link may be incorrect.
          </p>
        </div>
      )}

      {/* General error (non-404) */}
      {!loading && error && !is404 && (
        <div style={{ maxWidth: 860, margin: '80px auto', padding: '0 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>⚠️</div>
          <h2 style={{ fontSize: 24, fontWeight: 700, marginBottom: 8, color: 'var(--text-primary)' }}>
            Unable to load status
          </h2>
          <p style={{ color: 'var(--text-muted)' }}>Please try again later.</p>
        </div>
      )}

      {/* Data */}
      {!loading && data && (
        <>
          <OverallBanner overall={data.overall} />

          <div className="public-content">
            {data.websites.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)' }}>
                <p>No public websites configured for this status page yet.</p>
              </div>
            ) : (
              data.websites.map((site) => (
                <div key={site.id} className="public-site-row">
                  <div className="public-site-top">
                    <span className="public-site-name">{site.name}</span>
                    <StatusPill status={site.status} />
                  </div>

                  {/* 30-day uptime bar */}
                  {site.dailyBuckets && site.dailyBuckets.length > 0 && (
                    <div>
                      <div className="uptime-bar" aria-label="30-day uptime history">
                        {site.dailyBuckets.map((b, i) => (
                          <BarSegment key={i} bucket={b} />
                        ))}
                      </div>
                      <div className="public-site-uptime">
                        {site.uptime30d != null
                          ? `${site.uptime30d.toFixed(2)}% uptime (30 days)`
                          : 'No data yet'}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}

            <p style={{
              textAlign: 'center',
              fontSize: 'var(--text-xs)',
              color: 'var(--text-muted)',
              marginTop: 'var(--space-8)',
            }}>
              Powered by WebMonitor
            </p>
          </div>
        </>
      )}
    </div>
  );
}
