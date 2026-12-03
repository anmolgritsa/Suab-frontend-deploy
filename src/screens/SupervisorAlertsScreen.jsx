/**
 * SupervisorAlertsScreen.jsx — "Emergency Alerts" (supervisor workflow).
 *
 * Opened from the Supervisor dashboard's bottom-nav "Alerts" tab (App.jsx
 * routes Employee ID 9977 here). Shows the labourers' defect/breakdown
 * reports as compact cards, grouped date-wise:
 *
 *   1. top bar      SUAB company logo + language dropdown
 *   2. back chip    round back button → the supervisor dashboard
 *   3. title        "Emergency Alerts" + one-line hint
 *   4. filters      All / Machine / Material / Output chips
 *   5. feed         date-wise groups (newest date first); within a date,
 *                   newest reports first — one card per report with the
 *                   labourer's initials avatar, name, ID and time, a
 *                   color-coded type badge (Machine Breakdown / Raw
 *                   Material Defect / Output Defect), the attachment
 *                   metadata chip (the picked file is NOT uploaded —
 *                   images-only upload comes later), an inline <audio
 *                   controls> player for the voice note (or a muted "no
 *                   voice note" state), a status badge and — while
 *                   unresolved — an Acknowledge / Resolve button
 *   6. actions      Acknowledge/Resolve flip the card's status badge, hide
 *                   the button and toast the result; the change persists in
 *                   the SHARED defectReports collection so it survives a
 *                   refresh and syncs to every browser
 *   7. bottom nav   the shared SupervisorBottomNav — Alerts is active,
 *                   Home returns to the dashboard, Reports opens the
 *                   reports screen
 *
 * The defect feed is the SHARED defectReports collection (data/db.js —
 * filed by the labour ReportForm on Submit). It is LIVE via the sync bridge
 * (useStorageSync): a report submitted in the labour's browser appears
 * here without a refresh. NO demo/static rows are shown — only real
 * submissions from labour, with an empty state when none exist. Voice
 * notes are saved by the sync server into data/work-uploads/ and rendered
 * inline (<audio controls src={mediaUrl(...)}>).
 *
 * ABOVE the defect feed the screen also renders the labourers' EMERGENCY
 * (SOS) alerts from the supervisor API (GET /supervisor/emergency-alerts —
 * the same feed the dedicated SOS screen shows). This is the screen the
 * bottom-nav "Alerts" tab opens, so the API's emergency alerts must be
 * visible HERE: the section fetches on mount and shows loading /
 * error+retry / empty states — never a silent blank — using the shared
 * SosAlertCard.
 *
 * ABOVE the SOS section the screen also renders a DEMO ALERTS section —
 * exactly three static alerts (Raw Material Defect, Output Defect, Machine
 * Defect) built from the project's bundled assets (allotment-machine.png +
 * demo-voice-note.mp3). Each demo card shows the alert type, the labour
 * name, the machine number, one image (tap to open a full-screen preview)
 * and one voice note (native <audio controls> player). Purely
 * presentational: no API, no DB, no filters — the live feeds above are
 * untouched.
 *
 * UNDER the SOS section the screen renders the supervisor's ALERTS feed
 * (GET /supervisor/alerts — utils/supervisorApi.js → fetchSupervisorAlerts,
 * mapped by utils/supervisorAlertRows.js): the same three states, refetched
 * on mount, on tab focus and on a quiet 45s poll.
 *
 * DEMO MODE: both supervisor API calls (fetchEmergencyAlerts +
 * fetchSupervisorAlerts, utils/supervisorApi.js) are commented out below
 * and replaced by local demo feeds — the sample responses of
 * GET /supervisor/emergency-alerts and GET /supervisor/alerts (2026-12-03),
 * resolved after a short pause so the loading states still show. No network
 * request is made. To restore live data, swap the marked "LIVE API" lines
 * back (the original code is preserved as comments).
 *
 * Props:
 *  - onBack()         return to the Supervisor dashboard
 *  - onOpenReports()  open the "Reports" screen (App.jsx routes to
 *                     'supervisor-reports')
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import BrandLogo from '../components/BrandLogo.jsx';
import LanguageDropdown from '../components/LanguageDropdown.jsx';
import SupervisorBottomNav from '../components/SupervisorBottomNav.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import Toast from '../components/Toast.jsx';
import { useI18n } from '../i18n.jsx';
import SosAlertCard from '../components/SosAlertCard.jsx';
// LIVE API: import { fetchEmergencyAlerts, fetchSupervisorAlerts } from '../utils/supervisorApi.js';
import { groupRows, toRow } from '../utils/sosAlertRows.js';
import {
  groupAlertRows,
  toAlertRow,
} from '../utils/supervisorAlertRows.js';
import {
  DB_KEY,
  getDefectReports,
  groupDefectReportsByDate,
  setDefectReportStatus,
} from '../data/db.js';
import { mediaUrl } from '../data/workUploads.js';
import { useStorageSync } from '../hooks/useStorageSync.js';
// Demo media bundled from the project's assets folder (the same import
// pattern the Labour Updates screen uses for its demo row) — Vite
// fingerprints and serves both files.
import demoImageUrl from '../assets/allotment-machine.png';
import demoAudioUrl from '../assets/demo-voice-note.mp3';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CameraIcon,
  CheckCircleIcon,
  ClockIcon,
  MicIcon,
  PackageIcon,
  WrenchIcon,
  XIcon,
} from '../components/icons.jsx';

// Avatar accent colors, cycled across the cards (the same soft palette the
// dashboard's action cards use).
const AVATAR_COLORS = ['blue', 'green', 'amber', 'purple', 'coral'];

/* ### demo-data */
// Sample response of GET /supervisor/emergency-alerts (2026-12-03) — the
// same record shape the live endpoint sends (emergency_type, status,
// coordinates, labour identity, current assignment). Two alerts: one active
// accident with coordinates + assignment, one acknowledged medical without.
const DEMO_SOS_RESPONSE = {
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

// Sample response of GET /supervisor/alerts (2026-12-03) — the same record
// shape supervisorAlertRows.js maps defensively (title/type, message/body,
// created_at, read status). Two alerts: one unread, one read.
const DEMO_ALERTS_RESPONSE = {
  data: [
    {
      id: 'f8c2d3e4-0001-4b6c-9d0e-000000000001',
      title: 'Machine M-01 target reached',
      message: 'Ramesh Kumar crossed 1,800 of 2,000 pcs on Stainless Steel Welded Pipes.',
      created_at: '2026-12-03T07:05:12.000+00:00',
      read: false,
    },
    {
      id: 'f8c2d3e4-0002-4b6c-9d0e-000000000002',
      title: 'Raw material low',
      message: 'Steel Coil/Strip (SS 304) below 200 kg — reorder suggested.',
      created_at: '2026-12-03T06:40:00.000+00:00',
      read: true,
    },
  ],
};

// Stand-ins for the two supervisor API calls: resolve with the demo records
// after a short delay so the loading states still show. No network request.
function fetchDemoEmergencyAlerts() {
  return new Promise((resolve) => {
    setTimeout(() => resolve(DEMO_SOS_RESPONSE.data), 400);
  });
}

function fetchDemoSupervisorAlerts() {
  return new Promise((resolve) => {
    setTimeout(() => resolve(DEMO_ALERTS_RESPONSE.data), 400);
  });
}
/* ### endsection */

// The report types → their filter chip ids (the same chips the demo
// screen had: All / Machine / Material / Output).
const TYPE_MACHINE = 'machine-defect';
const TYPE_MATERIAL = 'input-errors';
const TYPE_OUTPUT = 'output-errors';

/**
 * DEMO ALERTS — exactly three static alerts (Raw Material Defect, Output
 * Defect, Machine Defect), all sharing the same bundled image + voice note
 * from the project's assets folder. Names/IDs reuse the app's own demo
 * roster (data/assignments.js) and the M-xx machine-number format, so the
 * cards read like real reports. Purely presentational: no API, no DB.
 */
const DEMO_ALERTS = [
  {
    id: 'demo-alert-material',
    type: TYPE_MATERIAL,
    name: 'Sunita Devi',
    labourId: 'SUAB-1031',
    machineNo: 'M-02',
    color: 'amber',
    imageUrl: demoImageUrl,
    audioUrl: demoAudioUrl,
  },
  {
    id: 'demo-alert-output',
    type: TYPE_OUTPUT,
    name: 'Ramesh Kumar',
    labourId: '9988',
    machineNo: 'M-01',
    color: 'blue',
    imageUrl: demoImageUrl,
    audioUrl: demoAudioUrl,
  },
  {
    id: 'demo-alert-machine',
    type: TYPE_MACHINE,
    name: 'Vijay Singh',
    labourId: 'SUAB-1055',
    machineNo: 'M-03',
    color: 'coral',
    imageUrl: demoImageUrl,
    audioUrl: demoAudioUrl,
  },
];

/* ### helpers */
// '2026-11-09' → 'Mon, Nov 9' — a date group's heading (the same helper the
// Labour Updates feed uses for its date headings).
function formatDateHeading(dateKey) {
  const date = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

// Two-letter initials for a labourer's avatar circle (same helper as the
// other supervisor screens).
function initials(name) {
  return String(name ?? '')
    .split(' ')
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/**
 * The SHARED defectReports collection (data/db.js) grouped date-wise,
 * newest date first; within a date, newest reports first
 * (getDefectReports() is already newest-first). Every real submission is
 * shown — labourers who filed but are not on any roster get their own
 * card. Returns date groups:
 *   [{ dateKey, rows: [{ id, name, labourId, type, at, voiceNote,
 *                       attachment, status, color, report }] }]
 * Defensive like the Labour Updates feed's buildRows(): one malformed
 * record is skipped, never fatal (a throw here happens during render).
 */
function buildRows() {
  const reports = getDefectReports();
  const list = Array.isArray(reports) ? reports : [];
  return groupDefectReportsByDate(list).map((group) => ({
    dateKey: group.dateKey,
    rows: group.rows.map((report, index) => ({
      id: String(report.id ?? `def-${index}`),
      labourId: report.labourId ?? '',
      name: report.labourName || report.labourId || '',
      type: report.type ?? '',
      at: report.time ?? '',
      // mediaUrl() prefixes server-saved '/api/work-uploads/…' paths with
      // the app's base (data URLs pass through unchanged) — the inline
      // <audio controls> needs that to load the saved voice note.
      voiceNote: mediaUrl(report.voiceNote ?? null),
      attachment: report.attachment ?? null,
      status: report.status ?? 'new',
      color: AVATAR_COLORS[index % AVATAR_COLORS.length],
      report,
    })),
  }));
}

/* ### screen */
export default function SupervisorAlertsScreen({ onBack, onOpenReports }) {
  /* ### state */
  const { t } = useI18n();

  // The feed with each report joined on — LIVE via the sync bridge: a
  // defect report submitted in the labour's browser re-merges the groups
  // here without a refresh (no manual reload).
  const [groups, setGroups] = useState(buildRows);
  useStorageSync(() => setGroups(buildRows()), DB_KEY);

  // The active filter chip: 'all' or one of the report types.
  const [filter, setFilter] = useState('all');

  // Transient toast after a status change.
  const [toast, setToast] = useState(null);

  // The demo alert whose image is open in the full-screen preview (or null).
  const [preview, setPreview] = useState(null);

  /* ### sos-feed */
  // The labourers' EMERGENCY (SOS) alerts — fetched from the supervisor API
  // (GET /supervisor/emergency-alerts, utils/supervisorApi.js) when the
  // screen opens and on retry. This is the screen the bottom-nav "Alerts"
  // tab opens, so the API's emergency alerts render HERE — not only on the
  // separate SOS screen the dashboard's 4-second overlay leads to.
  //   { status: 'loading' | 'ready' | 'error', groups: [<date groups>] }
  // 'error' covers network failures, 5xx responses and a missing/expired
  // session — ANY failure surfaces here, never a silent blank.
  const [sosFeed, setSosFeed] = useState({ status: 'loading', groups: [] });

  // Bumped by the SOS section's retry button so the fetch effect re-runs.
  const [sosReloadToken, setSosReloadToken] = useState(0);

  // The supervisor's ALERTS feed (GET /supervisor/alerts) — rendered UNDER
  // the SOS emergencies section. Same three-state pattern as the SOS feed:
  //   { status: 'loading' | 'ready' | 'error', groups: [<date groups>] }
  const [alertsFeed, setAlertsFeed] = useState({ status: 'loading', groups: [] });

  // Bumped by the alerts section's retry button so the fetch effect re-runs.
  const [alertsReloadToken, setAlertsReloadToken] = useState(0);

  // Guards against a slow earlier response overwriting a newer one: only
  // the latest request may apply its result (same guard as the SOS feed).
  const alertsRequestRef = useRef(0);

  // One fetch of the alerts feed → the date groups in state. Shared by the
  // mount/focus effect and the polling interval below.
  const loadAlerts = useCallback(() => {
    const requestId = alertsRequestRef.current + 1;
    alertsRequestRef.current = requestId;

    // LIVE API: fetchSupervisorAlerts()
    // DEMO MODE — local stand-in for fetchSupervisorAlerts(): resolves with
    // the demo records after a short pause. No network request is made. To
    // restore live data, comment this line and uncomment the LIVE API line
    // above.
    fetchDemoSupervisorAlerts()
      .then((records) => {
        if (alertsRequestRef.current !== requestId) return; // a newer request exists
        const rows = (Array.isArray(records) ? records : [])
          .map(toAlertRow)
          .filter(Boolean); // one malformed record skipped, never fatal
        setAlertsFeed({ status: 'ready', groups: groupAlertRows(rows) });
      })
      .catch((error) => {
        if (alertsRequestRef.current !== requestId) return; // a newer request exists
        // ANY failure surfaces as the error state — never a silent blank
        // and never a crash (the SOS section's rule, applied here too).
        console.error('[suab] Supervisor alerts fetch failed:', error);
        setAlertsFeed({ status: 'error', groups: [] });
      });
  }, []);

  // Fetch on mount, on retry, and whenever the screen regains focus (the
  // tab is re-entered) — plus a quiet 45s poll so new alerts appear without
  // a manual refresh. Polling only while the screen is visible; a poll that
  // lands while the tab is hidden still applies (the data is not stale).
  useEffect(() => {
    loadAlerts();

    const onVisible = () => {
      if (document.visibilityState === 'visible') loadAlerts();
    };
    document.addEventListener('visibilitychange', onVisible);

    const pollId = setInterval(loadAlerts, 45_000);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(pollId);
    };
  }, [loadAlerts, alertsReloadToken]);

  // Guards against a slow earlier response overwriting a newer one: only
  // the latest request may apply its result.
  const sosRequestRef = useRef(0);

  // Session-local status changes (the supervisor API exposes only the read
  // endpoint so far): alert id → 'acknowledged' | 'resolved'. Applied over
  // the fetched rows so a card re-renders with its new badge immediately.
  const [sosOverrides, setSosOverrides] = useState({});

  useEffect(() => {
    const requestId = sosRequestRef.current + 1;
    sosRequestRef.current = requestId;

    // LIVE API: fetchEmergencyAlerts()
    // DEMO MODE — local stand-in for fetchEmergencyAlerts(): resolves with
    // the demo records after a short pause. No network request is made. To
    // restore live data, comment this line and uncomment the LIVE API line
    // above.
    fetchDemoEmergencyAlerts()
      .then((records) => {
        if (sosRequestRef.current !== requestId) return; // a newer request exists
        const rows = (Array.isArray(records) ? records : [])
          .map(toRow)
          .filter(Boolean); // one malformed record skipped, never fatal
        setSosFeed({ status: 'ready', groups: groupRows(rows) });
      })
      .catch((error) => {
        if (sosRequestRef.current !== requestId) return; // a newer request exists
        // ANY failure must surface as the error state — a swallowed rejection
        // would leave the SOS section stuck on its spinner forever.
        console.error('[suab] SOS alerts fetch failed:', error);
        setSosFeed({ status: 'error', groups: [] });
      });
  }, [sosReloadToken]);

  /* ### actions */
  // Acknowledge or resolve a report. The change persists in the SHARED
  // defectReports collection (data/db.js) and re-merges the groups, so the
  // card re-renders with the new status badge, the action button
  // disappears and the nav's badge count stays in sync.
  function act(row, status) {
    setDefectReportStatus(row.id, status);
    setGroups(buildRows());
    setToast(
      status === 'resolved'
        ? t('supAlertToastResolved')
        : t('supAlertToastAcknowledged'),
    );
  }

  // Acknowledge or resolve an SOS emergency. The supervisor API exposes
  // only the read endpoint so far, so the change is kept session-local
  // (sosOverrides): the card re-renders with the new status badge, the
  // action disappears and the toast confirms it — the same behaviour as the
  // dedicated SOS screen.
  function actSos(row, status) {
    setSosOverrides((current) => ({ ...current, [row.id]: status }));
    setToast(
      status === 'resolved'
        ? t('sosScreenToastResolved')
        : t('sosScreenToastAcknowledged'),
    );
  }

  // Retry the failed SOS fetch: back to loading, then the effect re-runs.
  function retrySos() {
    setSosFeed({ status: 'loading', groups: [] });
    setSosReloadToken((token) => token + 1);
  }

  // Retry the failed alerts fetch: back to loading, then the effect re-runs
  // (the same pattern as retrySos above).
  function retryAlerts() {
    setAlertsFeed({ status: 'loading', groups: [] });
    setAlertsReloadToken((token) => token + 1);
  }

  /* ### render */
  // The SOS card's effective status: the session-local override over the
  // status the API sent.
  const effectiveSosStatus = (row) => sosOverrides[row.id] ?? row.status;

  const typeLabel = (type) =>
    type === TYPE_MACHINE
      ? t('supAlertTypeMachine')
      : type === TYPE_MATERIAL
        ? t('supAlertTypeMaterial')
        : t('supAlertTypeOutput');

  const typeIcon = (type) =>
    type === TYPE_MACHINE ? (
      <WrenchIcon size={12} aria-hidden="true" />
    ) : type === TYPE_MATERIAL ? (
      <PackageIcon size={12} aria-hidden="true" />
    ) : (
      <AlertTriangleIcon size={12} aria-hidden="true" />
    );

  const filters = [
    { id: 'all', label: t('supAlertFilterAll') },
    { id: TYPE_MACHINE, label: t('supAlertTypeMachine') },
    { id: TYPE_MATERIAL, label: t('supAlertTypeMaterial') },
    { id: TYPE_OUTPUT, label: t('supAlertTypeOutput') },
  ];

  // Live badge count for the nav's Alerts tab — every not-yet-resolved
  // defect report plus every not-yet-resolved SOS emergency (when the SOS
  // feed is ready), so it follows acknowledge/resolve immediately (and
  // grows the moment a labour files a report or raises an SOS).
  const defectUnresolvedCount = groups.reduce(
    (count, group) =>
      count + group.rows.filter((row) => row.status !== 'resolved').length,
    0,
  );
  const sosUnresolvedCount =
    sosFeed.status === 'ready'
      ? sosFeed.groups.reduce(
          (count, group) =>
            count +
            group.rows.filter((row) => effectiveSosStatus(row) !== 'resolved')
              .length,
          0,
        )
      : 0;
  const unresolvedCount = defectUnresolvedCount + sosUnresolvedCount;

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
        aria-label={t('supAlertBack')}
        onClick={onBack}
      >
        <ArrowLeftIcon size={18} aria-hidden="true" />
        <span>{t('supAlertBack')}</span>
      </button>

      <h1 className="screen__title">{t('supAlertTitle')}</h1>
      <p className="screen__subtitle">{t('supAlertSub')}</p>

      {/* DEMO ALERTS — exactly three static alerts (Raw Material Defect,
          Output Defect, Machine Defect), each showing the alert type, the
          labour name, the machine number, one bundled image (tap to open
          the full-screen preview) and one bundled voice note (native
          player). Purely presentational: no API, no DB, no filters. */}
      <section className="supal__demo" aria-label={t('supAlertDemoHeading')}>
        <h2 className="supal__section-heading">{t('supAlertDemoHeading')}</h2>

        {DEMO_ALERTS.map((alert) => (
          <article key={alert.id} className="supal__card supal__card--demo">
            {/* Head — initials avatar + labour name/ID + the type badge. */}
            <div className="supal__head">
              <span
                className={`supal__avatar supal__avatar--${alert.color}`}
                aria-hidden="true"
              >
                {initials(alert.name)}
              </span>
              <span className="supal__who">
                <strong>{alert.name}</strong>
                <small>
                  {alert.labourId} · {t('allotMachineNo')} {alert.machineNo}
                </small>
              </span>
              <span className={`supal__type supal__type--${alert.type}`}>
                {typeIcon(alert.type)}
                {typeLabel(alert.type)}
              </span>
            </div>

            {/* Machine number chip — the same chip language the SOS card
                uses for its machine number. */}
            <div className="supal__media">
              <span className="supal__thumb supal__thumb--photo">
                <WrenchIcon size={13} aria-hidden="true" />
                {t('allotMachineNo')} {alert.machineNo}
              </span>
            </div>

            {/* Demo image — tap to open the full-screen preview. */}
            <button
              type="button"
              className="supal__img-btn"
              aria-label={t('supAlertViewImage')}
              onClick={() => setPreview(alert)}
            >
              <img
                className="supal__img"
                src={alert.imageUrl}
                alt={`${alert.name} — ${t('allotMachineNo')} ${alert.machineNo}`}
                loading="lazy"
              />
            </button>

            {/* Demo voice note — the native player, full card width. */}
            <div className="supal__demo-audio">
              <span className="supal__audio-label">
                <MicIcon size={14} aria-hidden="true" />
                {t('supUpdatesVoiceNote')}
              </span>
              <audio
                className="supal__audio-player"
                src={alert.audioUrl}
                controls
                preload="metadata"
                aria-label={`${alert.name} — ${t('supUpdatesVoiceNote')}`}
              />
            </div>
          </article>
        ))}
      </section>

      <main className="supal__body">
        {/* SOS emergencies — the labourers' emergency alerts from the
            supervisor API. Rendered first: an SOS outranks a defect report.
            Loading / error / empty all render visibly — never a blank. */}
        <section className="supal__sos-section">
          <h2 className="supal__section-heading supal__section-heading--sos">
            {t('supAlertSosHeading')}
          </h2>

          {/* Loading — the shared spinner + a quiet message. */}
          {sosFeed.status === 'loading' && (
            <div className="supal__state" role="status">
              <span className="loc-spinner" aria-hidden="true" />
              <p className="supal__state-text">{t('supAlertSosLoading')}</p>
            </div>
          )}

          {/* Error — message + retry (the fetch effect re-runs on click). */}
          {sosFeed.status === 'error' && (
            <div className="supal__state">
              <p className="supal__state-text">{t('supAlertSosError')}</p>
              <PrimaryButton onClick={retrySos}>
                {t('supAlertSosRetry')}
              </PrimaryButton>
            </div>
          )}

          {/* Ready — the date-wise groups, or a quiet empty line. */}
          {sosFeed.status === 'ready' &&
            (sosFeed.groups.length === 0 ? (
              <p className="supal__empty">{t('supAlertSosEmpty')}</p>
            ) : (
              sosFeed.groups.map((group) => (
                <section key={group.dateKey} className="supal__date-group">
                  <h3 className="supal__date-heading">
                    {formatDateHeading(group.dateKey)}
                  </h3>
                  <ul className="supal__list">
                    {group.rows.map((row) => (
                      <SosAlertCard
                        key={row.id}
                        row={row}
                        status={effectiveSosStatus(row)}
                        onAct={actSos}
                      />
                    ))}
                  </ul>
                </section>
              ))
            ))}
        </section>

        {/* Supervisor alerts — GET /supervisor/alerts, rendered UNDER the
            SOS emergencies section. Same three-state pattern (loading /
            error+retry / empty) as the SOS section above; refetched on
            mount, on focus and on a quiet 45s poll. */}
        <section className="supal__sos-section">
          <h2 className="supal__section-heading">{t('supAlertFeedHeading')}</h2>

          {/* Loading — the shared spinner + a quiet message. */}
          {alertsFeed.status === 'loading' && (
            <div className="supal__state" role="status">
              <span className="loc-spinner" aria-hidden="true" />
              <p className="supal__state-text">{t('supAlertFeedLoading')}</p>
            </div>
          )}

          {/* Error — message + retry (the fetch effect re-runs on click). */}
          {alertsFeed.status === 'error' && (
            <div className="supal__state">
              <p className="supal__state-text">{t('supAlertFeedError')}</p>
              <PrimaryButton onClick={retryAlerts}>
                {t('supAlertSosRetry')}
              </PrimaryButton>
            </div>
          )}

          {/* Ready — the date-wise groups, or a quiet empty line. */}
          {alertsFeed.status === 'ready' &&
            (alertsFeed.groups.length === 0 ? (
              <p className="supal__empty">{t('supAlertFeedEmpty')}</p>
            ) : (
              alertsFeed.groups.map((group) => (
                <section key={group.dateKey} className="supal__date-group">
                  <h3 className="supal__date-heading">
                    {formatDateHeading(group.dateKey)}
                  </h3>
                  <ul className="supal__list">
                    {group.rows.map((row) => (
                      <li key={row.id} className="supal__card">
                        <div className="supal__head">
                          <span
                            className={`supal__avatar supal__avatar--${row.color}`}
                            aria-hidden="true"
                          >
                            <AlertTriangleIcon size={16} aria-hidden="true" />
                          </span>
                          <span className="supal__who">
                            <strong>{row.title ?? t('supAlertFeedUntitled')}</strong>
                            <small>
                              {row.at ? ` · ${row.at}` : ''}
                            </small>
                          </span>
                          {!row.read && (
                            <span className="supal__type supal__type--sos">
                              {t('supAlertFeedNew')}
                            </span>
                          )}
                        </div>

                        {row.message ? (
                          <p className="supal__message">{row.message}</p>
                        ) : null}

                        <div className="supal__meta">
                          <span
                            className={`supal__status supal__status--${
                              row.read ? 'resolved' : 'new'
                            }`}
                          >
                            {row.read ? (
                              <CheckCircleIcon size={12} aria-hidden="true" />
                            ) : (
                              <AlertTriangleIcon size={12} aria-hidden="true" />
                            )}
                            {row.read
                              ? t('supAlertFeedRead')
                              : t('supAlertFeedNew')}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            ))}
        </section>

        {/* Defect reports — the labourers' breakdown/defect filings from
            the shared collection (the screen's original feed). */}
        <h2 className="supal__section-heading">
          {t('supAlertDefectsHeading')}
        </h2>

        {/* Filter chips — All / Machine / Material / Output. */}
        <div className="supal__filters" role="group" aria-label={t('supAlertTitle')}>
          {filters.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={
                'supal__chip' +
                (filter === chip.id ? ' supal__chip--active' : '')
              }
              aria-pressed={filter === chip.id}
              onClick={() => setFilter(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {groups.length === 0 ? (
          /* Empty state — no real submissions yet (no demo rows are shown). */
          <p className="supal__empty">{t('supAlertEmpty')}</p>
        ) : (
          groups.map((group) => (
            <section key={group.dateKey} className="supal__date-group">
              <h3 className="supal__date-heading">
                {formatDateHeading(group.dateKey)}
              </h3>
              <ul className="supal__list">
                {group.rows
                  .filter((row) => filter === 'all' || row.type === filter)
                  .map((row) => (
                    <li key={row.id} className="supal__card">
                      <div className="supal__head">
                        <span
                          className={`supal__avatar supal__avatar--${row.color}`}
                          aria-hidden="true"
                        >
                          {initials(row.name)}
                        </span>
                        <span className="supal__who">
                          <strong>{row.name}</strong>
                          <small>
                            {row.labourId}
                            {row.at ? ` · ${row.at}` : ''}
                          </small>
                        </span>
                        <span className={`supal__type supal__type--${row.type}`}>
                          {typeIcon(row.type)}
                          {typeLabel(row.type)}
                        </span>
                      </div>

                      {row.attachment ? (
                        /* Attachment metadata chip — the picked file is NOT
                           uploaded (images-only upload comes later), so this
                           stays a placeholder, not a preview. */
                        <div className="supal__media">
                          <span className="supal__thumb supal__thumb--photo">
                            <CameraIcon size={13} aria-hidden="true" />
                            {row.attachment.name || t('supAlertPhoto')}
                          </span>
                        </div>
                      ) : null}

                      <div className="supal__meta">
                        {row.voiceNote ? (
                          /* Inline audio player — the REAL voice note, saved
                             by the sync server into data/work-uploads/ and
                             served back at /api/work-uploads/<file>. */
                          <audio
                            className="supal__audio-player"
                            controls
                            preload="none"
                            src={row.voiceNote}
                          />
                        ) : (
                          /* Muted "no voice note" state. */
                          <span className="supal__audio supal__audio--none">
                            <MicIcon size={13} aria-hidden="true" />
                            <span>{t('supAlertNoAudio')}</span>
                          </span>
                        )}

                        <span
                          className={`supal__status supal__status--${row.status}`}
                        >
                          {row.status === 'resolved' ? (
                            <CheckCircleIcon size={12} aria-hidden="true" />
                          ) : row.status === 'acknowledged' ? (
                            <ClockIcon size={12} aria-hidden="true" />
                          ) : (
                            <AlertTriangleIcon size={12} aria-hidden="true" />
                          )}
                          {row.status === 'resolved'
                            ? t('supAlertResolved')
                            : row.status === 'acknowledged'
                              ? t('supAlertAcknowledged')
                              : t('supAlertNew')}
                        </span>
                      </div>

                      {row.status !== 'resolved' && (
                        <div className="supal__actions">
                          {row.status === 'new' ? (
                            <button
                              type="button"
                              className="supal__act supal__act--acknowledge"
                              onClick={() => act(row, 'acknowledged')}
                            >
                              <ClockIcon size={14} aria-hidden="true" />
                              <span>{t('supAlertAcknowledge')}</span>
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="supal__act supal__act--resolve"
                            onClick={() => act(row, 'resolved')}
                          >
                            <CheckCircleIcon size={14} aria-hidden="true" />
                            <span>{t('supAlertResolve')}</span>
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
              </ul>
            </section>
          ))
        )}
      </main>

      {/* Bottom tab navigation — Alerts is active with a live badge count;
          Home returns to the dashboard, Reports opens the reports screen. */}
      <SupervisorBottomNav
        active="alerts"
        onHome={onBack}
        onReports={onOpenReports}
        alertsBadge={unresolvedCount}
      />

      <Toast message={toast} onClose={() => setToast(null)} />

      {/* Full-screen image preview — the demo alert's bundled image,
          enlarged. A tap on the backdrop or the close button dismisses it. */}
      {preview && (
        <div
          className="supal__lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={t('supAlertViewImage')}
          onClick={() => setPreview(null)}
        >
          <button
            type="button"
            className="supal__lightbox-close"
            aria-label={t('supUpdatesClose')}
            onClick={() => setPreview(null)}
          >
            <XIcon size={20} aria-hidden="true" />
          </button>
          <figure className="supal__lightbox-figure" onClick={(e) => e.stopPropagation()}>
            <img
              className="supal__lightbox-img"
              src={preview.imageUrl}
              alt={`${preview.name} — ${t('allotMachineNo')} ${preview.machineNo}`}
            />
            <figcaption className="supal__lightbox-caption">
              <strong>{preview.name}</strong>
              <span>
                {t('allotMachineNo')} {preview.machineNo} · {typeLabel(preview.type)}
              </span>
            </figcaption>
          </figure>
        </div>
      )}
    </div>
  );
}
