import { calendar, finalPlan, type Row } from './domain.ts'
// Return a separate allowlist for the viewer API. Keep unstructured crew notes,
// file IDs, money and unauthorised versions out of every viewer response.
export function viewerSnapshot(s: Row, trip: string) {
  const plan = finalPlan(s)
  const stops: Row[] =
    plan?.stops.map((x: Row) => ({
      id: x.id,
      title: x.title,
      date: x.date,
      time: x.time,
      slot: x.slot,
      duration: x.duration,
      location: x.location,
      type: x.type,
    })) || []
  const changes = s.updates
    .filter((x: Row) => s.finals.includes(x.version))
    .map((x: Row) => {
      const stop = s.candidates
        .find((v: Row) => v.id === x.version)
        ?.stops.find((v: Row) => v.id === x.stop)
      return {
        id: x.id,
        at: x.at,
        stop: x.stop,
        title: stop?.title,
        status: x.status,
        date: x.date,
        time: x.time,
        backup: x.backup ? stop?.backup : undefined,
        current: x.version === plan?.id,
      }
    })
  const approvals = s.feed
    .filter((x: Row) => x.k === 'approve' && s.finals.includes(x.target))
    .filter((x: Row, j: number, all: Row[]) => all.findIndex((y) => y.target === x.target) === j)
    .map((x: Row) => ({
      id: x.id,
      at: x.at,
      title: 'Itinerary approved',
      status: 'Version ' + s.candidates.find((v: Row) => v.id === x.target).num,
    }))
  return {
    viewer: true,
    trip,
    title: s.title,
    dates: calendar(s),
    version: plan?.num,
    stops,
    changes: [...changes, ...approvals].sort((a, b) => b.at.localeCompare(a.at)),
  }
}
