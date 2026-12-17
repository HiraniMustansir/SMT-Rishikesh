import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import postgres from 'npm:postgres@3.4.9'
import { Buffer } from 'node:buffer'
import { createHandler } from '../_shared/backend.ts'

const env = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw Error('Missing ' + name)
  return value
}
const url = env('SUPABASE_URL')
const key =
  Deno.env.get('SUPABASE_ANON_KEY') || JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS')).default
const service =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(env('SUPABASE_SECRET_KEYS')).default
const supa = createClient(url, service, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const db = postgres(env('SUPABASE_DB_URL'), {
  prepare: false,
  max: 1,
  idle_timeout: 8,
  connect_timeout: 10,
  ssl: 'require',
})
const { handle, activate } = createHandler({
  activationHash: env('DETOUR_BOOTSTRAP_HASH'),
  ownerEmail: env('DETOUR_OWNER'),
  config: JSON.parse(Buffer.from(env('DETOUR_TRIP'), 'base64').toString('utf8')),
  supa,
})
Deno.serve(async (req) => {
  const headers: Record<string, string> = { 'Cache-Control': 'no-store', Vary: 'Origin' }
  const origin = req.headers.get('Origin') || ''
  if (/^https:\/\/[a-f0-9-]{36}\.androidplatform\.net$/.test(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
    headers['Access-Control-Allow-Methods'] = 'GET,POST,OPTIONS'
    headers['Access-Control-Allow-Headers'] = 'Content-Type,Authorization'
  }
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  const reply = (v: unknown, status = 200) => Response.json(v, { status, headers })
  const action = new URL(req.url).pathname.split('/').pop() || ''
  try {
    if (req.method === 'GET' && action === 'config') return reply({ url, key })
    if (req.method === 'GET' && action === 'health') {
      const [r] = await db.unsafe("select to_regclass('detour.trips') is not null as ready")
      return reply({ ready: r.ready })
    }
    if (req.method === 'POST' && action === 'activate') {
      if (Number(req.headers.get('Content-Length')) > 2048)
        return reply({ error: 'Invalid input' }, 400)
      const payload = await req.text()
      if (payload.length > 2048) return reply({ error: 'Invalid input' }, 400)
      let created = ''
      try {
        await db.begin(async (t) =>
          activate(
            async (sql, args) => [...(await t.unsafe(sql, args))],
            JSON.parse(payload),
            (id) => {
              created = id
            },
          ),
        )
        return reply({ ok: true })
      } catch (e) {
        if (created) {
          const [linked] = await db.unsafe(
            'select 1 from detour.members where account=$1 union select 1 from detour.viewers where account=$1',
            [created],
          )
          if (!linked) await supa.auth.admin.deleteUser(created)
        }
        throw e
      }
    }
    const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]
    if (req.method !== 'POST' || !token) return reply({ error: 'Sign in again' }, 401)
    const {
      data: { user },
      error,
    } = await supa.auth.getUser(token)
    if (error || !user?.email_confirmed_at || !user.app_metadata?.detour_invited)
      return reply({ error: 'Sign in again' }, 401)
    const max = action === 'upload' ? 5242880 : 524288
    if (Number(req.headers.get('Content-Length')) > max)
      return reply({ error: 'File too large' }, 413)
    const buf = Buffer.from(await req.arrayBuffer())
    if (buf.length > max) return reply({ error: 'File too large' }, 413)
    const body = action === 'upload' ? buf : JSON.parse(buf.toString())
    const result = await db.begin(async (t) =>
      handle(
        async (sql, args) => [...(await t.unsafe(sql, args))],
        user,
        action,
        body,
        req.headers.get('Content-Type') || '',
      ),
    )
    return reply(result)
  } catch (e) {
    const err = e as Error & { code?: string }
    if (err.code) {
      console.error('Database operation failed', String(err.code).slice(0, 24))
      return reply({ error: 'Database rejected this change' }, 400)
    }
    return reply(
      { error: err.name === 'Error' ? err.message.slice(0, 160) : 'Invalid request' },
      400,
    )
  }
})
