import { download, printPage } from './android'
import { useState } from 'react'
import {
  ArrowUpRight,
  Plus,
  TrainFront,
  BedDouble,
  ShoppingBag,
  Bike,
  Utensils,
  Mountain,
  Receipt,
  Car,
  Download,
  Printer,
  SlidersHorizontal,
  ArrowRight,
  Undo2,
} from 'lucide-react'
import {
  bill,
  categories,
  parse,
  decimal,
  ids,
  rs,
  totals,
  day,
  finalPlan,
  sum,
  type Row,
} from './domain'
import { Avatar, Attachment, Form, Fields, act, opts, namesOf, type UI } from './ui'

const symbols = [Car, BedDouble, Utensils, Mountain, Bike, ShoppingBag, Receipt]
function CategoryIcon({ name, train = false }: { name: string; train?: boolean }) {
  const Icon = train ? TrainFront : symbols[categories.indexOf(name)] || Receipt
  return <Icon />
}
const payments = ['UPI', 'Cash', 'Card', 'Other']
function ReceiptForm({ u, x = {}, refund }: { u: UI; x?: Row; refund?: Row }) {
  const { s, i, today } = u
  const initial: Row = {
    category: refund?.category || s.expenses.at(-1)?.category || 'Meals',
    payer: String(i),
    method: 'Equal',
    payment: 'UPI',
    date: today,
    people: ids,
    weights: ['', '', ''],
    payments: ['', '', ''],
    ...x,
  }
  if (refund)
    Object.assign(initial, {
      refund: refund.id,
      title: 'Refund · ' + refund.title,
      payer: String(refund.paid.findIndex((n: number) => n > 0)),
      people: ids.filter((j) => refund.shares[j]),
    })
  const recent = [
    ...new Set<string>(
      [...s.expenses]
        .reverse()
        .map((e: Row) => e.category)
        .concat(['Meals', ...categories]),
    ),
  ]
  return (
    <Form
      initial={initial}
      submit={async (d: Row) => {
        await u.save('expense', d, x.rev)
      }}
      label={(d: Row) => 'Save ₹' + (d.amount || '0')}
    >
      {(d: Row, set: any) => {
        let e: Row | undefined,
          problem = ''
        try {
          e = bill(d, x.cursor ?? s.expenses.length % 3)
        } catch (err: any) {
          problem = err.message
        }
        return (
          <>
            <label className="amount">
              ₹
              <input
                aria-label="Amount"
                required
                autoFocus
                inputMode="decimal"
                placeholder="0.00"
                value={d.amount || ''}
                onChange={(ev) => set('amount', ev.target.value)}
              />
            </label>
            {e && (
              <small className="splitPreview">
                {e.shares.every((v: number) => v === e!.shares[0])
                  ? rs(Math.abs(e.shares[0])) + ' each'
                  : ids.map((j) => s.names[j] + ' ' + rs(Math.abs(e!.shares[j]))).join(' · ')}
              </small>
            )}
            <div className="chips swipeRow categoryChips">
              {recent.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={d.category === c}
                  onClick={() => set('category', c)}
                >
                  <CategoryIcon name={c} />
                  {c}
                </button>
              ))}
            </div>
            <Fields
              {...{ d, set }}
              fields={[
                ['title', 'Title (optional)'],
                [
                  'payer',
                  d.refund ? 'Received by' : 'Paid by',
                  { ...namesOf(s), ...(!d.refund ? { Multiple: 'Multiple' } : {}) },
                  true,
                ],
                ['method', 'Split', ['Equal', 'Exact', 'Weights', 'Percent'], true],
                ['payment', 'Method', payments],
              ]}
            />
            {d.method === 'Equal' && (
              <>
                <b>Who's in for this one?</b>
                <div className="participants">
                  {ids.map((j) => (
                    <button
                      type="button"
                      aria-pressed={d.people.includes(j)}
                      key={j}
                      onClick={() =>
                        set(
                          'people',
                          d.people.includes(j)
                            ? d.people.filter((a: number) => a !== j)
                            : [...d.people, j],
                        )
                      }
                    >
                      <Avatar i={j} />
                      <span>{s.names[j]}</span>
                      {e && d.people.includes(j) && <small>{rs(e.shares[j])}</small>}
                    </button>
                  ))}
                </div>
              </>
            )}
            {(d.method !== 'Equal' || d.payer === 'Multiple') &&
              ids.map((j) => (
                <div key={j} className="row">
                  <Avatar i={j} />
                  <span>{s.names[j]}</span>
                  {['payments', 'weights'].map(
                    (k) =>
                      (k === 'payments' ? d.payer === 'Multiple' : d.method !== 'Equal') && (
                        <input
                          key={k}
                          className="mini"
                          aria-label={s.names[j] + ' ' + k}
                          inputMode="decimal"
                          placeholder={k === 'payments' ? 'Paid' : d.method}
                          value={d[k]?.[j] ?? ''}
                          onChange={(ev) =>
                            set(
                              k,
                              ids.map((a) => (j === a ? ev.target.value : d[k]?.[a] || '')),
                            )
                          }
                        />
                      ),
                  )}
                  {e && <b>{rs(e.shares[j])}</b>}
                </div>
              ))}
            {d.amount && problem && <p className="warn">{problem}</p>}
            {e && e.shares.filter(Boolean).length === 1 && <b>Personal expense</b>}
            {x.id && e && (
              <div className="notice">
                Balance change{' '}
                {ids.map((j) => (
                  <div key={j}>
                    {s.names[j]} {rs(e!.paid[j] - e!.shares[j] - x.paid[j] + x.shares[j])}
                  </div>
                ))}
              </div>
            )}
            <details>
              <summary>Date, booking, notes & receipt</summary>
              <Fields
                {...{ d, set }}
                fields={[
                  ['date', 'Date', 'date', true],
                  ['place', 'Place'],
                  ['booking', 'Booking', opts(s.bookings)],
                  ['stop', 'Itinerary stop', opts(finalPlan(s)?.stops || [])],
                  ['notes', 'Notes', 'area'],
                  ['file', 'Receipt · up to 5 MB', 'file'],
                ]}
              />
            </details>
            {x.id && x.actor !== i && (
              <Fields
                {...{ d, set }}
                fields={[['reason', 'Owner correction reason', 'text', true]]}
              />
            )}
            {!x.id &&
              e &&
              s.expenses.some(
                (v: Row) => !v.void && v.n === e?.n && String(v.paid) === String(e?.paid),
              ) && (
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={!!d.keep}
                    onChange={(ev) => set('keep', ev.target.checked)}
                  />
                  Keep both if similar
                </label>
              )}
            <small>Visible to all three travellers. Receipts require internet.</small>
          </>
        )
      }}
    </Form>
  )
}
export function expense(u: UI, x?: Row, refund?: Row) {
  u.open(
    refund ? 'Record refund' : x ? 'Edit expense' : 'Add expense',
    <ReceiptForm {...{ u, x, refund }} />,
  )
}
export function detail(u: UI, x: Row) {
  const { s, i } = u
  u.open(
    x.title,
    <>
      <h1>{rs(x.n)}</h1>
      <p>
        {day(x.date)} · {x.category} · {x.payment} {x.place}
      </p>
      <p>{x.notes}</p>
      <p>
        {s.bookings.find((b: Row) => b.id === x.booking)?.title}{' '}
        {finalPlan(s)?.stops.find((b: Row) => b.id === x.stop)?.title}
      </p>
      <div className="row">
        <span>Traveller</span>
        <b>Paid</b>
        <b>Share</b>
      </div>
      {ids.map((j) => (
        <div className="row" key={j}>
          <span>{s.names[j]}</span>
          <b>{rs(x.paid[j])}</b>
          <b>{rs(x.shares[j])}</b>
        </div>
      ))}
      <Attachment id={x.file} />
      <details>
        <summary>History · {x.rev}</summary>
        <p>
          Entered by {s.names[x.actor]} · {x.method} · rounding starts with {s.names[x.cursor]}
        </p>
        {x.history.map((h: Row, j: number) => (
          <div key={j}>
            {s.names[h.actor]} · {h.at} · {h.reason}
            {h.before && <pre>{JSON.stringify(h.before, null, 2)}</pre>}
          </div>
        ))}
      </details>
      {x.void ? (
        <p>Voided</p>
      ) : (
        <div className="chips">
          {(x.actor === i || i === 1) && (
            <>
              <button onClick={() => expense(u, x)}>Edit</button>
              <button
                onClick={act(async () => {
                  const reason = prompt('Void this entry? Give a reason.')
                  if (reason) await u.save('void', { id: x.id, reason }, x.rev)
                })}
              >
                <Undo2 />
                Void
              </button>
            </>
          )}
          {!x.refund && <button onClick={() => expense(u, undefined, x)}>Record refund</button>}
        </div>
      )}
    </>,
  )
}
function csv(s: Row) {
  const rows = [
    [
      'Kind',
      'Title',
      'Date',
      'INR',
      'Status',
      'From',
      'To',
      ...s.names.map((n: string) => n + ' paid'),
      ...s.names.map((n: string) => n + ' share'),
      'ID',
      'Refund of',
      'Category',
      'Method',
      'Booking',
    ],
  ]
  for (const e of s.expenses)
    rows.push([
      e.refund ? 'Refund' : 'Expense',
      e.title,
      e.date,
      decimal(e.n),
      e.void ? 'Void' : 'Posted',
      '',
      '',
      ...e.paid.map(decimal),
      ...e.shares.map(decimal),
      e.id,
      e.refund,
      e.category,
      e.payment,
      e.booking,
    ])
  for (const t of s.settlements)
    rows.push([
      'Settlement',
      '',
      t.date,
      decimal(t.n),
      t.status,
      s.names[t.from],
      s.names[t.to],
      '',
      '',
      '',
      '',
      '',
      '',
      t.id,
      '',
      '',
      t.method,
      '',
    ])
  const str = rows
    .map((row) =>
      row
        .map((v) => {
          const t = String(v ?? '')
          return (
            '"' +
            (/^[\s]*[=+@-]/.test(t) && !/^-?\d+\.\d\d$/.test(t) ? "'" : '') +
            t.replaceAll('"', '""') +
            '"'
          )
        })
        .join(','),
    )
    .join('\r\n')
  download(new Blob(['\ufeff' + str], { type: 'text/csv;charset=utf-8' }), 'detour.csv')
}
export function Transfers({ u }: { u: UI }) {
  const { s, i } = u,
    { suggest, net } = totals(s)
  function pay(x: Row) {
    u.open(
      'Record repayment',
      <Form
        initial={{ date: u.today, to: String(x.to), amount: decimal(x.n), method: 'UPI' }}
        fields={[
          ['to', 'Recipient', namesOf(s), true],
          ['amount', 'Amount', 'money', true],
          ['date', 'Date', 'date', true],
          ['method', 'Method', payments, true],
        ]}
        submit={(d: Row) => u.save('pay', d)}
        label="Propose repayment"
      >
        <p>Only record money sent outside Detour. Your recipient must confirm.</p>
      </Form>,
    )
  }
  return (
    <section className="transfers">
      <h2>Settle up</h2>
      <small>Simplified across the group</small>
      {!suggest.length && <p>All square</p>}
      {suggest.map((x) => (
        <div className="row" key={x.from + '-' + x.to}>
          <Avatar i={x.from} />
          <span>
            {s.names[x.from]} → {s.names[x.to]}
          </span>
          <b>{rs(x.n)}</b>
          {i === x.from && (
            <button aria-label="Record repayment" onClick={() => pay(x)}>
              <ArrowUpRight />
            </button>
          )}
        </div>
      ))}
      {s.settlements.map((t: Row) => (
        <div className="notice" key={t.id}>
          {s.names[t.from]} → {s.names[t.to]} · {rs(t.n)} · {t.status}
          <small>
            {day(t.date)} · {t.method}
          </small>
          {t.status === 'Pending' &&
            i === t.to &&
            [true, false].map((accept) => (
              <button
                key={String(accept)}
                onClick={act(() => u.save('answer', { id: t.id, accept }))}
              >
                {accept ? 'Confirm' : 'Reject'}
              </button>
            ))}
        </div>
      ))}
      <details>
        <summary>How was this calculated?</summary>
        <p>Paid − share + confirmed sent − confirmed received. Positive balances collect.</p>
        {ids.map((j) => (
          <p key={j}>
            {s.names[j]} · paid {rs(totals(s).paid[j])} · share {rs(totals(s).shares[j])} · net{' '}
            {rs(net[j])}
          </p>
        ))}
      </details>
    </section>
  )
}
export function Money({ u }: { u: UI }) {
  const { s, i } = u,
    { spent, shares, paid, net, due } = totals(s),
    [filter, setFilter] = useState<Row>({}),
    [page, setPage] = useState('Ledger')
  const budget = s.budget ? parse(s.budget) : 0
  const rows = s.expenses
    .filter(
      (e: Row) =>
        (!filter.date || e.date === filter.date) &&
        (!filter.payer || e.paid[filter.payer]) &&
        (!filter.person || e.shares[filter.person] || e.paid[filter.person]) &&
        (!filter.category || e.category === filter.category) &&
        (!filter.booking || e.booking === filter.booking) &&
        (!filter.open || (!e.void && ids.some((j) => net[j] && e.paid[j] !== e.shares[j]))),
    )
    .reverse()
  return (
    <div className="moneyPage">
      <section className="dark">
        <div className="bar">
          <small>GROUP SPEND</small>
          <button className="orange" onClick={() => expense(u)}>
            <Plus />
            Add expense
          </button>
        </div>
        <h1>{rs(spent)}</h1>
        {!!budget && (
          <button className="budgetMeter" onClick={() => setPage('Budget')}>
            <span>
              <span
                style={{ width: Math.min(100, Math.max(0, (spent * 100) / (3 * budget))) + '%' }}
              />
            </span>
            {Math.round((spent * 100) / (3 * budget))}% of budget
          </button>
        )}
        <div className="metrics">
          {['My share', 'I paid', 'My balance'].map((label, j) => (
            <span key={label}>
              <small>{label}</small>
              <b>{rs([shares[i], paid[i], net[i]][j])}</b>
            </span>
          ))}
        </div>
      </section>
      <div className="tabs">
        {['Ledger', 'Settle up', 'Budget'].map((a) => (
          <button key={a} aria-pressed={a === page} onClick={() => setPage(a)}>
            {a}
          </button>
        ))}
      </div>
      {page === 'Ledger' && (
        <section className="ledger">
          <div className="bar">
            <h2>Expenses</h2>
            <button
              onClick={() =>
                u.open(
                  'Filter ledger',
                  <Form
                    initial={filter}
                    fields={[
                      ['date', 'Day', 'date'],
                      ['payer', 'Paid by', namesOf(s)],
                      ['category', 'Category', categories],
                      ['person', 'Involved', namesOf(s)],
                      ['booking', 'Booking', opts(s.bookings)],
                      ['open', 'Unsettled participants', 'check'],
                    ]}
                    submit={(d: Row) => {
                      setFilter(d)
                      u.close()
                    }}
                    label="Apply"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setFilter({})
                        u.close()
                      }}
                    >
                      Reset filters
                    </button>
                  </Form>,
                )
              }
            >
              <SlidersHorizontal />
              Filters
            </button>
          </div>
          {rows.map((x: Row) => (
            <button className="line" key={x.id} onClick={() => detail(u, x)}>
              <i className={'categoryIcon q' + categories.indexOf(x.category)}>
                <CategoryIcon
                  train={s.bookings.slice(0, 2).some((a: Row) => a.id === x.booking)}
                  name={x.category}
                />
              </i>
              <span className={x.void ? 'done' : ''}>
                {x.title}
                <small>
                  {x.void
                    ? 'Void'
                    : x.shares.filter(Boolean).length === 1
                      ? 'Personal'
                      : x.category}{' '}
                  · {x.date < s.bookings[0].date ? 'Pre-trip' : day(x.date)} ·{' '}
                  {ids
                    .filter((j) => x.paid[j])
                    .map((j) => s.names[j])
                    .join(', ')}
                </small>
              </span>
              <b>{rs(x.n)}</b>
            </button>
          ))}
          {!rows.length && <p>No matching expenses</p>}
        </section>
      )}
      {page === 'Settle up' && <Transfers u={u} />}
      {page === 'Budget' && (
        <section>
          <div className="bar">
            <h2>Budget</h2>
            <button onClick={() => u.add('Settings')}>
              Edit
              <ArrowRight />
            </button>
          </div>
          {budget > 0 ? (
            <>
              <h3>{rs(budget * 3 - spent)} left</h3>
              <small>
                of {rs(budget * 3)} · {rs(budget)} each
              </small>
              {ids.map((j) => (
                <div className="row" key={j}>
                  <Avatar i={j} />
                  <span>
                    {s.names[j]}
                    <progress value={Math.max(0, shares[j])} max={budget} />
                  </span>
                  {rs(shares[j])}
                </div>
              ))}
            </>
          ) : (
            <p>Budget off</p>
          )}
          <p>Planned balance {rs(due)}</p>
          <b>Forecast {rs(due + spent)}</b>
          <details open>
            <summary>By category</summary>
            {categories.map((c) => (
              <div className="row" key={c}>
                <span>{c}</span>
                {rs(
                  sum(
                    s.expenses.filter((e: Row) => !e.void && e.category === c).map((e: Row) => e.n),
                  ),
                )}
              </div>
            ))}
          </details>
          <div className="chips">
            <button onClick={() => csv(s)}>
              <Download />
              CSV
            </button>
            <button onClick={() => printPage()}>
              <Printer />
              Print summary
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
