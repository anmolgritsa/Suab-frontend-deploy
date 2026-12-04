/**
 * SupervisorReportsScreen.jsx — "Reports" (supervisor workflow).
 *
 * DEMO MODE: this version does NOT call the supervisor API. The response of
 *
 *   GET /supervisor/work-history
 *
 * is embedded below as DEMO_RESPONSE. To go back to live data, delete the
 * demo block and restore the original import:
 *
 *   import { fetchWorkHistory, SUPERVISOR_ERROR }
 *     from '../utils/supervisorApi.js';
 *
 * Opened from the Supervisor dashboard's bottom-nav "Reports" tab
 * (App.jsx routes Employee ID 9977 here). Shows the labourers' submitted
 * work history, filtered to the chosen day:
 *
 *   1. top bar      SUAB company logo + language dropdown
 *   2. back chip    round back button → the supervisor dashboard
 *   3. title        "Reports" + one-line hint
 *   4. date field   shows the chosen day as DD-MM-YYYY with a chevron; a
 *                   transparent native date input sits on top, so a tap
 *                   anywhere opens the OS date picker (defaults to
 *                   3 Dec 2026 in this demo; use today's date for live data)
 *   5. count        "N REPORTS" — how many submissions that day
 *   6. cards        one collapsible card per submission that day —
 *                   initials avatar, labour name, employee code, machine
 *                   number, a round eye badge and a chevron; expanding
 *                   reveals the assignment (title + status chip), the metric
 *                   chips (target, successful, rejected, reusable), the
 *                   product type, the labourer's notes and the attachment
 *   7. bottom nav   the shared SupervisorBottomNav — Reports is active,
 *                   Home returns to the dashboard, Alerts opens the
 *                   alerts screen
 *
 * Loading / empty / error states reuse the Supervisor Attendance screen's
 * pattern (spinner + message + retry button) with this screen's palette.
 * Records group by the local day of `submitted_at`, newest first; one
 * malformed record is skipped, never fatal.
 *
 * i18n keys used: supRepBack, supRepTitle, supRepSub, supRepDateLabel,
 * supRepLoading, supRepError, supRepRetry, supRepNoData, supRepExpand,
 * supRepCollapse, supRepTarget, supRepSuccess, supRepRejected,
 * supRepReusable, supRepAttachment, and NEW: supRepReport (singular,
 * "Report") and supRepReports (plural, "Reports").
 *
 * Props:
 *  - onBack()         return to the Supervisor dashboard
 *  - onOpenAlerts()   open the "Emergency Alerts" screen (App.jsx routes
 *                     to 'supervisor-alerts')
 */

import { useEffect, useRef, useState } from 'react';
import BrandLogo from '../components/BrandLogo.jsx';
import LanguageDropdown from '../components/LanguageDropdown.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SupervisorBottomNav from '../components/SupervisorBottomNav.jsx';
import { useI18n } from '../i18n.jsx';
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  EyeIcon,
  PackageIcon,
  RefreshIcon,
  TargetIcon,
  XIcon,
} from '../components/icons.jsx';

/* ### demo-data */
// The sample API response (GET /supervisor/work-history).
const DEMO_RESPONSE = {
  data: [
    {
      id: 'a91d1837-8c30-425c-8111-4e1c9ca0c25e',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 2,
      quantity_rejected: 2,
      quantity_reusable: 2,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-03T10:13:49.449605+00:00',
    },
    {
      id: 'cb044973-f2b7-475b-a764-b15208254b40',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 4,
      quantity_rejected: 2,
      quantity_reusable: 2,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-03T07:34:38.602173+00:00',
    },
    {
      id: 'e20280db-8a33-4fe8-add9-d28862622c83',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-03T06:21:55.690859+00:00',
    },
    {
      id: '91d747b8-dcb2-45e8-80b8-7e2d763fc3e6',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 2,
      quantity_rejected: 3,
      quantity_reusable: 2,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-02T09:40:35.948133+00:00',
    },
    {
      id: 'edbcecbb-231a-4e45-b937-a4ecdabac9bd',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 2,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-02T08:16:21.716037+00:00',
    },
    {
      id: '0e76179c-b7ab-4cc4-8e04-4cc53dc76a3d',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-02T08:11:56.094328+00:00',
    },
    {
      id: '4fb8996c-d838-410c-b368-13418b1201d4',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-02T08:10:13.434831+00:00',
    },
    {
      id: '203629d3-a09b-42a1-9e3f-a64b02e25ea1',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-02T07:59:42.24761+00:00',
    },
    {
      id: 'f7587232-1658-4d65-abc0-bfd6d92872f9',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-02T07:48:55.11616+00:00',
    },
    {
      id: 'd8e65778-e5fd-49d9-9ba2-8dcb0194a0a0',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 2,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-02T07:37:14.509884+00:00',
    },
    {
      id: 'db80d49e-dbb1-4b49-9ad4-af7c1b52e49e',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-01T12:01:16.765162+00:00',
    },
    {
      id: '4f3ed6c2-2fae-4052-8b8b-fc04633a071f',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: {
        id: 'a8522eb2-0928-4a91-bafb-775fe6e32899',
        title: 'Stainless Steel Welded Pipes',
        machine_number: null,
        product_type: null,
        quantity_target: 2000,
        status: 'in_progress',
      },
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-01T11:57:20.096384+00:00',
    },
    {
      id: '42bb9a24-dd55-429d-b25a-8189942dc06d',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: null,
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-01T06:58:56.756814+00:00',
    },
    {
      id: '8719868f-381c-4581-8a89-40cd83de5161',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: null,
      quantity_successful: 4,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-12-01T06:23:32.796789+00:00',
    },
    {
      id: '0d5d96b8-550e-4e7c-89c9-11857805ca70',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: null,
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-11-26T12:38:05.519351+00:00',
    },
    {
      id: 'ba2a3257-917f-495c-9986-a73ad2b4c048',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: null,
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-11-26T07:29:34.099999+00:00',
    },
    {
      id: 'a8e8feaa-9d71-49f8-8686-1ffb362fef97',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: null,
      quantity_successful: 1,
      quantity_rejected: 1,
      quantity_reusable: 1,
      attachment_url: null,
      notes: null,
      submitted_at: '2026-11-26T07:06:06.55726+00:00',
    },
    {
      id: '5be1dcb5-3a8e-4d44-b48f-3ce993895c68',
      labour: { id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9', name: 'Ramesh Kumar', employee_code: 'LAB001' },
      assignment: null,
      quantity_successful: 100,
      quantity_rejected: 5,
      quantity_reusable: 10,
      attachment_url: 'https://example.com/work-image.jpg',
      notes: 'Production completed',
      submitted_at: '2026-11-26T06:13:43.651346+00:00',
    },
  ],
};

// Stand-in for fetchWorkHistory(): resolves with the demo records after a
// short delay so the loading state still shows. No network request is made.
function fetchDemoWorkHistory() {
  return new Promise((resolve) => {
    setTimeout(() => resolve(DEMO_RESPONSE.data), 400);
  });
}
/* ### endsection */

// Avatar accent colors, cycled across the cards (the same soft palette the
// dashboard's action cards use).
const AVATAR_COLORS = ['blue', 'green', 'amber', 'purple', 'coral'];

// Assignment status → the status chip's color variant (unknown → blue).
const STATUS_STYLES = {
  assigned: 'blue',
  in_progress: 'amber',
  completed: 'green',
};

// The day the screen opens on (3 Dec 2026), as YYYY-MM-DD.
// Demo only — for live data, switch the initial state back to todayStr().
const DEFAULT_DATE = '2026-12-03';

const pad = (n) => String(n).padStart(2, '0');

// Today's date as a YYYY-MM-DD string (the native date input's format).
function todayStr() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// An ISO timestamp → its LOCAL day as 'YYYY-MM-DD' (null when unparseable).
function dayKeyOf(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// 'YYYY-MM-DD' → 'DD-MM-YYYY' for the date field's display ('' stays '').
function displayDate(value) {
  const [y, m, d] = String(value || '').split('-');
  return y && m && d ? `${d}-${m}-${y}` : '';
}

/**
 * One work-history record → a card row. Defensive: a record missing
 * its labour/assignment objects still renders with '—' placeholders.
 */
function toRow(record, index) {
  const labour = record?.labour ?? {};
  const assignment = record?.assignment ?? {};
  const status = assignment.status ?? null;
  const time = new Date(record?.submitted_at).getTime();
  return {
    id: record?.id ?? `wh-${index}`,
    name: labour.name || '—',
    code: labour.employee_code || '',
    machine: assignment.machine_number || null,
    title: assignment.title || '',
    productType: assignment.product_type || '',
    status,
    statusClass: STATUS_STYLES[status] ?? 'blue',
    target: assignment.quantity_target ?? null,
    successful: record?.quantity_successful ?? 0,
    rejected: record?.quantity_rejected ?? 0,
    reusable: record?.quantity_reusable ?? 0,
    notes: record?.notes || null,
    attachmentUrl: record?.attachment_url || null,
    dateKey: dayKeyOf(record?.submitted_at),
    submittedAt: Number.isNaN(time) ? 0 : time,
    color: AVATAR_COLORS[index % AVATAR_COLORS.length],
  };
}

/* ### screen */
export default function SupervisorReportsScreen({ onBack, onOpenAlerts }) {
  /* ### state */
  const { t } = useI18n();

  // The loaded work history:
  //   { status: 'loading' | 'ready' | 'error', rows: [<card rows>] }
  const [history, setHistory] = useState({ status: 'loading', rows: [] });

  // Bumped by the retry button so the load effect re-runs.
  const [reloadToken, setReloadToken] = useState(0);

  // Only the latest request may apply its result.
  const requestRef = useRef(0);

  // The native date input — opened programmatically on tap.
  const dateInputRef = useRef(null);

  // Which card is expanded (null = all collapsed).
  const [expandedId, setExpandedId] = useState(null);

  // The selected day as a YYYY-MM-DD string. Defaults to 3 Dec 2026 (demo).
  const [dateStr, setDateStr] = useState(DEFAULT_DATE);

  /* ### fetch */
  useEffect(() => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    fetchDemoWorkHistory()
      .then((records) => {
        if (requestRef.current !== requestId) return;
        const rows = (Array.isArray(records) ? records : [])
          .map((record, index) => {
            try {
              return toRow(record, index);
            } catch {
              return null; // one malformed record is skipped, never fatal
            }
          })
          .filter(Boolean);
        setHistory({ status: 'ready', rows });
      })
      .catch(() => {
        if (requestRef.current !== requestId) return;
        setHistory({ status: 'error', rows: [] });
      });
  }, [reloadToken]);

  /* ### helpers */
  function initials(name) {
    return name
      .split(' ')
      .map((part) => part[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  function retry() {
    setHistory({ status: 'loading', rows: [] });
    setReloadToken((token) => token + 1);
  }

  // Open the OS date picker wherever the field is tapped (some desktop
  // browsers only open it from the input's own icon otherwise).
  function openPicker() {
    try {
      dateInputRef.current?.showPicker?.();
    } catch {
      /* older browsers: the transparent input still receives the tap */
    }
  }

  function changeDate(value) {
    if (!value) return; // the native "clear" button — keep the last day
    setDateStr(value);
    setExpandedId(null);
  }

  /* ### derived */
  // The chosen day's rows, newest submission first.
  const dayRows =
    history.status === 'ready'
      ? history.rows
          .filter((row) => row.dateKey === dateStr)
          .sort((a, b) => b.submittedAt - a.submittedAt)
      : [];

  return (
    <div className="home suprep">
      <header className="home__topbar">
        <BrandLogo />
        <LanguageDropdown />
      </header>

      <button
        type="button"
        className="back-button home__back"
        aria-label={t('supRepBack')}
        onClick={onBack}
      >
        <ArrowLeftIcon size={18} aria-hidden="true" />
        <span>{t('supRepBack')}</span>
      </button>

      <h1 className="screen__title">{t('supRepTitle')}</h1>
      <p className="screen__subtitle">{t('supRepSub')}</p>

      <main className="suprep__body">
        {/* Date field — DD-MM-YYYY + chevron; the transparent native input
            on top opens the picker. */}
        <label className="suprep__date" onClick={openPicker}>
          <CalendarIcon size={20} aria-hidden="true" />
          <span className="suprep__date-value" aria-hidden="true">
            {displayDate(dateStr)}
          </span>
          <ChevronDownIcon size={18} className="suprep__date-chevron" aria-hidden="true" />
          <input
            ref={dateInputRef}
            type="date"
            value={dateStr}
            max={todayStr()}
            aria-label={t('supRepDateLabel')}
            onChange={(event) => changeDate(event.target.value)}
          />
        </label>

        {history.status === 'loading' && (
          <div className="suprep__state" role="status">
            <span className="loc-spinner" aria-hidden="true" />
            <p className="suprep__state-text">{t('supRepLoading')}</p>
          </div>
        )}

        {history.status === 'error' && (
          <div className="suprep__state">
            <p className="suprep__state-text">{t('supRepError')}</p>
            <PrimaryButton onClick={retry}>{t('supRepRetry')}</PrimaryButton>
          </div>
        )}

        {history.status === 'ready' &&
          (dayRows.length > 0 ? (
            <section className="suprep__section">
              {/* Count label — "3 REPORTS". */}
              <p className="suprep__count" aria-live="polite">
                {dayRows.length}{' '}
                {dayRows.length === 1 ? t('supNavReports') : t('supNavReports')}
              </p>

              <ul className="suprep__list">
                {dayRows.map((row) => {
                  const open = expandedId === row.id;
                  return (
                    <li key={row.id} className="suprep__card">
                      <button
                        type="button"
                        className="suprep__head"
                        aria-expanded={open}
                        onClick={() =>
                          setExpandedId((current) => (current === row.id ? null : row.id))
                        }
                      >
                        <span
                          className={`suprep__avatar suprep__avatar--${row.color}`}
                          aria-hidden="true"
                        >
                          {initials(row.name)}
                        </span>
                        <span className="suprep__text">
                          <strong>{row.name}</strong>
                          <small>
                            {row.code}
                            {row.machine ? ` · ${row.machine}` : ''}
                          </small>
                        </span>
                        <span className="suprep__view">
                          <span className="suprep__eye" aria-hidden="true">
                            <EyeIcon size={18} />
                          </span>
                          <ChevronDownIcon
                            size={18}
                            className="suprep__chevron"
                            aria-hidden="true"
                          />
                          <span className="sr-only">
                            {open ? t('supRepCollapse') : t('supRepExpand')}
                          </span>
                        </span>
                      </button>

                      {open && (
                        <div className="suprep__detail">
                          <p className="suprep__job">
                            <strong>{row.title || '—'}</strong>
                            {row.status && (
                              <span
                                className={`suprep__status suprep__status--${row.statusClass}`}
                              >
                                {String(row.status).replace(/_/g, ' ')}
                              </span>
                            )}
                          </p>

                          <div className="suprep__metrics">
                            <div className="suprep__metric suprep__metric--blue">
                              <TargetIcon size={18} aria-hidden="true" />
                              <strong>{row.target ?? '—'}</strong>
                              <small>{t('supRepTarget')}</small>
                            </div>
                            <div className="suprep__metric suprep__metric--green">
                              <CheckCircleIcon size={18} aria-hidden="true" />
                              <strong>{row.successful}</strong>
                              <small>{t('supRepSuccess')}</small>
                            </div>
                            <div className="suprep__metric suprep__metric--coral">
                              <XIcon size={18} aria-hidden="true" />
                              <strong>{row.rejected}</strong>
                              <small>{t('supRepRejected')}</small>
                            </div>
                            <div className="suprep__metric suprep__metric--amber">
                              <RefreshIcon size={18} aria-hidden="true" />
                              <strong>{row.reusable}</strong>
                              <small>{t('supRepReusable')}</small>
                            </div>
                          </div>

                          {row.productType && (
                            <p className="suprep__meta">
                              <PackageIcon size={14} aria-hidden="true" />
                              <span>{row.productType}</span>
                            </p>
                          )}
                          {row.notes && (
                            <p className="suprep__meta suprep__meta--notes">{row.notes}</p>
                          )}
                          {row.attachmentUrl && (
                            <a
                              className="suprep__attach"
                              href={row.attachmentUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {t('supRepAttachment')}
                            </a>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : (
            <p className="suprep__empty">{t('supRepNoData')}</p>
          ))}
      </main>

      <SupervisorBottomNav active="reports" onHome={onBack} onAlerts={onOpenAlerts} />
    </div>
  );
}
