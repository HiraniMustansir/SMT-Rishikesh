import { android, endpoint, embedded, localApi } from './android'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import Dexie from 'dexie'
import { apply, offlineKinds, ist, type Row } from './domain'
const db = new Dexie('detour-v1')
db.version(1).stores({ cache: 'key' })
const cache = db.table('cache')
export let config: Row = {},
  client: SupabaseClient | null = null,
  data: Row = {},
  base: Row = {},
  queue: Row[] = [],
  status = 'Loading',
  error = '',
  online = embedded || navigator.onLine,
  last = '',
  busy = false
let account = '',
  token = '',
  key = '',
  render = () => {},
  channel: any
export const demoSlot = () => sessionStorage.getItem('slot') || '1'
export function problem(e: any) {
  error = e?.message || String(e || '')
  render()
}
export async function api(action: string, d: any = {}) {
  if (embedded) return localApi(action, d, +demoSlot())
  if (!navigator.onLine) throw Error('Internet required for this action')
  if (client) token = (await client.auth.getSession()).data.session?.access_token || ''
  const r = await fetch(endpoint + '/api/' + action, {
    method: 'POST',
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      'Content-Type': d instanceof File ? d.type : 'application/json',
    },
    body: d instanceof File ? d : JSON.stringify(d),
  })
  const x = await r.json()
  if (x.join && data.trip) {
    data = base = {}
    queue = []
    status = 'Join'
    await cache.delete(key)
    render()
    throw Error('Access changed. Sign in or use a new invitation.')
  }
  if (r.status === 401) {
    status = 'Sign in'
    data = {}
    render()
  }
  if (x.error) throw Error(x.error)
  return x
}
async function persist() {
  data = structuredClone(base)
  for (const op of queue) {
    try {
      apply(data.s, data.p, data.i, op as any, op.at)
    } catch {
      break
    }
  }
  render()
  if (base.trip && account) await cache.put({ key, base, queue, last })
}
export async function refresh() {
  if (busy || !account || (!embedded && !navigator.onLine)) return
  busy = true
  try {
    const x = await api('get')
    online = true
    if (x.join) {
      await cache.delete(key)
      data = base = {}
      queue = []
      status = 'Join'
      render()
      return
    }
    if (x.viewer || (base.trip && base.trip !== x.trip)) queue = []
    base = x
    status = 'Ready'
    last = ist()
    if (client && !channel)
      channel = client
        .channel('trip')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'detour_changes' },
          () => void refresh(),
        )
        .subscribe()
    await flush()
  } catch (e: any) {
    online = false
    if (!data.trip) problem(e)
  } finally {
    busy = false
    render()
  }
}
async function flush() {
  while (queue.length && !queue[0].failed) {
    const op = queue[0]
    try {
      const x = await api('op', op)
      if (x.join) throw Error('Membership revoked')
      base = x
      last = ist()
      queue.shift()
    } catch (e: any) {
      if (e instanceof TypeError || !navigator.onLine) {
        online = false
        break
      }
      op.failed = e.message
      problem(e)
      break
    }
  }
  await persist()
}
export async function retry(d?: Row, discard = false) {
  if (busy) return
  if (discard) queue.shift()
  else if (queue.length) {
    delete queue[0].failed
    if (d) queue[0].d = d
  }
  await persist()
  await refresh()
}
async function drain() {
  while (busy) await new Promise((r) => setTimeout(r, 40))
  if (
    !account ||
    !online ||
    !navigator.onLine ||
    !queue.length ||
    queue[0].failed ||
    status !== 'Ready'
  )
    return
  busy = true
  try {
    await flush()
  } finally {
    busy = false
    render()
  }
}
export async function send(k: string, d: Row = {}, rev?: number) {
  if (data.viewer) throw Error('Read-only access')
  const op = { id: crypto.randomUUID(), trip: data.trip, slot: data.i, k, d, base: rev, at: ist() }
  const allowed = offlineKinds.includes(k) && !(k === 'expense' && d.id)
  if (!allowed && queue.length && online && navigator.onLine && !config.demo) await drain()
  if ((!online || (!embedded && !navigator.onLine) || queue.length) && !allowed)
    throw Error('Connect and sync pending changes first')
  const copy = structuredClone(data)
  apply(copy.s, copy.p, copy.i, op)
  if (allowed) {
    queue.push(op)
    await persist()
    if (!config.demo) {
      void drain().catch(problem)
      return op.id
    }
  }
  while (busy) await new Promise((r) => setTimeout(r, 40))
  if ((!embedded && !navigator.onLine) || !online) {
    if (!allowed) throw Error('Back online? Retry this action.')
    return op.id
  }
  busy = true
  try {
    if (allowed) await flush()
    else {
      const x = await api('op', op)
      if (x.join) throw Error('Access changed')
      base = x
      last = ist()
      await persist()
    }
    return op.id
  } finally {
    busy = false
    render()
  }
}
export async function logout() {
  if (queue.length && !confirm('Discard unsynced changes and sign out?')) return
  status = 'Signing out'
  account = ''
  render()
  while (busy) await new Promise((r) => setTimeout(r, 40))
  await cache.clear()
  await client?.removeAllChannels()
  try {
    await client?.auth.signOut({ scope: 'local' })
  } finally {
    // Remove persisted auth even when the server is unreachable.
    for (const k of Object.keys(localStorage)) if (k.startsWith('sb-')) localStorage.removeItem(k)
    if (android) location.href = 'detour://welcome'
    else location.reload()
  }
}
export async function boot(redraw: () => void) {
  render = redraw
  try {
    if (embedded) config = { demo: true }
    else if (android && localStorage.detour) config = JSON.parse(localStorage.detour)
    else
      try {
        config = await (await fetch(endpoint + '/api/config')).json()
        localStorage.detour = JSON.stringify(config)
      } catch {
        config = JSON.parse(localStorage.detour || '{}')
      }
    if (android && !embedded && config.demo) throw Error('Use a production API')
    if (config.demo) {
      token = demoSlot()
      account = 'demo' + token
    } else {
      if (!config.url) throw Error('Connect to load configuration')
      client = createClient(config.url, config.key)
      const session = (await client.auth.getSession()).data.session
      client.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
          account = ''
          data = base = {}
          status = 'Sign in'
          // Keep a paused outbox on session expiry. Explicit logout clears all data.
          if (!queue.length) void cache.clear()
          render()
        }
      })
      if (!session) {
        status = 'Sign in'
        render()
        return
      }
      account = session.user.id
    }
    await openTrip(account)
  } catch (e) {
    problem(e)
  }
}
let listening = false
export async function openTrip(userId: string) {
  status = 'Loading'
  error = ''
  render()
  while (busy) await new Promise((r) => setTimeout(r, 40))
  if (key && key !== userId) {
    data = base = {}
    queue = []
    last = ''
    await client?.removeAllChannels()
    channel = undefined
  }
  account = userId
  key = account
  const stored = await cache.get(key)
  if (stored && (!navigator.onLine || config.demo)) {
    base = stored.base
    queue = stored.queue
    last = stored.last
    status = 'Ready'
    await persist()
  }
  if (stored && !config.demo && navigator.onLine) {
    base = stored.base
    queue = stored.queue
    last = stored.last
  }
  await refresh()
  if (!online && base.trip && status === 'Loading') {
    status = 'Ready'
    await persist()
  }
  if (!data.trip && status === 'Loading' && !error) problem('Connect to load your trip.')
  if (listening) return
  listening = true
  window.addEventListener('online', refresh)
  window.addEventListener('offline', () => {
    online = embedded
    render()
  })
  if (!embedded) window.addEventListener('focus', refresh)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refresh()
  })
  if (!embedded)
    setInterval(
      () => {
        if (!document.hidden && status === 'Ready') void refresh()
      },
      config.demo ? 2000 : 20000,
    )
}
export async function verify() {
  if (android) return !!(await cache.get(key))
  await navigator.serviceWorker.ready
  const cached = await cache.get(key)
  if (!cached?.base?.s || !(await caches.match('/'))) throw Error('Reload online to finish caching')
  return true
}
