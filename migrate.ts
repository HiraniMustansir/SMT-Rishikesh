import 'dotenv/config'
import postgres from 'postgres'
import { readFileSync } from 'node:fs'
if (!process.env.DATABASE_URL) throw Error('DATABASE_URL missing')
const db = postgres(process.env.DATABASE_URL, { ssl: 'verify-full', prepare: false })
await db.begin(async (q) => {
  for (const f of ['migration.sql', 'supabase.sql']) await q.unsafe(readFileSync(f, 'utf8'))
})
await db.end()
