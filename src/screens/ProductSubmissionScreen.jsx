/**
 * ProductSubmissionScreen.jsx — the product-count screen the worker lands
 * on when the shift ends.
 *
 * Updated: 2026-12-04 (redesign: new count card + "Shift Submitted" summary)
 *
 * DEMO MODE: the Work Submission API call (submitWork from
 * utils/workSubmissionApi.js) is commented out below and replaced by a demo
 * stand-in — no request is made. To go back to the live submission, delete
 * the demo block, restore the submitWork / getTodayApiAssignment imports and
 * swap the call in submitCounts (all marked "LIVE API" below).
 *
 * Form layout, top to bottom:
 *   1. header      SUAB logo + language dropdown
 *   2. back        "Back" pill (the shift is still running until submit)
 *   3. title       "Product Submission"
 *   4. meta row    machine chip + "Shift complete. Enter today's count."
 *   5. count card  Successful / Rejected / Reusable rows (− / + steppers,
 *                  numeric field, mic) and the assigned quantity footer
 *   6. voice line  hint / listening / notice
 *   7. actions     "Confirm & Submit" (pinned to the bottom) and a quiet
 *                  "End Shift & Submit" link (early end)
 *
 * Confirmation ("Shift Submitted"):
 *   check badge, "Good work, <first name>. Your count is saved.", a card
 *   with three tinted count tiles and the Date / Shift started /
 *   Shift ended / Total time rows, then "Return to Home" and
 *   "Start Another Shift".
 *
 * Voice input: tapping a row's mic starts speech recognition in the UI
 * language and cycles through the demo's five locales (en-IN, hi-IN,
 * bn-IN, pa-IN, te-IN) until a number is heard — see utils/speech.js and
 * utils/voiceNumbers.js. The parsed value lands in the field, where it
 * stays editable before submission.
 *
 * On a valid submission the counts are saved twice: to the device-local
 * suab.productSubmissions (the confirmation reads it) AND to the SHARED DB
 * document (data/db.js addProductSubmission) so the supervisor's Reports
 * screen shows the submission live via the sync bridge.
 *
 * Validation: every count is a non-negative integer, at least one count is
 * non-zero, and the successful count may not exceed the assigned quantity.
 *
 * All visible text comes from t() (see i18n.jsx).
 *
 * Props:
 *  - onStartNewShift()  clear the shift data and go home ("Return to Home")
 *  - onLogout()         end the session → login screen
 *  - onBack()           return to the homepage while the shift is running
 *  - onOpenScreen(id)   open another screen ("Start Another Shift")
 */

import { useEffect, useRef, useState } from 'react';
// import PrimaryButton from '../components/PrimaryButton.jsx';
import BrandLogo from '../components/BrandLogo.jsx';
import LanguageDropdown from '../components/LanguageDropdown.jsx';
import QuantityField from '../components/QuantityField.jsx';
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  PackageIcon,
  XIcon,
} from '../components/icons.jsx';
import { useI18n, LANGUAGES } from '../i18n.jsx';
import {
  addProductSubmission,
  getCurrentLabour,
} from '../data/db.js';
import {
  clearShiftAlertsShown,
  clearShiftStart,
  formatDateNumeric,
  formatTime12h,
  getAssignedQuantity,
  getShiftStart,
  getTodayAllotment,
  // LIVE API: getTodayApiAssignment,
  saveProductSubmission,
} from '../utils/storage.js';
import { isSpeechSupported, startSpeechRecognition } from '../utils/speech.js';
// LIVE API: import { submitWork, WORK_SUBMISSION_ERROR } from '../utils/workSubmissionApi.js';
// (only the error codes are still imported — they are constants, no request)
import { WORK_SUBMISSION_ERROR } from '../utils/workSubmissionApi.js';
import { LOCALE_BY_LANG, SPEECH_LOCALES } from '../utils/voiceNumbers.js';

/* ---- small local icons (so icons.jsx needs no change) ---- */
function svgProps(size) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2.2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
  };
}

function CheckIcon({ size = 20 }) {
  return (
    <svg {...svgProps(size)}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function HomeIcon({ size = 20 }) {
  return (
    <svg {...svgProps(size)}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </svg>
  );
}

function PlusIcon({ size = 20 }) {
  return (
    <svg {...svgProps(size)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function HourglassIcon({ size = 14 }) {
  return (
    <svg {...svgProps(size)}>
      <path d="M6 2h12M6 22h12" />
      <path d="M7 2v4a5 5 0 0 0 2 4l3 2-3 2a5 5 0 0 0-2 4v4" />
      <path d="M17 2v4a5 5 0 0 1-2 4l-3 2 3 2a5 5 0 0 1 2 4v4" />
    </svg>
  );
}

/* ###section-demo### */
// Stand-in for submitWork({ assignment, successful, rejected, reusable }):
// resolves after a short pause so the "submitting" state still shows.
// No network request is made and nothing is sent to the Work Submission API.
function demoSubmitWork({ successful, rejected, reusable }) {
  return new Promise((resolve) => {
    setTimeout(() => {
      console.info('[demo] work submission (not sent):', {
        successful,
        rejected,
        reusable,
      });
      resolve({ ok: true, demo: true });
    }, 500);
  });
}
/* ###endsection */

/** Native name of a speech locale ('hi-IN' → 'हिन्दी') for the mic chip. */
function nativeLabel(locale) {
  const match = LANGUAGES.find((entry) => LOCALE_BY_LANG[entry.code] === locale);
  return match ? match.native : locale;
}

/** "7h 10m" from two ISO stamps, or an em dash when either is missing. */
function formatTotalTime(startIso, endIso, hourUnit, minuteUnit) {
  if (!startIso || !endIso) return '—';
  const ms = new Date(endIso).getTime() - new Date(startIso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '—';
  const totalMinutes = Math.round(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}${hourUnit} ${minutes}${minuteUnit}`;
}

export default function ProductSubmissionScreen({
  onStartNewShift,
  onBack,
  onOpenScreen,
  onLogout,
}) {
  const { t, lang } = useI18n();

  // The machine's shift quota (saved when the allotment was accepted) caps
  // the successful count; the accepted machine's name labels the chip.
  const allotment = getTodayAllotment();
  const assigned = getAssignedQuantity();

  // The three counts, kept as strings so the inputs stay editable.
  const [counts, setCounts] = useState({ successful: '', rejected: '', reusable: '' });
  const [error, setError] = useState('');
  // null until a valid submission, then the saved record
  const [completed, setCompleted] = useState(null);
  // First name of the worker who submitted (for the confirmation subtitle)
  const [workerName, setWorkerName] = useState('');
  // True while the submission is in flight — the submit buttons are
  // disabled so the counts can't be sent twice.
  const [submitting, setSubmitting] = useState(false);

  /* ---- voice state ---- */
  const [listeningField, setListeningField] = useState(null); // 'successful' | …
  const [activeLocale, setActiveLocale] = useState(''); // current attempt's locale
  const [voiceNotice, setVoiceNotice] = useState(''); // hint / failure text
  const recognizerRef = useRef(null);
  const localeQueueRef = useRef([]);
  const attemptRef = useRef(0);
  const speechSupported = isSpeechSupported();

  /* ---- voice input -------------------------------------------------------
     One mic per row. Tapping it starts recognition in the UI language and
     cycles through the five demo locales until a number is heard — no
     manual language picking. Tapping the active mic again cancels it. */
  function stopListening() {
    recognizerRef.current?.cancel();
    recognizerRef.current = null;
    setListeningField(null);
    setActiveLocale('');
  }

  /** One recognition attempt in queue[index]; onEnd chains the next one. */
  function beginAttempt(field, index) {
    const queue = localeQueueRef.current;
    if (index >= queue.length) {
      // Every locale had its chance — ask the worker to try once more.
      stopListening();
      setVoiceNotice(t('voiceFailed'));
      return;
    }
    attemptRef.current = index;
    const locale = queue[index];
    setActiveLocale(locale);
    setListeningField(field);
    setVoiceNotice('');

    // Per-attempt flags: exactly one of onResult/onError fires, then onEnd.
    let heardNumber = false;
    let failure = '';

    recognizerRef.current = startSpeechRecognition({
      lang: locale,
      onResult: (number) => {
        heardNumber = true;
        setCount(field, String(number));
      },
      onError: (reason) => {
        failure = reason;
      },
      onEnd: () => {
        recognizerRef.current = null;
        if (heardNumber) {
          setListeningField(null);
          setActiveLocale('');
          return;
        }
        if (failure === 'not-allowed' || failure === 'service-not-allowed') {
          stopListening();
          setVoiceNotice(t('voiceUnsupported'));
          return;
        }
        // Nothing usable in this language — the mic re-opens for the next.
        beginAttempt(field, index + 1);
      },
    });
  }

  function handleMicPress(field) {
    if (listeningField === field) {
      stopListening(); // second tap deactivates the mic
      return;
    }
    if (!speechSupported) {
      setVoiceNotice(t('voiceUnsupported'));
      return;
    }
    stopListening();
    // UI language first, then the remaining locales in demo order.
    const first = LOCALE_BY_LANG[lang] || SPEECH_LOCALES[0];
    localeQueueRef.current = [first, ...SPEECH_LOCALES.filter((l) => l !== first)];
    beginAttempt(field, 0);
  }

  /** Tap the language chip to skip straight to the next locale. */
  function cycleLocale() {
    const field = listeningField;
    if (!field) return;
    recognizerRef.current?.cancel();
    recognizerRef.current = null;
    beginAttempt(field, attemptRef.current + 1);
  }

  // Stop the mic when the screen goes away (shift submitted / logout).
  useEffect(() => () => recognizerRef.current?.cancel(), []);

  function setCount(field, value) {
    setError('');
    setCounts((current) => ({ ...current, [field]: value }));
  }

  /**
   * Validate the three counts, submit them (demo: no API call), save
   * them locally, and show the confirmation. `endedEarly` marks the manual
   * "End Shift & Submit" path (finishing before the shift timer's auto-end)
   * so the record keeps the intent.
   */
  async function submitCounts({ endedEarly }) {
    if (submitting) return; // one request at a time
    const successful = Number(counts.successful || 0);
    const rejected = Number(counts.rejected || 0);
    const reusable = Number(counts.reusable || 0);
    const total = successful + rejected + reusable;

    if (total === 0) {
      setError(t('quantityEmpty'));
      return;
    }
    if (![successful, rejected, reusable].every((n) => Number.isInteger(n) && n >= 0)) {
      setError(t('quantityInvalid'));
      return;
    }
    if (successful > assigned) {
      setError(t('quantityTooHigh'));
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      // LIVE API: the counts go up against today's assignment (fetched right
      // after check-in) with the worker's Supabase JWT:
      // await submitWork({
      //   assignment: getTodayApiAssignment(),
      //   successful,
      //   rejected,
      //   reusable,
      // });
      await demoSubmitWork({ successful, rejected, reusable }); // demo: no API call
    } catch (error) {
      setError(
        error?.code === WORK_SUBMISSION_ERROR.NO_ASSIGNMENT
          ? t('submissionNoAssignment')
          : t('submissionFailed'),
      );
      setSubmitting(false);
      return; // stay on the form — the worker can retry
    }
    setSubmitting(false);
    // If the worker reaches this screen while a shift is still running
    // (early completion), end it as part of the submission.
    const shiftStartAt = getShiftStart();
    if (shiftStartAt) {
      clearShiftStart();
      clearShiftAlertsShown();
    }
    const shiftEndAt = new Date().toISOString();
    // The device-local record (the confirmation reads it).
    const saved = saveProductSubmission({
      successful,
      rejected,
      reusable,
      quantity: successful, // kept for older records' readers
      shiftStartTime: shiftStartAt ?? null,
      shiftEndTime: shiftEndAt,
      endedEarly: Boolean(endedEarly),
    });
    // The SHARED record (schema v4): the supervisor's Reports screen reads
    // these live via the sync bridge — same path as work updates.
    const labour = getCurrentLabour();
    const allotmentRecord = getTodayAllotment();
    addProductSubmission({
      labourId: labour.id,
      labourName: labour.name,
      successful,
      rejected,
      reusable,
      machineId: allotmentRecord?.machineId ?? null,
      machineName: allotmentRecord?.machineName ?? null,
      shiftStartAt: shiftStartAt ?? null,
      shiftEndAt,
      endedEarly: Boolean(endedEarly),
    });
    setWorkerName(String(labour?.name ?? '').trim().split(/\s+/)[0] || '');
    setCompleted(saved);
  }

  /* ---- shift-submitted confirmation ---- */
  if (completed) {
    const tiles = [
      {
        key: 'success',
        icon: <CheckCircleIcon size={22} />,
        value: completed.successful,
        label: t('tileSuccessful'),
      },
      {
        key: 'danger',
        icon: <XIcon size={22} />,
        value: completed.rejected,
        label: t('tileRejected'),
      },
      {
        key: 'info',
        icon: <PackageIcon size={22} />,
        value: completed.reusable,
        label: t('tileReusable'),
      },
    ];
    const rows = [
      {
        key: 'date',
        icon: <CalendarIcon size={16} />,
        label: t('shiftDate'),
        value: formatDateNumeric(completed.shiftEndTime),
      },
      {
        key: 'start',
        icon: <ClockIcon size={16} />,
        label: t('shiftStartedShort'),
        value: formatTime12h(completed.shiftStartTime),
      },
      {
        key: 'end',
        icon: <ClockIcon size={16} />,
        label: t('shiftEndedShort'),
        value: formatTime12h(completed.shiftEndTime),
      },
      {
        key: 'total',
        icon: <HourglassIcon size={16} />,
        label: t('shiftTotalTime'),
        value: formatTotalTime(
          completed.shiftStartTime,
          completed.shiftEndTime,
          t('hourShort'),
          t('minuteShort'),
        ),
      },
    ];

    return (
      <div className="home product-submit product-submit--done">
        <header className="home__topbar">
          <BrandLogo />
          <LanguageDropdown />
        </header>

        <div className="product-submit__main">
          {/* Success badge: green disc inside a soft halo ring. */}
          <span
            className="icon-badge icon-badge--lg product-submit__sent-icon"
            aria-hidden="true"
          >
            <CheckIcon size={44} />
          </span>
          <h1 className="screen__title">{t('shiftSubmittedTitle')}</h1>
          <p className="screen__subtitle">
            {workerName
              ? t('shiftSubmittedSub').replace('{name}', workerName)
              : t('shiftSubmittedSubNoName')}
          </p>

          <div className="sub-done__card">
            <div className="sub-done__tiles">
              {tiles.map((tile) => (
                <div
                  key={tile.key}
                  className={`sub-done__tile sub-done__tile--${tile.key}`}
                >
                  {tile.icon}
                  <span className="sub-done__num">{tile.value}</span>
                  <span className="sub-done__tile-label">{tile.label}</span>
                </div>
              ))}
            </div>

            <dl className="sub-done__rows">
              {rows.map((row) => (
                <div key={row.key} className="sub-done__row">
                  <dt>
                    {row.icon}
                    {row.label}
                  </dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="sub-done__actions">
            <button
              type="button"
              className="sub-done__primary"
              onClick={onStartNewShift}
            >
              <HomeIcon size={20} />
              {t('returnToHome')}
            </button>
            <button
              type="button"
              className="sub-done__secondary"
              onClick={() => onOpenScreen?.('machine-allotment')}
            >
              <PlusIcon size={20} />
              {t('allotStartAnotherShift')}
            </button>
            <button type="button" className="link-button" onClick={onLogout}>
              {t('logout')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---- the count form ---- */
  return (
    <div className="home product-submit product-submit--form">
      <header className="home__topbar">
        <BrandLogo />
        <LanguageDropdown />
      </header>

      {/* Back to the homepage — the shift is still running until the counts
          are submitted, so the worker can back out. */}
      <button
        type="button"
        className="back-button home__back"
        aria-label={t('backToHome')}
        onClick={onBack}
      >
        <ArrowLeftIcon size={18} aria-hidden="true" />
        <span>{t('back')}</span>
      </button>

      <div className="product-submit__main">
        <h1 className="screen__title">{t('productSubmission')}</h1>

        {/* Machine chip + one-line subtitle. */}
        <div className="product-submit__meta">
          <span className="product-submit__chip">
            {allotment ? allotment.machineName : t('assignedQuantity')}
          </span>
          <span className="product-submit__meta-text">
            {t('productSubmissionSubShort')}
          </span>
        </div>

        {/* Three counts — type, step with − / +, or speak each one. */}
        <div className="qty-card">
          <div className="qty-card__rows">
            <QuantityField
              accent="success"
              icon={<CheckCircleIcon size={18} />}
              label={t('successfulProducts')}
              value={counts.successful}
              onChange={(value) => setCount('successful', value)}
              listening={listeningField === 'successful'}
              onMicPress={() => handleMicPress('successful')}
              micDisabled={!speechSupported}
              micLabel={t('micLabel')}
            />
            <QuantityField
              accent="danger"
              icon={<XIcon size={18} />}
              label={t('rejectedProducts')}
              value={counts.rejected}
              onChange={(value) => setCount('rejected', value)}
              listening={listeningField === 'rejected'}
              onMicPress={() => handleMicPress('rejected')}
              micDisabled={!speechSupported}
              micLabel={t('micLabel')}
            />
            <QuantityField
              accent="info"
              icon={<PackageIcon size={18} />}
              label={t('reusableProducts')}
              value={counts.reusable}
              onChange={(value) => setCount('reusable', value)}
              listening={listeningField === 'reusable'}
              onMicPress={() => handleMicPress('reusable')}
              micDisabled={!speechSupported}
              micLabel={t('micLabel')}
            />
          </div>

          <div className="qty-card__foot">
            <span className="output__foot-inner">
              <span className="qty-card__foot-label">
                <PackageIcon size={16} />
                {t('assignedQuantity')}
              </span>
              <strong>{assigned}</strong>
            </span>
          </div>
        </div>

        {/* One-line voice status: hint → listening (+ language chip) → notice. */}
        <div className="product-submit__voice" aria-live="polite">
          {listeningField ? (
            <>
              <span className="product-submit__voice-dot" aria-hidden="true" />
              <span>{t('listening')}</span>
              {activeLocale && (
                <button
                  type="button"
                  className="product-submit__lang"
                  onClick={cycleLocale}
                  title={t('speakOrType')}
                >
                  {nativeLabel(activeLocale)}
                </button>
              )}
            </>
          ) : (
            <span
              className={
                voiceNotice
                  ? 'product-submit__voice-warn'
                  : 'product-submit__voice-hint'
              }
            >
              {voiceNotice || t('speakOrType')}
            </span>
          )}
        </div>

        {error && <p className="field__error product-submit__error">{error}</p>}

        <div className="product-submit__actions">
          <button
            type="button"
            className="product-submit__confirm"
            onClick={() => submitCounts({ endedEarly: false })}
            disabled={submitting}
          >
            {submitting ? (
              t('reportSubmitting')
            ) : (
              <>
                <CheckIcon size={20} />
                {t('confirmSubmit')}
              </>
            )}
          </button>
          {/* Manual early shift completion: end the shift now with the
              entered counts instead of waiting for the timer's auto-end.
              Delete this button if you don't need the endedEarly flag. */}
          <button
            type="button"
            className="link-button"
            onClick={() => submitCounts({ endedEarly: true })}
            disabled={submitting}
          >
            {t('endShiftEarly')}
          </button>
        </div>
      </div>
    </div>
  );
}
