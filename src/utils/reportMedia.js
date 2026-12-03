/**
 * reportMedia.js — build the Reports API's `media` payload for a defect
 * report (utils/reportsApi.js → POST /functions/v1/reports).
 *
 * The API body carries three arrays — photos[], videos[] and audio[] — and
 * this helper fills them from what the ReportForm collected:
 *   - the MANDATORY photo/video attachment (one file, read as a data URL at
 *     pick time) is sorted by its MIME type into photos[] or videos[];
 *   - the OPTIONAL voice note (the shared voice engine's clip from
 *     utils/voiceNote.js, already holding a storable data URL) becomes the
 *     single audio[] item. A take whose data URL never filled in (too large
 *     to store) is sent WITHOUT the clip — the same rule the Work
 *     Activities screen applies to its oversized takes.
 *
 * Item shape follows the app's media convention — { name, type, dataUrl } —
 * the same fields the work-update media items and the local attachment
 * metadata carry, so the edge function receives self-contained data URLs it
 * can persist and serve back.
 *
 * Kept pure and free of React/JSX so plain-node tests can pin the exact
 * payload shape (tests/report-media.test.mjs).
 */

/** Files larger than this are refused at pick time — the same 25 MB cap the
    Work Activities attachments use (a bigger video would make the POST body
    enormous and slow for the field devices). */
export const MAX_REPORT_ATTACHMENT_BYTES = 25 * 1024 * 1024;

/** True when a MIME type marks the file as a video ('video/mp4', …). */
export function isVideoType(type) {
  return String(type ?? '').toLowerCase().startsWith('video/');
}

/**
 * One picked attachment (the ReportForm's state record
 * { name, type, size, dataUrl }) → its API media item. Null when there is
 * nothing usable — no file, or its data URL has not been read yet.
 */
export function attachmentToMediaItem(attachment) {
  if (!attachment?.dataUrl) return null;
  return {
    name: attachment.name || 'attachment',
    type: attachment.type || 'unknown',
    dataUrl: attachment.dataUrl,
  };
}

/**
 * The voice-note clip (utils/voiceNote.js useVoiceNote state:
 * { url, blob, dataUrl }) → the API's single audio item. Null when there is
 * no take or its data URL never filled in (an oversized take is sent
 * without the clip). The MIME type comes from the recording blob itself
 * (MediaRecorder's mimeType — 'audio/webm' in Chrome, 'audio/mp4' in
 * Safari) with the webm fallback the engine defaults to.
 */
export function voiceClipToMediaItem(clip) {
  if (!clip?.dataUrl) return null;
  const mimeType = String(clip.blob?.type ?? '').split(';')[0] || 'audio/webm';
  const subtype = mimeType.split('/')[1] || 'webm';
  return {
    name: `voice-note.${subtype}`,
    type: mimeType,
    dataUrl: clip.dataUrl,
  };
}

/**
 * The full `media` payload for submitReport(): { photos, videos, audio } —
 * the attachment sorted by MIME type plus the voice note as audio. Always
 * returns all three arrays so the payload shape is stable for the API.
 */
export function buildReportMedia({ attachment, voiceClip } = {}) {
  const photos = [];
  const videos = [];
  const item = attachmentToMediaItem(attachment);
  if (item) {
    (isVideoType(item.type) ? videos : photos).push(item);
  }
  const audio = [];
  const audioItem = voiceClipToMediaItem(voiceClip);
  if (audioItem) audio.push(audioItem);
  return { photos, videos, audio };
}
