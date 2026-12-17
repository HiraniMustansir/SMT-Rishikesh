import { viewerSnapshot } from './view'
import { apply, ids, personal, seed, type Row } from './domain'
import Dexie from 'dexie'
export const embedded = location.hostname === 'appassets.androidplatform.net'
export const android = navigator.userAgent.includes('DetourAndroid/')
export const endpoint = android && !embedded ? decodeURIComponent(location.hash.slice(1)) : ''
export function download(blob: Blob, name: string) {
  if (android) {
    const reader = new FileReader()
    reader.onload = () => {
      ;(window as any).AndroidExport.save(
        String(reader.result).split(',')[1],
        blob.type.split(';')[0],
      )
    }
    reader.readAsDataURL(blob)
  } else {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 500)
  }
}
export function printPage() {
  if (android) location.href = 'detour://print'
  else window.print()
}
const db = new Dexie('detour-embedded')
db.version(1).stores({ demo: 'key' })
const table = db.table('demo')
export async function localApi(action: string, d: Row, i: number) {
  return db.transaction('rw', table, async () => {
    let row = await table.get('state')
    if (!row || action === 'reset') {
      row = {
        key: 'state',
        trip: crypto.randomUUID(),
        s: seed({
          names: ['Arjun', 'Kabir', 'Rohan'],
          dates: ['2027-01-28', '2027-02-04'],
          trains: ['19019 · BDTS HW EXP', '22918 · HW BDTS SF EXP'],
          fares: [780860, 528860],
        }),
        members: ids.map(() => personal()),
        receipts: [],
      }
      await table.put(row)
    }
    if (Number.isNaN(i)) return viewerSnapshot(row.s, row.trip)
    if (action === 'op' && !row.receipts.includes(d.id)) {
      if (row.trip !== d.trip) throw Error('Demo changed')
      apply(row.s, row.members[i], i, d as any)
      row.receipts.push(d.id)
      await table.put(row)
    }
    if (action === 'upload') {
      if (d.size > 5242880) throw Error('Maximum 5 MB')
      const id = crypto.randomUUID()
      await table.put({ key: id, file: d })
      return { id }
    }
    if (action === 'file') return { url: URL.createObjectURL((await table.get(d.id)).file) }
    return { s: row.s, p: row.members[i], trip: row.trip, i, joined: ids }
  })
}
