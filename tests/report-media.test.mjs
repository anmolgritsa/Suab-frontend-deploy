/**
 * report-media.test.mjs — node test for utils/reportMedia.js, the helper
 * that builds the Reports API's `media` payload for the defect-report
 * submit (ReportForm → utils/reportsApi.js → POST /functions/v1/reports).
 *
 * Covered here:
 *   1. attachmentToMediaItem — the picked file's record becomes
 *      { name, type, dataUrl }; null when there is no file or its data
 *      URL has not been read in yet (dataUrl: '' while reading).
 *   2. voiceClipToMediaItem — the voice engine's clip becomes the single
 *      audio item, named from the recording blob's MIME type; null when
 *      there is no take or an oversized take never got a data URL.
 *   3. buildReportMedia — the photo sorts into photos[], a video into
 *      videos[], the voice note into audio[]; with nothing collected the
 *      payload is the stable empty shape { photos: [], videos: [], audio: [] }.
 *   4. MAX_REPORT_ATTACHMENT_BYTES — the 25 MB pick-time cap.
 *
 * Run with:  node tests/report-media.test.mjs
 */

import assert from 'node:assert/strict';

const {
  MAX_REPORT_ATTACHMENT_BYTES,
  isVideoType,
  attachmentToMediaItem,
  voiceClipToMediaItem,
  buildReportMedia,
} = await import('../src/utils/reportMedia.js');

let passed = 0;
let failed = 0;
function ok(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.error(`  FAIL  ${name}${detail ? '  [' + detail + ']' : ''}`); }
}

console.log('# report media payload (Reports API media builder)');

// 1) The picked attachment → its API media item.
{
  const item = attachmentToMediaItem({
    name: 'broken machine image.webp',
    type: 'image/webp',
    size: 12345,
    dataUrl: 'data:image/webp;base64,AAAA',
  });
  ok('attachment: name/type/dataUrl carried',
    item?.name === 'broken machine image.webp'
    && item?.type === 'image/webp'
    && item?.dataUrl === 'data:image/webp;base64,AAAA',
    JSON.stringify(item));
  ok('attachment: size NOT sent to the API (metadata only locally)',
    item && !('size' in item), JSON.stringify(item));

  ok('attachment: no file → null', attachmentToMediaItem(null) === null);
  ok('attachment: still reading (dataUrl "") → null',
    attachmentToMediaItem({ name: 'x.png', type: 'image/png', dataUrl: '' }) === null);
  ok('attachment: garbage → null', attachmentToMediaItem('nope') === null);
}

// 2) The voice-note clip → the single audio item.
{
  const item = voiceClipToMediaItem({
    url: 'blob:http://localhost/take',
    blob: { type: 'audio/webm;codecs=opus' },
    dataUrl: 'data:audio/webm;base64,AAAA',
  });
  ok('voice: dataUrl carried', item?.dataUrl === 'data:audio/webm;base64,AAAA', JSON.stringify(item));
  ok('voice: named from the blob MIME (parameters stripped)',
    item?.name === 'voice-note.webm' && item?.type === 'audio/webm', JSON.stringify(item));

  const mp4 = voiceClipToMediaItem({
    blob: { type: 'audio/mp4' },
    dataUrl: 'data:audio/mp4;base64,BBBB',
  });
  ok('voice: Safari mp4 take → voice-note.mp4',
    mp4?.name === 'voice-note.mp4' && mp4?.type === 'audio/mp4', JSON.stringify(mp4));

  const fallback = voiceClipToMediaItem({ dataUrl: 'data:audio/webm;base64,CCCC' });
  ok('voice: no blob type → webm fallback',
    fallback?.name === 'voice-note.webm' && fallback?.type === 'audio/webm', JSON.stringify(fallback));

  ok('voice: no clip → null', voiceClipToMediaItem(null) === null);
  ok('voice: oversized take (dataUrl "") → null (sent without the clip)',
    voiceClipToMediaItem({ blob: { type: 'audio/webm' }, dataUrl: '' }) === null);
}

// 3) buildReportMedia — the full payload, sorted by MIME type.
{
  const photo = buildReportMedia({
    attachment: { name: 'defect.jpg', type: 'image/jpeg', size: 1, dataUrl: 'data:image/jpeg;base64,P' },
    voiceClip: { blob: { type: 'audio/webm' }, dataUrl: 'data:audio/webm;base64,A' },
  });
  ok('payload: photo lands in photos[]',
    photo.photos.length === 1 && photo.photos[0].name === 'defect.jpg', JSON.stringify(photo));
  ok('payload: voice note lands in audio[]',
    photo.audio.length === 1 && photo.audio[0].name === 'voice-note.webm', JSON.stringify(photo));
  ok('payload: videos[] empty for a photo report', photo.videos.length === 0, JSON.stringify(photo));

  const video = buildReportMedia({
    attachment: { name: 'machine.mp4', type: 'video/mp4', size: 2, dataUrl: 'data:video/mp4;base64,V' },
  });
  ok('payload: video sorts into videos[] (not photos[])',
    video.videos.length === 1 && video.videos[0].name === 'machine.mp4' && video.photos.length === 0,
    JSON.stringify(video));

  const empty = buildReportMedia({});
  ok('payload: nothing collected → the stable empty shape',
    JSON.stringify(empty) === JSON.stringify({ photos: [], videos: [], audio: [] }),
    JSON.stringify(empty));
  ok('payload: no arguments at all → the stable empty shape',
    JSON.stringify(buildReportMedia()) === JSON.stringify({ photos: [], videos: [], audio: [] }));

  const voiceOnly = buildReportMedia({ voiceClip: { blob: { type: 'audio/webm' }, dataUrl: 'data:audio/webm;base64,A' } });
  ok('payload: voice-only report still carries all three arrays',
    voiceOnly.photos.length === 0 && voiceOnly.videos.length === 0 && voiceOnly.audio.length === 1,
    JSON.stringify(voiceOnly));
}

// 4) isVideoType + the pick-time cap.
{
  ok('isVideoType: video/mp4 → true', isVideoType('video/mp4') === true);
  ok('isVideoType: VIDEO/WEBM (case) → true', isVideoType('VIDEO/WEBM') === true);
  ok('isVideoType: image/jpeg → false', isVideoType('image/jpeg') === false);
  ok('isVideoType: unknown → false', isVideoType('unknown') === false);
  ok('cap: 25 MB', MAX_REPORT_ATTACHMENT_BYTES === 25 * 1024 * 1024,
    String(MAX_REPORT_ATTACHMENT_BYTES));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
