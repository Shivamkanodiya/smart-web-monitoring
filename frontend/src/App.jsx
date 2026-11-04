import { useEffect, useState } from 'react';

/**
 * Phase 1 placeholder App.
 * Pings GET /health to confirm the backend is reachable.
 * Full UI will be built in Phase 4.
 */
export default function App() {
  const [status, setStatus] = useState('checking…');

  useEffect(() => {
    fetch('/health')
      .then((r) => r.json())
      .then((data) => setStatus(`Backend OK — server time: ${data.timestamp}`))
      .catch(() => setStatus('Backend unreachable'));
  }, []);

  return (
    <div style={{ fontFamily: 'sans-serif', padding: '2rem' }}>
      <h1>🌐 Web Monitor</h1>
      <p>Phase 1 scaffold — full dashboard coming in Phase 4.</p>
      <p>
        <strong>Health check:</strong> {status}
      </p>
    </div>
  );
}

