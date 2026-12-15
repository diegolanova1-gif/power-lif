// Genera el kit de redes de Power Routine.
// Uso: node marketing/build.mjs   (desde la raíz del repo)
// Requiere Chrome o Edge instalado. Salida: marketing/out/**.png
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = dirname(fileURLToPath(import.meta.url))
const HTML = join(ROOT, 'html')
const OUT = join(ROOT, 'out')
const BROWSERS = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]
const BROWSER = BROWSERS.find(existsSync)
if (!BROWSER) throw new Error('No encontré Chrome ni Edge')

// ---------- marca ----------
const DUMBBELL = `<path d="M17.596 12.768a2 2 0 1 0 2.829-2.829l-1.768-1.767a2 2 0 0 0 2.828-2.829l-2.828-2.828a2 2 0 0 0-2.829 2.828l-1.767-1.768a2 2 0 1 0-2.829 2.829z"/><path d="m2.5 21.5 1.4-1.4"/><path d="m20.1 3.9 1.4-1.4"/><path d="M5.343 21.485a2 2 0 1 0 2.829-2.828l1.767 1.768a2 2 0 1 0 2.829-2.829l-6.364-6.364a2 2 0 1 0-2.829 2.829l1.768 1.767a2 2 0 0 0-2.828 2.829z"/><path d="m9.6 14.4 4.8-4.8"/>`
const icon = (size, bg = true) => `
<div class="ico" style="width:${size}px;height:${size}px;${bg ? '' : 'background:none;box-shadow:none'}">
  <svg viewBox="0 0 24 24" width="${size * 0.5}" height="${size * 0.5}" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${DUMBBELL}</svg>
</div>`
const brand = (s = 56) => `<div class="brand">${icon(s)}<span style="font-size:${s * 0.62}px">Power Routine</span></div>`
const phone = (name, w, extra = '') =>
  `<div class="phone" style="width:${w}px;${extra}"><img src="../screens/${name}.webp"></div>`

const CSS = `
:root{--bg:#0b0b0f;--el:#16161b;--tx:#f4f4f5;--dim:#a1a1aa;--faint:#71717a;--pri:#6360ff;--soft:#a5a3ff;--ok:#22c55e}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden}
body{background:var(--bg);color:var(--tx);font-family:'Inter',system-ui,sans-serif;position:relative}
body.clear{background:transparent}
.mono{font-family:'Geist Mono',ui-monospace,monospace}
.ico{border-radius:50%;background:var(--pri);display:grid;place-items:center;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 12px 40px rgba(99,96,255,.45)}
.brand{display:flex;align-items:center;gap:16px;font-weight:800;letter-spacing:-.03em}
.glow{position:absolute;border-radius:50%;filter:blur(120px);background:var(--pri);opacity:.32;pointer-events:none}
.kicker{font-family:'Geist Mono',monospace;font-size:26px;letter-spacing:.18em;text-transform:uppercase;color:var(--soft);font-weight:500}
h1,h2{font-weight:800;letter-spacing:-.045em;line-height:1.02}
.dim{color:var(--dim)} .pri{color:var(--soft)}
.phone{position:absolute;border-radius:9% / 4.2%;overflow:hidden;border:7px solid #26262d;background:#000;box-shadow:0 40px 120px rgba(0,0,0,.7),0 0 0 2px #0e0e12,0 0 90px rgba(99,96,255,.25)}
.phone img{display:block;width:100%;height:auto}
.chip{position:absolute;background:var(--el);border:1px solid rgba(255,255,255,.1);border-radius:22px;padding:22px 30px;font-size:34px;font-weight:600;color:var(--tx);box-shadow:0 20px 60px rgba(0,0,0,.5)}
.chip small{display:block;font-size:22px;color:var(--faint);font-weight:500;margin-top:4px}
.pill{display:inline-flex;align-items:center;gap:12px;background:var(--pri);color:#fff;font-weight:700;border-radius:999px;box-shadow:0 18px 60px rgba(99,96,255,.5)}
.foot{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:center;color:var(--faint);font-family:'Geist Mono',monospace}
`
const page = (w, h, body, cls = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body class="${cls}" style="width:${w}px;height:${h}px">${body}</body></html>`

const jobs = []
const add = (dir, name, w, h, body, cls = '') => jobs.push({ dir, name, w, h, html: page(w, h, body, cls) })

// ---------- 1. LOGOS ----------
add('logos', 'logo-icono-1024', 1024, 1024, `<div style="position:absolute;inset:0;display:grid;place-items:center">${icon(1024)}</div>`.replace('box-shadow', 'x'), 'clear')
add('logos', 'foto-perfil-800', 800, 800, `<div style="position:absolute;inset:0;background:var(--pri);display:grid;place-items:center"><svg viewBox="0 0 24 24" width="440" height="440" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${DUMBBELL}</svg></div>`)
add('logos', 'logo-horizontal-fondo-oscuro', 1600, 500, `<div style="position:absolute;inset:0;display:grid;place-items:center">${brand(170)}</div>`)
add('logos', 'logo-horizontal-transparente', 1600, 500, `<div style="position:absolute;inset:0;display:grid;place-items:center">${brand(170)}</div>`, 'clear')

// ---------- 2. CARRUSEL INSTAGRAM 1080x1350 ----------
const W = 1080, H = 1350
const top = `<div style="position:absolute;left:72px;top:72px">${brand(52)}</div>`
const page_n = (n) => `<div class="foot" style="padding:0 72px 64px;font-size:24px"><span>power-routine</span><span>${n}/7</span></div>`
add('instagram-carrusel', 'slide-1-hook', W, H, `
  <div class="glow" style="width:700px;height:700px;right:-200px;top:-150px"></div>${top}
  <div style="position:absolute;left:72px;right:72px;top:420px">
    <div class="kicker">Para coaches</div>
    <h1 style="font-size:124px;margin-top:28px">¿Cómo sabés si tu alumno <span class="pri">hizo la rutina</span>?</h1>
    <p class="dim" style="font-size:40px;margin-top:44px">Deslizá →</p>
  </div>${page_n(1)}`)
add('instagram-carrusel', 'slide-2-problema', W, H, `
  ${top}
  <div style="position:absolute;left:72px;right:72px;top:210px">
    <div class="kicker">El problema</div>
    <h2 style="font-size:96px;margin-top:24px">Tu seguimiento está repartido en <span class="pri">4 lugares</span>.</h2>
  </div>
  <div class="chip" style="left:72px;top:690px;transform:rotate(-3deg)">“Profe hoy no pude”<small>WhatsApp · 23:41</small></div>
  <div class="chip" style="right:72px;top:790px;transform:rotate(2.5deg)">Rutina_v7_FINAL.xlsx<small>Excel · nadie la abre</small></div>
  <div class="chip" style="left:130px;top:960px;transform:rotate(1.5deg)">🎤 Audio de 3:42<small>“¿Qué peso era?”</small></div>
  <div class="chip" style="right:96px;top:1085px;transform:rotate(-2deg)">Foto del cuaderno<small>borrosa</small></div>
  ${page_n(2)}`)
add('instagram-carrusel', 'slide-3-programas', W, H, `
  ${top}
  <div style="position:absolute;left:72px;top:210px;width:440px">
    <div class="kicker">1 · Programás</div>
    <h2 style="font-size:68px;margin-top:24px">Semana a semana, <span class="pri">sin rehacer nada</span>.</h2>
    <p class="dim" style="font-size:30px;margin-top:30px;line-height:1.35">Duplicá la semana en un toque. Series, reps, kg o %RM, RPE y descanso.</p>
  </div>
  ${phone('builder', 440, 'right:50px;top:230px;transform:rotate(3deg)')}${page_n(3)}`)
add('instagram-carrusel', 'slide-4-registra', W, H, `
  ${top}
  <div style="position:absolute;left:72px;top:210px;width:440px">
    <div class="kicker">2 · Tu alumno registra</div>
    <h2 style="font-size:68px;margin-top:24px">“Hecho” o <span class="pri">“no pude”</span>. Con el motivo.</h2>
    <p class="dim" style="font-size:30px;margin-top:30px;line-height:1.35">Carga reps y peso por serie. Si algo le dolió, queda anotado.</p>
  </div>
  ${phone('registrar', 440, 'right:50px;top:230px;transform:rotate(-3deg)')}${page_n(4)}`)
add('instagram-carrusel', 'slide-5-revisas', W, H, `
  ${top}
  <div style="position:absolute;left:72px;top:210px;width:440px">
    <div class="kicker">3 · Revisás</div>
    <h2 style="font-size:68px;margin-top:24px">Todo en <span class="pri">un solo lugar</span>.</h2>
    <p class="dim" style="font-size:30px;margin-top:30px;line-height:1.35">Lo indicado vs. lo que hizo. Comentarios, dolor o cansancio, y respondés desde ahí.</p>
  </div>
  ${phone('revisiones', 440, 'right:50px;top:230px;transform:rotate(3deg)')}${page_n(5)}`)
add('instagram-carrusel', 'slide-6-medis', W, H, `
  ${top}
  <div style="position:absolute;left:72px;right:72px;top:210px">
    <div class="kicker">4 · Medís y los hacés competir</div>
    <h2 style="font-size:82px;margin-top:24px;width:760px">Progreso real y <span class="pri">ranking del team</span>.</h2>
  </div>
  ${phone('analytics', 400, 'left:90px;top:520px;transform:rotate(-4deg)')}
  ${phone('ranking', 400, 'right:90px;top:600px;transform:rotate(3deg)')}`)
add('instagram-carrusel', 'slide-7-cta', W, H, `
  <div class="glow" style="width:800px;height:800px;left:140px;top:150px;opacity:.4"></div>
  <div style="position:absolute;left:0;right:0;top:170px;display:grid;place-items:center">${icon(220)}</div>
  <div style="position:absolute;left:72px;right:72px;top:480px;text-align:center">
    <div class="kicker">Solo 50 lugares</div>
    <h1 style="font-size:100px;margin-top:26px">Los primeros <span class="pri">50 coaches</span> lo usan gratis.</h1>
    <p class="dim" style="font-size:40px;margin-top:36px;line-height:1.3">A cambio, solo te pido feedback honesto.<br>Vos me ayudás a armar el producto.</p>
    <div class="pill" style="font-size:44px;padding:30px 60px;margin-top:64px">Escribime “QUIERO” por DM</div>
  </div>${page_n(7)}`)

// ---------- 3. STORIES / REELS / TIKTOK 1080x1920 ----------
const SW = 1080, SH = 1920
add('stories', 'story-1-hook', SW, SH, `
  <div class="glow" style="width:900px;height:900px;left:-250px;top:100px"></div>
  <div style="position:absolute;left:72px;top:150px">${brand(60)}</div>
  <div style="position:absolute;left:72px;right:72px;top:420px">
    <div class="kicker">Para coaches de gimnasio</div>
    <h1 style="font-size:132px;margin-top:30px">Dejá el <span class="pri">Excel</span> y el WhatsApp.</h1>
  </div>
  ${phone('registrar', 600, 'left:240px;top:1130px;transform:rotate(-2deg)')}`)
add('stories', 'story-2-funciones', SW, SH, `
  <div class="glow" style="width:900px;height:900px;right:-300px;top:700px"></div>
  <div style="position:absolute;left:72px;top:150px">${brand(60)}</div>
  <div style="position:absolute;left:72px;right:72px;top:330px">
    <h2 style="font-size:104px">Rutinas. Seguimiento. <span class="pri">Ranking.</span></h2>
  </div>
  ${phone('builder', 400, 'left:50px;top:900px;transform:rotate(-5deg)')}
  ${phone('revisiones', 400, 'left:340px;top:1010px;z-index:2')}
  ${phone('ranking', 400, 'right:30px;top:900px;transform:rotate(5deg)')}`)
add('stories', 'story-3-cta', SW, SH, `
  <div class="glow" style="width:1000px;height:1000px;left:40px;top:300px;opacity:.4"></div>
  <div style="position:absolute;left:0;right:0;top:300px;display:grid;place-items:center">${icon(260)}</div>
  <div style="position:absolute;left:72px;right:72px;top:680px;text-align:center">
    <div class="kicker">Solo 50 lugares</div>
    <h1 style="font-size:124px;margin-top:30px">Los primeros <span class="pri">50 coaches</span>: gratis.</h1>
    <p class="dim" style="font-size:46px;margin-top:44px;line-height:1.3">Usalo y decime qué mejorar.</p>
    <div class="pill" style="font-size:52px;padding:36px 70px;margin-top:80px">Escribime “QUIERO”</div>
  </div>`)
const cover = (n, kick, head, scr) => add('portadas-tiktok-reels', `portada-${n}`, SW, SH, `
  <div class="glow" style="width:900px;height:900px;right:-300px;top:-100px"></div>
  <div style="position:absolute;left:72px;right:72px;top:260px">
    <div class="kicker">${kick}</div>
    <h1 style="font-size:138px;margin-top:30px">${head}</h1>
  </div>
  ${phone(scr, 640, 'left:220px;top:1060px;transform:rotate(2deg)')}`)
cover(1, 'Coaches', 'Tu alumno dice que <span class="pri">entrenó</span>. ¿Cómo lo sabés?', 'registrar')
cover(2, 'Seguimiento', 'Mirá lo que <span class="pri">no te cuentan</span>.', 'revisiones')
cover(3, 'Ranking', 'Hacé que tu team <span class="pri">compita</span>.', 'ranking')

// ---------- 4. YOUTUBE ----------
add('youtube', 'miniatura-1', 1280, 720, `
  <div class="glow" style="width:700px;height:700px;right:100px;top:-200px"></div>
  <div style="position:absolute;left:60px;top:60px">${brand(46)}</div>
  <div style="position:absolute;left:60px;top:190px;width:700px">
    <h1 style="font-size:96px">Dejé el <span class="pri">Excel</span>.</h1>
    <p class="dim" style="font-size:44px;margin-top:28px;font-weight:600">Así sigo a mis alumnos</p>
  </div>
  ${phone('revisiones', 300, 'right:40px;top:90px;transform:rotate(5deg)')}
  ${phone('registrar', 300, 'right:290px;top:170px;transform:rotate(-4deg)')}`)
add('youtube', 'miniatura-2', 1280, 720, `
  <div class="glow" style="width:700px;height:700px;left:-100px;top:200px"></div>
  <div style="position:absolute;left:60px;top:60px">${brand(46)}</div>
  <div style="position:absolute;left:60px;top:190px;width:760px">
    <h1 style="font-size:96px">Gratis para los primeros <span class="pri">50 coaches</span></h1>
    <div class="pill" style="font-size:40px;padding:22px 44px;margin-top:40px">Solo 50 lugares</div>
  </div>
  ${phone('analytics', 340, 'right:100px;top:60px;transform:rotate(4deg)')}`)
add('youtube', 'banner-canal-2560x1440', 2560, 1440, `
  <div class="glow" style="width:1200px;height:1200px;left:200px;top:100px;opacity:.28"></div>
  <div style="position:absolute;left:0;right:0;top:0;bottom:0;display:grid;place-items:center;text-align:center">
    <div>
      <div style="display:flex;justify-content:center">${brand(150)}</div>
      <p style="font-size:62px;margin-top:40px;color:var(--dim);font-weight:600">Rutinas · Seguimiento real · Ranking de equipo</p>
    </div>
  </div>`)

// ---------- 5. MOCKUPS TRANSPARENTES (para CapCut / Canva) ----------
for (const n of ['builder', 'registrar', 'revisiones', 'analytics', 'ranking']) {
  add('mockups-celular', `celular-${n}`, 700, 1500, phone(n, 620, 'left:40px;top:40px'), 'clear')
}

// ---------- render ----------
mkdirSync(HTML, { recursive: true })
let ok = 0
for (const j of jobs) {
  mkdirSync(join(OUT, j.dir), { recursive: true })
  const file = join(HTML, `${j.dir}__${j.name}.html`)
  writeFileSync(file, j.html)
  const out = resolve(OUT, j.dir, `${j.name}.png`)
  const args = [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--allow-file-access-from-files', '--run-all-compositor-stages-before-draw',
    '--virtual-time-budget=6000', `--window-size=${j.w},${j.h}`,
    ...(j.html.includes('class="clear"') ? ['--default-background-color=00000000'] : []),
    `--screenshot=${out}`, pathToFileURL(file).href,
  ]
  try { execFileSync(BROWSER, args, { stdio: 'ignore', timeout: 60000 }); ok++; console.log('OK ', j.dir, j.name) }
  catch (e) { console.log('ERR', j.dir, j.name, e.message) }
}
console.log(`${ok}/${jobs.length} listos → ${OUT}`)
