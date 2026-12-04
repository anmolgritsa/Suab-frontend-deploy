/**
 * SupervisorAlertsScreen.jsx — "Emergency Alerts" (supervisor workflow).
 *
 * Opened from the Supervisor dashboard's bottom-nav "Alerts" tab (App.jsx
 * routes Employee ID 9977 here). Screen order, top to bottom:
 *
 *   1. top bar      SUAB company logo + language dropdown
 *   2. back chip    round back button → the supervisor dashboard
 *   3. title        "Emergency Alerts" + one-line hint
 *   4. SOS          the labourers' EMERGENCY alerts (supervisor API)
 *   5. filters      All / Raw Material / Output / Machine chips — they
 *                   filter EVERYTHING below them (the three demo alerts and
 *                   the live defect reports); date headings with no
 *                   matching card are hidden
 *   6. demo alerts  "Reported issues" — exactly three static alerts in this
 *                   order: Raw Material Defect, Output Defect, Machine
 *                   Defect. Each card: avatar + name/ID/machine, then a tag
 *                   row (type badge + machine chip), the bundled image (tap
 *                   for a full-screen preview) and the voice note
 *   7. defect feed  the SHARED defectReports collection, date-wise, newest
 *                   first, with Acknowledge / Resolve actions (same tag row)
 *   8. bottom nav   the shared SupervisorBottomNav — Alerts is active,
 *                   Home returns to the dashboard, Reports opens the
 *                   reports screen
 *
 * The defect feed is the SHARED defectReports collection (data/db.js —
 * filed by the labour ReportForm on Submit). It is LIVE via the sync bridge
 * (useStorageSync). Voice notes are saved by the sync server into
 * data/work-uploads/ and rendered inline.
 *
 * DEMO MODE: the supervisor API call (fetchEmergencyAlerts,
 * utils/supervisorApi.js) is replaced by a local demo feed — the sample
 * response of GET /supervisor/emergency-alerts (2026-12-03). No network
 * request is made. To restore live data, swap the marked "LIVE API" lines
 * back.
 *
 * Props:
 *  - onBack()         return to the Supervisor dashboard
 *  - onOpenReports()  open the "Reports" screen (App.jsx routes to
 *                     'supervisor-reports')
 */

import { useEffect, useRef, useState } from 'react';
import BrandLogo from '../components/BrandLogo.jsx';
import LanguageDropdown from '../components/LanguageDropdown.jsx';
import SupervisorBottomNav from '../components/SupervisorBottomNav.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import Toast from '../components/Toast.jsx';
import { useI18n } from '../i18n.jsx';
import SosAlertCard from '../components/SosAlertCard.jsx';
// LIVE API: import { fetchEmergencyAlerts } from '../utils/supervisorApi.js';
import { groupRows, toRow } from '../utils/sosAlertRows.js';
import {
  DB_KEY,
  getDefectReports,
  groupDefectReportsByDate,
  setDefectReportStatus,
} from '../data/db.js';
import { mediaUrl } from '../data/workUploads.js';
import { useStorageSync } from '../hooks/useStorageSync.js';
// Demo media bundled from the project's assets folder — Vite fingerprints
// and serves both files.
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

// Avatar accent colors, cycled across the cards.
const AVATAR_COLORS = ['blue', 'green', 'amber', 'purple', 'coral'];

/* ### demo-data */
// Sample response of GET /supervisor/emergency-alerts (2026-12-03).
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

// Stand-in for the supervisor API call: resolves with the demo records
// after a short delay so the loading state still shows. No network request.
function fetchDemoEmergencyAlerts() {
  return new Promise((resolve) => {
    setTimeout(() => resolve(DEMO_SOS_RESPONSE.data), 400);
  });
}

/* ### endsection */

// The report types → their filter chip ids (also the type badge's CSS
// modifier: .supal__type--machine-defect etc.).
const TYPE_MACHINE = 'machine-defect';
const TYPE_MATERIAL = 'input-errors';
const TYPE_OUTPUT = 'output-errors';

/**
 * DEMO ALERTS — exactly three static alerts, in this order: Raw Material
 * Defect, Output Defect, Machine Defect. Purely presentational (no API, no
 * DB) — but the filter chips DO apply to them.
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
// '2026-11-09' → 'Mon, Nov 9' — a date group's heading.
function formatDateHeading(dateKey) {
  const date = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateKey;
  return date.toLocaleDateString('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

// Two-letter initials for a labourer's avatar circle.
function initials(name) {
  return String(name ?? '')
    .split(' ')
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/**
 * The SHARED defectReports collection grouped date-wise, newest first.
 * Defensive: one malformed record is skipped, never fatal.
 */
function buildRows() {
  let reports;
  try {
    reports = getDefectReports();
  } catch {
    reports = [];
  }
  const list = Array.isArray(reports) ? reports.filter(Boolean) : [];
  return groupDefectReportsByDate(list).map((group) => ({
    dateKey: group.dateKey,
    rows: group.rows.map((report, index) => ({
      id: String(report.id ?? `def-${index}`),
      labourId: report.labourId ?? '',
      name: report.labourName || report.labourId || '',
      type: report.type ?? '',
      at: report.time ?? '',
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

  // The defect feed — LIVE via the sync bridge.
  const [groups, setGroups] = useState(buildRows);
  useStorageSync(() => setGroups(buildRows()), DB_KEY);

  // The active filter chip: 'all' or one of the report types.
  const [filter, setFilter] = useState('all');

  // Transient toast after a status change.
  const [toast, setToast] = useState(null);

  // The demo alert whose image is open in the full-screen preview (or null).
  const [preview, setPreview] = useState(null);

  /* ### sos-feed */
  //   { status: 'loading' | 'ready' | 'error', groups: [<date groups>] }
  const [sosFeed, setSosFeed] = useState({ status: 'loading', groups: [] });
  const [sosReloadToken, setSosReloadToken] = useState(0);
  const sosRequestRef = useRef(0);

  // Session-local SOS status changes: alert id → 'acknowledged' | 'resolved'.
  const [sosOverrides, setSosOverrides] = useState({});

  useEffect(() => {
    const requestId = sosRequestRef.current + 1;
    sosRequestRef.current = requestId;

    // LIVE API: fetchEmergencyAlerts()
    fetchDemoEmergencyAlerts()
      .then((records) => {
        if (sosRequestRef.current !== requestId) return;
        const rows = (Array.isArray(records) ? records : [])
          .map(toRow)
          .filter(Boolean);
        setSosFeed({ status: 'ready', groups: groupRows(rows) });
      })
      .catch((error) => {
        if (sosRequestRef.current !== requestId) return;
        console.error('[suab] SOS alerts fetch failed:', error);
        setSosFeed({ status: 'error', groups: [] });
      });
  }, [sosReloadToken]);

  // Close the image preview with the Escape key.
  useEffect(() => {
    if (!preview) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') setPreview(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview]);

  /* ### actions */
  function act(row, status) {
    setDefectReportStatus(row.id, status);
    setGroups(buildRows());
    setToast(
      status === 'resolved'
        ? t('supAlertToastResolved')
        : t('supAlertToastAcknowledged'),
    );
  }

  function actSos(row, status) {
    setSosOverrides((current) => ({ ...current, [row.id]: status }));
    setToast(
      status === 'resolved'
        ? t('sosScreenToastResolved')
        : t('sosScreenToastAcknowledged'),
    );
  }

  function retrySos() {
    setSosFeed({ status: 'loading', groups: [] });
    setSosReloadToken((token) => token + 1);
  }

  /* ### render */
  const effectiveSosStatus = (row) => sosOverrides[row.id] ?? row.status;

  // Resolved SOS alerts drop off for this session; empty date groups too.
  const visibleSosGroups = sosFeed.groups
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => effectiveSosStatus(row) !== 'resolved'),
    }))
    .filter((group) => group.rows.length > 0);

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

  // The type badge — its own element so it sits in the card's tag row.
  const typeBadge = (type) => (
    <span className={`supal__type supal__type--${type || 'output-errors'}`}>
      {typeIcon(type)}
      {typeLabel(type)}
    </span>
  );

  // Chip order matches the demo cards: Raw Material, Output, Machine.
  const filters = [
    { id: 'all', label: t('supAlertFilterAll') },
    { id: TYPE_MATERIAL, label: t('supAlertTypeMaterial') },
    { id: TYPE_OUTPUT, label: t('supAlertTypeOutput') },
    { id: TYPE_MACHINE, label: t('supAlertTypeMachine') },
  ];

  const matchesFilter = (type) => filter === 'all' || type === filter;

  const visibleDemoAlerts = DEMO_ALERTS.filter((alert) => matchesFilter(alert.type));

  const visibleGroups = groups
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => matchesFilter(row.type)),
    }))
    .filter((group) => group.rows.length > 0);

  // Nav badge — unresolved defect reports + unresolved SOS alerts.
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

      <main className="supal__body">
        {/* 1. SOS emergencies — rendered first. */}
        <section className="supal__sos-section">
          <h2 className="supal__section-heading supal__section-heading--sos">
            {t('supAlertSosHeading')}
          </h2>

          {sosFeed.status === 'loading' && (
            <div className="supal__state" role="status">
              <span className="loc-spinner" aria-hidden="true" />
              <p className="supal__state-text">{t('supAlertSosLoading')}</p>
            </div>
          )}

          {sosFeed.status === 'error' && (
            <div className="supal__state">
              <p className="supal__state-text">{t('supAlertSosError')}</p>
              <PrimaryButton onClick={retrySos}>
                {t('supAlertSosRetry')}
              </PrimaryButton>
            </div>
          )}

          {sosFeed.status === 'ready' &&
            (visibleSosGroups.length === 0 ? (
              <p className="supal__empty">{t('supAlertSosEmpty')}</p>
            ) : (
              visibleSosGroups.map((group) => (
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

        {/* 2. Filter chips — All / Raw Material / Output / Machine. */}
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

        {/* 3. Reported issues (demo alerts). */}
        {visibleDemoAlerts.length > 0 && (
          <section className="supal__demo" aria-label={t('supAlertDemoHeading')}>
            <h2 className="supal__section-heading">{t('supAlertDemoHeading')}</h2>

            {visibleDemoAlerts.map((alert) => (
              <article key={alert.id} className="supal__card supal__card--demo">
                {/* Head — avatar + name, ID and machine number. */}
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
                </div>

                {/* Tag row — type badge + machine chip. */}
                <div className="supal__tags">
                  {typeBadge(alert.type)}
                  <span className="supal__thumb supal__thumb--photo supal__tag">
                    <WrenchIcon size={13} aria-hidden="true" />
                    {t('allotMachineNo')} {alert.machineNo}
                  </span>
                </div>

                {/* Image — tap to open the full-screen preview. */}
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

                {/* Voice note — native player, full card width. */}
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
        )}

        {/* 4. Defect reports — live, filtered by the chosen chip. */}
        {visibleGroups.length > 0 && (
          <>
            <h2 className="supal__section-heading">
              {t('supAlertDefectsHeading')}
            </h2>

            {visibleGroups.map((group) => (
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
                          {initials(row.name)}
                        </span>
                        <span className="supal__who">
                          <strong>{row.name}</strong>
                          <small>
                            {row.labourId}
                            {row.at ? ` · ${row.at}` : ''}
                          </small>
                        </span>
                      </div>

                      {/* Tag row — type badge + attachment chip (the picked
                          file is not uploaded yet, so it stays a label). */}
                      <div className="supal__tags">
                        {typeBadge(row.type)}
                        {row.attachment ? (
                          <span className="supal__thumb supal__thumb--photo supal__tag">
                            <CameraIcon size={13} aria-hidden="true" />
                            {row.attachment.name || t('supAlertPhoto')}
                          </span>
                        ) : null}
                      </div>

                      <div className="supal__meta">
                        {row.voiceNote ? (
                          <audio
                            className="supal__audio-player"
                            controls
                            preload="none"
                            src={row.voiceNote}
                          />
                        ) : (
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
            ))}
          </>
        )}

        {/* Empty state — nothing matches the chosen chip. */}
        {visibleDemoAlerts.length === 0 && visibleGroups.length === 0 && (
          <p className="supal__empty">{t('supAlertEmpty')}</p>
        )}
      </main>

      <SupervisorBottomNav
        active="alerts"
        onHome={onBack}
        onReports={onOpenReports}
        alertsBadge={unresolvedCount}
      />

      <Toast message={toast} onClose={() => setToast(null)} />

      {/* Full-screen image preview — backdrop, close button or Escape. */}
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
