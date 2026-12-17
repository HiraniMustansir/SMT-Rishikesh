import { expect, test } from 'vitest'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { createHandler, type Query } from '../src/backend'
import { totals } from '../src/domain'
test('owner bootstrap and password accounts claim only their invited slots', async () => {
  const db = new PGlite()
  await db.exec(readFileSync('migration.sql', 'utf8'))
  const accounts: { id: string; email: string }[] = []
  const ownerEmail = 'owner@example.org',
    code = randomUUID(),
    password = randomUUID()
  const users = {
    auth: {
      admin: {
        createUser: async ({ email }: { email: string }) => {
          const user = { id: randomUUID(), email }
          accounts.push(user)
          return { data: { user } }
        },
      },
    },
  }
  const { handle, activate } = createHandler({
    ownerEmail,
    config: JSON.parse(readFileSync('trip.example.json', 'utf8')),
    activationHash: createHash('sha256').update(code).digest('hex'),
    supa: users,
  })
  const tx = (f: (q: Query) => Promise<any>) =>
    db.transaction((t) => f(async (sql, args) => (await t.query(sql, args)).rows as any))
  const register = (email: string, code: string, role = 'Crew') =>
    tx((q) => activate(q, { role, email, code, password }, () => {}))
  const api = (j: number, k: string, d = {}) =>
    tx((q) => handle(q, accounts[j], k, d, 'application/json'))
  await expect(register('someone@example.org', code)).rejects.toThrow(/Invalid/)
  await register(ownerEmail, code)
  expect(accounts.length).toBe(1)
  await expect(register(ownerEmail, code)).rejects.toThrow(/Invalid/)
  const snap = await api(0, 'get')
  expect(snap.i).toBe(1)
  expect(totals(snap.s).spent).toBe(1309720)
  for (const slot of [0, 2]) {
    const invite = await api(0, 'invite', { slot })
    await expect(register('wrong@example.org', invite.code, 'Viewer')).rejects.toThrow()
    await register('member' + slot + '@example.org', invite.code)
    await expect(register('other@example.org', invite.code)).rejects.toThrow()
  }
  const guest = await api(0, 'inviteViewer', { label: 'Visitor' })
  await register('guest@example.org', guest.code, 'Viewer')
  const view = await api(3, 'get')
  expect(view.viewer).toBe(true)
  expect(view.s).toBeUndefined()
  expect((await api(0, 'get')).joined).toHaveLength(3)
  await api(0, 'revoke', { slot: 0 })
  expect(await api(1, 'get')).toEqual({ join: true })
  await db.close()
}, 20000)
