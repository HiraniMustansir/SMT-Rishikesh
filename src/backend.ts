import { viewerSnapshot } from './view.ts'
import { apply, check, ids, personal, seed, type Row } from './domain.ts'
import { randomBytes, createHash, randomUUID } from 'node:crypto'
import { Buffer } from 'node:buffer'
export type Query = (sql: string, args?: any[]) => Promise<Row[]>
type Options = {
  activationHash?: string
  ownerEmail: string
  config: Row
  supa: any
  demo?: boolean
  demoIds?: string[]
  demoViewer?: string
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export function createHandler({
  ownerEmail,
  activationHash,
  config,
  supa,
  demo = false,
  demoIds = [],
  demoViewer = '',
}: Options) {
  const files = new Map<string, Buffer>()
  async function setup(q: Query, account: string) {
    const trip = randomUUID(),
      s = seed(config)
    const added = await q(
      'insert into detour.trips(id,state) values ($1,$2::text::jsonb) on conflict do nothing returning id',
      [trip, JSON.stringify(s)],
    )
    if (!added.length) return
    for (const i of ids)
      await q(
        'insert into detour.members(trip,slot,account,personal) values ($1,$2,$3,$4::text::jsonb)',
        [trip, i, demo ? demoIds[i] : i === 1 ? account : null, JSON.stringify(personal())],
      )
    await q('update detour.trips set rev=1 where id=$1', [trip])
  }

  // A code authorizes an account, not ownership of a mailbox. Public signup is
  // disabled. Only the authenticated UUID can be linked to an invitation.
  async function activate(q: Query, d: Row, created: (id: string) => void) {
    check(!demo && activationHash, 'Activation unavailable')
    const email = String(d.email || '')
      .trim()
      .toLowerCase()
    const code = String(d.code || '').trim()
    const role = d.role
    check(role === 'Crew' || role === 'Viewer', 'Select crew or viewer')
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254, 'Check your email')
    check(code.length >= 16 && code.length <= 128, 'Check your private setup code')
    check(
      typeof d.password === 'string' &&
        d.password.length >= 10 &&
        new TextEncoder().encode(d.password).length <= 72,
      'Use at least 10 characters and at most 72 bytes',
    )
    const owner = email === ownerEmail.toLowerCase()
    const invalid = 'Invalid, expired or already used code. Check the login type.'
    if (owner) {
      check(role === 'Crew' && hash(code) === activationHash, invalid)
      await q('select pg_advisory_xact_lock(842734519)')
      check(!(await q('select id from detour.trips')).length, invalid)
    } else {
      const table = role === 'Viewer' ? 'viewers' : 'invites'
      check(
        (
          await q('select 1 from detour.' + table + ' where digest=$1 and expires>now()', [
            hash(code),
          ])
        ).length,
        invalid,
      )
      await q('select id from detour.trips for update')
      check(
        (
          await q(
            'select 1 from detour.' + table + ' where digest=$1 and expires>now() for update',
            [hash(code)],
          )
        ).length,
        invalid,
      )
    }
    const { data, error } = await supa.auth.admin.createUser({
      email,
      password: d.password,
      email_confirm: true,
      app_metadata: { detour_invited: true },
    })
    check(
      !error && data?.user?.id,
      'Account setup failed. If registered, sign in with your password.',
    )
    created(data.user.id)
    if (owner) await setup(q, data.user.id)
    else
      await handle(
        q,
        data.user,
        role === 'Viewer' ? 'claimViewer' : 'claim',
        { code },
        'application/json',
      )
    return { ok: true }
  }

  async function handle(
    q: Query,
    user: { id: string; email?: string },
    action: string,
    d: any,
    contentType: string,
  ) {
    if (action === 'reset' && demo) {
      await q('delete from detour.trips')
      files.clear()
      await setup(q, user.id)
    }
    if (action === 'create' && !demo) {
      check(!activationHash, 'Use your one-time setup code')
      check(user.email?.toLowerCase() === ownerEmail.toLowerCase(), 'Owner only')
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
        await q('update detour.members set account=null where trip=$1 and slot=$2', [trip, d.slot])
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
      const mime = contentType,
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
          !(await supa!.storage.from('detour').upload(trip + '/' + id, d, { contentType: mime }))
            .error,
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
      const [file] = await q('select mime from detour.files where trip=$1 and id=$2', [trip, d.id])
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
        await q('update detour.members set personal=$1::text::jsonb where trip=$2 and slot=$3', [
          JSON.stringify(p),
          trip,
          i,
        ])
        await q('update detour.trips set state=$1::text::jsonb,rev=rev+1 where id=$2', [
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
  }
  return { handle, setup, activate }
}
