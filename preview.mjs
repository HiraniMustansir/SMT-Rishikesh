import { chromium } from '@playwright/test'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' })
const p = await b.newPage({ viewport: { width: 390, height: 837 }, deviceScaleFactor: 1 })
p.on('pageerror', console.error)
await p.goto('http://localhost:4173/')
await p.waitForSelector('.hero', { timeout: 6000 })
await p.evaluate(() => document.fonts.ready)
async function snap(t) {
  await p.waitForTimeout(360)
  await p.screenshot({ path: '/tmp/s' + t + '.png' })
}
for (const t of ['Home', 'Plans', 'Crew', 'Money', 'Add']) {
  await p.locator('nav button[aria-label=' + t + ']').click()
  await snap(t)
}
await p.getByRole('button', { name: 'Expense', exact: true }).click()
await snap('expense')
await p.keyboard.press('Escape')
await p.locator('nav button[aria-label=Home]').click()
await p.getByText('Trip wallet', { exact: true }).first().click()
await snap('wallet')
await b.close()
