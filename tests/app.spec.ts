import { test, expect, type Page } from '@playwright/test'
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
test.beforeEach(async ({ request }) => {
  expect(
    (await request.post('/api/reset', { headers: { Authorization: 'Bearer 1' } })).ok(),
  ).toBeTruthy()
})
for (const width of [360, 390, 768, 1440])
  test('layout ' + width, async ({ page: p }) => {
    await p.setViewportSize({ width, height: 820 })
    await p.goto('/')
    await expect(p.getByText('Rishikesh & Beyond')).toBeVisible()
    for (const t of ['Home', 'Plans', 'Crew', 'Money']) {
      await button(p, t).click()
      expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      )
    }
    await expect(p.getByText('₹13,097.20', { exact: true })).toBeVisible()
    await button(p, 'Add').focus()
    await p.keyboard.press('Enter')
    await button(p, 'Expense').click()
    await p.getByLabel('Amount').fill('120')
    await expect(p.getByText('₹40.00', { exact: true })).toHaveCount(3)
    await expect(button(p, 'Save ₹120')).toBeInViewport()
    await button(p, 'Save ₹120').click()
    await expect(p.getByText('₹13,217.20', { exact: true })).toBeVisible()
  })
test('offline reload twice and safe replay', async ({ page: p, context }) => {
  await p.goto('/')
  await expect(p.locator('.hero')).toBeVisible()
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await p.reload()
  await button(p, 'Add').click()
  await button(p, 'Expense').click()
  await p.getByLabel('Amount').fill('120')
  await p.getByLabel('Title (optional)').fill('Chai')
  await button(p, 'Save ₹120').click()
  await expect(p.locator('dialog')).toHaveCount(0)
  await p.reload()
  await button(p, 'Money').click()
  await expect(p.getByText('₹13,217.20', { exact: true })).toBeVisible()
  await context.setOffline(false)
  await expect(p.getByText('Synced', { exact: true })).toBeVisible()
  await p.reload()
  await button(p, 'Money').click()
  await expect(p.locator('.line').filter({ hasText: 'Chai' })).toHaveCount(1)
  await expect(p.getByText('₹13,217.20', { exact: true })).toBeVisible()
})
test('three sessions and stale revision via PostgreSQL', async ({ request }) => {
  const post = async (i: number, action: string, data: any = {}) =>
    request.post('/api/' + action, { headers: { Authorization: 'Bearer ' + i }, data })
  expect((await post(3, 'get')).status()).toBe(401)
  const get = async (i: number) => (await post(i, 'get')).json()
  const { trip } = await get(1)
  const op = async (slot: number, k: string, d: any, base?: number, id = crypto.randomUUID()) =>
    post(slot, 'op', { slot, k, d, base, id, trip })
  const id = crypto.randomUUID()
  await Promise.all([
    op(1, 'draft', { title: 'Private', stops: [] }, 0, id),
    op(1, 'draft', { title: 'Private', stops: [] }, 0, id),
  ])
  expect((await get(1)).p.draft.rev).toBe(1)
  expect(JSON.stringify(await get(2))).not.toContain('Private')
  expect((await op(1, 'publish', {}, 1)).status()).toBe(200)
  await op(1, 'draft', { title: 'Secret', stops: [] }, 1)
  expect((await get(0)).s.versions[0].title).toBe('Private')
  expect(JSON.stringify(await get(0))).not.toContain('Secret')
  const c = crypto.randomUUID(),
    v = crypto.randomUUID()
  expect((await op(1, 'candidate', { previous: '', stops: [] }, undefined, c)).status()).toBe(200)
  await Promise.all([op(0, 'approve', { id: c }), op(1, 'approve', { id: c })])
  await op(2, 'candidate', { previous: c, stops: [] }, undefined, v)
  expect((await op(2, 'approve', { id: c })).status()).toBe(400)
  await Promise.all([0, 1, 2].map((i) => op(i, 'approve', { id: v })))
  expect((await get(2)).s.finals).toEqual([v])
})
test('keyboard plan, publish, take day and approve', async ({ page: p }) => {
  await p.goto('/')
  await button(p, 'Start my plan').click()
  await button(p, 'Add stop').click()
  await p.getByLabel('Stop', { exact: true }).fill('Bridge walk')
  await button(p, 'Save').click()
  await expect(p.getByText('Bridge walk')).toBeVisible()
  await button(p, 'Publish plan').click()
  await button(p, 'Take this day').click()
  await button(p, 'Create revision').click()
  await button(p, 'Final').click()
  await button(p, 'Approve v1').click()
  await expect(p.getByText('Approved', { exact: true })).toBeVisible()
})
test('one-time viewer claims, projection, access revocation and crew-only actions', async ({
  request,
}) => {
  const post = async (token: string, action: string, data: any = {}) =>
    request.post('/api/' + action, { headers: { Authorization: 'Bearer ' + token }, data })
  const { trip } = await (await post('1', 'get')).json()
  const op = async (slot: number, k: string, d: any) =>
    post(String(slot), 'op', { slot, k, d, id: crypto.randomUUID(), trip })
  expect((await post('0', 'inviteViewer', { label: 'Guest' })).status()).toBe(400)
  const { code } = await (await post('1', 'inviteViewer', { label: 'Guest' })).json()
  const one = await post('guest1', 'claimViewer', { code })
  expect((await one.json()).viewer).toBe(true)
  expect((await post('guest2', 'claimViewer', { code })).status()).toBe(400)
  expect((await post('guest1', 'op', { slot: 1, k: 'archive', d: { value: true } })).status()).toBe(
    400,
  )
  expect((await post('guest1', 'file', { id: crypto.randomUUID() })).status()).toBe(400)
  const stop = {
    title: 'River walk',
    date: '2027-01-30',
    id: crypto.randomUUID(),
    notes: 'private',
    cost: '990',
    location: 'Bridge',
  }
  const candidate = await (await op(0, 'candidate', { stops: [stop], previous: '' })).json()
  const id = candidate.s.candidates[0].id
  expect(await (await post('guest1', 'get')).text()).not.toContain('River walk')
  for (const j of [0, 1, 2]) await op(j, 'approve', { id })
  await op(1, 'update', {
    version: id,
    stop: stop.id,
    reason: 'private',
    status: 'Delayed',
    time: '09:30',
  })
  const visible = await (await post('guest1', 'get')).text()
  expect(visible).toContain('River walk')
  expect(visible).toContain('Delayed')
  for (const value of [
    'private',
    '"cost"',
    'expenses',
    'contacts',
    'bookings',
    'draft',
    'notes',
    'members',
    'file',
    'budget',
  ])
    expect(visible).not.toContain(value)
  const { viewers } = await (await post('1', 'listViewers')).json()
  await post('1', 'removeViewer', { id: viewers[0].id })
  expect(await (await post('guest1', 'get')).json()).toEqual({ join: true })
})
test('viewer layout excludes all editing and ledger controls', async ({ page: p }) => {
  await p.addInitScript(() => {
    sessionStorage.slot = 'viewer'
  })
  await p.goto('/')
  await expect(p.getByText('Waiting for the crew')).toBeVisible()
  await button(p, 'Updates').click()
  await expect(button(p, 'Money')).toHaveCount(0)
  await expect(button(p, 'Add')).toHaveCount(0)
})

for (const setup of [true, false])
  test(
    (setup ? 'activation' : 'password login') + ' opens trip without navigation',
    async ({ page: p }) => {
      const url = 'http://127.0.0.1:4181'
      await p.route('**/api/config', (r) => r.fulfill({ json: { url, key: 'test' } }))
      await p.route('**/api/activate', (r) => r.fulfill({ json: { ok: true } }))
      await p.route('**/auth/v1/token*', (r) =>
        r.fulfill({
          json: {
            access_token: '1',
            token_type: 'bearer',
            expires_in: 3600,
            refresh_token: 'test',
            user: { id: 'test-crew' },
          },
        }),
      )
      let navigations = 0
      p.on('framenavigated', () => navigations++)
      await p.goto('/')
      if (!setup) await button(p, 'Already registered? Sign in').click()
      await p.getByLabel('Email address').fill('test@example.com')
      if (setup) await p.getByLabel('One-time setup code').fill('example-code-123456789')
      await p.locator('input[type=password]').fill('test-password')
      await button(p, setup ? 'Activate account' : 'Sign in').click()
      await expect(p.getByText('Rishikesh & Beyond')).toBeVisible()
      expect(navigations).toBe(1)
    },
  )
