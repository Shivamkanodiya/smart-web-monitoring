import { useSearchParams, useOutletContext } from 'react-router-dom';
import { Header }                 from '../components/layout/Header';
import NotificationHistory        from '../components/notifications/NotificationHistory';
import NotificationChannels       from '../components/notifications/NotificationChannels';

const TABS = [
  { key: 'history',  label: 'History'  },
  { key: 'channels', label: 'Channels' },
];

export default function NotificationsPage() {
  const { onMenuClick } = useOutletContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'history';

  function setTab(t) {
    setSearchParams({ tab: t });
  }

  return (
    <>
      <Header
        title="Notifications"
        subtitle="Alert history and delivery channels"
        onMenuClick={onMenuClick}
      />

      <div className="app-content">
        <div className="tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tab-btn${tab === t.key ? ' active' : ''}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'history'  && <NotificationHistory />}
        {tab === 'channels' && <NotificationChannels />}
      </div>
    </>
  );
}
