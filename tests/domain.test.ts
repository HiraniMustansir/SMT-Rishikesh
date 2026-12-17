import { describe, it, expect } from 'vitest'
import {
  apply,
  bill,
  calendar,
  cutoff,
  day,
  decimal,
  ids,
  latest,
  parse,
  personal,
  rs,
  seed,
  split,
  stamp,
  sum,
  timing,
  totals,
  type Row,
} from '../src/domain'
const initial = () =>
  seed({
    names: ['A', 'B', 'C'],
    dates: ['2027-01-28', '2027-02-04'],
    trains: ['Outbound', 'Return'],
    fares: [780860, 528860],
  })
const date = '2027-01-30'
const cost = { amount: '900', payer: '2', category: 'Meals', date, method: 'Equal', people: ids }
function trip() {
  const s = initial(),
    p = personal()
  function run(i: number, k: string, d: Row, base?: number) {
    const id = crypto.randomUUID()
    apply(s, p, i, { id, k, d, base })
    return id
  }
  return { s, p, run }
}
describe('money', () => {
  it('imports both fares exactly once per new trip', () => {
    const s = initial()
    expect(s.expenses.map((e: Row) => e.shares)).toEqual([
      [260287, 260287, 260286],
      [176287, 176286, 176287],
    ])
    expect(totals(s)).toMatchObject({ net: [873146, -436573, -436573], spent: 1309720 })
    expect(rs(6000000 - totals(s).spent)).toBe('₹46,902.80')
    expect(day(s.bookings[0].date)).toBe('Thu 28 Jan 2027')
  })
  it('conserves paise across 12000 randomized equal and weighted splits', () => {
    for (let j = 1; j <= 12000; j++) {
      const n = Math.floor(Math.random() * 99999999999) + 1,
        w = ids.map((i) =>
          i === 1 || Math.random() > 0.3 ? Math.floor(Math.random() * 100000) + 1 : 0,
        )
      const parts = split(n, w, j % 3)
      expect(sum(parts)).toEqual(n)
      ids.forEach((i) => {
        if (!w[i]) expect(parts[i]).toBe(0)
      })
      expect(parse(decimal(n))).toBe(n)
      expect(sum(split(j, [1, 1, 1], j % 3))).toBe(j)
    }
    expect(split(1, [1, 1, 1], 2)).toEqual([0, 0, 1])
    expect(split(7, [0, 1, 1], 2)).toEqual([0, 3, 4])
  })
  it('rejects inexact money', () => {
    for (const bad of ['1.001', '0.000', '-12', '1e1', '0.', 'Infinity', '₹3'])
      expect(() => parse(bad)).toThrow()
    for (const method of ['Exact', 'Percent'])
      expect(() => bill({ ...cost, method, weights: ['1', '2', '3'] }, 0)).toThrow()
    expect(() => bill({ ...cost, payer: 'Multiple', payments: ['100', '', ''] }, 0)).toThrow()
    expect(bill({ ...cost, method: 'Percent', weights: ['50', '25', '25'] }, 0).shares).toEqual([
      45000, 22500, 22500,
    ])
  })
  it('two travellers and two contributors', () => {
    const s = initial()
    s.expenses = [bill({ ...cost, people: [1, 2] }, 0)]
    expect(totals(s).net).toEqual([0, -45000, 45000])
    s.expenses = [bill({ ...cost, payer: 'Multiple', payments: ['700', '200', '0'] }, 0)]
    expect(totals(s).net).toEqual([40000, -10000, -30000])
  })
  it('requires recipient and handles partial and full settlement', () => {
    const { s, run } = trip()
    for (const [i, amount] of [
      [1, '1000'],
      [1, '3365.73'],
      [2, '4365.73'],
    ] as const) {
      const before = totals(s)
      const id = run(i, 'pay', { to: 0, amount, date })
      expect(totals(s)).toEqual(before)
      expect(() => run(i, 'answer', { id, accept: true })).toThrow()
      run(0, 'answer', { id, accept: true })
      expect(() => run(0, 'answer', { id, accept: true })).toThrow()
      if (amount === '1000') expect(totals(s).net[1]).toBe(-336573)
    }
    expect(totals(s)).toMatchObject({ net: [0, 0, 0], spent: 1309720 })
  })
  it('keeps deposits and refunds separate from unpaid balances', () => {
    const { s, run } = trip()
    const booking = run(0, 'bookings', { title: 'Stay', estimate: '2000', date })
    const refund = run(0, 'expense', { ...cost, booking, amount: '500' })
    expect(totals(s).due).toBe(150000)
    run(0, 'expense', { ...cost, booking, amount: '1500' })
    run(0, 'bookings', { ...s.bookings[2], closed: true }, 1)
    run(0, 'expense', { ...cost, refund, amount: '300' })
    expect(totals(s)).toMatchObject({ spent: 1309720 + 170000, due: 0 })
    expect(() => run(0, 'expense', { ...cost, refund, amount: '201' })).toThrow()
    expect(() => run(0, 'void', { id: refund }, 1)).toThrow()
  })
  it('requires reasons, immutable rounding, checks duplicate and stale edits', () => {
    const { s, run } = trip(),
      id = run(0, 'expense', cost)
    expect(() => run(0, 'expense', cost)).toThrow(/duplicate/)
    run(0, 'expense', { ...cost, keep: true })
    expect(() => run(1, 'void', { id }, 1)).toThrow()
    run(1, 'expense', { ...cost, id, amount: '909.01', reason: 'Correction', cursor: 0 }, 1)
    expect(s.expenses[2].cursor).toBe(2)
    expect(() => run(0, 'void', { id }, 1)).toThrow(/Conflict/)
  })
})
describe('plans', () => {
  it('preserves previous final and refuses stale approvals', () => {
    const { s, run } = trip()
    const start = (previous = '') => run(0, 'candidate', { stops: [], previous })
    const id = start()
    for (const j of [0, 1]) run(j, 'approve', { id })
    const next = start(id)
    expect(() => run(2, 'approve', { id })).toThrow()
    ids.forEach((i) => run(i, 'approve', { id: next }))
    expect(s.finals).toEqual([next])
    start(next)
    expect(s.finals).toEqual([next])
    expect(latest(s).approvals).toEqual({})
  })
  it('intersects, merges overlaps, sums untimed once and splits at midnight', () => {
    const s = initial()
    expect(cutoff(s)).toBeNull()
    expect(timing(s, [], date).flex).toBeNull()
    s.bookings[0].arrival = '2027-01-29T18:00'
    s.bookings[1].departure = '2027-02-04T16:00'
    s.drive = '120'
    expect(stamp(cutoff(s)!)).toBe('2027-02-04T11:30')
    expect(timing(s, [{ date: '2027-02-04', time: '12:00' }], '2027-02-04').blocked).toBe(true)
    const stops = [
      { date, time: '09:00', duration: 90, fixed: true },
      { date, time: '10:00', duration: 60, fixed: true },
      { date, duration: 30 },
    ]
    expect(timing(s, stops, date)).toMatchObject({ overlap: true, blocked: true, flex: 570 })
    expect(timing(s, [{ date: '2027-01-29', time: '23:00', duration: 600 }], date).flex).toBe(660)
    s.bookings[1].departure = '2027-02-04T01:00'
    expect(stamp(cutoff(s)!)).toBe('2027-02-03T20:30')
    s.bookings[1].arrival = '2027-02-06T02:00'
    expect(calendar(s)).toHaveLength(10)
  })
  it('keeps intended travel separate from booked boarding', () => {
    const { s, run } = trip()
    run(2, 'board', { person: '0', exit: 'BRC' }, 0)
    expect(s.bookings[0].boarding).toContain('Vasai')
    expect(s.board.resolved).toBeFalsy()
    expect(() => run(2, 'board', { person: '0', resolved: true }, 1)).toThrow()
  })
})
