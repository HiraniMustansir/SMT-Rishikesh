import { useState, useRef, useEffect } from 'react'
import {
  Plus,
  MapPin,
  CalendarDays,
  ArrowDown,
  ArrowUp,
  Copy,
  Check,
  Flag,
  Heart,
  GripVertical,
  TrainFront,
  Share2,
  PencilLine,
  LockKeyhole,
  Lightbulb,
} from 'lucide-react'
import {
  ids,
  day,
  calendar,
  finalPlan,
  latest,
  cutoff,
  timing,
  prompts,
  stamp,
  parse,
  split,
  rs,
  sum,
  type Row,
} from './domain'
import { Avatar, Form, Fields, Directions, Call, People, act, opts, namesOf, type UI } from './ui'
import * as st from './store'
const tags = [
  'Rafting',
  'Walks',
  'Camping',
  'Viewpoints',
  'Photography',
  'Food',
  'Downtime',
  'Nearby towns',
]
const uuid = () => crypto.randomUUID()
export function idea(u: UI, x: Row = {}) {
  u.open(
    x.id ? 'Edit idea' : 'Add idea',
    <Form
      initial={{ people: [u.i], ...x }}
      fields={[
        ['title', 'Idea', 'text', true],
        ['tag', 'Tag', tags],
        ['location', 'Location'],
        ['mode', 'Transport'],
        ['travel', 'Outbound minutes', 'number'],
        ['back', 'Return minutes', 'number'],
        ['ride', 'Last ride', 'time'],
        ['cost', 'Group estimate ₹', 'money'],
        ['source', 'Source'],
        ['checked', 'Checked on', 'date'],
        ['backup', 'Weather fallback'],
        ['notes', 'Notes', 'area'],
      ]}
      submit={(d: Row) => u.save('ideas', d, x.rev)}
    >
      {(d: Row, set: any) => (
        <>
          <b>Interested</b>
          <People {...{ d, set, names: u.s.names }} />
        </>
      )}
    </Form>,
  )
}
function reorder(list: Row[], a: number, b: number) {
  const copy = [...list]
  copy.splice(b, 0, ...copy.splice(a, 1))
  return copy
}
export function stop(u: UI, x: Row = {}, candidate = false) {
  const { s, p, date } = u,
    v = candidate ? latest(s) : p.draft
  u.open(
    x.id ? 'Edit stop' : 'Add stop',
    <Form
      initial={{ date, people: ids, basis: 'Shared', owner: String(u.i), ...x }}
      fields={[
        ['title', 'Stop', 'text', true],
        ['date', 'Day', Object.fromEntries(calendar(s).map((d) => [d, day(d)])), true],
        ['time', 'Start · IST', 'time'],
        ['slot', 'Flexible', ['Morning', 'Afternoon', 'Evening']],
        ['duration', 'Duration (min)', 'number'],
        ['travel', 'Transfer (min)', 'number'],
        ['location', 'Location'],
        ['map', 'Map URL', 'url'],
        ['type', 'Type', ['Activity', 'Stay', 'Ride', 'Break', 'Meal', 'Meeting']],
        ['cost', 'Estimate ₹', 'money'],
        ['basis', 'Cost basis', ['Shared', 'Per person']],
        ['booking', 'Booking', opts(s.bookings.slice(2))],
        ['fixed', 'Fixed booking', 'check'],
        ['contact', 'Contact', opts(s.contacts)],
        ['owner', 'Owner', namesOf(s)],
        ['checkin', 'Check in', 'datetime-local'],
        ['checkout', 'Check out', 'datetime-local'],
        ['weather', 'Weather dependent', 'check'],
        ['backup', 'Plan B'],
        ['notes', 'Notes', 'area'],
      ]}
      submit={(d: Row) => {
        const stops = x.id
          ? v.stops.map((a: Row) => (a.id === x.id ? d : a))
          : [...v.stops, { ...d, id: uuid() }]
        return candidate
          ? mix(u, stops, 'Edited ' + d.title)
          : u.save('draft', { ...v, stops }, v.rev)
      }}
    >
      {(d: Row, set: any) => (
        <>
          <People {...{ d, set, names: s.names }} />
          {x.id && (
            <button
              type="button"
              className="danger"
              onClick={act(async () => {
                if (confirm('Remove stop?')) {
                  const stops = v.stops.filter((a: Row) => a.id !== x.id)
                  if (candidate) mix(u, stops, 'Removed ' + x.title)
                  else await u.save('draft', { ...v, stops }, v.rev)
                }
              })}
            >
              Remove stop
            </button>
          )}
        </>
      )}
    </Form>,
  )
}
function mix(u: UI, stops: Row[], summary: string, append?: Row[], replace?: string) {
  const cur = latest(u.s)
  u.open(
    'Review candidate',
    <Form
      initial={{ mode: 'Replace' }}
      fields={append ? [['mode', 'Combine', ['Replace', 'Append'], true]] : []}
      label="Create revision"
      submit={(d: Row) => {
        const next = d.mode === 'Append' ? append! : stops
        return u.save('candidate', {
          summary: d.mode + ' · ' + summary,
          stops: next,
          previous: cur?.id || '',
          gap: d.gap,
        })
      }}
    >
      {(d: Row, set: any) => {
        const next: Row[] = d.mode === 'Append' ? append! : stops
        const sorted = [...next].sort((a, b) => a.date.localeCompare(b.date))
        const gap = sorted.some(
          (x, j) =>
            j &&
            x.date !== sorted[j - 1].date &&
            x.location &&
            sorted[j - 1].location &&
            x.location !== sorted[j - 1].location &&
            !+x.travel,
        )
        return (
          <>
            <p>
              {summary} {replace} · {cur?.stops.length || 0} → {next.length} stops. Approvals
              restart. Train anchors stay.
            </p>
            {sorted.map((x, j) => (
              <p key={j}>
                {x.date} · {x.title} {x.source}
              </p>
            ))}
            {new Set(next.map((x) => x.date + x.title)).size !== next.length && (
              <p className="warn">Possible duplicate stops</p>
            )}
            {gap && (
              <label className="warn">
                <input
                  type="checkbox"
                  required
                  checked={!!d.gap}
                  onChange={(e) => set('gap', e.target.checked)}
                />
                Mark unresolved overnight transfer. Add travel minutes before approval.
              </label>
            )}
          </>
        )
      }}
    </Form>,
  )
}
function copyFrom(u: UI, v: Row, scope: string, x?: Row) {
  const source = u.s.names[v.actor] + ' v' + v.num,
    cur = latest(u.s)?.stops || []
  const chunk = (x ? [x] : v.stops.filter((a: Row) => !scope || a.date === scope)).map(
    (a: Row) => ({ ...a, id: uuid(), source, original: a.id }),
  )
  const append = [...cur, ...chunk]
  mix(
    u,
    x ? append : [...cur.filter((a: Row) => scope && a.date !== scope), ...chunk],
    (x?.title || scope || 'Whole plan') + ' from ' + source,
    x ? undefined : append,
  )
}
function comment(u: UI, v: Row, x?: Row) {
  u.open(
    'Comment',
    <Form
      fields={[['note', 'Note for ' + (x?.title || day(u.date)), 'area', true]]}
      submit={(d: Row) => u.save('comment', { ...d, version: v.id, date: u.date, stop: x?.id })}
    />,
  )
}
export function Timeline({ u, v, mode }: { u: UI; v: Row; mode: string }) {
  const { date, s } = u,
    stops: Row[] = v.stops.filter((x: Row) => x.date === date)
  const t = timing(s, v.stops, date),
    draft = mode === 'draft',
    published = mode === 'published',
    candidate = mode === 'candidate'
  const change = async (list: Row[]) => {
    if (candidate) mix(u, list, 'Reordered stops')
    else await st.send('draft', { ...v, stops: list }, v.rev)
  }
  const move = (a: number, b: number) => change(reorder(v.stops, a, b))
  const remarks = (x?: Row) =>
    s.comments
      .filter((m: Row) => m.version === v.id && m.date === date && m.stop === x?.id)
      .map((m: Row) => (
        <p key={m.id} className="notice">
          {s.names[m.actor]} · {m.note}
        </p>
      ))
  return (
    <>
      {s.bookings
        .slice(0, 2)
        .filter((b: Row) => b.date === date)
        .map((b: Row) => (
          <button key={b.id} className="line" onClick={() => u.add('Booking', b)}>
            <TrainFront />
            {b.title} · {b.departure?.slice(11) || 'Time pending'}
          </button>
        ))}
      {stops.length > 0 && (
        <p className="sub">
          {t.travel} min travel · {t.activity} min activities ·{' '}
          {t.flex === null ? 'Free time pending' : t.flex + ' min flexible'}{' '}
          {t.unknown ? '· incomplete' : ''}
        </p>
      )}
      {(t.overlap || t.blocked) && (
        <p className="warn">{t.blocked ? 'Booking or train conflict' : 'Overlapping times'}</p>
      )}
      {!stops.length &&
        (draft ? (
          <div className="emptyDay">
            <img src="/map.svg" alt="" />
            <h3>Where to first?</h3>
            <p>Add a stop or borrow an idea from the crew.</p>
          </div>
        ) : (
          <p className="empty">Open for ideas</p>
        ))}
      <div className="timeline">
        {stops.map((x, j) => {
          const index = v.stops.indexOf(x),
            update = s.updates.findLast((a: Row) => a.version === v.id && a.stop === x.id)
          return (
            <article
              key={x.id}
              draggable={draft || candidate}
              onDragStart={(e) => e.dataTransfer.setData('text/plain', String(index))}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                if (draft || candidate)
                  void move(+e.dataTransfer.getData('text/plain'), index).catch(st.problem)
              }}
            >
              <small>
                {x.time || x.slot || 'Flexible'} {x.duration && '· ' + x.duration + ' min'} {x.type}{' '}
                {x.fixed ? '· Fixed' : ''}
              </small>
              <h3>{x.title}</h3>
              <p>
                {x.location} {x.cost && rs(parse(x.cost))} {x.source}
              </p>
              <p>
                {x.notes} {x.backup && 'Plan B · ' + x.backup}
              </p>
              {update && (
                <p className="notice">
                  {s.names[update.actor]} · {update.status} {update.time}{' '}
                  {update.backup && x.backup} · {update.reason}
                </p>
              )}
              <div className="chips">
                <Directions x={x} />
                <Call x={s.contacts.find((a: Row) => a.id === x.contact)} />
                {(draft || candidate) && (
                  <>
                    <button onClick={() => stop(u, x, candidate)}>
                      <GripVertical />
                      Edit
                    </button>
                    <button
                      aria-label="Duplicate"
                      onClick={act(() => change([...v.stops, { ...x, id: uuid() }]))}
                    >
                      <Copy />
                    </button>
                    {j > 0 && (
                      <button
                        aria-label="Move up"
                        onClick={act(() => move(index, v.stops.indexOf(stops[j - 1])))}
                      >
                        <ArrowUp />
                      </button>
                    )}
                    {j < stops.length - 1 && (
                      <button
                        aria-label="Move down"
                        onClick={act(() => move(index, v.stops.indexOf(stops[j + 1])))}
                      >
                        <ArrowDown />
                      </button>
                    )}
                  </>
                )}
                {published && (
                  <>
                    <button onClick={() => copyFrom(u, v, date, x)}>Add this stop</button>
                    <button onClick={() => comment(u, v, x)}>Comment</button>
                  </>
                )}
                {mode === 'final' && (
                  <button
                    onClick={() =>
                      u.open(
                        'Today · ' + day(date),
                        <Form
                          fields={[
                            [
                              'status',
                              'Status',
                              ['Done', 'Skipped', 'Delayed', ...(x.backup ? ['Use backup'] : [])],
                              true,
                            ],
                            ['time', 'New time', 'time'],
                            ['reason', 'Reason', 'text', true],
                          ]}
                          submit={(d: Row) =>
                            u.save('update', {
                              ...d,
                              backup: d.status === 'Use backup',
                              version: v.id,
                              stop: x.id,
                            })
                          }
                        />,
                      )
                    }
                  >
                    Update
                  </button>
                )}
              </div>
              {remarks(x)}
            </article>
          )
        })}
      </div>
      {remarks()}
      {published && (
        <div className="chips">
          <button className="primary" onClick={() => copyFrom(u, v, date)}>
            Take this day
          </button>
          <button onClick={() => comment(u, v)}>Comment on day</button>
        </div>
      )}
    </>
  )
}
function Profile({ u }: { u: UI }) {
  const [d, update] = useState(u.p.draft),
    [status, set] = useState('Saved'),
    sequence = useRef(0),
    timer = useRef<any>(null),
    [editing, edit] = useState(false)

  useEffect(() => {
    if (status === 'Saved') {
      update(u.p.draft)
    }
  }, [u.p.draft.rev])
  function change(k: string, val: string) {
    const next = { ...d, [k]: val }
    const trip = st.data.trip
    const current = ++sequence.current
    update(next)
    set('Unsaved')
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      try {
        if (st.data.trip !== trip) return
        const a = st.data.p.draft
        await st.send(
          'draft',
          {
            ...a,
            [k]: val,
            title: next.title,
            pitch: next.pitch,
            pace: next.pace,
            budget: next.budget,
            base: next.base,
          },
          a.rev,
        )
        if (current === sequence.current) set('Saved')
      } catch (e) {
        st.problem(e)
      }
    }, 400)
  }
  return (
    <section className="pitch">
      <div className="bar">
        <h2>{d.title || 'My pitch'}</h2>
        <button aria-expanded={editing} onClick={() => edit(!editing)}>
          <PencilLine />
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>
      <small>
        <LockKeyhole />
        Private · {status} {st.queue.length ? 'locally' : ''}
      </small>
      {!editing && d.pitch && <p>{d.pitch}</p>}
      {editing && (
        <>
          <Fields
            d={d}
            set={change}
            fields={[
              ['title', 'Plan title'],
              ['pitch', 'One-line pitch'],
              ['budget', 'Budget each ₹', 'money'],
              ['pace', 'Pace', ['Slow', 'Balanced', 'Active']],
              ['base', 'Preferred base'],
            ]}
          />
          <div className="chips">
            {[
              'Slow mornings by the river',
              'Adventure and a day hike',
              'One night in the hills',
            ].map((x) => (
              <button key={x} onClick={() => change('pitch', x)}>
                {x}
              </button>
            ))}
          </div>
        </>
      )}
      <button
        className="primary wide"
        disabled={status !== 'Saved'}
        onClick={act(async () => {
          await u.save('publish', {}, st.data.p.draft.rev)
          u.go('Plans', 'Compare')
        })}
      >
        <Share2 />
        Publish plan
      </button>
    </section>
  )
}
function Comparison({ u, j }: { u: UI; j: number }) {
  const { s, i } = u,
    versions = s.versions.filter((v: Row) => v.actor === j),
    [id, pick] = useState(''),
    v = versions.find((x: Row) => x.id === id) || versions.at(-1)
  if (!v)
    return (
      <section>
        <Avatar i={j} />
        <h2>{s.names[j]}</h2>
        <p>Not published yet</p>
      </section>
    )
  const estimate =
    sum(
      s.expenses
        .slice(0, 2)
        .filter((e: Row) => !e.void)
        .map((e: Row) => e.shares[i]),
    ) +
    sum(
      v.stops
        .filter((x: Row) => x.cost && x.people?.includes(i))
        .map((x: Row) =>
          x.basis === 'Per person'
            ? parse(x.cost)
            : split(
                parse(x.cost),
                ids.map((a) => +x.people.includes(a)),
              )[i],
        ),
    )
  return (
    <section>
      <div className="bar">
        <Avatar i={j} />
        <h3>{s.names[j]}</h3>
        <select aria-label="Version" value={v.id} onChange={(e) => pick(e.target.value)}>
          {versions.map((x: Row) => (
            <option key={x.id} value={x.id}>
              v{x.num}
            </option>
          ))}
        </select>
      </div>
      <h2>{v.title || 'Untitled plan'}</h2>
      <p>{v.pitch}</p>
      <small>
        {v.pace} · {v.base} · {rs(estimate)} for you incl. rail{' '}
        {(!v.stops.length || v.stops.some((x: Row) => !x.cost)) && '· incomplete'}
      </small>
      <div className="chips">
        <button
          aria-pressed={s.votes[i] === v.id}
          onClick={act(() => st.send('vote', { id: v.id }))}
        >
          <Heart />
          {Object.values(s.votes).filter((x) => x === v.id).length} votes
        </button>
        <button onClick={() => copyFrom(u, v, '')}>Use plan</button>
        <button
          onClick={act(async () => {
            if (confirm('Replace your private draft with a copy?')) {
              await st.send(
                'draft',
                { ...v, id: undefined, source: s.names[j] + ' v' + v.num },
                u.p.draft.rev,
              )
              u.go('Plans', 'My plan')
            }
          })}
        >
          Duplicate
        </button>
      </div>
      <Timeline {...{ u, v }} mode="published" />
    </section>
  )
}
export function WindowInfo({ u }: { u: UI }) {
  const { s } = u,
    c = cutoff(s)
  return (
    <section>
      <div className="bar">
        <h3>Travel window</h3>
        <button onClick={() => u.add('Settings')}>Edit</button>
      </div>
      <p>
        {c === null ? 'Connection unverified' : 'Leave by ' + stamp(c).replace('T', ' ') + ' IST'}
      </p>
      <small>
        {!s.bookings[0].arrival || !c
          ? '30 Jan – 3 Feb · 5 candidate days, subject to train times'
          : calendar(s).filter((d) => (timing(s, [], d).flex || 0) > 0).length +
            ' usable days'}{' '}
        · {s.buffer} min station buffer · {s.margin} min traffic margin
      </small>
    </section>
  )
}
export function Plans({ u, sub }: { u: UI; sub: string }) {
  const { s, p, date, i } = u,
    dates = calendar(s),
    cur = latest(s),
    final = finalPlan(s),
    view = sub || (final ? 'Final' : 'My plan')
  const [sort, choose] = useState('Interest')
  useEffect(() => {
    const el = document.querySelector<HTMLElement>('.dates button[aria-pressed=true]')
    if (el && el.parentElement) {
      const bounds = el.getBoundingClientRect(),
        row = el.parentElement.getBoundingClientRect()
      if (bounds.left < row.left || bounds.right > row.right)
        el.parentElement.scrollLeft += bounds.left - row.left - row.width / 2 + bounds.width / 2
    }
  }, [date, view])
  return (
    <>
      <div className="tabs">
        {['My plan', 'Compare', 'Final', 'Ideas'].map((x) => (
          <button key={x} aria-pressed={view === x} onClick={() => u.go('Plans', x)}>
            {x}
          </button>
        ))}
      </div>
      {view !== 'Ideas' && (
        <div className="dates">
          {dates.map((d) => (
            <button key={d} aria-pressed={date === d} onClick={() => u.setDate(d)}>
              {day(d).slice(0, 3)}
              <b>{+d.slice(-2)}</b>
              <i
                className={
                  (view === 'Final' ? cur?.stops || [] : p.draft.stops).some(
                    (x: Row) => x.date === d,
                  ) || s.bookings.some((x: Row) => x.date === d)
                    ? 'marked'
                    : ''
                }
              />
            </button>
          ))}
        </div>
      )}
      {view === 'Compare' ? (
        <>
          <div className="bar">
            <h2>{day(date)}</h2>
            <button
              aria-pressed={s.votes[i] === 'Mix days'}
              onClick={act(() => st.send('vote', { id: 'Mix days' }))}
            >
              Mix days · {Object.values(s.votes).filter((x) => x === 'Mix days').length}
            </button>
          </div>
          <div className="compare">
            {ids.map((j) => (
              <Comparison key={j} {...{ u, j }} />
            ))}
          </div>
          <WindowInfo u={u} />
        </>
      ) : view === 'Ideas' ? (
        <>
          <div className="bar">
            <select aria-label="Sort ideas" value={sort} onChange={(e) => choose(e.target.value)}>
              {['Interest', 'Travel time', 'Cost'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button className="primary" onClick={() => idea(u)}>
              <Plus />
              Add idea
            </button>
          </div>
          <div className="compare">
            {[...s.ideas]
              .sort((a, b) =>
                sort === 'Interest'
                  ? b.people.length - a.people.length
                  : sort === 'Cost'
                    ? (+a.cost || Infinity) - (+b.cost || Infinity)
                    : +a.travel + +a.back - (+b.travel + +b.back),
              )
              .map((x) => (
                <section key={x.id}>
                  <small>{x.tag}</small>
                  <h2>{x.title}</h2>
                  <p>
                    {x.notes} {x.mode} {x.travel || '?'} + {x.back || '?'} min · ₹{x.cost || '?'}
                  </p>
                  <p>
                    {x.source} {x.checked}
                  </p>
                  <div className="chips">
                    <button onClick={() => idea(u, x)}>Edit</button>
                    <button
                      aria-pressed={x.people.includes(i)}
                      onClick={act(() =>
                        st.send(
                          'ideas',
                          {
                            ...x,
                            people: x.people.includes(i)
                              ? x.people.filter((a: number) => a !== i)
                              : [...x.people, i],
                          },
                          x.rev,
                        ),
                      )}
                    >
                      <Heart />
                      {x.people.length}
                    </button>
                    <button
                      onClick={() =>
                        stop(u, { ...x, id: undefined, people: x.people.length ? x.people : ids })
                      }
                    >
                      Add to draft
                    </button>
                  </div>
                </section>
              ))}
          </div>
          <section>
            <h2>Places to research</h2>
            <div className="chips">
              {['Shivpuri', 'Devprayag', 'Kanatal', 'Dhanaulti'].map((title) => (
                <button key={title} onClick={() => idea(u, { title, tag: 'Nearby towns' })}>
                  <MapPin />
                  {title}
                </button>
              ))}
            </div>
          </section>
        </>
      ) : (
        <div className="columns">
          <div className="stack">
            {view === 'My plan' ? (
              <section className="dayCard" key={date}>
                <div className="bar">
                  <h2>{day(date)}</h2>
                  <button className="primary" onClick={() => stop(u)}>
                    <Plus />
                    Add stop
                  </button>
                </div>
                <small>{prompts[dates.indexOf(date)] || 'Return journey'}</small>
                <Timeline u={u} v={p.draft} mode="draft" />
                <div className="ideaRow">
                  <button onClick={() => u.go('Plans', 'Ideas')}>
                    <Lightbulb />
                    Idea board
                  </button>
                  <button
                    onClick={act(() =>
                      st.send(
                        'draft',
                        {
                          ...p.draft,
                          stops: [
                            ...p.draft.stops,
                            {
                              id: uuid(),
                              date,
                              title: 'Slow day at base',
                              people: ids,
                              travel: '0',
                              slot: 'Flexible',
                            },
                          ],
                        },
                        p.draft.rev,
                      ),
                    )}
                  >
                    <Flag />
                    Add slow day
                  </button>
                </div>
                {p.draft.source && <small>Copied from {p.draft.source}</small>}
                {s.ideas.length > 0 && (
                  <div className="chips swipeRow">
                    {s.ideas.map((x: Row) => (
                      <button key={x.id} onClick={() => stop(u, { ...x, id: undefined })}>
                        {x.title}
                      </button>
                    ))}
                    <button onClick={() => idea(u)}>+ Idea</button>
                  </div>
                )}
              </section>
            ) : (
              <>
                {final && (
                  <section>
                    <div className="bar">
                      <h2>Final · v{final.num}</h2>
                      <span className="stamp">
                        {!cutoff(s) || !s.bookings[0].arrival
                          ? 'Agreed · times pending'
                          : 'Approved'}
                      </span>
                    </div>
                    <Timeline u={u} v={final} mode="final" />
                    <button onClick={() => u.add('Summary')}>Daily summary</button>
                    <button onClick={() => u.add('Print')}>Print itinerary</button>
                  </section>
                )}
                {cur && cur !== final ? (
                  <section>
                    <h2>Candidate · v{cur.num}</h2>
                    <p>{cur.summary}</p>
                    <Timeline u={u} v={cur} mode="candidate" />
                    <button onClick={() => stop(u, {}, true)}>
                      <Plus />
                      Add stop
                    </button>
                    {ids.map((j) => (
                      <div className="row" key={j}>
                        <Avatar i={j} />
                        <span>{s.names[j]}</span>
                        <small>
                          {cur.requests[j] || (cur.approvals[j] ? 'Approved' : 'Waiting')}
                        </small>
                      </div>
                    ))}
                    <div className="chips">
                      <button
                        className="primary"
                        disabled={cur.approvals[i]}
                        onClick={act(() => st.send('approve', { id: cur.id }))}
                      >
                        <Check />
                        Approve v{cur.num}
                      </button>
                      <button
                        onClick={act(async () => {
                          const note = prompt('What should change?')
                          if (note) await st.send('approve', { id: cur.id, note })
                        })}
                      >
                        Request changes
                      </button>
                    </div>
                  </section>
                ) : (
                  <section>
                    <h2>{final ? 'Propose changes' : 'Build a group plan'}</h2>
                    <p>Use a published day in Compare or start a new candidate.</p>
                    <button
                      className="primary"
                      onClick={() => mix(u, final?.stops || [], 'New candidate')}
                    >
                      <CalendarDays />
                      Start candidate
                    </button>
                  </section>
                )}
                <section>
                  <h3>Version history</h3>
                  {s.candidates.map((v: Row) => (
                    <details key={v.id}>
                      <summary>
                        v{v.num} · {v.summary}
                      </summary>
                      <Timeline u={u} v={v} mode="history" />
                      <button onClick={() => mix(u, v.stops, 'Restore v' + v.num)}>
                        Restore as candidate
                      </button>
                    </details>
                  ))}
                </section>
              </>
            )}
          </div>
          <div className="stack">
            {view === 'My plan' && <Profile u={u} />}
            <WindowInfo u={u} />
          </div>
        </div>
      )}
    </>
  )
}
