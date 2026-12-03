/**
 * SupervisorAttendanceScreen.jsx — "Attendance" (supervisor workflow).
 *
 * DEMO MODE: this version does NOT call the Supabase edge function. The
 * response of
 *
 *   GET {VITE_SUPABASE_URL}/functions/v1/supervisor/labourers-checkin
 *       ?date=YYYY-MM-DD
 *
 * is embedded below as DEMO_RESPONSE (the 2026-12-03 sample). To go back to
 * live data, delete the demo block and restore the original import:
 *
 *   import { fetchLabourersCheckIn, SUPERVISOR_ERROR }
 *     from '../utils/supervisorApi.js';
 *
 * Opened from the Supervisor dashboard's "Attendance" action card
 * (App.jsx routes the supervisor here). Shows who checked in on a chosen
 * day. The sheet is loaded when the page opens and whenever the selected
 * day changes. No polling, no automatic refresh.
 *
 * Layout (unchanged):
 *   1. top bar      SUAB company logo + language dropdown
 *   2. back chip    round back button → the supervisor dashboard
 *   3. title        "Attendance" + one-line hint
 *   4. date strip   prev/next arrows + a horizontal strip of day chips
 *                   (defaults to today; tap a chip to jump to that day)
 *   5. stat chips   Total Present + Total Employees (the API's summary)
 *   6. roster       one row per labourer — initials avatar, name, ID and
 *                   check-in time (clock icon, green) when present, or a
 *                   muted "Not Present" badge when absent
 *   7. bottom nav   the shared SupervisorBottomNav — Home is active,
 *                   Reports opens the reports screen, Alerts opens the
 *                   alerts screen
 *
 * Loading / empty / error states reuse the Machine Allotment screen's
 * pattern (spinner + message + retry button) with this screen's palette.
 *
 * Props:
 *  - onBack()         return to the Supervisor dashboard
 *  - onOpenReports()  open the "Reports" screen (App.jsx routes to
 *                     'supervisor-reports')
 *  - onOpenAlerts()   open the "Emergency Alerts" screen (App.jsx routes
 *                     to 'supervisor-alerts')
 */

import { useEffect, useRef, useState } from 'react';
import BrandLogo from '../components/BrandLogo.jsx';
import LanguageDropdown from '../components/LanguageDropdown.jsx';
import PrimaryButton from '../components/PrimaryButton.jsx';
import SupervisorBottomNav from '../components/SupervisorBottomNav.jsx';
import { useI18n } from '../i18n.jsx';
import { formatTime12h, todayKey } from '../utils/storage.js';
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
} from '../components/icons.jsx';

/* ### demo-data */
// The sample API response (GET .../supervisor/labourers-checkin?date=2026-12-03).
const DEMO_RESPONSE = {
  data: [
    {
      id: 'd76c9baa-8457-44cd-a8e6-27af54569fd9',
      labour_name: 'Ramesh Kumar',
      employee_code: 'LAB001',
      phone: '919876540010',
      date: '2026-12-03',
      check_in: '2026-12-03T06:09:01.523+00:00',
      check_out: '',
      status: 'present',
      attendance_id: 'c32bfd05-295a-4328-97ae-7cdf1db4589e',
    },
    {
      id: '09975b3d-d5ff-4580-a764-a51e05748f0f',
      labour_name: 'Amit Sharma',
      employee_code: 'LAB002',
      phone: '9876540011',
      date: '2026-12-03',
      check_in: '',
      check_out: '',
      status: null,
      attendance_id: null,
    },
    {
      id: 'd62ced45-7143-4853-bc5e-b8c0cb583115',
      labour_name: 'Sunita Devi',
      employee_code: 'LAB003',
      phone: '9876540012',
      date: '2026-12-03',
      check_in: '',
      check_out: '',
      status: null,
      attendance_id: null,
    },
    {
      id: 'c090a751-1fbd-42cb-b887-6360eecda0f9',
      labour_name: 'Vijay Singh',
      employee_code: 'LAB004',
      phone: '9876540013',
      date: '2026-12-03',
      check_in: '',
      check_out: '',
      status: null,
      attendance_id: null,
    },
    {
      id: 'ea22d6c3-102a-4f9a-88a9-757d987d5e9b',
      labour_name: 'Pooja Patel',
      employee_code: 'LAB005',
      phone: '9876540014',
      date: '2026-12-03',
      check_in: '',
      check_out: '',
      status: null,
      attendance_id: null,
    },
  ],
  summary: {
    date: '2026-12-03',
    total_labourers: 5,
    checked_in: 1,
    not_checked_in: 4,
  },
};

// Stand-in for fetchLabourersCheckIn(date): resolves with the demo response
// after a short delay so the loading state still shows. The sample holds
// check-ins for 2026-12-03 only; every other day returns the same labourers
// with no attendance records.
function fetchDemoLabourers(date) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const isSampleDay = date === DEMO_RESPONSE.summary.date;
      const labourers = DEMO_RESPONSE.data.map((record) =>
        isSampleDay
          ? record
          : {
              ...record,
              date,
              check_in: '',
              check_out: '',
              status: null,
              attendance_id: null,
            },
      );
      const summary = isSampleDay
        ? DEMO_RESPONSE.summary
        : {
            date,
            total_labourers: labourers.length,
            checked_in: 0,
            not_checked_in: labourers.length,
          };
      resolve({
        labourers,
        // Mapped to the { total, present, absent } shape this screen reads.
        summary: {
          total: summary.total_labourers,
          present: summary.checked_in,
          absent: summary.not_checked_in,
        },
      });
    }, 400);
  });
}
/* ### endsection */

/* ### data-helpers */
// Avatar accent colors, cycled across the roster (the same soft palette the
// dashboard's action cards use).
const AVATAR_COLORS = ['blue', 'green', 'amber', 'purple', 'coral'];

// How many days the strip shows, ending at today.
const STRIP_DAYS = 7;

// A Date stamped at LOCAL midnight → the API's 'YYYY-MM-DD' day key.
function dateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// The API day key for a strip offset (0 = today, -1 = yesterday).
function keyForOffset(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return offset === 0 ? todayKey() : dateKey(date);
}

/**
 * One API labourer record → a roster row. Present when the API reports the
 * 'present' status or any check-in timestamp (the API uses null for "no
 * attendance yet today" and '' on days with no record at all); the check-in
 * time renders in the device's 12-hour format, exactly like the old local
 * records did.
 */
function toRow(record, index) {
  const present = record?.status === 'present' || Boolean(record?.check_in);
  return {
    id: record?.employee_code || record?.id || String(index),
    name: record?.labour_name || '—',
    color: AVATAR_COLORS[index % AVATAR_COLORS.length],
    present,
    checkInAt: present && record?.check_in ? formatTime12h(record.check_in) : '',
  };
}
/* ### endsection */

/* ### screen */
export default function SupervisorAttendanceScreen({
  onBack,
  onOpenReports,
  onOpenAlerts,
}) {
  /* ### state */
  const { t } = useI18n();

  // Day offset from today for the selected date (0 = today, -1 = yesterday).
  const [dayOffset, setDayOffset] = useState(0);

  // The state for the selected day:
  //   { status: 'loading' | 'ready' | 'empty' | 'error',
  //     labourers: [<roster rows>], summary: { total, present, absent } | null }
  // 'empty' is a response with no labourers at all; 'error' covers a failed
  // load.
  const [sheet, setSheet] = useState({
    status: 'loading',
    labourers: [],
    summary: null,
  });

  // Bumped by the retry button so the fetch effect re-runs for the same day.
  const [reloadToken, setReloadToken] = useState(0);

  // Guards against a slow earlier response overwriting a newer day's sheet:
  // only the latest request may apply its result.
  const requestRef = useRef(0);

  /* ### fetch */
  // Load the selected day (demo data here). Runs on mount, on every day
  // change and on retry. No polling, no automatic refresh. The 'loading'
  // reset itself lives in the event handlers (chooseDay / retry) and the
  // initial state — not here.
  useEffect(() => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;

    fetchDemoLabourers(keyForOffset(dayOffset))
      .then(({ labourers, summary }) => {
        if (requestRef.current !== requestId) return; // a newer day was picked
        const rows = labourers.map(toRow);
        setSheet({
          status: rows.length > 0 ? 'ready' : 'empty',
          labourers: rows,
          summary,
        });
      })
      .catch(() => {
        if (requestRef.current !== requestId) return;
        setSheet({ status: 'error', labourers: [], summary: null });
      });
  }, [dayOffset, reloadToken]);

  /* ### helpers */
  // Two-letter initials for a labourer's avatar circle (same helper as the
  // assign screen).
  function initials(name) {
    return name
      .split(' ')
      .map((part) => part[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();
  }

  // Switch the displayed day: reset to the loading sheet and let the fetch
  // effect re-run for that date. The strip never moves into the future past
  // today.
  function chooseDay(nextOffset) {
    setDayOffset(Math.min(nextOffset, 0));
    setSheet({ status: 'loading', labourers: [], summary: null });
  }

  // Retry the failed fetch for the selected day: back to loading, then the
  // fetch effect re-runs (same day, same token refresh behaviour).
  function retry() {
    setSheet({ status: 'loading', labourers: [], summary: null });
    setReloadToken((token) => token + 1);
  }

  // The strip of day chips: STRIP_DAYS days ending today. Each chip knows
  // its offset so the sheet can be re-fetched when tapped.
  const today = new Date();
  const days = Array.from({ length: STRIP_DAYS }, (_, index) => {
    const offset = index - (STRIP_DAYS - 1);
    const date = new Date(today);
    date.setDate(today.getDate() + offset);
    return {
      offset,
      name: date.toLocaleDateString('en', { weekday: 'short' }),
      num: date.getDate(),
    };
  });

  // Stat chips: the summary when one was sent, else counted from the rows
  // themselves. Shown once the sheet has data (ready or empty).
  const totalEmployees =
    sheet.summary?.total ?? sheet.labourers.length;
  const totalPresent =
    sheet.summary?.present ??
    sheet.labourers.filter((row) => row.present).length;
  const showStats = sheet.status === 'ready' || sheet.status === 'empty';

  /* ### render */
  return (
    <div className="home supat">
      <header className="home__topbar">
        <BrandLogo />
        <LanguageDropdown />
      </header>

      <button
        type="button"
        className="back-button home__back"
        aria-label={t('supAttBack')}
        onClick={onBack}
      >
        <ArrowLeftIcon size={18} aria-hidden="true" />
        <span>{t('supAttBack')}</span>
      </button>

      <h1 className="screen__title">{t('supAttTitle')}</h1>
      <p className="screen__subtitle">{t('supAttSub')}</p>

      <main className="supat__body">
        {/* Date switcher — prev/next arrows + a strip of day chips. Each
            tap re-loads that day's sheet. */}
        <div className="supat__dates">
          <button
            type="button"
            className="supat__arrow"
            aria-label={t('supAttPrevDay')}
            onClick={() => chooseDay(dayOffset - 1)}
          >
            <ChevronLeftIcon size={18} aria-hidden="true" />
          </button>
          <div className="supat__strip">
            {days.map((day) => (
              <button
                key={day.offset}
                type="button"
                className={
                  'supat__day'
                  + (day.offset === dayOffset ? ' supat__day--on' : '')
                  + (day.offset === 0 ? ' supat__day--today' : '')
                }
                onClick={() => chooseDay(day.offset)}
              >
                <span className="supat__day-name">{day.name}</span>
                <span className="supat__day-num">{day.num}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            className="supat__arrow"
            aria-label={t('supAttNextDay')}
            disabled={dayOffset >= 0}
            onClick={() => chooseDay(Math.min(dayOffset + 1, 0))}
          >
            <ChevronRightIcon size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Day summary — Total Present / Total Employees counts. */}
        {showStats && (
          <div className="supat__summary">
            <div className="supat__stat supat__stat--present">
              <span className="supat__stat-value">{totalPresent}</span>
              <span className="supat__stat-label">{t('supAttTotalPresent')}</span>
            </div>
            <div className="supat__stat supat__stat--total">
              <span className="supat__stat-value">{totalEmployees}</span>
              <span className="supat__stat-label">{t('supAttTotalEmployees')}</span>
            </div>
          </div>
        )}

        {/* Loading / empty / error states — the roster renders only with
            data (same pattern as the Machine Allotment screen). */}
        {sheet.status === 'loading' && (
          <div className="supat__state" role="status">
            <span className="loc-spinner" aria-hidden="true" />
            <p className="supat__state-text">{t('supAttLoading')}</p>
          </div>
        )}

        {sheet.status === 'empty' && (
          <div className="supat__state">
            <p className="supat__state-text">{t('supAttEmpty')}</p>
          </div>
        )}

        {sheet.status === 'error' && (
          <div className="supat__state">
            <p className="supat__state-text">{t('supAttError')}</p>
            <PrimaryButton onClick={retry}>{t('supAttRetry')}</PrimaryButton>
          </div>
        )}

        {sheet.status === 'ready' && (
          <ul className="supat__list">
            {sheet.labourers.map((row) => (
              <li key={row.id} className="supat__row">
                <span
                  className={`supat__avatar supat__avatar--${row.color}`}
                  aria-hidden="true"
                >
                  {initials(row.name)}
                </span>
                <span className="supat__text">
                  <strong>{row.name}</strong>
                  <small>{row.id}</small>
                </span>
                {row.present ? (
                  /* Check-in time — clock icon + green text. */
                  <span className="supat__time">
                    <ClockIcon size={14} aria-hidden="true" />
                    {row.checkInAt}
                  </span>
                ) : null}
                <span
                  className={
                    row.present
                      ? 'supat__badge supat__badge--on'
                      : 'supat__badge supat__badge--off'
                  }
                >
                  {row.present ? (
                    <CheckCircleIcon size={12} aria-hidden="true" />
                  ) : (
                    <ClockIcon size={12} aria-hidden="true" />
                  )}
                  {row.present ? t('supAttPresent') : t('supAttNotPresent')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </main>

      {/* Bottom tab navigation — Home is active; Reports and Alerts open
          their screens. */}
      <SupervisorBottomNav
        active="home"
        onHome={onBack}
        onReports={onOpenReports}
        onAlerts={onOpenAlerts}
      />
    </div>
  );
}
/* ### endsection */
