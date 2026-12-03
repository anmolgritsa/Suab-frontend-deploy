/**
 * probe-alerts-demo.mjs — verify the Supervisor Alerts screen's demo section
 * end-to-end in headless Chrome:
 *   1. login (phone + SUP001) → supervisor dashboard
 *   2. tap the bottom-nav "Alerts" tab (the user's real path)
 *   3. assert the 3 demo cards (Raw Material / Output / Machine Defect)
 *   4. assert image + audio elements resolve (naturalWidth / readyState)
 *   5. tap the image → lightbox opens (fixed overlay) → close works
 *   6. dump console errors / exceptions / network calls to supabase
 */
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createServer } from 'vite';

const PORT = Number(process.env.PROBE_PORT ?? 4181);
const BASE = `http://localhost:${PORT}/Suab-frontend-deploy/`;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const server = await createServer({
  root: process.cwd(),
  server: { port: PORT, strictPort: true },
  logLevel: 'error',
});
await server.listen();
console.log('DEV server up at', BASE);

/* ### section-browser */
const dir = `${tmpdir()}\\supab-probe-${Date.now()}`;
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=9231', `--user-data-dir=${dir}`,
  '--no-first-run', '--disable-gpu', '--autoplay-policy=no-user-gesture-required',
  'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);

const list = await (await fetch('http://127.0.0.1:9231/json')).json();
const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl);
let nextId = 0;
const pending = new Map();
const consoleLogs = [];
const exceptions = [];
const supabaseCalls = [];
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === 'Runtime.consoleAPICalled') {
    consoleLogs.push(msg.params.type + ': ' + (msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    exceptions.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || '?');
  }
  if (msg.method === 'Network.responseReceived') {
    const url = msg.params.response.url;
    if (url.includes('supabase')) {
      supabaseCalls.push(msg.params.response.status + ' ' + url.replace(/https:\/\/[^/]+/, ''));
    }
  }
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
    try { value = await evaluate(expression); } catch { /* page mid-transition */ }
    if (value) return value;
    if (Date.now() - start > timeoutMs) throw new Error(`waitFor timeout: ${label}`);
    await sleep(250);
  }
}

/* ### section-flow */
let failures = 0;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

try {
  await call('Page.enable');
  await call('Runtime.enable');
  await call('Log.enable');
  await call('Network.enable');
  await call('Page.navigate', { url: BASE });
  await waitFor(`document.querySelectorAll('input').length >= 2 || document.body.innerText.length > 50`, 20000, 'app mount');

  // Seed a supervisor session directly (demo mode): the login form still
  // calls the live Supabase auth endpoint (utils/authApi.js — pre-existing,
  // out of this probe's scope), so we route by role via localStorage.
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
  console.log('supervisor session seeded, dashboard visible');

  // The user's path: bottom-nav "Alerts" tab.
  await evaluate(`(async () => {
    const tab = [...document.querySelectorAll('.sup__nav-item')]
      .find((b) => b.textContent.trim().toLowerCase().includes('alert'));
    if (!tab) throw new Error('Alerts tab not found');
    tab.click();
  })()`);
  await waitFor(`!!document.querySelector('.supal__demo')`, 15000, 'alerts screen demo section');
  await sleep(2000);

  /* ### section-demo-cards */
  const cards = await evaluate(`(async () => {
    const demo = document.querySelector('.supal__demo');
    const cards = [...demo.querySelectorAll('.supal__card--demo')];
    const imgs = [...demo.querySelectorAll('img.supal__img')];
    const audios = [...demo.querySelectorAll('audio.supal__audio-player')];
    const imgState = await Promise.all(imgs.map((img) => new Promise((res) => {
      if (img.complete && img.naturalWidth > 0) return res('loaded');
      img.addEventListener('load', () => res('loaded'), { once: true });
      img.addEventListener('error', () => res('error'), { once: true });
      setTimeout(() => res('timeout'), 8000);
    })));
    const audioState = await Promise.all(audios.map((a) => new Promise((res) => {
      if (a.readyState >= 1) return res('ready');
      a.addEventListener('loadedmetadata', () => res('ready'), { once: true });
      a.addEventListener('error', () => res('error'), { once: true });
      setTimeout(() => res('timeout'), 8000);
    })));
    return JSON.stringify({
      heading: demo.querySelector('.supal__section-heading')?.textContent ?? null,
      cardCount: cards.length,
      types: cards.map((c) => c.querySelector('.supal__type')?.textContent.trim() ?? null),
      names: cards.map((c) => c.querySelector('.supal__who strong')?.textContent ?? null),
      machines: cards.map((c) => c.querySelector('.supal__thumb')?.textContent.trim() ?? null),
      imgCount: imgs.length,
      imgState,
      audioCount: audios.length,
      audioState,
      audioControls: audios.map((a) => a.controls),
    });
  })()`);
  const c = JSON.parse(cards);
  console.log('\n=== DEMO CARDS ===\n' + cards);
  check('exactly 3 demo cards', c.cardCount === 3, `got ${c.cardCount}`);
  check('3 types present', (c.types ?? []).length === 3 && c.types.every(Boolean), (c.types ?? []).join(' | '));
  check('3 labour names', (c.names ?? []).length === 3 && c.names.every(Boolean), (c.names ?? []).join(' | '));
  check('3 machine numbers', (c.machines ?? []).length === 3 && c.machines.every((m) => /M-\d/.test(m)), (c.machines ?? []).join(' | '));
  check('3 images all loaded', c.imgCount === 3 && c.imgState.every((s) => s === 'loaded'), c.imgState.join(','));
  check('3 audio players with controls, metadata ready', c.audioCount === 3 && c.audioState.every((s) => s === 'ready') && c.audioControls.every(Boolean), c.audioState.join(','));

  /* ### section-playback */
  // Actually play the audio (headless: autoplay policy disabled above).
  const played = await evaluate(`(async () => {
    const a = document.querySelector('.supal__demo audio.supal__audio-player');
    try {
      await a.play();
      await new Promise((r) => setTimeout(r, 1200));
      const out = { playing: !a.paused, time: a.currentTime, duration: a.duration, error: null };
      a.pause(); a.currentTime = 0;
      return JSON.stringify(out);
    } catch (e) { return JSON.stringify({ playing: false, error: String(e) }); }
  })()`);
  const p = JSON.parse(played);
  console.log('\n=== AUDIO PLAYBACK ===\n' + played);
  check('audio actually plays', p.playing === true && p.time > 0, p.error ? `error: ${p.error}` : `t=${p.time}s / ${p.duration}s`);

  /* ### section-lightbox */
  // Tap the first demo image → lightbox opens as a fixed overlay.
  await evaluate(`document.querySelector('.supal__img-btn').click()`);
  await waitFor(`!!document.querySelector('.supal__lightbox')`, 5000, 'lightbox open');
  const lb = await evaluate(`(async () => {
    const el = document.querySelector('.supal__lightbox');
    const style = getComputedStyle(el);
    const img = el.querySelector('.supal__lightbox-img');
    const imgOk = await new Promise((res) => {
      if (img.complete && img.naturalWidth > 0) return res(true);
      img.addEventListener('load', () => res(true), { once: true });
      img.addEventListener('error', () => res(false), { once: true });
      setTimeout(() => res(false), 8000);
    });
    return JSON.stringify({
      position: style.position, inset: style.top + '/' + style.left,
      zIndex: style.zIndex, backdrop: style.backgroundColor,
      caption: el.querySelector('.supal__lightbox-caption')?.innerText?.replace(/\\n/g, ' · ') ?? null,
      imgLoaded: imgOk,
      closeBtn: !!el.querySelector('.supal__lightbox-close'),
    });
  })()`);
  const l = JSON.parse(lb);
  console.log('\n=== LIGHTBOX ===\n' + lb);
  check('lightbox is a fixed full-screen overlay', l.position === 'fixed' && l.zIndex !== 'auto', `position=${l.position} z=${l.zIndex}`);
  check('lightbox image loads', l.imgLoaded === true);
  check('lightbox has caption + close button', !!l.caption && l.closeBtn === true, l.caption ?? '');

  // Close via the close button.
  await evaluate(`document.querySelector('.supal__lightbox-close').click()`);
  await waitFor(`!document.querySelector('.supal__lightbox')`, 5000, 'lightbox closed');
  check('lightbox closes via button', true);

  // Reopen, close via backdrop tap.
  await evaluate(`document.querySelector('.supal__img-btn').click()`);
  await waitFor(`!!document.querySelector('.supal__lightbox')`, 5000, 'lightbox reopen');
  await evaluate(`(async () => {
    const el = document.querySelector('.supal__lightbox');
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  })()`);
  await waitFor(`!document.querySelector('.supal__lightbox')`, 5000, 'lightbox closed by backdrop');
  check('lightbox closes via backdrop tap', true);

  /* ### section-sos-intact */
  const sos = await evaluate(`JSON.stringify({
    sosHeading: [...document.querySelectorAll('.supal__section-heading')].map((h) => h.textContent),
    sosSection: !!document.querySelector('.supal__sos-section'),
    sosState: document.querySelector('.supal__state-text')?.textContent ?? null,
  })`);
  console.log('\n=== SOS SECTION (must remain intact) ===\n' + sos);
  check('SOS section still present', JSON.parse(sos).sosSection === true);
} catch (error) {
  failures++;
  console.log('PROBE ERROR:', error.message);
  try {
    console.log('body at error:', await evaluate(`document.body.innerText.slice(0, 400)`));
  } catch { /* page gone */ }
}

/* ### section-report */
console.log('\n=== SUPABASE CALLS OBSERVED (' + supabaseCalls.length + ') ===');
for (const line of supabaseCalls.slice(0, 12)) console.log(line);
console.log('\n=== EXCEPTIONS (' + exceptions.length + ') ===');
for (const line of exceptions.slice(0, 10)) console.log(line);
console.log('\n=== CONSOLE (' + consoleLogs.length + ') ===');
for (const line of consoleLogs.slice(0, 20)) console.log(line);
console.log('\n' + (failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'));
chrome.kill();
server.httpServer.close();
process.exit(failures === 0 ? 0 : 1);
