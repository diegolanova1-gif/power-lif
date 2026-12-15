import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
const HERE = dirname(fileURLToPath(import.meta.url))
const PASS = readFileSync(join(HERE, '.demo-password'), 'utf8').trim()
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
await page.goto('http://localhost:3124/login', { waitUntil: 'networkidle' })
await page.getByRole('button', { name: 'Soy coach' }).click()
await page.fill('#email', 'pr-demo-coach@example.com')
await page.fill('input[type=password]', PASS)
await page.click('button[type=submit]')
await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 30000 })
await page.goto('http://localhost:3124/coach/reviews', { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
await page.getByText('Mateo Giménez').first().click(); await page.waitForTimeout(2500); console.log('URL', page.url()); const t=await page.locator('body').innerText(); console.log('HAS molestó:', t.includes('Me molestó')); console.log(t.slice(0,600))
await page.screenshot({ path: join(HERE, 'out', 'debug-reviews.png') })
await browser.close()
