import { useState, useEffect } from 'react'
import { Bell, Eye, Map, CalendarDays, CloudCheck, LogOut, Copy } from 'lucide-react'
import { day, type Row } from './domain'
import { act, Form } from './ui'
import * as st from './store'
import { copy } from './Travel'
import { android } from './android'
export function ViewerAccess() {
  const [list, set] = useState<Row[]>([]),
    [code, show] = useState('')
  async function load() {
    set((await st.api('listViewers')).viewers)
  }
  useEffect(() => {
    void load().catch(st.problem)
  }, [])
  return (
    <>
      <p>
        Viewers see the approved schedule, daily changes and updates. Names you enter here are
        private to the owner.
      </p>
      <Form
        fields={[['label', 'Viewer name', 'text', true]]}
        label="Create one-time code"
        submit={async (d: Row) => {
          const r = await st.api('inviteViewer', d)
          show(r.code)
          await load()
        }}
      />
      {code && (
        <div className="notice">
          <p>Share privately. Valid for 24 hours and one account.</p>
          <code>{code}</code>
          <button onClick={() => copy(code)}>
            <Copy />
            Copy code
          </button>
        </div>
      )}
      {list.map((x) => (
        <div className="row" key={x.id}>
          <span>
            {x.label}
            <small>{x.active ? 'Active' : x.expired ? 'Expired' : 'Invited'}</small>
          </span>
          <button
            className="danger"
            onClick={act(async () => {
              if (confirm('Revoke this viewer or cancel their invitation?')) {
                await st.api('removeViewer', { id: x.id })
                show('')
                await load()
              }
            })}
          >
            Revoke
          </button>
        </div>
      ))}
    </>
  )
}
export function Viewer() {
  const d = st.data,
    dates: string[] = d.dates
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10)
  const [selected, pick] = useState(dates.includes(today) ? today : d.stops[0]?.date || dates[0]),
    [feed, toggle] = useState(false)
  const stops = d.stops.filter((x: Row) => x.date === selected)
  return (
    <main className="viewer">
      <header>
        <div className="mobilelogo">
          <img src="/icon.svg" alt="" />
          Detour
        </div>
        <span className="badge">
          <Eye />
          {st.config.demo ? 'Viewer demo' : 'Viewer'}
        </span>
        <button
          onClick={() => {
            if (st.config.demo) {
              sessionStorage.slot = '1'
              location.reload()
            } else void st.logout()
          }}
        >
          <LogOut />
          {st.config.demo ? 'Crew demo' : 'Sign out'}
        </button>
      </header>
      <div className="hero">
        <div className="art" />
        <div className="cover">
          <span className="count">
            <span />
            TRIP JOURNAL
          </span>
          <h1>
            {d.title === 'Rishikesh & Beyond' ? (
              <>
                Rishikesh <span>&amp; Beyond</span>
              </>
            ) : (
              d.title
            )}
          </h1>
          <p>
            <CalendarDays />
            {day(dates[0])}
          </p>
        </div>
      </div>
      <div className="tabs">
        <button aria-pressed={!feed} onClick={() => toggle(false)}>
          <Map />
          Approved plan
        </button>
        <button aria-pressed={feed} onClick={() => toggle(true)}>
          <Bell />
          Updates
        </button>
      </div>
      {!d.version ? (
        <section className="emptyDay viewerEmpty">
          <img src="/map.svg" alt="" />
          <h2>{feed ? 'No updates yet' : 'Waiting for the crew'}</h2>
          <p>
            {feed
              ? 'Check back for schedule changes and daily updates.'
              : 'The route will appear here once all three travellers approve it.'}
          </p>
        </section>
      ) : feed ? (
        <section>
          <h2>Trip updates</h2>
          {d.changes.map((x: Row) => (
            <article key={x.id} className="notice">
              <b>{x.title}</b>
              <p>
                {x.status} {x.time} {x.backup}
              </p>
              <small>{x.at.replace('T', ' ')} IST</small>
            </article>
          ))}
        </section>
      ) : (
        <>
          <div className="dates">
            {dates.map((dt) => (
              <button key={dt} aria-pressed={dt === selected} onClick={() => pick(dt)}>
                {day(dt).slice(0, 3)}
                <b>{+dt.slice(-2)}</b>
              </button>
            ))}
          </div>
          <section>
            <div className="bar">
              <h2>{day(selected)}</h2>
              <span className="stamp">Approved v{d.version}</span>
            </div>
            {!stops.length && <p className="empty">No stops scheduled</p>}
            <div className="timeline">
              {stops.map((x: Row) => {
                const update = d.changes.find((c: Row) => c.current && c.stop === x.id)
                return (
                  <article key={x.id}>
                    <small>
                      {x.time || x.slot || 'Flexible'} {x.duration && '· ' + x.duration + ' min'}
                    </small>
                    <h3>{x.title}</h3>
                    <p>{x.location}</p>
                    {update && (
                      <p className="notice">
                        {update.status} {update.time} {update.backup}
                      </p>
                    )}
                  </article>
                )
              })}
            </div>
          </section>
        </>
      )}
      <button className="last" onClick={st.refresh}>
        <CloudCheck />
        {st.online ? 'Last synced' : 'Offline'} {st.last.replace('T', ' ')} IST
      </button>
      {android && st.config.demo && (
        <button
          className="last"
          onClick={() => {
            localStorage.removeItem('preview')
            location.reload()
          }}
        >
          Back to login options
        </button>
      )}
      {android && (
        <button className="last" onClick={() => (location.href = 'detour://connect')}>
          Connect your crew
        </button>
      )}
    </main>
  )
}
