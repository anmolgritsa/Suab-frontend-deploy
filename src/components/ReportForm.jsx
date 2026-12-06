/**
 * ReportForm.jsx — the shared form behind the three issue-report screens
 * (Input Errors / Machine Defect / Output Errors).
 *
 * One component, parameterised by `category`, so all three screens look
 * and behave identically:
 *   1. header        icon badge + title + subtitle (the back chip lives
 *                    in the surrounding ReportShell, so it shows in both
 *                    this form's states)
 *   2. attachment    MANDATORY photo/video picker — the file is read in as
 *                    a data URL (capped at MAX_REPORT_ATTACHMENT_BYTES) and
 *                    uploaded to the Reports API on submit; the local and
 *                    shared-DB records keep METADATA ONLY. Submit is
 *                    blocked until a file is picked and read in.
 *   3. voice note    OPTIONAL spoken description of the defect, recorded
 *                    with the shared engine in utils/voiceNote.js (the
 *                    same one the half-day request uses): record, play
 *                    back, retake or delete. Persisted as a data URL on
 *                    the saved report when it fits MAX_SAVED_AUDIO_CHARS.
 *   4. actions       Submit (saves to suab.issueReports) / Cancel
 *   5. confirmation  after a successful submit: a "Report submitted!"
 *                    state with "Back to Home" and "Submit another"
 *
 * DEMO MODE: the Reports API call (submitReport, utils/reportsApi.js) is
 * disabled — the media payload is still BUILT (utils/reportMedia.js, the
 * exact API shape) but not POSTed; the submit resolves after a short pause
 * and the local + shared-DB records are written as before. No network
 * request is made. To restore live submission, swap the marked "LIVE API"
 * lines back (the original code is preserved as comments).
 *
 * Props:
 *  - category   stored on the report: 'input-errors' | 'machine-defect'
 *               | 'output-errors'
 *  - icon       SVG node for the round badge
 *  - title      translated screen title
 *  - subtitle   translated one-line description
 *  - onBack()   return to the homepage (also used by Cancel)
 */

import { useRef, useState } from 'react';
import { useI18n } from '../i18n.jsx';
import { addDefectReport, getCurrentLabour } from '../data/db.js';
import { saveIssueReport } from '../utils/storage.js';
// LIVE API: import { submitReport as sendReport } from '../utils/reportsApi.js';
import {
  MAX_REPORT_ATTACHMENT_BYTES,
  buildReportMedia,
} from '../utils/reportMedia.js';
import { formatVoiceTime, useVoiceNote } from '../utils/voiceNote.js';
import PrimaryButton from './PrimaryButton.jsx';
import {
  CameraIcon,
  CheckCircleIcon,
  ArrowLeftIcon,
  MicIcon,
  PlayIcon,
  RefreshIcon,
  StopIcon,
  XIcon,
} from './icons.jsx';

/** Build mock attachment metadata from a picked file (no real upload). */
function fileMeta(file) {
  if (!file) return null;
  return { name: file.name, type: file.type || 'unknown', size: file.size };
}

/* ### demo-submit */
/**
 * DEMO MODE — local stand-in for submitReport() (utils/reportsApi.js →
 * POST /functions/v1/reports). The media payload is still BUILT in the
 * exact API shape (utils/reportMedia.js) but NOT POSTed: the promise
 * resolves after a short pause so the submitting state still shows. No
 * network request is made. To restore live submission, delete this
 * function and restore the original default:
 *
 *   // LIVE API: export default function ReportForm({ category, icon,
 *   //   title, subtitle, onBack, submitReport = sendReport }) {
 */
async function demoSubmitReport({ reportType, title, media }) {
  // The payload the live API would receive — built and kept here so the
  // swap back is a one-line change (and so a future probe can assert it).
  const payload = { report_type: reportType, title, media };
  console.info(
    '[suab] DEMO MODE — report not sent to the API. Payload (shape preserved):',
    {
      report_type: payload.report_type,
      title: payload.title,
      media: {
        photos: payload.media.photos.length,
        videos: payload.media.videos.length,
        audio: payload.media.audio.length,
      },
    },
  );
  await new Promise((resolve) => setTimeout(resolve, 400));
  return null; // the live API resolves with data?.data ?? null
}
/* ### endsection */

export default function ReportForm({ category, icon, title, subtitle, onBack, submitReport = demoSubmitReport }) {
  const { t } = useI18n();

  /* ---- form state ---- */
  const [attachment, setAttachment] = useState(null); // { name, type, size } | null
  const [submitting, setSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');
  const inFlightRef = useRef(false);
  const [error, setError] = useState('');
  // null until a report is submitted, then the saved record
  const [submitted, setSubmitted] = useState(null);

  // Optional voice note — the shared recording engine (utils/voiceNote.js):
  // record → play back / retake / delete, persisted as a data URL on submit.
  const voice = useVoiceNote();

  // Hidden <input type="file"> — the visible pill button triggers it.
  const fileInputRef = useRef(null);

  // True while the picked file is still being read into a data URL —
  // submit waits for it so the report can never go out without its media.
  const readingAttachment = Boolean(attachment && !attachment.dataUrl);

  /** Read the picked file in (metadata + data URL for the API) and clear
      the input so the same file can be picked again after a remove.
      Picking a file also clears the validation message. A file over
      MAX_REPORT_ATTACHMENT_BYTES is refused with a clear message — a
      bigger video would make the API POST enormous. The data URL is
      filled in asynchronously; until it lands the attachment state holds
      dataUrl: '' and submit stays disabled (see readingAttachment). */
  function handlePickFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    setError('');
    if (!file) {
      setAttachment(null);
      return;
    }
    if (file.size > MAX_REPORT_ATTACHMENT_BYTES) {
      setAttachment(null);
      setError(t('attachmentTooLarge'));
      return;
    }
    setAttachment({ ...fileMeta(file), dataUrl: '' });
    const reader = new FileReader();
    reader.onload = () => {
      // Ignore a stale read: the worker may have picked another file
      // while this one was still loading.
      setAttachment((current) =>
        current?.name === file.name
          ? { ...current, dataUrl: String(reader.result ?? '') }
          : current,
      );
    };
    reader.onerror = () => {
      // Back to the pick button — the worker can simply re-pick.
      setAttachment((current) => (current?.name === file.name ? null : current));
    };
    reader.readAsDataURL(file);
  }

  /** Validate, send to the Reports API, persist, then show the
      confirmation. The attachment is mandatory — a report without the
      photo/video is rejected with a clear message, and submit stays
      disabled until the picked file has been read in. The voice note is
      optional: an oversized take (no data URL) is simply sent without the
      clip. Submit stays disabled while a take is still recording so a
      half-captured note can never be saved.

      Three things happen on submit:
        1. the Reports API (utils/reportsApi.js) — the picked photo/video
           (sorted by MIME type) and the voice note ride in `media` as
           self-contained data URLs (utils/reportMedia.js);
        2. suab.issueReports (utils/storage.js) — the device-local queue,
           attachment METADATA ONLY;
        3. the SHARED defectReports collection (data/db.js) — what the
           supervisor's Alerts screen reads live, attachment METADATA ONLY
           (name/type/size): the file itself never enters localStorage or
           the shared DB. */
  async function handleSubmit() {
    if (inFlightRef.current) return;
    if (!attachment) {
      setError(t('attachmentRequired'));
      return;
    }
    if (!attachment.dataUrl) return; // unreachable via the gated button

    // Lock synchronously: a double click must not create two reports.
    inFlightRef.current = true;
    setSubmitting(true);
    setReportError('');
    const reportType = {
      'input-errors': 'input_error',
      'machine-defect': 'machine_defect',
      'output-errors': 'output_error',
    }[category];
    try {
      // LIVE API: await sendReport({
      //   reportType,
      //   title,
      //   // The real media: the picked photo/video (sorted by MIME type into
      //   // photos/videos) and the recorded voice note (audio) — see
      //   // utils/reportMedia.js.
      //   media: buildReportMedia({ attachment, voiceClip: voice.clip }),
      // });
      // DEMO MODE — local stand-in for the Reports API call: the media
      // payload is still BUILT in the exact API shape (utils/reportMedia.js)
      // but NOT POSTed. No network request is made. To restore live
      // submission, comment this line and uncomment the LIVE API block
      // above.
      await submitReport({
        reportType,
        title,
        media: buildReportMedia({ attachment, voiceClip: voice.clip }),
      });
    } catch (requestError) {
      console.error('[suab] Report submission failed:', requestError);
      setReportError(t('reportSubmitFailed'));
      return;
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }

    const voiceDataUrl = voice.clip?.dataUrl || undefined;
    // Metadata only — the file itself never enters localStorage or the
    // shared DB; it rode to the API in `media` above.
    const attachmentMeta = {
      name: attachment.name,
      type: attachment.type,
      size: attachment.size,
    };
    // 1) Device-local queue (existing behaviour, untouched).
    const saved = saveIssueReport({
      category,
      timestamp: new Date().toISOString(),
      attachment: attachmentMeta,
      voiceNote: voiceDataUrl,
    });
    // 2) Shared DB — the supervisor sees this within ~1 s via the sync
    //    bridge. Unattributable (no signed-in labourer) is refused by
    //    addDefectReport and simply skips the shared write.
    const labour = getCurrentLabour();
    addDefectReport({
      labourId: labour.id,
      labourName: labour.name,
      type: category,
      voiceNote: voiceDataUrl,
      attachment: attachmentMeta,
      reportedAt: saved.timestamp,
    });
    setSubmitted(saved);
  }

  /** "Submit another report" — back to a clean form (the voice note goes
      with it: the next report starts without the previous take). */
  function handleReset() {
    setAttachment(null);
    setReportError('');
    setError('');
    setSubmitted(null);
    voice.deleteClip();
  }

  /* ---- confirmation state (after a successful submit) ---- */
  if (submitted) {
    return (
      <div className="report">
        <span className="icon-badge icon-badge--lg report__sent-icon" aria-hidden="true">
          <CheckCircleIcon size={34} />
        </span>
        <h1 className="screen__title">{t('reportSent')}</h1>
        <p className="screen__subtitle">{t('reportSentSub')}</p>

        <button type="button" className="btn-primary report__action" aria-label={t('backToHome')} onClick={onBack}>
          <ArrowLeftIcon size={20} aria-hidden="true" />
        </button>
        <button type="button" className="link-button" onClick={handleReset}>
          {t('submitAnother')}
        </button>
      </div>
    );
  }

  return (
    <div className="report">
      <span className="icon-badge icon-badge--lg" aria-hidden="true">
        {icon}
      </span>
      <h1 className="screen__title">{title}</h1>
      <p className="screen__subtitle">{subtitle}</p>

      <div className="report__form">
        {/* ---- attachment (MANDATORY — read in as a data URL for the API;
             the local records keep metadata only). Submitting without a
             file shows the validation message below. ---- */}
        <p className="report__label">{t('addPhotoVideo')}</p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          className="report__file-input"
          onChange={handlePickFile}
          tabIndex={-1}
          aria-hidden="true"
        />
        {attachment ? (
          <div className="report__attachment">
            <span className="report__attachment-icon" aria-hidden="true">
              <CameraIcon size={18} />
            </span>
            <span className="report__attachment-name">{attachment.name}</span>
            <button
              type="button"
              className="report__attachment-remove"
              aria-label={t('removeFile')}
              onClick={() => setAttachment(null)}
            >
              <XIcon size={14} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={'report__pick' + (error ? ' report__pick--error' : '')}
            onClick={() => fileInputRef.current?.click()}
          >
            <CameraIcon size={20} />
            <span>{t('chooseFile')}</span>
          </button>
        )}
        {error && <p className="field__error">{error}</p>}

        {/* ---- voice note (OPTIONAL — a spoken description of the defect).
             Same engine as the half-day request (utils/voiceNote.js): tap
             the mic pill to record (auto-stops after one minute), then
             play the take back, retake it or delete it. Saved on the
             report as a data URL when it fits MAX_SAVED_AUDIO_CHARS. ---- */}
        <p className="report__label">{t('voiceNoteLabel')}</p>
        {voice.clip ? (
          <div className="report__voice">
            <button
              type="button"
              className="report__voice-chip"
              onClick={voice.togglePlayback}
              aria-label={voice.playing ? t('voiceStop') : t('voicePlay')}
            >
              {voice.playing ? <StopIcon size={16} /> : <PlayIcon size={16} />}
              <span>{voice.playing ? t('voiceStop') : t('voicePlay')}</span>
            </button>
            <button
              type="button"
              className="report__voice-chip report__voice-chip--retake"
              onClick={voice.startRecording}
            >
              <RefreshIcon size={16} />
              <span>{t('voiceRetake')}</span>
            </button>
            <span className="report__voice-length">
              {formatVoiceTime(voice.elapsedMs)}
            </span>
            <button
              type="button"
              className="report__voice-remove"
              aria-label={t('voiceDelete')}
              onClick={voice.deleteClip}
            >
              <XIcon size={14} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={'report__voice-mic' + (voice.recording ? ' report__voice-mic--rec' : '')}
            onClick={voice.recording ? voice.stopRecording : voice.startRecording}
            aria-label={voice.recording ? t('voiceStop') : t('voiceRecord')}
          >
            {voice.recording ? <StopIcon size={18} /> : <MicIcon size={18} />}
            <span>
              {voice.recording
                ? `${t('voiceRecording')} ${formatVoiceTime(voice.elapsedMs)}`
                : t('voiceRecord')}
            </span>
          </button>
        )}
        {voice.micError && (
          <p className="report__voice-error" role="alert">
            {t('voiceMicError')}
          </p>
        )}

        {/* ---- actions ----
            Submit wears the default primary style — the same solid blue as
            the check-in / confirm buttons across the app. Disabled while a
            voice take is still recording so it can't be saved half-captured. ---- */}
        {reportError && (
          <div className="report__submit-error" role="alert">
            <span>{reportError}</span>
            <button type="button" className="link-button" onClick={handleSubmit} disabled={submitting}>
              {t('reportRetry')}
            </button>
          </div>
        )}
        <div className="report__actions">
          <PrimaryButton
            onClick={handleSubmit}
            disabled={voice.recording || submitting || readingAttachment}
          >
            {submitting ? t('reportSubmitting') : t('submitReport')}
          </PrimaryButton>
          <button type="button" className="link-button" onClick={onBack}>
            {t('cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
