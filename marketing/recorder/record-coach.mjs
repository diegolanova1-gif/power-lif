// Graba el flujo del coach con datos demo: revisa el comentario de dolor de Mateo,
// responde, marca revisado y muestra el ranking.
// Captura frames PNG (390x844) y deja marketing/recorder/out/coach-frames.txt para ffmpeg.
// Requiere la app en BASE (npx next dev -p 3123) y el seed demo cargado.
import { chromium } from 'playwright-core'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const HERE = dirname(fileURLToPath(import.meta.url))
const OUT = join(HERE, 'out')
const FRAMES = join(OUT, 'coach-frames')
mkdirSync(FRAMES, { recursive: true })

const BASE = 'http://localhost:3124'
const PASS = readFileSync(join(HERE, '.demo-password'), 'utf8').trim()
const EMAIL = 'pr-demo-coach@example.com'
const REPLY = 'Mateo, bajá 5 kg en la pausa y avisame cómo sigue el hombro.'
const pause = ms => new Promise(r => setTimeout(r, ms))

const browser = await chromium.launch({ channel: 'chrome', headless: true })
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
// oculta los overlays de desarrollo de Next (indicador "Compiling"/"Rendering")
await context.addInitScript(() => {
  const add = () => {
    const s = document.createElement('style')
    s.textContent = 'nextjs-portal,[data-nextjs-toast],[data-nextjs-dev-tools-button],[data-next-badge-root]{display:none!important}'
    ;(document.head || document.documentElement).appendChild(s)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add)
  else add()
})
const page = await context.newPage()
page.setDefaultTimeout(30000)

// captura continua de frames con marca de tiempo
const manifest = []
const t0 = Date.now()
let running = true
let n = 0
const capture = async () => {
  while (running) {
    const f = join(FRAMES, String(n).padStart(5, '0') + '.png')
    try {
      await page.screenshot({ path: f, timeout: 5000 })
      manifest.push({ f, t: Date.now() - t0 })
      n++
    } catch { /* navegación en curso: saltar frame */ }
  }
}
const capP = capture()

try {
  // 1. Login como coach
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
  await pause(800)
  await page.getByRole('button', { name: 'Soy coach' }).click()
  await pause(600)
  await page.fill('#email', EMAIL)
  await pause(300)
  await page.fill('input[type=password]', PASS)
  await pause(300)
  await page.click('button[type=submit]')
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 30000 })
  await pause(1200)

  // 2. Revisiones: observación de Mateo con dolor
  await page.goto(`${BASE}/coach/reviews`, { waitUntil: 'networkidle' })
  await pause(1500)
  await page.getByText('Mateo Giménez').first().click()
  await pause(1800)
  await page.getByText('Me molestó el hombro').first().scrollIntoViewIfNeeded()
  await pause(1500)

  // 3. Responder y marcar revisado
  const box = page.locator('textarea').first()
  await box.click()
  await box.pressSequentially(REPLY, { delay: 45 })
  await pause(900)
  await page.getByRole('button', { name: /Marcar revisado/i }).first().click()
  await pause(2000)

  // 4. Ranking del team
  await page.goto(`${BASE}/coach/teams`, { waitUntil: 'networkidle' })
  await pause(1200)
  await page.getByText('Equipo Fuerza').first().click()
  await pause(3000)
  await page.mouse.wheel(0, 300)
  await pause(2500)
} finally {
  running = false
  await capP
  await context.close()
  await browser.close()
}

// lista para ffmpeg concat: cada frame dura hasta el siguiente
const toPath = p => p.replace(/\\/g, '/')
let list = ''
for (let k = 0; k < manifest.length; k++) {
  const next = k + 1 < manifest.length ? manifest[k + 1].t : manifest[k].t + 300
  const dur = Math.max(0.05, (next - manifest[k].t) / 1000)
  list += `file '${toPath(manifest[k].f)}'\nduration ${dur.toFixed(3)}\n`
}
if (manifest.length) list += `file '${toPath(manifest.at(-1).f)}'\n`
writeFileSync(join(OUT, 'coach-frames.txt'), list)
console.log('frames', manifest.length)
