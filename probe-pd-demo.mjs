/**
 * probe-pd-demo.mjs — verifies the Product Dimensions screen shows the demo
 * values (Length 6 meter / Diameter 15 mm / Thickness 4 mm) after the demo
 * assignments swap in App.jsx, walking the REAL user path in headless Chrome
 * against the production build:
 *
 *   seeded session (LAB001) -> attendance -> tap Check In
 *     -> machine allotment (M-01 / Stainless Steel Welded Pipes)
 *     -> tap Job card -> Product Dimensions -> assert values + screenshot
 *
 * Also records every network request and fails if any leaves localhost
 * (proves demo mode triggers no API calls).
 * Run with:  node probe-pd-demo.mjs
 */

import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from 'vite'

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const DEBUG_PORT = 9228
const SHOT = join(import.meta.dirname, '.tmp-pd-demo-shot.png')

function launchChrome() {
  const userDir = mkdtempSync(join(tmpdir(), 'suab-pd-'))
  const child = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=' + DEBUG_PORT,
    '--user-data-dir=' + userDir, '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome did not start')), 20000)
    child.stderr.on('data', (chunk) => {
      const m = String(chunk).match(/DevTools listening on (ws:\/\/\S+)/)
      if (m) { clearTimeout(timer); resolve({ child, userDir }) }
    })
  })
}

async function connectPage() {
  const list = await (await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/list')).json()
  const page = list.find((t) => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('ws failed')) })
  let nextId = 0
  const pending = new Map()
  const requests = []
  const exceptions = []
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message))
      else resolve(msg.result)
      return
    }
    if (msg.method === 'Network.requestWillBeSent') {
      requests.push(msg.params.request.url)
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      exceptions.push(msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text || '?')
    }
  }
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    nextId += 1
    pending.set(nextId, { resolve, reject })
    ws.send(JSON.stringify({ id: nextId, method, params }))
  })
  return { send, requests, exceptions, close: () => ws.close() }
}

async function evaluate(page, expression) {
  const result = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description || 'Page script threw')
  }
  return result.result.value
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// --- start preview server (production build) ---
const server = await preview({ preview: { port: 4188, strictPort: true } })
console.log('preview server on http://localhost:4188/')

const { child, userDir } = await launchChrome()
const page = await connectPage()
await page.send('Page.enable')
await page.send('Runtime.enable')
await page.send('Network.enable')
await page.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })

let failures = 0
const check = (name, ok, detail = '') => {
  console.log((ok ? '  PASS ' : '  FAIL ') + name + (detail ? ' — ' + detail : ''))
  if (!ok) failures += 1
}

try {
  // 1) seed a labour session, then load the app
  await page.send('Page.navigate', { url: 'http://localhost:4188/' })
  await sleep(1500)
  await evaluate(page, `
    localStorage.clear();
    localStorage.setItem('suab.session', JSON.stringify({ mobile: '9876543210', employeeId: 'LAB001' }));
    localStorage.setItem('suab.language', JSON.stringify('en'));
    'seeded'
  `)
  await page.send('Page.navigate', { url: 'http://localhost:4188/' })
  await sleep(2000)

  // 2) attendance -> tap Check In (real button; demo check-in, no API)
  const atAttendance = await evaluate(page, `Boolean(document.querySelector('.att'))`)
  check('app opens on attendance', atAttendance)
  await evaluate(page, `
    (async () => {
      const btn = Array.from(document.querySelectorAll('button'))
        .find((b) => /check in/i.test(b.textContent));
      btn.click();
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      for (let i = 0; i < 30 && !document.querySelector('.allot'); i += 1) await sleep(100);
      return Boolean(document.querySelector('.allot'));
    })()
  `)
  await sleep(800) // allow loadAssignment()'s demo fetch to land

  // 3) allotment shows the demo assignment
  const allot = JSON.parse(await evaluate(page, `
    JSON.stringify({
      machine: document.querySelector('.allot-card--machine .allot-card__value')?.textContent.trim() ?? null,
      job: document.querySelector('.allot-card--job .allot-card__value')?.textContent.trim() ?? null,
    })
  `))
  check('allotment machine is M-01', allot.machine === 'M-01', String(allot.machine))
  check('allotment job is Stainless Steel Welded Pipes',
    /stainless steel welded pipes/i.test(allot.job ?? ''), String(allot.job))

  // 4) tap the Job card -> Product Dimensions
  await evaluate(page, `
    (async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      document.querySelector('.allot-card--job').click();
      for (let i = 0; i < 30 && !document.querySelector('.pdim-screen'); i += 1) await sleep(100);
      return Boolean(document.querySelector('.pdim-screen'));
    })()
  `)
  await sleep(500)

  const pd = JSON.parse(await evaluate(page, `
    JSON.stringify({
      title: document.querySelector('.pdim-heading__title')?.textContent.trim() ?? null,
      product: document.querySelector('.pdim-dims__product')?.textContent.trim() ?? null,
      grade: document.querySelector('.pdim-dims__grade')?.textContent.trim() ?? null,
      rows: Array.from(document.querySelectorAll('.pdim-dims__item')).map((row) => ({
        label: row.querySelector('.pdim-dims__label')?.textContent.trim() ?? null,
        num: row.querySelector('.pdim-dims__num')?.textContent.trim() ?? null,
        unit: row.querySelector('.pdim-dims__unit')?.textContent.trim() ?? null,
      })),
      callouts: Array.from(document.querySelectorAll('.pdim-box__text')).map((c) => c.textContent.trim()),
      emDashes: document.querySelectorAll('.pdim-dims__num').length
        && Array.from(document.querySelectorAll('.pdim-dims__num')).filter((n) => n.textContent.trim() === '—').length,
    })
  `))
  check('screen title', pd.title === 'Product Dimensions', String(pd.title))
  check('product name', pd.product === 'Stainless Steel Welded Pipes', String(pd.product))
  check('grade chip', /SS\s*304/.test(pd.grade ?? ''), String(pd.grade))
  const byLabel = Object.fromEntries(pd.rows.map((r) => [r.label, r]))
  check('Length = 6 meter', byLabel.Length?.num === '6' && byLabel.Length?.unit === 'meter',
    JSON.stringify(byLabel.Length))
  check('Diameter = 15 mm', byLabel.Diameter?.num === '15' && byLabel.Diameter?.unit === 'mm',
    JSON.stringify(byLabel.Diameter))
  check('Thickness = 4 mm', byLabel.Thickness?.num === '4' && byLabel.Thickness?.unit === 'mm',
    JSON.stringify(byLabel.Thickness))
  check('no em-dash placeholders', pd.emDashes === 0, String(pd.emDashes))
  check('3 on-diagram callouts with values',
    pd.callouts.length === 3 && pd.callouts.every((c) => /\d/.test(c)),
    JSON.stringify(pd.callouts))

  await screenshot()
  async function screenshot() {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(SHOT, Buffer.from(data, 'base64'))
    console.log('  screenshot saved: ' + SHOT)
  }

  // 5) network: every request must stay on localhost (no API calls)
  const external = page.requests.filter((u) => !/^https?:\/\/(localhost|127\.0\.0\.1):/.test(u))
  check('no non-localhost network requests', external.length === 0,
    external.length ? external.slice(0, 5).join(' | ') : String(page.requests.length) + ' requests, all local')
  const supabaseish = page.requests.filter((u) => /supabase|functions\/v1/i.test(u))
  check('no supabase/function requests', supabaseish.length === 0,
    supabaseish.length ? supabaseish.slice(0, 5).join(' | ') : 'none')
  check('no page exceptions', page.exceptions.length === 0,
    page.exceptions.slice(0, 2).join(' | '))
} finally {
  page.close()
  child.kill()
  await new Promise((r) => setTimeout(r, 300))
  await server.close()
}

console.log(failures === 0 ? '\nALL CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
