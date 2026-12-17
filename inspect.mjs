import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' })
const p = await b.newPage()
p.on('pageerror', console.error)
await p.goto('http://localhost:4173')
await p.waitForSelector('.hero', { timeout: 5000 })
for (const width of [1440, 390, 768, 360]) {
  await p.setViewportSize({ width, height: width === 1440 ? 960 : 844 })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: '/tmp/view' + width + '.png' })
}
await b.close()
