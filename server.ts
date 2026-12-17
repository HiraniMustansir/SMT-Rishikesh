import { createHandler, type Query } from './src/backend.ts'
import 'dotenv/config'
import express from 'express'
import { z } from 'zod'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import postgres from 'postgres'
import { createClient } from '@supabase/supabase-js'
import { check, ids, type Row } from './src/domain.ts'
const env = process.env,
  demo = env.DEMO === 'true' && env.NODE_ENV !== 'production'
if (!demo)
  for (const k of [
    'DETOUR_BOOTSTRAP_HASH',
    'DATABASE_URL',
    'OWNER_EMAIL',
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'TRIP_FILE',
  ])
    check(env[k], k + ' required')
const config = demo
  ? {
      names: ['Arjun', 'Kabir', 'Rohan'],
      dates: ['2027-01-28', '2027-02-04'],
      trains: ['19019 · BDTS HW EXP', '22918 · HW BDTS SF EXP'],
      fares: [780860, 528860],
    }
  : JSON.parse(readFileSync(env.TRIP_FILE!, 'utf8'))
z.object({
  names: z.array(z.string().trim().min(1)).length(3),
  dates: z.tuple([z.literal('2027-01-28'), z.literal('2027-02-04')]),
  fares: z.tuple([z.literal(780860), z.literal(528860)]),
  trains: z.array(z.string().min(1)).length(2),
}).parse(config)
const supa = demo
  ? null
  : createClient(env.SUPABASE_URL!, env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
const local = demo ? new PGlite() : null
if (local) await local.exec(readFileSync('migration.sql', 'utf8'))
const remote = demo
  ? null
  : postgres(env.DATABASE_URL!, { ssl: 'verify-full', prepare: false, max: 5 })

async function tx(fn: (q: Query) => Promise<any>) {
  if (local)
    return local.transaction((t) => fn(async (sql, args) => (await t.query<Row>(sql, args)).rows))
  return remote!.begin((t) => fn(async (sql, args) => [...(await t.unsafe(sql, args))]))
}
const testGuests =
    demo && env.TEST_GUESTS
      ? new Map([
          ['guest1', randomUUID()],
          ['guest2', randomUUID()],
        ])
      : new Map(),
  demoViewer = randomUUID(),
  demoIds = ids.map(() => randomUUID())
const { handle, setup, activate } = createHandler({
  activationHash: env.DETOUR_BOOTSTRAP_HASH,
  config,
  supa,
  demo,
  demoViewer,
  demoIds,
  ownerEmail: env.OWNER_EMAIL || '',
})
if (demo) await tx((q) => setup(q, demoIds[1]))
const app = express()
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'connect-src': [
          "'self'",
          ...(demo ? [] : [env.SUPABASE_URL!, env.SUPABASE_URL!.replace('https:', 'wss:')]),
        ],
        'upgrade-insecure-requests': null,
      },
    },
  }),
)
app.use('/api', (req, res, next) => {
  const origin = req.get('Origin') || ''
  if (/^https:\/\/[a-f0-9-]{36}\.androidplatform\.net$/.test(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      Vary: 'Origin',
    })
    if (req.method === 'OPTIONS') {
      res.sendStatus(204)
      return
    }
  }
  next()
})
app.use('/api', rateLimit({ windowMs: 60000, limit: 300 }), (_, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})
app.get('/api/config', (_, res) =>
  res.json(demo ? { demo } : { url: env.SUPABASE_URL, key: env.SUPABASE_ANON_KEY }),
)
app.post(
  '/api/:action',
  express.json({ limit: '512kb' }),
  express.raw({ type: ['application/pdf', 'image/png', 'image/jpeg'], limit: '5mb' }),
  async (req, res) => {
    const token = req.headers.authorization?.slice(7) || '',
      action = req.params.action,
      d = req.body
    if (!demo && action === 'activate') {
      let id = ''
      try {
        return res.json(
          await tx((q) =>
            activate(q, d, (v) => {
              id = v
            }),
          ),
        )
      } catch (e: any) {
        if (id) {
          const [linked] = await tx((q) =>
            q(
              'select 1 from detour.members where account=$1 union select 1 from detour.viewers where account=$1',
              [id],
            ),
          )
          if (!linked) await supa!.auth.admin.deleteUser(id)
        }
        return res.status(400).json({ error: e.code ? 'Account setup failed' : e.message })
      }
    }
    const user = demo
      ? {
          id: token === 'viewer' ? demoViewer : testGuests.get(token) || demoIds[Number(token)],
          email: '',
        }
      : (await supa!.auth.getUser(token)).data.user
    if (!user?.id || !token) return res.status(401).json({ error: 'Sign in again' })
    try {
      const result = await tx((q) => handle(q, user, action, d, req.get('content-type') || ''))
      res.json(result)
    } catch (e: any) {
      res.status(400).json({ error: e.code ? 'Database rejected this change' : e.message })
    }
  },
)
if (demo) app.use(express.static('dist', { maxAge: 0 }))
app.use((_e: any, _req: any, res: any, _next: any) =>
  res.status(400).json({ error: 'Invalid or oversized request' }),
)
app.listen(Number(env.PORT || 4173), demo ? '127.0.0.1' : '0.0.0.0', () =>
  console.log('Detour ready'),
)
