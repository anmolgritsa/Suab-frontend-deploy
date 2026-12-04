/**
 * probe-updates-design.mjs — render the Supervisor "Labour Updates" screen
 * in headless Chrome and verify the design alignment: left-aligned title
 * block, slate-600 secondary text, white demo row, and the new empty-state
 * copy. Walks the real user path (dashboard → Labour Updates card).
 */
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createServer } from 'vite';

const PORT = Number(process.env.PROBE_PORT ?? 4191);
const BASE = `http://localhost:${PORT}/Suab-frontend-deploy/`;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOT = process.env.SHOT_PATH ?? `${process.cwd()}\\_tmp_updates-shot.png`;

const server = await createServer({
  root: process.cwd(),
  server: { port: PORT, strictPort: true },
  logLevel: 'error',
});
await server.listen();
console.log('DEV server up at', BASE);

const dir = `${tmpdir()}\\supab-probe-${Date.now()}`;
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=9241', `--user-data-dir=${dir}`,
  '--no-first-run', '--disable-gpu', '--hide-scrollbars',
  '--window-size=430,712', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);

const list = await (await fetch('http://127.0.0.1:9241/json')).json();
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
await new Promise((res) => ws.addEventListener('open', res));

const id = () => ++nextId;
async function call(method, params = {}) {
  return new Promise((resolve, reject) => {
    const msgId = id();
    pending.set(msgId, (msg) => {
      if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
      else resolve(msg.result);
    });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
}
async function evaluate(expression) {
  const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) {
    throw new Error('threw: ' + (result.exceptionDetails.exception?.description || result.exceptionDetails.text));
  }
  return result.result.value;
}
async function waitFor(expression, timeoutMs = 25000, label = '') {
  const start = Date.now();
  for (;;) {
    let value = false;
    try { value = await evaluate(expression); } catch { /* mid-transition */ }
    if (value) return value;
    if (Date.now() - start > timeoutMs) throw new Error(`waitFor timeout: ${label}`);
    await sleep(250);
  }
}

let failures = 0;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Emulation.setDeviceMetricsOverride', {
    width: 430, height: 712, deviceScaleFactor: 2, mobile: true,
  });
  await call('Page.navigate', { url: BASE });
  await waitFor(`document.querySelectorAll('input').length >= 2 || document.body.innerText.length > 50`, 20000, 'app mount');

  // Seed the supervisor session (demo mode — same as probe-dashboard-design).
  await evaluate(`(async () => {
    localStorage.setItem('suab.session', JSON.stringify({
      mobile: '9812345678',
      employeeId: 'SUP001',
      loginTimestamp: new Date().toISOString(),
      dayKey: new Date().toISOString().slice(0, 10),
    }));
    location.reload();
  })()`);
  await waitFor(`!!document.querySelector('.sup__nav-item')`, 25000, 'supervisor dashboard');
  await sleep(800);

  // Tap the "Labour Updates" action card (the real user path).
  await evaluate(`(() => {
    const card = [...document.querySelectorAll('.home__grid .action-card')]
      .find((c) => (c.textContent || '').includes('Labour Updates'));
    card?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await waitFor(`!!document.querySelector('.supu__demo')`, 20000, 'labour updates screen');
  await sleep(900);

  // Dump the screen's key computed styles.
  const styles = await evaluate(`(() => {
    const pick = (el, props) => {
      if (!el) return null;
      const cs = getComputedStyle(el);
      const out = {};
      for (const p of props) out[p] = cs.getPropertyValue(p);
      const r = el.getBoundingClientRect();
      out._rect = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
      return out;
    };
    const title = document.querySelector('.home.supu .screen__title');
    const sub = document.querySelector('.home.supu .screen__subtitle');
    const demoRow = document.querySelector('.supu__row--demo');
    const empty = document.querySelector('.supu__empty');
    return JSON.stringify({
      title: title?.textContent ?? null,
      titleStyle: pick(title, ['font-size', 'text-align']),
      titleRect: title?._rect ?? null,
      subStyle: pick(sub, ['color', 'font-weight', 'text-align']),
      demoRowBg: pick(demoRow, ['background-color']),
      demoName: document.querySelector('.supu__row--demo .supu__text strong')?.textContent ?? null,
      demoSub: document.querySelector('.supu__row--demo .supu__text small')?.textContent ?? null,
      badge: document.querySelector('.supu__row--demo .supu__badge')?.textContent ?? null,
      video: !!document.querySelector('video.supu__media-video--demo'),
      videoReady: (() => { const v = document.querySelector('video.supu__media-video--demo'); return v ? v.readyState : -1; })(),
      audio: !!document.querySelector('.supu__audio-player'),
      voiceLabel: document.querySelector('.supu__audio-label')?.textContent ?? null,
      voiceLabelColor: pick(document.querySelector('.supu__audio-label'), ['color']),
      empty: empty?.textContent ?? null,
      emptyStyle: pick(empty, ['font-size', 'color']),
      back: document.querySelector('.home__back')?.textContent ?? null,
      nav: [...document.querySelectorAll('.sup__nav-item')].map((n) => n.textContent.trim()),
    });
  })()`);
  const d = JSON.parse(styles);
  console.log('\n=== UPDATES SCREEN ===\n' + JSON.stringify(d, null, 1));

  // Design-conformance checks (values from the mockup).
  check('title is "Labour Updates"', d.title === 'Labour Updates', d.title);
  check('title left-aligned 26px', d.titleStyle['text-align'] === 'left' && d.titleStyle['font-size'] === '26px', `${d.titleStyle['text-align']} / ${d.titleStyle['font-size']}`);
  check('title hugs left edge (x≈20)', d.titleStyle._rect && d.titleStyle._rect.x <= 24, `x=${d.titleStyle._rect?.x}`);
  check('subtitle slate-600 #475569', d.subStyle.color === 'rgb(71, 85, 105)', d.subStyle.color);
  check('subtitle left-aligned', d.subStyle['text-align'] === 'left', d.subStyle['text-align']);
  check('demo row pure white', d.demoRowBg['background-color'] === 'rgb(255, 255, 255)', d.demoRowBg['background-color']);
  check('demo row: Ramesh Kumar', d.demoName === 'Ramesh Kumar', d.demoName);
  check('demo row: 9988 · Machine No. M-01', (d.demoSub || '').includes('9988') && (d.demoSub || '').includes('M-01'), d.demoSub);
  check('Submitted badge present', (d.badge || '').includes('Submitted'), d.badge);
  check('demo video present + metadata', d.video && d.videoReady >= 1, `readyState=${d.videoReady}`);
  check('voice note player present', d.audio, '');
  check('VOICE NOTE label slate-600', d.voiceLabelColor?.color === 'rgb(71, 85, 105)', d.voiceLabelColor?.color);
  check('empty copy "No other work updates yet"', d.empty === 'No other work updates yet', d.empty);
  check('empty state 14px slate-500', d.emptyStyle['font-size'] === '14px' && d.emptyStyle.color === 'rgb(100, 116, 139)', `${d.emptyStyle['font-size']} / ${d.emptyStyle.color}`);
  check('back chip present', (d.back || '').trim().length > 0, d.back);
  check('bottom nav 4 tabs', d.nav.length === 4, d.nav.join(' | '));

  // Screenshot for visual comparison.
  const shot = await call('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs');
  fs.writeFileSync(SHOT, Buffer.from(shot.data, 'base64'));
  console.log('\nscreenshot saved: ' + SHOT);
} catch (error) {
  failures++;
  console.log('PROBE ERROR:', error.message);
  try { console.log('body:', await evaluate(`document.body.innerText.slice(0, 300)`)); } catch { /* gone */ }
}

chrome.kill();
server.httpServer.close();
process.exit(failures === 0 ? 0 : 1);
