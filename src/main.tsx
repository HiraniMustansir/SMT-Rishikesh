import { Viewer } from './Viewer'
import { embedded, android } from './android'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Eye,
  ArrowLeft,
  Wallet,
  House,
  Map,
  IndianRupee,
  Users,
  Plus,
  Settings,
  Bell,
  CalendarDays,
  ChevronRight,
  ArrowRight,
  CloudCheck,
  CloudOff,
  TriangleAlert,
  MapPinned,
  Lightbulb,
  ContactRound,
  ListChecks,
  Receipt,
  Clock3,
  Check,
  ChevronDown,
  ArrowUpRight,
  Route,
  Ticket as Pass,
  Undo2,
} from 'lucide-react'
import '@fontsource-variable/dm-sans/index.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import {
  ids,
  day,
  ist,
  finalPlan,
  latest,
  rs,
  totals,
  sum,
  cutoff,
  stamp,
  type Row,
} from './domain'
import { Avatar, Form, Line, Modal, act, Call, Directions, type UI } from './ui'
import * as st from './store'
import { Plans, Timeline, idea, stop, WindowInfo } from './Plans'
import { Ticket, travel, Crew, WalletPage } from './Travel'
import { Money, expense, detail } from './Money'
const tabs = ['Home', 'Plans', 'Add', 'Money', 'Crew'],
  icons = [House, Map, Plus, IndianRupee, Users]
const quick = ['Expense', 'Idea', 'Plan stop', 'Contact', 'Task'],
  quickIcons = [Receipt, Lightbulb, MapPinned, ContactRound, ListChecks]
function Welcome() {
  const select = (role: string) => {
    localStorage.removeItem('preview')
    location.href = 'detour://join?role=' + role
  }
  function enter(slot: string) {
    sessionStorage.slot = slot
    localStorage.preview = 'yes'
    location.reload()
  }
  return (
    <main className="welcome">
      <div className="landscape">
        <div className="mobilelogo">
          <img src="/icon.svg" alt="" />
          Detour
        </div>
      </div>
      <div className="welcomeBody">
        <img src="/postmark.svg" className="postmark" alt="" />
        <small className="eyebrow">Rishikesh &amp; Beyond</small>
        <h1>Join the trip</h1>
        <p>Choose your place on the trip.</p>
        <Line
          icon={
            <i>
              <Users />
            </i>
          }
          onClick={() => select('Crew')}
        >
          Crew login<small>Plan, vote and split expenses</small>
        </Line>
        <Line
          icon={
            <i>
              <Eye />
            </i>
          }
          onClick={() => select('Viewer')}
        >
          Viewer login<small>Follow the route and daily updates</small>
        </Line>
        <div className="demorow">
          <span>Explore offline</span>
        </div>
        <div className="duo">
          <button onClick={() => enter('1')}>
            Crew demo
            <ArrowUpRight />
          </button>
          <button onClick={() => enter('viewer')}>
            Viewer demo
            <ArrowUpRight />
          </button>
        </div>
      </div>
    </main>
  )
}
function Auth() {
  const role = new URLSearchParams(location.search).get('role') === 'Viewer' ? 'Viewer' : 'Crew'
  const [setup, select] = useState(!localStorage.detourActivated)
  const [passwordVisible, toggle] = useState(false)
  const goBack = () => {
    location.href = 'detour://welcome'
  }
  const join = st.status === 'Join'
  const loading = st.status === 'Loading' || st.status === 'Signing out'
  return (
    <main className="login">
      <section>
        <div className="authart">
          <div className="mobilelogo">
            <img src="/icon.svg" alt="" />
            Detour
          </div>
        </div>
        <div className="bar">
          <button className="backLogin" onClick={goBack}>
            <ArrowLeft />
            Back
          </button>
          <small className="badge">{role} login</small>
        </div>
        {loading ? (
          <div className="empty">
            {st.error || 'Opening your trip…'}
            {st.error && <button onClick={() => location.reload()}>Retry</button>}
          </div>
        ) : (
          <>
            <h2>{join ? 'Connect to a trip' : setup ? 'Set up your account' : 'Welcome back'}</h2>
            <p>
              {join
                ? 'Ask the owner for a new invitation.'
                : setup
                  ? 'Enter your one-time code and choose a password.'
                  : 'Sign in to your shared journal.'}
            </p>
            {st.error && (
              <p role="alert" className="warn">
                {st.error}
              </p>
            )}
            {join ? (
              <>
                <Form
                  fields={[['code', 'Invitation code', 'text', true]]}
                  submit={async (d: Row) => {
                    await st.api(role === 'Viewer' ? 'claimViewer' : 'claim', {
                      code: d.code.trim(),
                    })
                    await st.refresh()
                  }}
                  label="Use invitation"
                />
                <button onClick={st.logout}>Sign out</button>
              </>
            ) : (
              <>
                <Form
                  key={String(setup)}
                  label={setup ? 'Activate account' : 'Sign in'}
                  submit={async (d: Row) => {
                    const email = d.email.trim().toLowerCase()
                    if (setup) {
                      if (d.password.length < 10)
                        throw Error('Choose a password with at least 10 characters.')
                      try {
                        await st.api('activate', {
                          role,
                          email,
                          password: d.password,
                          code: d.code.trim(),
                        })
                      } catch (err) {
                        if (err instanceof Error && err.message.startsWith('Invalid, expired'))
                          throw Error(
                            'Check the code and login type. Already activated? Tap “Already registered? Sign in” below and use your password.',
                          )
                        throw err
                      }
                      localStorage.detourActivated = 'yes'
                    }
                    const { data, error } = await st.client!.auth.signInWithPassword({
                      email,
                      password: d.password,
                    })
                    if (error) {
                      if (setup) select(false)
                      throw error
                    }
                    localStorage.detourActivated = 'yes'
                    await st.openTrip(data.user.id)
                  }}
                >
                  {(d: Row, set: any) => (
                    <div className="loginFields">
                      <label>
                        Email address
                        <input
                          required
                          autoCapitalize="none"
                          autoComplete="username"
                          type="email"
                          value={d.email || ''}
                          onChange={(e) => set('email', e.target.value)}
                        />
                      </label>
                      {setup && (
                        <label>
                          One-time setup code
                          <input
                            required
                            type="text"
                            autoCapitalize="none"
                            spellCheck={false}
                            autoComplete="off"
                            value={d.code || ''}
                            onChange={(e) => set('code', e.target.value)}
                          />
                        </label>
                      )}
                      <label>
                        Password
                        <div className="password">
                          <input
                            required
                            type={passwordVisible ? 'text' : 'password'}
                            autoComplete={setup ? 'new-password' : 'current-password'}
                            placeholder={setup ? 'At least 10 characters' : ''}
                            value={d.password || ''}
                            onChange={(e) => set('password', e.target.value)}
                          />
                          <button
                            type="button"
                            aria-pressed={passwordVisible}
                            aria-label="Show password"
                            onClick={() => toggle(!passwordVisible)}
                          >
                            {passwordVisible ? 'Hide' : 'Show'}
                          </button>
                        </div>
                      </label>
                    </div>
                  )}
                </Form>
                <button
                  className="wide"
                  onClick={() => {
                    select(!setup)
                    toggle(false)
                    st.problem('')
                  }}
                >
                  {setup ? 'Already registered? Sign in' : 'First time? Use a setup code'}
                </button>
              </>
            )}
          </>
        )}
      </section>
    </main>
  )
}
function Home({ u }: { u: UI }) {
  const { s, i, go, add, today } = u,
    { net, spent } = totals(s),
    [a, b] = s.bookings,
    count = Math.ceil((Date.parse(a.date) - Date.parse(today)) / 86400000)
  const mode =
    s.mode === 'Auto'
      ? count > 0
        ? 'Before'
        : b.arrival && b.arrival <= (st.config.demo ? today + 'T12:00' : ist())
          ? 'After'
          : 'On the road'
      : s.mode
  if (mode === 'After') return <Money u={u} />
  const v = finalPlan(s),
    road = mode === 'On the road',
    cur = latest(s)
  const now = st.config.demo ? '12:00' : ist().slice(11)
  const plan = v?.stops
    .filter((x: Row) => x.date === today)
    .map((x: Row) => {
      const overlay = s.updates.findLast((m: Row) => m.version === v.id && m.stop === x.id)
      return {
        ...x,
        time: overlay?.time || x.time,
        status: overlay?.status,
        title: overlay?.backup ? x.backup : x.title,
      }
    })
    .filter((x: Row) => !['Done', 'Skipped'].includes(x.status))
    .sort((a: Row, b: Row) => (a.time || '99').localeCompare(b.time || '99'))
  const next = plan?.find((x: Row) => !x.time || x.time >= now) || plan?.[0]
  const published = ids.map((j) => s.versions.findLast((x: Row) => x.actor === j))
  return (
    <>
      {road && (
        <section className="nextStop">
          <small>UP NEXT · IST</small>
          <h2>{next?.title || 'Check the day’s plan'}</h2>
          <p>
            {next?.time || next?.slot || 'Flexible'} ·{' '}
            {next?.location || s.legs[i]?.meeting || 'Meeting point pending'}
          </p>
          {next && (
            <div className="chips">
              <Call x={s.contacts.find((x: Row) => x.id === next.contact)} />
              <Directions x={next} />
            </div>
          )}
          <b>
            {cutoff(s)
              ? 'Leave for Haridwar by ' + stamp(cutoff(s)!).replace('T', ' ')
              : 'Connection unverified'}
          </b>
        </section>
      )}
      {road && (
        <div className="columns">
          <section>
            <div className="bar">
              <h2>Today · {day(today)}</h2>
              <button onClick={() => travel({ ...u, date: today }, 'Summary')}>Share</button>
            </div>
            {v ? (
              <Timeline u={{ ...u, date: today }} v={v} mode="final" />
            ) : (
              <>
                <p>No agreed route yet</p>
                {s.bookings
                  .filter((x: Row) => x.status === 'Confirmed')
                  .map((x: Row) => (
                    <Line key={x.id} onClick={() => add('Booking', x)}>
                      {x.title} · {x.departure || 'Time pending'}
                    </Line>
                  ))}
                <button
                  className="primary"
                  onClick={() => {
                    u.setDate(today)
                    go('Plans', 'Final')
                  }}
                >
                  Agree on today
                </button>
              </>
            )}
            <p>
              Today’s spend ·{' '}
              {rs(
                sum(
                  s.expenses.filter((e: Row) => !e.void && e.date === today).map((e: Row) => e.n),
                ),
              )}
            </p>
            <small>Last synced {st.last.replace('T', ' ')} IST</small>
          </section>
          <WindowInfo u={u} />
        </div>
      )}
      <div className="hero">
        <div className="art"></div>
        <div className="cover">
          <span className="count">
            <span />
            {count > 0 ? count + ' DAYS TO GO' : 'ON THE ROAD'}
          </span>
          <h1>
            {s.title === 'Rishikesh & Beyond' ? (
              <>
                Rishikesh <span>&amp; Beyond</span>
              </>
            ) : (
              s.title
            )}
          </h1>
          <p>
            <CalendarDays />
            28 Jan – 4 Feb 2027
          </p>
        </div>
      </div>
      <div className="columns home">
        <div className="stack">
          {!s.board.resolved && (
            <button className="alert" onClick={() => add('Boarding')}>
              <span className="warning">
                <TriangleAlert />
              </span>
              <span>
                <b>Boarding check</b>
                <small>Confirm Vadodara boarding for one traveller. Ticket shows Vasai Road.</small>
              </span>
              <ChevronRight />
            </button>
          )}
          <section className="build">
            <div className="bar">
              <h2>
                <Route />
                Build the route
              </h2>
              <small className="badge">{published.filter(Boolean).length}/3 published</small>
            </div>
            <p>Pitch your plan, then mix your favourite days.</p>
            {ids.map((j) => (
              <button
                className="line"
                key={j}
                onClick={() =>
                  j === i || published[j]
                    ? go('Plans', published[j] ? 'Compare' : 'My plan')
                    : u.open(
                        s.names[j] + '’s plan',
                        <p>Waiting for {s.names[j]} to publish. Drafts are private.</p>,
                      )
                }
              >
                <Avatar i={j} />
                <span>
                  {s.names[j]} {j === i && <em>(you)</em>}
                </span>
                <small className={'state ' + (published[j] ? 'yes' : '')}>
                  {published[j] ? <Check /> : <Clock3 />}
                  {published[j] ? 'Published' : j === i && u.p.draft.rev ? 'Draft' : 'Not started'}
                </small>
                <ChevronRight />
              </button>
            ))}
            <button
              className="primary wide"
              onClick={() => go('Plans', cur ? 'Final' : published[i] ? 'Compare' : 'My plan')}
            >
              {cur
                ? 'Review group plan'
                : published[i]
                  ? 'Compare plans'
                  : u.p.draft.rev
                    ? 'Continue my plan'
                    : 'Start my plan'}
              <ArrowRight />
            </button>
          </section>
        </div>
        <div className="stack">
          <section className="passes">
            <div className="bar">
              <h2>
                <Pass />
                Train passes
              </h2>
              <button className="link" onClick={() => go('Trip wallet')}>
                Trip wallet
                <ArrowUpRight />
              </button>
            </div>
            <Ticket u={u} b={a} />
            <Ticket u={u} b={b} />
          </section>
          <button className="moneystrip" onClick={() => go('Money')}>
            <span>
              <small>Group spend</small>
              <b>{rs(spent)}</b>
            </span>
            <span>
              <small>{net[i] < 0 ? 'You owe' : 'You collect'}</small>
              <b>{rs(Math.abs(net[i]))}</b>
            </span>
            <ChevronRight />
          </button>
        </div>
      </div>
    </>
  )
}
function pending(u: UI) {
  const op = st.queue[0]
  u.open(
    'Sync & offline',
    <>
      <p>
        {st.online ? 'Connected' : 'Offline'} · Last synced {st.last.replace('T', ' ')} IST
      </p>
      {op && (
        <>
          <p>{st.queue.length} pending · balances provisional</p>
          <p>{op.failed}</p>
          <details>
            <summary>Server version</summary>
            <pre>
              {JSON.stringify(
                op.k === 'draft'
                  ? st.base.p.draft
                  : st.base.s.tasks.find((x: Row) => x.id === op.d.id) || 'New entry',
                null,
                2,
              )}
            </pre>
          </details>
          <Form
            initial={{ payload: JSON.stringify(op.d, null, 2) }}
            fields={[['payload', 'Local change', 'area']]}
            submit={async (d: Row) => {
              await st.retry(JSON.parse(d.payload))
              u.close()
            }}
            label="Retry change"
          />
          {op.k === 'draft' && (
            <button
              onClick={act(async () => {
                const a = st.base.p.draft
                op.base = a.rev
                await st.retry({
                  ...a,
                  stops: [
                    ...a.stops,
                    ...op.d.stops.map((x: Row) => ({ ...x, id: crypto.randomUUID() })),
                  ],
                })
                u.close()
              })}
            >
              Save stops as copies
            </button>
          )}
          <button
            onClick={act(async () => {
              if (confirm('Discard this local change?')) {
                await st.retry(undefined, true)
                u.close()
              }
            })}
          >
            Discard & reload
          </button>
        </>
      )}
      <button
        onClick={act(async () => {
          await st.refresh()
          u.close()
        })}
      >
        Sync now
      </button>
      <button onClick={() => u.add('Offline')}>Offline access</button>
    </>,
  )
}
function App() {
  const [tab, setTab] = useState('Home'),
    [sub, setSub] = useState(''),
    [date, setDate] = useState('2027-01-30'),
    [modal, show] = useState<any>(),
    [toast, notify] = useState<Row>()
  if (embedded && !localStorage.preview) return <Welcome />
  if (st.status !== 'Ready') return <Auth />
  if (st.data.viewer) return <Viewer />
  const { s, p, i } = st.data,
    today = st.config.demo ? sessionStorage.clock || '2026-12-17' : ist().slice(0, 10)
  const close = () => {
    show(null)
    st.problem('')
  }
  function go(t: string, v = '') {
    if (t === 'Plans' && !v && s.mode === 'On the road') setDate(today)
    setTab(t)
    setSub(v)
    close()
    window.scrollTo(0, 0)
  }
  function open(title: string, body: React.ReactNode) {
    st.problem('')
    show({ title, body, id: crypto.randomUUID() })
  }
  async function save(k: string, d: Row = {}, rev?: number) {
    const id = await st.send(k, d, rev)
    close()
    const receipt = k === 'expense' && !d.id
    notify({
      id,
      text: receipt
        ? (d.title || d.category) + ' · ₹' + d.amount
        : st.queue.length
          ? 'Saved locally'
          : 'Saved',
      receipt,
    })
    setTimeout(() => notify((x) => (x?.id === id ? undefined : x)), 5500)
    return id
  }
  const u: UI = {
    s,
    p,
    i,
    today,
    date,
    setDate,
    go,
    open,
    close,
    save,
    add: (k, x) => {
      if (k === 'Expense') expense(u)
      else if (k === 'Idea') idea(u)
      else if (k === 'Plan stop') stop(u)
      else travel(u, k, x)
    },
  }
  const unread = s.feed.filter((f: Row) => f.rev > s.read[i] && f.actor !== i).length
  function feed() {
    open(
      'Trip updates',
      <>
        <button onClick={act(() => save('read'))}>Mark all read</button>
        {!s.feed.length && <p>You're up to date.</p>}
        {s.feed.map((f: Row) => (
          <Line
            key={f.id}
            icon={<Avatar i={f.actor} />}
            onClick={() => {
              const x = s.expenses.find((a: Row) => a.id === f.target)
              if (x) return detail(u, x)
              if (['contacts', 'tasks', 'bookings', 'ideas'].includes(f.k))
                return u.add(
                  (
                    {
                      contacts: 'Contact',
                      tasks: 'Task',
                      bookings: 'Booking',
                      ideas: 'Idea',
                    } as Row
                  )[f.k],
                  s[f.k].find((a: Row) => a.id === f.target),
                )
              if (f.k === 'update') {
                const a = s.updates.find((x: Row) => x.id === f.id)
                if (a) setDate(a.date)
                return go('Plans', 'Final')
              }
              if (f.k === 'board') return u.add('Boarding')
              if (['pay', 'answer'].includes(f.k)) return go('Money')
              go(
                f.k === 'tick' ? 'Crew' : 'Plans',
                ['publish', 'comment', 'vote'].includes(f.k) ? 'Compare' : 'Final',
              )
            }}
          >
            {s.names[f.actor]} · {f.k} {f.title}
            <small>{f.at.replace('T', ' ')} IST</small>
          </Line>
        ))}
      </>,
    )
  }
  return (
    <>
      <nav>
        <button className="brand" onClick={() => go('Home')}>
          <img src="/icon.svg" alt="" />
          Detour
        </button>
        <div className="navitems">
          {tabs.map((t, j) => {
            const Icon = icons[j]
            return (
              <button
                aria-label={t}
                aria-current={tab === t ? 'page' : undefined}
                className={j === 2 ? 'fab' : ''}
                key={t}
                onClick={() =>
                  j === 2
                    ? open(
                        'Quick add',
                        quick.map((q, k) => {
                          const I = quickIcons[k]
                          return (
                            <Line
                              key={q}
                              icon={
                                <i className={'quickIcon q' + k}>
                                  <I />
                                </i>
                              }
                              onClick={() => u.add(q)}
                            >
                              {q}
                            </Line>
                          )
                        }),
                      )
                    : go(t)
                }
              >
                <i>
                  <Icon />
                </i>
                {j !== 2 && t}
              </button>
            )
          })}
        </div>
        <button className="gear" onClick={() => u.add('Settings')}>
          <Settings />
          Settings
        </button>
      </nav>
      <main data-screen={tab}>
        <header>
          <h2>{tab === 'Home' ? 'Trip overview' : tab}</h2>
          {tab === 'Home' ? (
            <button className="mobilelogo" onClick={() => u.add('Settings')}>
              <img src="/icon.svg" alt="" />
              Detour
            </button>
          ) : (
            <button
              className="mobilelogo screenTitle"
              aria-label="Back to Home"
              onClick={() => go('Home')}
            >
              {tab === 'Trip wallet' && <ArrowLeft />}
              {tab}
            </button>
          )}
          {tab === 'Home' && (
            <button
              className="walletShortcut"
              aria-label="Open trip wallet"
              onClick={() => go('Trip wallet')}
            >
              <Wallet />
              Wallet
            </button>
          )}
          <div className="tools">
            <button className="sync" aria-label="Sync status" onClick={() => pending(u)}>
              {st.online ? <CloudCheck /> : <CloudOff />}
              <span>
                {st.queue.length
                  ? st.queue.length + ' pending'
                  : embedded
                    ? 'Local demo'
                    : st.online
                      ? 'Synced'
                      : 'Offline'}
              </span>
            </button>
            <button className="bell" aria-label="Updates" onClick={feed}>
              <Bell />
              {unread > 0 && <sup>{unread}</sup>}
            </button>
            <button
              className="account"
              aria-label="Account settings"
              onClick={() => u.add('Settings')}
            >
              {embedded && <small className="demoTag">Demo</small>}
              <span className="avatars">
                {ids.map((j) => (
                  <Avatar key={j} i={j} />
                ))}
              </span>
              <span>
                {st.config.demo ? 'Demo · ' : ''}
                {s.names[i]}
              </span>
              <ChevronDown />
            </button>
          </div>
        </header>
        {st.error && !modal && (
          <button className="warn wide" onClick={() => st.problem('')}>
            {st.error} ×
          </button>
        )}
        {s.archived && <p className="warn">Archived · owner can reopen in settings</p>}
        {(!st.online || st.queue.length > 0) && (
          <button className="warn wide" onClick={() => pending(u)}>
            {st.online ? 'Sync' : 'Offline'} · {st.queue.length} pending · provisional balances ·
            Review
          </button>
        )}
        {tab === 'Home' && <Home u={u} />}
        {tab === 'Plans' && <Plans u={u} sub={sub} />}
        {tab === 'Money' && <Money u={u} />}
        {tab === 'Crew' && <Crew u={u} />}
        {tab === 'Trip wallet' && <WalletPage u={u} />}
        {android && embedded && (
          <button
            className="last"
            onClick={() => {
              localStorage.removeItem('preview')
              location.reload()
            }}
          >
            Demo · Back to login
          </button>
        )}
        <button className="last" onClick={() => pending(u)}>
          Last synced {st.last.replace('T', ' ')} IST
        </button>
      </main>
      {modal && (
        <Modal key={modal.id} title={modal.title} close={close}>
          {modal.body}
        </Modal>
      )}
      {toast && (
        <aside role="status">
          {toast.text}
          {toast.receipt && (
            <button
              onClick={act(async () => {
                const e = st.data.s.expenses.find((x: Row) => x.id === toast.id)
                if (!st.online && st.queue[0]?.id === toast.id) {
                  await st.retry(undefined, true)
                  notify(undefined)
                  return
                }
                if (e) await save('void', { id: toast.id, reason: 'Undo' }, e.rev)
              })}
            >
              <Undo2 />
              Undo
            </button>
          )}
        </aside>
      )}
    </>
  )
}
const root = createRoot(document.getElementById('root')!)
const render = () => root.render(<App />)
render()
void st.boot(render)
if (!android && 'serviceWorker' in navigator) void navigator.serviceWorker.register('/sw.js')
