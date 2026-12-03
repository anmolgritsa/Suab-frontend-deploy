/**
 * SupervisorSosScreen.jsx — "SOS Alerts" (supervisor workflow).
 *
 * Opened from the Supervisor dashboard's blinking SOS overlay (or its SOS
 * banner / App.jsx routes Employee ID 9977 here). Lists the labourers'
 * emergency alerts from the supervisor API as cards, grouped date-wise:
 *
 *   1. top bar      SUAB company logo + language dropdown
 *   2. back chip    round back button → the supervisor dashboard
 *   3. title        "SOS Alerts" + one-line hint
 *   4. feed         date-wise groups (newest date first); within a date,
 *                   newest alerts first — one card per alert with the
 *                   labourer's initials avatar, name, employee code and
 *                   time, an emergency-type badge (accident / medical /
 *                   fire / other), the assigned machine chip, the assigned
 *                   job title, a map link when the alert carries
 *                   coordinates, a status badge and — while unresolved —
 *                   Acknowledge / Resolve buttons
 *   5. actions      Acknowledge/Resolve flip the card's status badge in
 *                   this session (the supervisor API exposes only the read
 *                   endpoint so far, so the change is not yet persisted
 *                   server-side); the toast confirms the action
 *   6. bottom nav   the shared SupervisorBottomNav — Home returns to the
 *                   dashboard, Reports/Alerts open their screens
 *
 * The data comes from GET /supervisor/emergency-alerts
 * (utils/supervisorApi.js) — the same alerts the labour SosButton raises
 * via POST /emergency. Fetched automatically when the screen opens and on
 * retry; NO demo or static rows. Loading / empty / error states reuse the
 * Reports screen's pattern (spinner + message + retry). Alerts group by
 * the local day of `created_at`, newest first; one malformed record is
 * skipped, never fatal.
 *
 * DEMO MODE: the supervisor API call (fetchEmergencyAlerts,
 * utils/supervisorApi.js) is commented out below and replaced by a local
 * demo feed — the sample response of GET /supervisor/emergency-alerts
 * (2026-12-03), resolved after a short pause so the loading state still
 * shows. No network request is made. To restore live data, swap the marked
 * "LIVE API" lines back (the original code is preserved as comments).
 *
 * Props:
 *  - onBack()         return to the Supervisor dashboard
 */

import { useEffect, useRef, useState } from 'react';
import BrandLogo from '../components/BrandLogo.jsx';
import LanguageDropdown from '../components/LanguageDropdown.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SupervisorBottomNav from '../components/SupervisorBottomNav.jsx';
import Toast from '../components/Toast.jsx';
import { useI18n } from '../i18n.jsx';
// LIVE API: import { fetchEmergencyAlerts } from '../utils/supervisorApi.js';
import {
  formatDateHeading,
  groupRows,
  toRow,
} from '../utils/sosAlertRows.js';
import SosAlertCard from '../components/SosAlertCard.jsx';
import { ArrowLeftIcon } from '../components/icons.jsx';

/* ### demo-data */
// Sample response of GET /supervisor/emergency-alerts (2026-12-03) — the
// same record shape the live endpoint sends (emergency_type, status,
// coordinates, labour identity, current assignment). Two alerts: one active
// accident with coordinates + assignment, one acknowledged medical without.
const DEMO_RESPONSE = {
  data: [
    {
      id: 'e7b1c2d3-0001-4a5b-8c9d-000000000001',
      emergency_type: 'accident',
      latitude: 28.6139,
      longitude: 77.209,
      status: 'active',
      acknowledged_at: null,
      resolved_at: null,
      created_at: '2026-12-03T06:12:40.120+00:00',
      labour_name: 'Ramesh Kumar',
      employee_code: 'LAB001',
      phone: '919876540010',
      current_assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: 'M-01',
      },
    },
    {
      id: 'e7b1c2d3-0002-4a5b-8c9d-000000000002',
      emergency_type: 'medical',
      latitude: null,
      longitude: null,
      status: 'acknowledged',
      acknowledged_at: '2026-12-03T06:20:05.000+00:00',
      resolved_at: null,
      created_at: '2026-12-03T06:18:02.480+00:00',
      labour_name: 'Sunita Devi',
      employee_code: 'LAB003',
      phone: '9876540012',
      current_assignment: null,
    },
  ],
};

// Stand-in for fetchEmergencyAlerts(): resolves with the demo records after
// a short delay so the loading state still shows. No network request.
function fetchDemoEmergencyAlerts() {
  return new Promise((resolve) => {
    setTimeout(() => resolve(DEMO_RESPONSE.data), 400);
  });
}
/* ### endsection */

/* ### screen */
export default function SupervisorSosScreen({ onBack }) {
  /* ### state */
  const { t } = useI18n();

  // The feed — fetched from GET /supervisor/emergency-alerts:
  //   { status: 'loading' | 'ready' | 'error', groups: [<date groups>] }
  // 'error' covers network failures, 5xx responses and a missing/expired
  // session. The groups render only when 'ready' — never a silent blank.
  const [feed, setFeed] = useState({ status: 'loading', groups: [] });

  // Bumped by the retry button so the fetch effect re-runs.
  const [reloadToken, setReloadToken] = useState(0);

  // Guards against a slow earlier response overwriting a newer one: only
  // the latest request may apply its result.
  const requestRef = useRef(0);

  // Session-local status changes (the supervisor API exposes only the read
  // endpoint so far): alert id → 'acknowledged' | 'resolved'. Applied over
  // the fetched rows so a card re-renders with its new badge immediately.
  const [statusOverrides, setStatusOverrides] = useState({});

  // Transient toast after a status change.
  const [toast, setToast] = useState(null);

  /* ### fetch */
  // Load the emergency alerts from the supervisor API. Runs on mount (the
  // screen open — App remounts the screen, so returning re-fetches) and on
  // retry. No polling, no automatic refresh. The 'loading' reset lives in
  // the retry handler and the initial state — not here.
  useEffect(() => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    fetchDemoEmergencyAlerts()
      .then((records) => {
        if (requestRef.current !== requestId) return; // a newer request exists
        const rows = (Array.isArray(records) ? records : [])
          .map(toRow)
          .filter(Boolean); // one malformed record skipped, never fatal
        setFeed({ status: 'ready', groups: groupRows(rows) });
      })
      .catch((error) => {
        if (requestRef.current !== requestId) return; // a newer request exists
        // ANY failure must surface as the error state — a swallowed rejection
        // would leave the screen stuck on the loading spinner forever.
        console.error('[suab] SOS alerts fetch failed:', error);
        setFeed({ status: 'error', groups: [] });
      });
  }, [reloadToken]);

  /* ### actions */
  // Acknowledge or resolve an SOS. The supervisor API exposes only the read
  // endpoint so far, so the change is kept session-local (statusOverrides):
  // the card re-renders with the new status badge and the action disappears;
  // the toast confirms it.
  function act(row, status) {
    setStatusOverrides((current) => ({ ...current, [row.id]: status }));
    setToast(
      status === 'resolved'
        ? t('sosScreenToastResolved')
        : t('sosScreenToastAcknowledged'),
    );
  }

  // Retry the failed fetch: back to loading, then the fetch effect re-runs.
  function retry() {
    setFeed({ status: 'loading', groups: [] });
    setReloadToken((token) => token + 1);
  }

  /* ### render */
  // The card's effective status: the session-local override (Acknowledge /
  // Resolve tapped this session) over the status the API sent.
  const effectiveStatus = (row) => statusOverrides[row.id] ?? row.status;

  /* ### jsx */
  return (
    <div className="home supal">
      <header className="home__topbar">
        <BrandLogo />
        <LanguageDropdown />
      </header>

      <button
        type="button"
        className="back-button home__back"
        aria-label={t('sosScreenBack')}
        onClick={onBack}
      >
        <ArrowLeftIcon size={18} aria-hidden="true" />
        <span>{t('sosScreenBack')}</span>
      </button>

      <h1 className="screen__title">{t('sosScreenTitle')}</h1>
      <p className="screen__subtitle">{t('sosScreenSub')}</p>

      <main className="supal__body">
        {/* Loading — the shared spinner + a quiet message. */}
        {feed.status === 'loading' && (
          <div className="supal__state" role="status">
            <span className="loc-spinner" aria-hidden="true" />
            <p className="supal__state-text">{t('sosScreenLoading')}</p>
          </div>
        )}

        {/* Error — message + retry (the fetch effect re-runs on click). */}
        {feed.status === 'error' && (
          <div className="supal__state">
            <p className="supal__state-text">{t('sosScreenError')}</p>
            <PrimaryButton onClick={retry}>{t('sosScreenRetry')}</PrimaryButton>
          </div>
        )}

        {/* Ready — the date-wise groups, or the empty state when none. */}
        {feed.status === 'ready' &&
          (feed.groups.length === 0 ? (
            /* Empty state — no real SOS alerts yet (no demo rows are shown). */
            <p className="supal__empty">{t('sosScreenEmpty')}</p>
          ) : (
          feed.groups.map((group) => (
            <section key={group.dateKey} className="supal__date-group">
              <h2 className="supal__date-heading">
                {formatDateHeading(group.dateKey)}
              </h2>
              <ul className="supal__list">
                {group.rows.map((row) => (
                  <SosAlertCard
                    key={row.id}
                    row={row}
                    status={effectiveStatus(row)}
                    onAct={act}
                  />
                ))}
              </ul>
            </section>
          ))
          ))}
      </main>

      {/* Bottom tab navigation — Home returns to the dashboard; Reports and
          Alerts open their screens. */}
      <SupervisorBottomNav onHome={onBack} />

      <Toast message={toast} onClose={() => setToast(null)} />
    </div>
  );
}
