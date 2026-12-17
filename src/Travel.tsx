import { ViewerAccess } from './Viewer'
import { android, printPage } from './android'
import { useState } from 'react'
import {
  TrainFront,
  Plus,
  Check,
  Circle,
  Pin,
  CloudDownload,
  Wallet,
  MessageCircle,
  Settings,
  ArrowRight,
  UserRound,
  Copy,
} from 'lucide-react'
import { day, ids, phone, finalPlan, rs, calendar, type Row } from './domain'
import {
  Form,
  Avatar,
  Fields,
  Call,
  Directions,
  Attachment,
  People,
  Line,
  act,
  namesOf,
  opts,
  type UI,
} from './ui'
import * as st from './store'
import { detail } from './Money'
const kinds = ['Trains', 'Stays', 'Local rides', 'Permits', 'Activities']
const roles = ['Stay', 'Cab', 'Activity operator', 'Local help', 'Family', 'Emergency']
export function copy(text: string) {
  return navigator.clipboard
    .writeText(text)
    .then(() => alert('Copied'))
    .catch(() => prompt('Copy this text', text))
}
function Ready() {
  const [yes, set] = useState(false)
  return (
    <>
      <p>
        This device remembers the trip and private drafts. Use your own device and sign out before
        sharing. Attachments stay online unless downloaded.
      </p>
      <button className="primary" onClick={act(async () => set(await st.verify()))}>
        <CloudDownload />
        Make available offline
      </button>
      {yes &&
        [
          'App shell',
          'Boarding & wallet',
          'Pinned contacts',
          'Tasks & ledger',
          finalPlan(st.data.s) ? 'Approved itinerary' : 'Plans · no final yet',
        ].map((x) => (
          <p className="row" key={x}>
            <Check />
            {x}
          </p>
        ))}
    </>
  )
}
export function travel(u: UI, k: string, x: Row = {}) {
  const { s, i, open, save, date } = u
  if (k === 'Settings') {
    const keys = ['title', 'budget', 'mode', 'wake', 'sleep', 'rest', 'buffer', 'margin', 'drive']
    open(
      'Trip settings',
      <>
        {!st.config.demo && i === 1 && (
          <button
            className="primary wide"
            onClick={() => open('Viewer invitations', <ViewerAccess />)}
          >
            Manage viewers
          </button>
        )}
        <Form
          initial={Object.fromEntries(keys.map((key) => [key, s[key]]))}
          fields={[
            ['title', 'Trip title', 'text', true],
            ['budget', 'Budget each ₹ (blank for off)', 'money'],
            ['mode', 'Trip mode', ['Auto', 'Before', 'On the road', 'After'], true],
            ['wake', 'Wake', 'time', true],
            ['sleep', 'Sleep', 'time', true],
            ['rest', 'Downtime (min)', 'number'],
            ['drive', 'Journey to station (min)', 'number'],
            ['buffer', 'Station buffer (min)', 'number'],
            ['margin', 'Traffic margin (min)', 'number'],
          ]}
          submit={(d: Row) => save('settings', d, s.settingsRev)}
        >
          <small>All times IST. Review the group plan after timing changes.</small>
        </Form>
        {android && (
          <button className="primary wide" onClick={() => (location.href = 'detour://connect')}>
            Connect your crew
          </button>
        )}
        {st.config.demo ? (
          <>
            <h3>Demo controls</h3>
            {android && (
              <button
                className="wide"
                onClick={() => {
                  localStorage.removeItem('preview')
                  location.reload()
                }}
              >
                Back to login options
              </button>
            )}
            <button
              className="wide"
              onClick={() => {
                sessionStorage.slot = 'viewer'
                location.reload()
              }}
            >
              Preview viewer mode
            </button>
            <label>
              Simulated date
              <input
                type="date"
                defaultValue={u.today}
                onChange={(e) => {
                  if (e.target.value) {
                    sessionStorage.clock = e.target.value
                    location.reload()
                  }
                }}
              />
            </label>
            {ids.map((j) => (
              <Line
                key={j}
                icon={<Avatar i={j} />}
                onClick={() => {
                  sessionStorage.slot = String(j)
                  location.reload()
                }}
              >
                Switch to {s.names[j]}
              </Line>
            ))}
            <button
              className="danger"
              onClick={act(async () => {
                if (confirm('Reset all demo accounts and changes?')) {
                  await st.api('reset')
                  sessionStorage.clear()
                  localStorage.removeItem('preview')
                  location.reload()
                }
              })}
            >
              Reset demo
            </button>
          </>
        ) : (
          <>
            {i === 1 &&
              [0, 2].map((j) => {
                const joined = st.data.joined.includes(j)
                return (
                  <button
                    key={j}
                    onClick={act(async () => {
                      if (joined && !confirm('Revoke access and free this slot for recovery?'))
                        return
                      const r = await st.api(joined ? 'revoke' : 'invite', { slot: j })
                      if (r.code)
                        open(
                          'Crew invitation',
                          <>
                            <p>Single use · expires in 24 hours. Share privately.</p>
                            <pre>{r.code}</pre>
                            <button onClick={() => copy(r.code)}>Copy invitation</button>
                          </>,
                        )
                      await st.refresh()
                      if (!r.code) u.close()
                    })}
                  >
                    {joined ? 'Revoke' : 'Invite'} {s.names[j]}
                  </button>
                )
              })}
            <button onClick={st.logout}>Sign out & clear device</button>
          </>
        )}
        {i === 1 && (
          <button
            onClick={act(async () => {
              if (confirm('Change archive status?')) await save('archive', { value: !s.archived })
            })}
          >
            {s.archived ? 'Reopen' : 'Archive'} trip
          </button>
        )}
      </>,
    )
  }
  if (k === 'Boarding')
    open(
      'Confirm boarding',
      <>
        <p className="warn">
          Confirm Vadodara boarding for one traveller. Ticket shows Vasai Road.
        </p>
        <p>
          Ticket · Vasai Road (BSR). Requested · Vadodara (BRC),{' '}
          {s.board.resolved ? 'arrangement recorded' : 'unverified'}. This does not change your
          reservation.
        </p>
        <Form
          initial={s.board}
          fields={[
            ['person', 'Baroda traveller', namesOf(s), true],
            ['exit', 'Where will they exit on return?'],
            ['arrangement', 'Railway confirmation or alternative', 'area'],
            ['source', 'Source'],
            ['when', 'Checked at · IST', 'datetime-local'],
            ['resolved', 'Resolution recorded', 'check'],
          ]}
          submit={(d: Row) => save('board', d, s.board.rev || 0)}
        >
          {(d: Row, set: any) => (
            <>
              <p>Affected travellers · recheck both other points if changed</p>
              <People {...{ d, set, names: s.names, field: 'affected' }} />
            </>
          )}
        </Form>
      </>,
    )
  if (k === 'Leg')
    open(
      'Travel card · ' + s.names[x.person],
      <Form
        initial={{ ...s.legs[x.person], person: x.person }}
        fields={[
          ['join', 'Outbound join'],
          ['exit', 'Outbound exit'],
          ['back', 'Return join'],
          ['home', 'Return exit'],
          ['meeting', 'Rendezvous'],
          ['checked', 'Boarding checked', 'check'],
        ]}
        submit={(d: Row) => save('leg', d, s.legs[x.person]?.rev || 0)}
      />,
    )
  if (k === 'Contact')
    open(
      x.title || 'Add contact',
      <Form
        initial={{ role: 'Cab', ...x }}
        fields={[
          ['title', 'Name', 'text', true],
          ['phone', 'Phone (+91 by default)', 'tel', true],
          ['role', 'Group', roles, true],
          ['town', 'Town'],
          ['job', 'Role'],
          ['whatsapp', 'WhatsApp', 'tel'],
          ['second', 'Second number', 'tel'],
          ['map', 'Map URL', 'url'],
          ['notes', 'Notes', 'area'],
          ['hours', 'Opening hours'],
          ['quote', 'Quote'],
          ['source', 'Source'],
          ['checked', 'Last checked', 'date'],
          ['pin', 'Pin essential', 'check'],
        ]}
        submit={(d: Row) => save('contacts', d, x.rev)}
      />,
    )
  if (k === 'Task')
    open(
      x.title || 'Add task',
      <Form
        initial={{ owner: String(i), ...x }}
        fields={[
          ['title', 'Task', 'text', true],
          ['owner', 'Owner', namesOf(s), true],
          ['due', 'Due · IST', 'datetime-local'],
          ['gear', 'Shared gear', 'check'],
        ]}
        submit={(d: Row) => save('tasks', d, x.rev)}
      />,
    )
  if (k === 'Booking')
    open(
      x.title || 'Add booking',
      <>
        {x.anchor && (
          <div className="notice">
            <b>{day(x.date)}</b>
            <p>{x.route}</p>Ticket boarding · {x.boarding}
            <p>
              {x.seat} · ₹{x.estimate}
            </p>
          </div>
        )}
        <Attachment id={x.file} />
        {s.expenses
          .filter((e: Row) => e.booking === x.id)
          .map((e: Row) => (
            <Line key={e.id} onClick={() => detail(u, e)}>
              {e.title} · {rs(e.n)}
            </Line>
          ))}
        <Form
          initial={{ owner: String(i), type: 'Stays', status: 'Pending', ...x }}
          fields={[
            ...(!x.anchor
              ? [
                  ['title', 'Name', 'text', true],
                  ['type', 'Type', kinds, true],
                  ['date', 'Date', 'date', true],
                  ['estimate', 'Total estimate ₹', 'money'],
                ]
              : [['changed', 'Boarding changed · reopen review', 'check']]),
            [
              'departure',
              x.type === 'Stays' ? 'Check in' : 'Verified departure IST',
              'datetime-local',
            ],
            [
              'arrival',
              x.type === 'Stays' ? 'Check out' : 'Verified arrival IST',
              'datetime-local',
            ],
            ['address', 'Address'],
            ['status', 'Status', ['Pending', 'Confirmed', 'Cancelled']],
            ['owner', 'Booked by', namesOf(s)],
            ['contact', 'Contact', opts(s.contacts)],
            ['due', 'Payment due', 'date'],
            ['closed', 'No balance due', 'check'],
            ['cancel', 'Cancel by', 'datetime-local'],
            ['coach', 'Coach'],
            ['berth', 'Berth'],
            ['reference', 'Private group reference'],
            ['file', 'Private PDF or image · 5 MB', 'file'],
          ]}
          submit={(d: Row) => save('bookings', d, x.rev)}
        />
      </>,
    )
  if (k === 'Packing')
    open(
      'Private packing item',
      <Form
        fields={[['title', 'Item', 'text', true]]}
        submit={(d: Row) => save('packing', { ...d, personal: true })}
      />,
    )
  if (k === 'Offline') open('Offline access', <Ready />)
  if (k === 'Summary' || k === 'Print') {
    const printable = k === 'Print',
      v = finalPlan(s)
    const summary = (printable ? calendar(s) : [date])
      .map((dt) =>
        [
          day(dt) + ' · IST',
          ...s.bookings
            .filter((b: Row) => b.date === dt)
            .map(
              (b: Row) =>
                b.title +
                ' · ' +
                (b.route || b.address || '') +
                ' · ' +
                (b.departure?.slice(11) || 'Time pending'),
            ),
          ...(v?.stops
            .filter((a: Row) => a.date === dt)
            .map((a: Row) => {
              const z = s.updates.findLast((x: Row) => x.stop === a.id && x.version === v.id)
              return [
                z?.time || a.time || a.slot || 'Flexible',
                z?.backup ? a.backup : a.title,
                a.location,
                z?.status,
              ]
                .filter(Boolean)
                .join(' · ')
            }) || []),
        ].join('\n'),
      )
      .join('\n\n')
    open(
      printable ? 'Print itinerary' : 'Daily WhatsApp preview',
      <Form
        label={printable ? 'Print' : 'Copy summary'}
        initial={{
          text:
            summary +
            '\nMeeting · ' +
            (s.legs[i]?.meeting || 'TBC') +
            '\nBring · ' +
            s.tasks
              .filter((t: Row) => t.gear)
              .map((t: Row) => t.title)
              .join(', '),
        }}
        submit={(d: Row) => (printable ? printPage() : copy(d.text))}
      >
        {(d: Row, set: any) => (
          <>
            {printable ? (
              <>
                <Fields
                  {...{ d, set }}
                  fields={[
                    ['pins', 'Include pinned contacts', 'check'],
                    ['private', 'Include sensitive booking fields', 'check'],
                  ]}
                />
                <pre>
                  {d.text}
                  {d.pins &&
                    s.contacts
                      .filter((a: Row) => a.pin)
                      .map((a: Row) => '\n' + a.title + ' ' + a.phone)}
                  {d.private &&
                    s.bookings.map((a: Row) => '\n' + [a.coach, a.berth, a.reference].join(' '))}
                </pre>
              </>
            ) : (
              <textarea rows={14} value={d.text} onChange={(e) => set('text', e.target.value)} />
            )}
          </>
        )}
      </Form>,
    )
  }
}
export function Ticket({ u, b }: { u: UI; b: Row }) {
  const out = u.s.bookings[0].id === b.id
  return (
    <button className={'ticket ' + (out ? '' : 'return')} onClick={() => u.add('Booking', b)}>
      <div className="bar">
        <small>
          <TrainFront />
          {out ? 'OUTBOUND' : 'RETURN'}
        </small>
        <small>{day(b.date).slice(0, -5)}</small>
      </div>
      <div className="route">
        {out ? 'Bandra' : 'Haridwar'}
        <span />
        <ArrowRight />
        {out ? 'Haridwar' : 'Bandra'}
      </div>
      <div className="bar">
        <small>{b.title}</small>
        <b>{out ? '2A' : '3E'}</b>
      </div>
      {!b.departure && <small>Timing pending</small>}
    </button>
  )
}
export function WalletPage({ u }: { u: UI }) {
  const { s, add } = u,
    [filter, set] = useState('All')
  return (
    <div className="columns">
      <div className="stack">
        <section>
          <div className="bar">
            <h2>Bookings</h2>
            <button className="primary" onClick={() => add('Booking')}>
              <Plus />
              Add booking
            </button>
          </div>
          <div className="chips swipeRow">
            {['All', ...kinds].map((k) => (
              <button key={k} aria-pressed={filter === k} onClick={() => set(k)}>
                {k}
              </button>
            ))}
          </div>
          {s.bookings
            .filter((x: Row) => filter === 'All' || x.type === filter)
            .map((x: Row) => (
              <div key={x.id} className="booking">
                {x.anchor ? (
                  <Ticket u={u} b={x} />
                ) : (
                  <Line onClick={() => add('Booking', x)}>
                    {x.title} · {x.status}
                    <small>
                      {x.address} {x.date}
                    </small>
                  </Line>
                )}
                <button onClick={() => add('Booking', x)}>
                  {x.departure || x.arrival ? (
                    (x.departure || 'Add departure') + ' → ' + (x.arrival || 'Add arrival')
                  ) : (
                    <>
                      <Plus />
                      Add verified times
                    </>
                  )}
                </button>
                <Call x={s.contacts.find((a: Row) => a.id === x.contact)} />
                <Directions x={x} />
                <Attachment id={x.file} />
              </div>
            ))}
        </section>
      </div>
      <div className="stack">
        <section>
          <h2>Travel cards</h2>
          <Line onClick={() => add('Boarding')}>
            BSR → BRC · {s.board.resolved ? 'Reviewed' : 'Unverified'}
          </Line>
          {ids.map((j) => (
            <Line key={j} icon={<Avatar i={j} />} onClick={() => add('Leg', { person: j })}>
              {s.names[j]}
              <small>
                {s.legs[j]?.join ||
                  (String(j) === String(s.board.person)
                    ? 'Vadodara requested'
                    : 'Set join point')}{' '}
                ·{' '}
                {s.legs[j]?.home ||
                  (String(j) === String(s.board.person) && s.board.exit) ||
                  'Set return exit'}
              </small>
            </Line>
          ))}
        </section>
        <section>
          <h2>On this phone</h2>
          <Ready />
          <button onClick={() => add('Print')}>Print itinerary</button>
        </section>
      </div>
    </div>
  )
}
export function Crew({ u }: { u: UI }) {
  const { s, p, add } = u,
    [query, set] = useState(''),
    [page, select] = useState('Tasks')
  function list(items: Row[], personal = false) {
    return items.map((x: Row) => (
      <div key={x.id} className="task">
        <button
          aria-label={'Toggle ' + x.title}
          aria-pressed={!!x.done}
          onClick={act(() => st.send('tick', { id: x.id, personal }, x.rev))}
        >
          {x.done ? <Check /> : <Circle />}
        </button>
        <button
          className={x.done ? 'done' : ''}
          onClick={
            personal
              ? act(() => st.send('tick', { id: x.id, personal }, x.rev))
              : () => add('Task', x)
          }
        >
          {x.title}
          <small>
            {personal ? '' : s.names[x.owner]} {x.due?.replace('T', ' ')}
          </small>
        </button>
        {!personal && !x.gear && <Avatar i={+x.owner} />}
        {x.gear && (
          <button onClick={act(() => st.send('tick', { id: x.id, claim: true }, x.rev))}>
            {x.claimed ? 'Claimed' : 'Claim'}
          </button>
        )}
      </div>
    ))
  }
  return (
    <div className="crewPage">
      <section className="members">
        <div className="roster">
          {ids.map((j) => (
            <button key={j} onClick={() => add('Leg', { person: j })}>
              <Avatar i={j} />
              {s.names[j]}
              <small>{j === u.i ? 'You' : j === 1 ? 'Owner' : 'Crew'}</small>
            </button>
          ))}
        </div>
        <div className="crewLinks">
          <button onClick={() => u.go('Trip wallet')}>
            <Wallet />
            Trip wallet
          </button>
          <button onClick={() => add('Settings')}>
            <Settings />
            Trip settings
          </button>
        </div>
      </section>
      <div className="tabs">
        {['Tasks', 'Packing', 'Contacts'].map((t) => (
          <button key={t} onClick={() => select(t)} aria-pressed={page === t}>
            {t}
          </button>
        ))}
      </div>
      {page === 'Contacts' && (
        <section>
          <div className="bar">
            <h2>Contacts</h2>
            <button className="primary" onClick={() => add('Contact')}>
              <Plus />
              Contact
            </button>
          </div>
          <input
            placeholder="Search name, town or role"
            aria-label="Search contacts"
            value={query}
            onChange={(e) => set(e.target.value)}
          />
          {!s.contacts.length && (
            <p className="empty">Save a driver, stay or emergency contact for the crew.</p>
          )}
          {['Pinned', ...roles].map((r) => {
            const group = s.contacts.filter(
              (x: Row) =>
                (x.pin ? r === 'Pinned' : x.role === r) &&
                [x.title, x.role, x.job, x.town]
                  .join(' ')
                  .toLowerCase()
                  .includes(query.toLowerCase()),
            )
            return group.length ? (
              <div key={r}>
                <h3>{r}</h3>
                {group.map((x: Row) => (
                  <article key={x.id}>
                    <Line onClick={() => add('Contact', x)} icon={x.pin ? <Pin /> : <UserRound />}>
                      {x.title} · {x.town}
                      <small>
                        {x.phone} · {x.job}
                      </small>
                    </Line>
                    <div className="chips">
                      <Call x={x} />
                      <a href={'https://wa.me/' + phone(x.whatsapp || x.phone).slice(1)}>
                        <MessageCircle />
                        WhatsApp
                      </a>
                      <button onClick={() => copy(x.phone)}>
                        <Copy />
                        Copy
                      </button>
                      <Directions x={x} />
                    </div>
                  </article>
                ))}
              </div>
            ) : null
          })}
        </section>
      )}
      {page === 'Tasks' && (
        <section>
          <div className="bar">
            <h2>Shared tasks</h2>
            <button onClick={() => add('Task')}>
              <Plus />
              Task
            </button>
          </div>
          <div className="taskMeter">
            <progress max={s.tasks.length} value={s.tasks.filter((x: Row) => x.done).length} />
            <small>
              {s.tasks.filter((x: Row) => x.done).length} of {s.tasks.length} done
            </small>
          </div>
          {list(s.tasks)}
        </section>
      )}
      {page === 'Packing' && (
        <section>
          <div className="bar">
            <h2>My packing</h2>
            <button onClick={() => add('Packing')}>
              <Plus />
              Item
            </button>
          </div>
          <small>Only you can see this list</small>
          {list(p.packing, true)}
        </section>
      )}
    </div>
  )
}
