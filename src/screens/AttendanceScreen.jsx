/**
 * AttendanceScreen.jsx — "Mark Attendance".
 *
 * DEMO MODE: the check-in API call (checkIn from utils/attendanceApi.js) is
 * commented out below and a demo record is used instead — no request is
 * made and no GPS fix is taken. To go back to the live check-in, restore the
 * checkIn import and swap the call in handleCheckIn (both marked "LIVE API").
 *
 * Location is validated BEFORE this screen mounts (App.jsx routes through the
 * Map API gate), so the worker is always at the factory here. Layout, top to
 * bottom:
 *
 *   1. top bar     SUAB logo + language dropdown
 *   2. greeting    "Good afternoon," + the worker's name + site chip
 *   3. clock card  today's date, the big live time, shift start / end tiles
 *   4. location    green "You are at the work site" banner
 *   5. check in    big round fingerprint button inside a soft halo
 *   6. hint        "Tap to mark your attendance"
 *   7. this week   Mon–Sat strip: done (green check) / today (blue ring) /
 *                  upcoming (dashed ring)
 *
 * All text comes from t() (see i18n.jsx); dates and times are formatted in
 * the active language.
 */

import { useEffect, useMemo, useState } from 'react'
import BrandLogo from '../components/BrandLogo.jsx'
import LanguageDropdown from '../components/LanguageDropdown.jsx'
import Toast from '../components/Toast.jsx'
import { useI18n } from '../i18n.jsx'
import { getSession } from '../utils/storage.js'
import { findUserByEmployeeId, getCurrentUser, markAttendance } from '../data/db.js'
// LIVE API: import { checkIn, CHECK_IN_ERROR } from '../utils/attendanceApi.js'
// (only the error codes are still imported — they are constants, no request)
import { CHECK_IN_ERROR } from '../utils/attendanceApi.js'

/* ###section-demo### */
// Stand-in for checkIn(): resolves with a demo attendance record whose
// check_in is "now", after a short delay so the loading state still shows.
function demoCheckIn() {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({
        status: 'present',
        check_in: new Date().toISOString(),
        check_out: '',
      })
    }, 600)
  })
}

// Demo shift timings and site — replace with the worker's real shift/site
// once the API provides them (the user record's own values win when set).
const DEMO_SHIFT_START = { h: 9, m: 0 }
const DEMO_SHIFT_END = { h: 18, m: 0 }
const DEMO_SITE_NAME = 'SUAB Factory'
/* ###endsection */

/* API error code → i18n key for the toast shown when the check-in fails. */
const CHECK_IN_TOASTS = {
  [CHECK_IN_ERROR.LOCATION]: 'attCheckInLocationOff',
  [CHECK_IN_ERROR.GEOFENCE]: 'attCheckInGeofence',
  [CHECK_IN_ERROR.API]: 'attCheckInApiError',
}

/* ---- small inline icons (no dependency on icons.jsx) ---- */
function FingerprintGlyph() {
  return (
    <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6.5 19.5c1-1.6 1.5-3.6 1.5-5.5a4 4 0 0 1 8 0c0 1.2-.1 2.4-.3 3.5" />
      <path d="M10 21c.9-2 1.3-4.4 1.3-7a.7.7 0 0 1 1.4 0c0 3-.5 5.4-1.3 7.5" />
      <path d="M3.5 15.5c.3-.9.5-2 .5-3.5a8 8 0 0 1 15.5-2.8" />
      <path d="M19.9 13.5c0 2.3-.3 4.4-.9 6.2" />
    </svg>
  )
}

function CheckGlyph({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5 10 17.5 19 7.5" />
    </svg>
  )
}

function SiteGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 21h18" />
      <path d="M5 21V9l7-5 7 5v12" />
      <path d="M10 21v-5h4v5" />
    </svg>
  )
}

function PinCheckGlyph() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
      <path d="m9 10 2 2 4-4" />
    </svg>
  )
}

/* ---- helpers ---- */

// Greeting key for the current hour.
function greetingKey(date) {
  const h = date.getHours()
  if (h < 12) return 'attGreetingMorning'
  if (h < 17) return 'attGreetingAfternoon'
  return 'attGreetingEvening'
}

// A {h, m} shift time → "9:00 AM" in the active language.
function formatShiftTime(lang, { h, m }) {
  const d = new Date()
  d.setHours(h, m, 0, 0)
  return d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' })
}

// The live clock split into "12:02" + "PM" so the period can be styled
// smaller. Locales without a day period (24-hour) get an empty suffix.
function splitClock(lang, date) {
  const parts = new Intl.DateTimeFormat(lang, {
    hour: 'numeric',
    minute: '2-digit',
  }).formatToParts(date)
  const period = parts.find((p) => p.type === 'dayPeriod')?.value ?? ''
  const time = parts
    .filter((p) => p.type !== 'dayPeriod')
    .map((p) => p.value)
    .join('')
    .trim()
  return { time, period }
}

// Mon–Sat of the current week. Each day is 'done' (before today), 'today'
// or 'upcoming'. Demo: every past working day counts as attended.
function buildWeek(now, checkedInToday) {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const monday = new Date(today)
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7))
  return Array.from({ length: 6 }, (_, i) => {
    const day = new Date(monday)
    day.setDate(monday.getDate() + i)
    let state = 'upcoming'
    if (day < today) state = 'done'
    else if (day.getTime() === today.getTime()) state = checkedInToday ? 'done' : 'today'
    return { key: day.toISOString(), date: day, state, isToday: day.getTime() === today.getTime() }
  })
}

export default function AttendanceScreen({ attendanceRecord, onCheckIn }) {
  const { lang, t } = useI18n()
  const [toast, setToast] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [now, setNow] = useState(() => new Date())

  /* Live clock, refreshed every 15s (the display shows minutes). */
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000)
    return () => clearInterval(id)
  }, [])

  // The signed-in worker (name + site for the greeting).
  const user = useMemo(() => {
    const current = getCurrentUser()
    return current
      ? findUserByEmployeeId(current.employeeId)
      : findUserByEmployeeId(getSession()?.employeeId)
  }, [])

  const checkedIn = Boolean(attendanceRecord)
  const name = user?.name || user?.fullName || ''
  const site = user?.site || user?.siteName || DEMO_SITE_NAME

  const dateLabel = now.toLocaleDateString(lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const clock = splitClock(lang, now)
  const week = buildWeek(now, checkedIn)

  /* "Check In" — uses the demo record (no API call), then syncs the local
     data layer (idempotent, one record per labour per day) and continues to
     the Machine Allotment. Re-entrant taps are ignored while in flight. */
  async function handleCheckIn() {
    if (submitting) return
    // Already checked in today: no second check-in, just continue into the
    // app (App.jsx's onCheckIn moves on to the Machine Allotment).
    if (checkedIn) {
      onCheckIn(attendanceRecord)
      return
    }
    if (!user) {
      setToast(t('attCheckInFailed'))
      return
    }
    setSubmitting(true)
    try {
      // LIVE API: const apiRecord = await checkIn()
      const apiRecord = await demoCheckIn() // demo: no API call
      const { record } = markAttendance(user, { checkInAt: apiRecord?.check_in })
      onCheckIn(record) // App.jsx stores it and moves to the Machine Allotment
    } catch (error) {
      setToast(t(CHECK_IN_TOASTS[error?.code] ?? 'attCheckInApiError'))
    } finally {
      setSubmitting(false)
    }
  }

  // "You checked in at 9:04 AM" under the button once checked in (falls back
  // to "Attendance Marked" when the record has no readable time).
  const checkInAt = new Date(
    attendanceRecord?.checkInAt ?? attendanceRecord?.check_in ?? NaN,
  )
  const checkedInLine = Number.isNaN(checkInAt.getTime())
    ? t('attMarkedTitle')
    : t('attCheckedInAtSub').replace(
        '{time}',
        checkInAt.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' }),
      )

  const buttonLabel = checkedIn
    ? t('attContinue')
    : submitting
      ? t('attCheckInLoading')
      : t('attCheckIn')

  return (
    <div className="attx">
      <header className="home__topbar">
        <BrandLogo />
        <LanguageDropdown />
      </header>

      {/* Greeting + worker name + site chip. */}
      <section className="attx__hello">
        <p className="attx__greet">{t(greetingKey(now))}</p>
        {name && <h1 className="attx__name">{name}</h1>}
        <span className="attx__site">
          <SiteGlyph />
          {t('attSite').replace('{site}', site)}
        </span>
      </section>

      {/* Clock card: date, live time, shift start / end. */}
      <section className="attx__clock" aria-live="off">
        <p className="attx__date">{dateLabel}</p>
        <p className="attx__time">
          <span className="attx__time-main">{clock.time}</span>
          {clock.period && <span className="attx__time-period">{clock.period}</span>}
        </p>
        <div className="attx__shift">
          <div className="attx__shift-tile">
            <small>{t('attShiftStart')}</small>
            <strong>{formatShiftTime(lang, user?.shiftStart ?? DEMO_SHIFT_START)}</strong>
          </div>
          <div className="attx__shift-tile">
            <small>{t('attShiftEnd')}</small>
            <strong>{formatShiftTime(lang, user?.shiftEnd ?? DEMO_SHIFT_END)}</strong>
          </div>
        </div>
      </section>

      {/* Location verified banner (the Map API gate already passed). */}
      <section className="attx__loc" role="status">
        <span className="attx__loc-icon">
          <PinCheckGlyph />
        </span>
        <span className="attx__loc-text">
          <strong>{t('attAtSiteTitle')}</strong>
          <small>{checkedIn ? t('attMarkedTitle') : t('attAtSiteSub')}</small>
        </span>
      </section>

      {/* The big round Check In button. */}
      <div className="attx__cta">
        <div className={'attx__halo' + (submitting ? ' attx__halo--busy' : '')}>
          <button
            type="button"
            className={'attx__btn' + (checkedIn ? ' attx__btn--done' : '')}
            onClick={handleCheckIn}
            disabled={submitting}
            aria-busy={submitting}
          >
            {checkedIn ? <CheckGlyph size={44} /> : <FingerprintGlyph />}
            <span className="attx__btn-label">{buttonLabel}</span>
          </button>
        </div>
        <p className="attx__hint">
          {checkedIn ? checkedInLine : t('attTapHint')}
        </p>
      </div>

      {/* This week: Mon–Sat. */}
      <section className="attx__week" aria-label={t('attThisWeek')}>
        <p className="attx__week-title">{t('attThisWeek')}</p>
        <ol className="attx__days">
          {week.map((day) => (
            <li key={day.key} className={`attx__day attx__day--${day.state}`}>
              <span className="attx__dot">
                {day.state === 'done' && <CheckGlyph />}
              </span>
              <span className="attx__day-label">
                {day.isToday
                  ? t('attToday')
                  : day.date.toLocaleDateString(lang, { weekday: 'short' })}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <Toast message={toast} onClose={() => setToast(null)} />
    </div>
  )
}
