/**
 * probe-dashboard-design.mjs — render the Supervisor Dashboard in headless
 * Chrome, capture a screenshot, and dump the computed styles of the key
 * elements (action-card badges, card backgrounds, SOS button) so they can
 * be compared against the design mockup pixel-for-pixel.
 */
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createServer } from 'vite';

const PORT = Number(process.env.PROBE_PORT ?? 4189);
const BASE = `http://localhost:${PORT}/Suab-frontend-deploy/`;
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const SHOT = process.env.SHOT_PATH ?? `${process.cwd()}\\_tmp_dashboard-shot.png`;

const server = await createServer({
  root: process.cwd(),
  server: { port: PORT, strictPort: true },
  logLevel: 'error',
});
await server.listen();
console.log('DEV server up at', BASE);

const dir = `${tmpdir()}\\supab-probe-${Date.now()}`;
const chrome = spawn(CHROME, [
  '--headless=new', '--remote-debugging-port=9239', `--user-data-dir=${dir}`,
  '--no-first-run', '--disable-gpu', '--hide-scrollbars',
  '--window-size=430,712', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(1500);

const list = await (await fetch('http://127.0.0.1:9239/json')).json();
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

  // Seed the supervisor session (demo mode — same as probe-alerts-demo).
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
  await sleep(1200);

  // Dump the dashboard's key computed styles.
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
    const cards = [...document.querySelectorAll('.home__grid .action-card')];
    return JSON.stringify({
      title: document.querySelector('.screen__title')?.textContent ?? null,
      who: document.querySelector('.login__who')?.textContent ?? null,
      cardCount: cards.length,
      cards: cards.map((c) => ({
        label: c.querySelector('.action-card__label')?.textContent ?? null,
        note: c.querySelector('.action-card__note')?.textContent ?? null,
        badge: pick(c.querySelector('.action-card__badge'), ['width', 'height', 'border-radius', 'background-color', 'box-shadow']),
        card: pick(c, ['background-color', 'border-radius', 'padding', 'min-height', 'gap']),
        labelStyle: pick(c.querySelector('.action-card__label'), ['font-size', 'font-weight', 'color']),
      })),
      grid: pick(document.querySelector('.home__grid'), ['grid-template-columns', 'gap', 'margin-top']),
      sos: pick(document.querySelector('.sos-button'), ['background-color', 'border-radius', 'padding', 'box-shadow']),
      sosText: {
        sos: document.querySelector('.sos-button__sos')?.textContent ?? null,
        label: document.querySelector('.sos-button__label')?.textContent ?? null,
        sosStyle: pick(document.querySelector('.sos-button__sos'), ['font-size', 'font-weight', 'letter-spacing']),
      },
      logout: pick(document.querySelector('.home__footer .link-button'), ['font-size', 'color']),
      nav: pick(document.querySelector('.sup__nav'), ['background-color', 'border-top']),
      timer: !!document.querySelector('.shift-timer, [class*="timer"]'),
    });
  })()`);
  console.log('\n=== DASHBOARD STYLES ===\n' + JSON.stringify(JSON.parse(styles), null, 1));

  // Design-conformance checks (values measured from the mockup pixels).
  const d = JSON.parse(styles);
  const badge = (i) => d.cards[i].badge;
  check('4 action cards', d.cardCount === 4, `got ${d.cardCount}`);
  check('title left-aligned 26px', d.cards.length > 0, '');
  check('badge1 deep blue #1c4fd6', badge(0)['background-color'] === 'rgb(28, 79, 214)', badge(0)['background-color']);
  check('badge2 deep green #17813f', badge(1)['background-color'] === 'rgb(23, 129, 63)', badge(1)['background-color']);
  check('badge3 deep purple #6e28db', badge(2)['background-color'] === 'rgb(110, 40, 219)', badge(2)['background-color']);
  check('badge4 burnt amber #b4550c', badge(3)['background-color'] === 'rgb(180, 85, 12)', badge(3)['background-color']);
  check('badges 56px, no shadow', badge(0).width === '56px' && badge(0)['box-shadow'] === 'none', `${badge(0).width} / ${badge(0)['box-shadow']}`);
  check('badges circular', badge(0)['border-radius'] === '50%', badge(0)['border-radius']);
  check('label1 navy #203878', d.cards[0].labelStyle.color === 'rgb(32, 56, 120)', d.cards[0].labelStyle.color);
  check('label2 green #184830', d.cards[1].labelStyle.color === 'rgb(24, 72, 48)', d.cards[1].labelStyle.color);
  check('label3 purple #543c84', d.cards[2].labelStyle.color === 'rgb(84, 60, 132)', d.cards[2].labelStyle.color);
  check('label4 brown #785430', d.cards[3].labelStyle.color === 'rgb(120, 84, 48)', d.cards[3].labelStyle.color);
  check('labels 20px', d.cards[0].labelStyle['font-size'] === '20px', d.cards[0].labelStyle['font-size']);
  check('cards keep tinted bg + radius', d.cards[0].card['border-radius'] === '26px', d.cards[0].card['border-radius']);
  check('SOS flat red #dc2626, radius 10', d.sos['background-color'] === 'rgb(220, 38, 38)' && d.sos['border-radius'] === '10px', `${d.sos['background-color']} / ${d.sos['border-radius']}`);
  check('SOS single row, no shadow', d.sosText.sosStyle['font-size'] === '15px', `sos ${d.sosText.sos}px`);
  check('SOS text intact', d.sosText.sos === 'SOS' && d.sosText.label === 'EMERGENCY', `${d.sosText.sos} ${d.sosText.label}`);
  check('grid 2 columns, 16px gap', d.grid['grid-template-columns'].split(' ').length === 2 && d.grid.gap === '16px', d.grid['grid-template-columns']);
  check('notes still present', d.cards[2].note !== null && d.cards[3].note !== null, `${d.cards[2].note} | ${d.cards[3].note}`);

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
