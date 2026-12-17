export type Row = Record<string, any>
export const ids = [0, 1, 2],
  categories = ['Transport', 'Stays', 'Meals', 'Activities', 'Rentals', 'Shopping', 'Other']
export function check(ok: unknown, message = 'Invalid data'): asserts ok {
  if (!ok) throw Error(message)
}
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export function parse(s: string) {
  check(
    typeof s === 'string' && /^\d{1,9}(\.\d{1,2})?$/.test(s),
    'Enter an amount with up to two decimals',
  )
  const [r, p = ''] = s.split('.')
  return Number(r) * 100 + Number(p.padEnd(2, '0'))
}
export function decimal(n: number) {
  return (
    (n < 0 ? '-' : '') +
    Math.floor(Math.abs(n) / 100) +
    '.' +
    String(Math.abs(n) % 100).padStart(2, '0')
  )
}
export function rs(n: number) {
  return (
    (n < 0 ? '−' : '') +
    '₹' +
    Math.floor(Math.abs(n) / 100).toLocaleString('en-IN') +
    '.' +
    decimal(n).split('.')[1]
  )
}
export function split(n: number, w: number[], cursor = 0) {
  check(
    w.length === 3 &&
      w.every((x) => Number.isSafeInteger(x) && x >= 0) &&
      sum(w) > 0 &&
      Number.isSafeInteger(n) &&
      n >= 0 &&
      ids.includes(cursor),
    'Check participants and weights',
  )
  const total = BigInt(sum(w)),
    parts = w.map((x) => BigInt(x) * BigInt(n)),
    a = parts.map((x) => Number(x / total))
  const order = ids
    .map((i) => (cursor + i) % 3)
    .sort((i, j) => Number((parts[j] % total) - (parts[i] % total)))
  const left = n - sum(a)
  for (let k = 0; k < left; k++) a[order[k]]++
  return a
}
export function bill(d: Row, cursor: number) {
  const n = parse(d.amount)
  check(n > 0, 'Enter a positive amount')
  const values = (a: string[]) => {
    check(Array.isArray(a) && a.length === 3)
    return a.map((v) => parse(v || '0'))
  }
  check(['0', '1', '2', 'Multiple'].includes(d.payer), 'Choose a payer')
  const paid =
    d.payer === 'Multiple' ? values(d.payments) : ids.map((i) => (i === Number(d.payer) ? n : 0))
  check(sum(paid) === n, 'Contributions must match the bill')
  const w = d.method === 'Equal' ? ids.map((i) => Number(d.people.includes(i))) : values(d.weights)
  if (d.method === 'Percent') check(sum(w) === 10000, 'Percentages must total 100%')
  const shares = d.method === 'Exact' ? w : split(n, w, cursor)
  check(sum(shares) === n, 'Shares must match the bill')
  check(
    categories.includes(d.category) &&
      ['Equal', 'Exact', 'Percent', 'Weights'].includes(d.method) &&
      valid(d.date),
  )
  const sign = d.refund ? -1 : 1
  return {
    ...d,
    title: String(d.title || d.category),
    cursor,
    n: n * sign,
    paid: paid.map((x) => x * sign),
    shares: shares.map((x) => x * sign),
  } as Row
}
export function totals(s: Row) {
  const rows: Row[] = s.expenses.filter((e: Row) => !e.void)
  const each = (k: string) => ids.map((i) => sum(rows.map((e) => e[k][i])))
  const paid = each('paid'),
    shares = each('shares'),
    net = paid.map((x, i) => x - shares[i])
  for (const p of s.settlements)
    if (p.status === 'Confirmed') {
      net[p.from] += p.n
      net[p.to] -= p.n
    }
  const b = [...net],
    suggest: Row[] = []
  while (Math.min(...b) < 0) {
    const from = b.indexOf(Math.min(...b)),
      to = b.indexOf(Math.max(...b)),
      n = Math.min(-b[from], b[to])
    check(n > 0)
    suggest.push({ from, to, n })
    b[from] += n
    b[to] -= n
  }
  const due = sum(
    s.bookings.map((x: Row) =>
      x.closed
        ? 0
        : Math.max(
            0,
            (x.estimate ? parse(x.estimate) : 0) -
              sum(rows.filter((e) => e.booking === x.id).map((e) => e.n)),
          ),
    ),
  )
  return { paid, shares, net, suggest, due, spent: sum(shares) }
}
export const ist = (ms = Date.now()) => new Date(ms + 19800000).toISOString().slice(0, 16)
export const valid = (d: string) =>
  typeof d === 'string' &&
  /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().startsWith(d)
export const shift = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10)
export const day = (d: string) =>
  new Date(d)
    .toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
    .replace(',', '')
export const minute = (d: string) => Date.parse(d + 'Z') / 60000
export const stamp = (n: number) => new Date(n * 60000).toISOString().slice(0, 16)
export function calendar(s: Row) {
  const start = s.bookings[0].date,
    end = s.bookings[1].arrival?.slice(0, 10) || s.bookings[1].date
  return Array.from({ length: 1 + (Date.parse(end) - Date.parse(start)) / 86400000 }, (_, i) =>
    shift(start, i),
  )
}
export function cutoff(s: Row) {
  const dep = s.bookings[1].departure
  return dep && s.drive && s.buffer !== '' && s.margin !== ''
    ? minute(dep) - Number(s.buffer) - Number(s.margin) - Number(s.drive)
    : null
}
export function timing(s: Row, stops: Row[], date: string) {
  const [a] = s.bookings,
    c = cutoff(s),
    start = minute(date + 'T' + s.wake),
    end = minute(date + 'T' + s.sleep)
  const lo = Math.max(start, a.arrival ? minute(a.arrival) : Infinity),
    hi = Math.min(end, c ?? -Infinity)
  let booked = 0,
    last = -Infinity,
    fixedEnd = -Infinity,
    overlap = false,
    blocked = false,
    unknown = false,
    freeform = 0,
    travel = 0,
    activity = 0
  const intervals: number[][] = []
  for (const x of stops) {
    const t = +x.travel || 0,
      d = +x.duration || 0
    if (x.date === date) {
      if (!x.time) {
        travel += t
        activity += d
      }
      if (!d || !x.travel) unknown = true
      if (!x.time) freeform += t + d
    }
    if (!x.time) continue
    const m = minute(x.date + 'T' + x.time)
    const midnight = minute(date + 'T00:00')
    const portion = (l: number, r: number) =>
      Math.max(0, Math.min(midnight + 1440, r) - Math.max(midnight, l))
    travel += portion(m - t, m)
    activity += portion(m, m + d)
    if (
      x.date === date &&
      ((c !== null && m + d > c) ||
        (s.bookings[1].departure && m + d > minute(s.bookings[1].departure)) ||
        (a.arrival && m - t < minute(a.arrival)))
    )
      blocked = true
    if (m + d >= minute(date + 'T00:00') && m - t < minute(date + 'T00:00') + 1440)
      intervals.push([m - t, m + d, Number(!!(x.fixed || x.booking))])
  }
  for (const [l, r, f] of intervals.sort((x, y) => x[0] - y[0])) {
    if (l < last) overlap = true
    if (f && l < fixedEnd) blocked = true
    if (f) fixedEnd = Math.max(r, fixedEnd)
    booked += Math.max(0, Math.min(hi, r) - Math.max(lo, l, last))
    last = Math.max(last, r)
  }
  return {
    flex:
      Number.isFinite(lo) && Number.isFinite(hi)
        ? Math.max(0, hi - lo - booked - freeform - Number(s.rest))
        : null,
    overlap,
    blocked,
    unknown,
    travel,
    activity,
  }
}
export const prompts = [
  'Departure & rendezvous',
  'Haridwar → Rishikesh, after arrival',
  'Rishikesh base',
  'Explore from base',
  'Open route',
  'Open route',
  'Back towards the railhead',
  'Haridwar departure',
]
export const blank = () => ({ stops: [], rev: 0 }) as Row
export function seed(config: Row, uuid = () => crypto.randomUUID()) {
  const { names, fares, dates, trains } = config
  const bookings = [0, 1].map((i) => ({
    id: uuid(),
    title: trains[i],
    type: 'Trains',
    date: dates[i],
    route: i
      ? 'Haridwar Jn (HW) → Bandra Terminus (BDTS)'
      : 'Bandra Terminus (BDTS) → Haridwar Jn (HW)',
    boarding: i ? 'Haridwar Jn (HW)' : 'Vasai Road (BSR)',
    seat: i ? 'Third AC Economy (3E)' : 'Second AC (2A)',
    estimate: decimal(fares[i]),
    status: 'Confirmed',
    closed: true,
    anchor: true,
    rev: 1,
  }))
  const expenses = bookings.map((b, i) => ({
    ...bill(
      {
        title: b.title,
        date: '2026-12-17',
        amount: b.estimate,
        booking: b.id,
        category: 'Transport',
        payer: '0',
        people: ids,
        method: 'Equal',
      },
      i ? 2 : 0,
    ),
    id: uuid(),
    actor: 0,
    rev: 1,
    history: [],
  }))
  const task = (title: string) => ({ title, id: uuid(), owner: 1, rev: 1 })
  return {
    names,
    title: 'Rishikesh & Beyond',
    budget: '20000',
    mode: 'Auto',
    wake: '08:00',
    sleep: '21:00',
    rest: '60',
    buffer: '90',
    margin: '60',
    drive: '',
    rev: 0,
    bookings,
    expenses,
    settlements: [],
    tasks: [
      'Resolve boarding',
      'Check train timings',
      'Arrange Haridwar transfer',
      'Confirm first stay',
      'Check activity conditions',
      'Agree final return ride',
      'Download essentials',
    ].map(task),
    contacts: [],
    ideas: [],
    versions: [],
    candidates: [],
    finals: [],
    votes: {},
    comments: [],
    updates: [],
    feed: [],
    read: [0, 0, 0],
    legs: {},
    board: {},
    settingsRev: 0,
  } as Row
}
export const personal = () =>
  ({
    draft: blank(),
    packing: ['Warm layers', 'Power bank', 'ID', 'Walking shoes', 'Dry bag'].map((title) => ({
      title,
      id: crypto.randomUUID(),
      rev: 1,
    })),
    rev: 0,
  }) as Row
export const latest = (s: Row) => s.candidates.at(-1)
export const finalPlan = (s: Row) => s.candidates.find((v: Row) => v.id === s.finals.at(-1))
export function phone(n: string) {
  return (n.startsWith('+') ? '+' : '+91') + n.replace(/\D/g, '')
}
export const offlineKinds = ['draft', 'tick', 'packing', 'expense']
export type Op = { id: string; k: string; d: Row; base?: number }
export function apply(s: Row, p: Row, i: number, op: Op, at = ist()) {
  const { id, k, d, base } = op
  check(ids.includes(i) && typeof k === 'string' && d && typeof d === 'object' && !Array.isArray(d))
  function validateInput(x: Row) {
    for (const [key, val] of Object.entries(x)) {
      check(!['__proto__', 'prototype', 'constructor'].includes(key))
      if (val === undefined) continue
      if (key === 'stops') {
        check(Array.isArray(val) && val.length <= 500)
        val.forEach(validateInput)
        continue
      }
      if (key === 'history') continue
      if (Array.isArray(val)) {
        check(
          ['people', 'payments', 'weights', 'shares', 'paid', 'affected'].includes(key) &&
            val.length <= 3 &&
            val.every((a) => typeof a === 'number' || typeof a === 'string'),
        )
        continue
      }
      check(
        typeof val === 'boolean' ||
          typeof val === 'number' ||
          (typeof val === 'string' && val.length <= 10000),
        'Invalid field',
      )
    }
  }
  validateInput(d)
  if (d.file)
    check(
      typeof d.file === 'string' && /^[0-9a-f-]{36}$/i.test(d.file),
      'Wait for the attachment to finish uploading',
    )
  const same = (n = 0) => check(n === base, 'Conflict · this item changed. Review both versions.')
  const own = (x: Row) =>
    check(
      x.actor === i || (i === 1 && d.reason?.trim()),
      'Only the creator or owner with a reason can correct this',
    )
  const find = (a: Row[], key = d.id) => {
    const x = a.find((v) => v.id === key)
    check(x, 'Record missing')
    return x
  }
  const current = latest(s),
    dates = calendar(s)
  const validatePlan = (v: Row) => {
    check(Array.isArray(v.stops) && new Set(v.stops.map((x: Row) => x.id)).size === v.stops.length)
    for (const x of v.stops) {
      check(typeof x.id === 'string' && x.id.length > 0)
      if (x.people) check(Array.isArray(x.people) && x.people.every((j: number) => ids.includes(j)))
      check(x.title?.trim() && dates.includes(x.date), 'Check stop title and date')
      if (x.time) check(/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time))
      for (const n of [x.travel, x.duration])
        if (n) check(Number.isInteger(+n) && +n >= 0 && +n <= 10080)
      if (x.cost) parse(x.cost)
    }
  }
  if (k === 'archive') {
    check(i === 1)
    s.archived = !!d.value
  } else if (k !== 'read') check(!s.archived, 'Trip archived')
  if (k === 'draft') {
    same(p.draft.rev)
    validatePlan(d)
    p.draft = { ...d, rev: p.draft.rev + 1 }
    p.rev++
    return
  }
  if (k === 'packing' || k === 'tick') {
    const list = d.personal ? p.packing : s.tasks
    if (k === 'packing') {
      check(d.personal && d.title.trim())
      list.push({ title: d.title, id, rev: 1 })
    } else {
      const x = find(list)
      same(x.rev)
      if (d.claim) {
        check(x.gear && (!x.claimed || x.owner === i))
        x.claimed = !x.claimed
        x.owner = i
      } else x.done = !x.done
      x.rev++
    }
    if (d.personal) {
      p.rev++
      return
    }
  } else if (k === 'read') {
    s.read[i] = s.rev
    return
  } else if (k === 'settings') {
    same(s.settingsRev)
    if (d.budget) parse(d.budget)
    check(
      d.title.trim() &&
        d.sleep > d.wake &&
        [d.rest, d.buffer, d.margin, d.drive].every(
          (x) => x === '' || (Number.isInteger(+x) && +x >= 0 && +x <= 10080),
        ),
    )
    const modified = ['wake', 'sleep', 'rest', 'buffer', 'margin', 'drive'].some(
      (k) => s[k] !== d[k],
    )
    for (const key of [
      'title',
      'budget',
      'mode',
      'wake',
      'sleep',
      'rest',
      'buffer',
      'margin',
      'drive',
    ])
      s[key] = d[key]
    s.settingsRev++
    if (current && modified) revise(current, 'Review planning window')
  } else if (k === 'board') {
    same(s.board.rev)
    check(ids.includes(+d.person) && d.person !== '', 'Assign a traveller')
    if (d.resolved)
      check(
        d.source?.trim() && d.when && d.arrangement && d.affected?.length,
        'Add arrangement, source, time and passengers',
      )
    s.board = { ...d, rev: (s.board.rev || 0) + 1 }
    s.tasks[0].done = !!d.resolved
    s.tasks[0].rev++
  } else if (k === 'leg') {
    check(ids.includes(+d.person))
    same(s.legs[d.person]?.rev)
    s.legs[d.person] = { ...d, rev: (base || 0) + 1 }
  } else if (['tasks', 'contacts', 'ideas', 'bookings'].includes(k)) {
    check(d.title?.trim(), 'Add a name')
    const old = d.id ? find(s[k]) : null
    if (old) same(old.rev)
    const row: Row = {
      ...d,
      id: old?.id || id,
      actor: old?.actor ?? i,
      rev: (old?.rev || 0) + 1,
      anchor: !!old?.anchor,
    }
    if (k === 'ideas') {
      check(Array.isArray(d.people) && d.people.every((j: number) => ids.includes(j)))
      if (d.cost) parse(d.cost)
    }
    if (k === 'contacts') {
      check(/^\+\d{7,15}$/.test(phone(d.phone)), 'Check phone number')
      check(
        !s.contacts.some((x: Row) => x.id !== row.id && phone(x.phone) === phone(d.phone)),
        'Number already saved',
      )
    }
    if (k === 'tasks') {
      check(ids.includes(+d.owner))
      row.claimed = old?.claimed
      if (row.claimed) row.owner = old?.owner
    }
    if (k === 'bookings') {
      check(valid(d.date), 'Enter a valid booking date')
      if (d.estimate) parse(d.estimate)
      if (old?.anchor) {
        for (const key of ['title', 'date', 'route', 'boarding', 'seat', 'type', 'estimate'])
          row[key] = old[key]
        if (row.departure)
          check(
            row.departure.startsWith(row.date) && Number.isFinite(minute(row.departure)),
            'Departure must match train date',
          )
        if (row.arrival)
          check(
            minute(row.arrival) > minute(row.departure || row.date + 'T00:00') &&
              row.arrival.slice(0, 10) <= shift(row.date, 14),
            'Check arrival date',
          )
        if (current && (row.departure !== old.departure || row.arrival !== old.arrival))
          revise(current, 'Train times changed · review connections')
        if (d.changed) {
          s.tasks[0].done = false
          s.tasks[0].rev++
          for (const leg of Object.values(s.legs) as Row[]) {
            leg.checked = false
            leg.rev++
          }
          s.board.resolved = false
          s.board.rev = (s.board.rev || 0) + 1
          row.changed = false
        }
      }
    }
    if (old) Object.assign(old, row)
    else s[k].push(row)
  } else if (k === 'expense' || k === 'void') {
    const old = d.id ? find(s.expenses) : null
    if (old) {
      same(old.rev)
      own(old)
      check(
        !old.void && !s.expenses.some((e: Row) => e.refund === old.id && !e.void),
        'Already void or has active refunds',
      )
    }
    if (k === 'void') {
      check(old)
      old.void = true
      old.rev++
      old.history.push({ actor: i, at, reason: d.reason || 'Voided' })
    } else {
      const input: Row = {}
      for (const key of [
        'title',
        'category',
        'payer',
        'people',
        'amount',
        'payments',
        'method',
        'weights',
        'date',
        'place',
        'notes',
        'booking',
        'stop',
        'file',
        'payment',
        'refund',
      ])
        input[key] = d[key] ?? ''
      if (input.booking) find(s.bookings, input.booking)
      if (old)
        check(
          input.refund === (old.refund || '') &&
            (!s.bookings.slice(0, 2).some((x: Row) => x.id === old.booking) ||
              old.booking === input.booking),
        )
      const row = bill(input, old?.cursor ?? s.expenses.length % 3)
      if (row.refund) {
        const orig = find(s.expenses, row.refund)
        check(!orig.refund && !orig.void && input.payer !== 'Multiple')
        row.booking = orig.booking || ''
        for (const j of ids)
          check(
            orig.shares[j] +
              row.shares[j] +
              sum(
                s.expenses
                  .filter((e: Row) => !e.void && e.refund === orig.id && e.id !== old?.id)
                  .map((e: Row) => e.shares[j]),
              ) >=
              0,
            'Refund exceeds remaining share',
          )
      }
      if (!old && !d.keep)
        check(
          !s.expenses.some(
            (e: Row) =>
              !e.void &&
              e.n === row.n &&
              String(e.paid) === String(row.paid) &&
              Math.abs(minute(e.at) - minute(at)) <= 5,
          ),
          'Possible duplicate · choose Keep both',
        )
      const history = old
        ? [
            ...old.history,
            {
              before: { ...old, history: undefined },
              actor: i,
              at,
              reason: d.reason || 'Corrected',
            },
          ]
        : []
      Object.assign(row, {
        history,
        actor: old?.actor ?? i,
        id: old?.id || id,
        at,
        rev: (old?.rev || 0) + 1,
      })
      if (old) Object.assign(old, row)
      else s.expenses.push(row)
    }
  } else if (k === 'pay' || k === 'answer') {
    const x: Row =
      k === 'pay'
        ? {
            from: i,
            to: +d.to,
            n: parse(d.amount),
            date: d.date,
            method: d.method,
            status: 'Pending',
            id,
          }
        : find(s.settlements)
    if (k === 'answer') {
      check(
        x.to === i && x.status === 'Pending',
        'Only the recipient can answer a pending transfer',
      )
      if (!d.accept) x.status = 'Rejected'
    }
    if (x.status === 'Pending') {
      const { net } = totals(s)
      check(
        valid(x.date) && ids.includes(x.to) && x.n > 0 && net[x.to] >= x.n && -net[x.from] >= x.n,
        'Check current balances and amount',
      )
      if (k === 'pay') {
        check(
          !s.settlements.some(
            (y: Row) => y.from === i && y.to === x.to && y.status === 'Pending' && y.n === x.n,
          ),
          'Already pending',
        )
        s.settlements.push(x)
      } else x.status = 'Confirmed'
    }
  } else if (k === 'publish') {
    same(p.draft.rev)
    s.versions.push({
      ...structuredClone(p.draft),
      actor: i,
      id,
      at,
      num: 1 + s.versions.filter((v: Row) => v.actor === i).length,
    })
  } else if (k === 'vote') {
    if (d.id !== 'Mix days') find(s.versions)
    s.votes[i] = d.id
  } else if (k === 'comment') {
    find([...s.versions, ...s.candidates], d.version)
    check(d.note.trim())
    s.comments.push({ ...d, id, actor: i, at })
  } else if (k === 'candidate') {
    check((current?.id || '') === d.previous, 'Candidate changed. Reload first')
    revise(d, d.summary)
  } else if (k === 'approve') {
    check(
      current && current.id === d.id && !s.finals.includes(d.id),
      'Revision changed or already approved',
    )
    if (d.note) {
      current.requests[i] = d.note
      delete current.approvals[i]
    } else {
      check(
        !current.gap && !dates.some((date) => timing(s, current.stops, date).blocked),
        'Resolve connection gaps or fixed overlaps first',
      )
      current.approvals[i] = true
      delete current.requests[i]
      if (ids.every((j) => current.approvals[j])) s.finals.push(current.id)
    }
  } else if (k === 'update') {
    const v = finalPlan(s)
    check(v && d.version === v.id)
    const x = find(v.stops, d.stop)
    check(d.reason && (!d.backup || x.backup))
    s.updates.push({ ...d, id, date: x.date, actor: i, at })
  } else check(k === 'archive')
  function revise(v: Row, summary: string) {
    validatePlan(v)
    const sorted = [...v.stops].sort((a, b) => a.date.localeCompare(b.date))
    const gap = sorted.some(
      (x, j) =>
        j > 0 &&
        x.date !== sorted[j - 1].date &&
        x.location &&
        sorted[j - 1].location &&
        x.location !== sorted[j - 1].location &&
        !+x.travel,
    )
    s.candidates.push({
      id,
      actor: i,
      at,
      summary,
      stops: structuredClone(v.stops),
      num: s.candidates.length + 1,
      approvals: {},
      requests: {},
      gap: gap || !!v.gap,
    })
  }
  s.rev++
  s.feed.unshift({
    id,
    k,
    actor: i,
    at,
    rev: s.rev,
    target: d.id || id,
    title: String(d.title || d.summary || ''),
  })
}
