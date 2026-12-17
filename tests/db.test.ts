import { test, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { seed, personal, ids } from '../src/domain'
test('fresh database, repeated schema, RLS isolation, balanced postings and signal', async () => {
  const db = new PGlite()
  await db.exec(`create role anon;create role authenticated;create schema auth; create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.uid',true),'')::uuid$$;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create publication supabase_realtime;`)
  for (let j = 0; j < 2; j++)
    for (const file of ['migration.sql', 'supabase.sql']) await db.exec(readFileSync(file, 'utf8'))
  const t = crypto.randomUUID(),
    s = seed({
      names: ['A', 'B', 'C'],
      dates: ['2027-01-28', '2027-02-04'],
      trains: ['Out', 'Back'],
      fares: [780860, 528860],
    })
  const users = ids.map(() => crypto.randomUUID())
  for (let k = 0; k < 2; k++)
    await db.query('insert into detour.trips(id,state) values($1,$2) on conflict do nothing', [
      t,
      JSON.stringify(s),
    ])
  for (const j of ids)
    await db.query('insert into detour.members(trip,slot,personal,account) values($1,$2,$3,$4)', [
      t,
      j,
      JSON.stringify(personal()),
      users[j],
    ])
  await db.exec('update detour.trips set rev=1')
  expect((await db.query('select * from detour.ledger')).rows).toHaveLength(2)
  s.expenses[0].paid[0]++
  await expect(
    db.query('update detour.trips set state=$1,rev=2', [JSON.stringify(s)]),
  ).rejects.toThrow()
  await db.exec('set role authenticated;')
  await expect(db.query('select * from detour.members')).rejects.toThrow()
  expect((await db.query('select * from public.detour_changes')).rows).toHaveLength(0)
  await db.exec("set request.uid='" + users[1] + "'")
  expect((await db.query('select * from public.detour_changes')).rows).toHaveLength(1)
  await db.close()
}, 20000)
