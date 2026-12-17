import { viewerSnapshot } from './src/view.ts'
import 'dotenv/config'
import express from 'express'
import { z } from 'zod'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { readFileSync } from 'node:fs'
import { randomBytes, createHash, randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import postgres from 'postgres'
import { createClient } from '@supabase/supabase-js'
import { apply, check, ids, personal, seed, type Row } from './src/domain.ts'
const env = process.env,
  demo = env.DEMO === 'true' && env.NODE_ENV !== 'production'
if (!demo)
  for (const k of [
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
type Query = (sql: string, args?: any[]) => Promise<Row[]>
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
  demoIds = ids.map(() => randomUUID()),
  hash = (s: string) => createHash('sha256').update(s).digest('hex')
async function setup(q: Query, account: string) {
  const trip = randomUUID(),
    s = seed(config)
  const added = await q(
    'insert into detour.trips(id,state) values ($1,$2) on conflict do nothing returning id',
    [trip, JSON.stringify(s)],
  )
  if (!added.length) return
  for (const i of ids)
    await q('insert into detour.members(trip,slot,account,personal) values ($1,$2,$3,$4)', [
      trip,
      i,
      demo ? demoIds[i] : i === 1 ? account : null,
      JSON.stringify(personal()),
    ])
  await q('update detour.trips set rev=1 where id=$1', [trip])
}
if (demo) await tx((q) => setup(q, demoIds[1]))
const files = new Map<string, Buffer>()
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
    const user = demo
      ? {
          id: token === 'viewer' ? demoViewer : testGuests.get(token) || demoIds[Number(token)],
          email: '',
        }
      : (await supa!.auth.getUser(token)).data.user
    if (!user?.id || !token) return res.status(401).json({ error: 'Sign in again' })
    try {
      const result = await tx(async (q) => {
        if (action === 'reset' && demo) {
          await q('delete from detour.trips')
          files.clear()
          await setup(q, user.id)
        }
        if (action === 'create' && !demo) {
          check(user.email?.toLowerCase() === env.OWNER_EMAIL!.toLowerCase(), 'Owner only')
          await setup(q, user.id)
        }
        const [row] = await q('select * from detour.trips for update')
        if (!row) return { join: true }
        const trip = row.id
        if (action === 'claim' || action === 'claimViewer') {
          check(
            !(
              await q(
                'select account from detour.members where account=$1 union select account from detour.viewers where account=$1',
                [user.id],
              )
            ).length,
            'Account already linked',
          )
        }
        if (action === 'claimViewer') {
          check(
            (
              await q(
                'update detour.viewers set account=$1,claimed=now(),digest=null where trip=$2 and digest=$3 and expires>now() and account is null returning id',
                [user.id, trip, hash(d.code)],
              )
            ).length,
            'Invalid or expired viewer invitation',
          )
        }
        if (action === 'claim') {
          const [invite] = await q(
            'delete from detour.invites where digest=$1 and expires>now() returning slot',
            [hash(d.code)],
          )
          check(invite, 'Invalid or expired invitation')
          check(
            (
              await q(
                'update detour.members set account=$1 where trip=$2 and slot=$3 and account is null returning slot',
                [user.id, trip, invite.slot],
              )
            ).length,
          )
        }
        const [m] = await q('select * from detour.members where account=$1 and trip=$2', [
          user.id,
          trip,
        ])
        if (!m) {
          const viewer =
            (demo && user.id === demoViewer) ||
            (await q('select id from detour.viewers where account=$1 and trip=$2', [user.id, trip]))
              .length
          if (!viewer) return { join: true }
          check(action === 'get' || action === 'claimViewer', 'Read-only access')
          return viewerSnapshot(row.state, trip)
        }
        const i = m.slot,
          s = row.state,
          p = m.personal
        if (action === 'inviteViewer' || action === 'removeViewer' || action === 'listViewers') {
          check(i === 1, 'Owner only')
          if (action === 'listViewers')
            return {
              viewers: await q(
                'select id,label,claimed is not null as active,expires<now() as expired from detour.viewers where trip=$1 order by created',
                [trip],
              ),
            }
          if (action === 'removeViewer') {
            await q('delete from detour.viewers where id=$1 and trip=$2', [d.id, trip])
            return { ok: true }
          }
          const code = randomBytes(24).toString('hex')
          await q(
            "insert into detour.viewers(id,trip,label,digest,expires) values($1,$2,$3,$4,now()+interval '24 hours')",
            [randomUUID(), trip, d.label.trim(), hash(code)],
          )
          return { code }
        }
        if (action === 'invite' || action === 'revoke') {
          check(i === 1 && [0, 2].includes(d.slot) && !demo)
          if (action === 'revoke') {
            await q('delete from detour.invites where trip=$1 and slot=$2', [trip, d.slot])
            await q('update detour.members set account=null where trip=$1 and slot=$2', [
              trip,
              d.slot,
            ])
            return { ok: true }
          }
          const code = randomBytes(24).toString('hex')
          check(
            (
              await q(
                "insert into detour.invites select trip,slot,$3,now()+interval '24 hours' from detour.members where trip=$1 and slot=$2 and account is null on conflict(trip,slot) do update set digest=excluded.digest,expires=excluded.expires returning slot",
                [trip, d.slot, hash(code)],
              )
            ).length,
            'Slot occupied',
          )
          return { code }
        }
        if (action === 'upload') {
          const mime = req.get('content-type')!,
            id = randomUUID()
          check(
            Buffer.isBuffer(d) &&
              d
                .subarray(0, 8)
                .toString('hex')
                .startsWith(
                  (
                    {
                      'image/png': '89504e470d0a1a0a',
                      'image/jpeg': 'ffd8ff',
                      'application/pdf': '255044462d',
                    } as Row
                  )[mime],
                ),
            'Use a PDF, PNG or JPEG up to 5 MB',
          )
          if (demo) files.set(id, d)
          else
            check(
              !(
                await supa!.storage.from('detour').upload(trip + '/' + id, d, { contentType: mime })
              ).error,
              'Upload failed',
            )
          await q('insert into detour.files(trip,slot,id,mime) values($1,$2,$3,$4)', [
            trip,
            i,
            id,
            mime,
          ])
          return { id }
        }
        if (action === 'file') {
          const [file] = await q('select mime from detour.files where trip=$1 and id=$2', [
            trip,
            d.id,
          ])
          check(file)
          if (demo)
            return { data: 'data:' + file.mime + ';base64,' + files.get(d.id)!.toString('base64') }
          return {
            url: (
              await supa!.storage
                .from('detour')
                .createSignedUrl(trip + '/' + d.id, 60, { download: true })
            ).data?.signedUrl,
          }
        }
        if (action === 'op') {
          check(d.trip === trip && d.slot === i, 'Wrong session')
          const inserted = await q(
            "insert into detour.receipts(trip,slot,operation,result) values($1,$2,$3,'true') on conflict do nothing returning slot",
            [trip, i, d.id],
          )
          if (inserted.length) {
            if (d.d?.file)
              check(
                (await q('select id from detour.files where trip=$1 and id=$2', [trip, d.d.file]))
                  .length,
                'File not found',
              )
            apply(s, p, i, d)
            await q('update detour.members set personal=$1 where trip=$2 and slot=$3', [
              JSON.stringify(p),
              trip,
              i,
            ])
            await q('update detour.trips set state=$1,rev=rev+1 where id=$2', [
              JSON.stringify(s),
              trip,
            ])
          }
        }
        return {
          trip,
          i,
          s,
          p,
          joined: (await q('select slot from detour.members where account is not null')).map(
            (x) => x.slot,
          ),
        }
      })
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
