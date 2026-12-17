import fs from 'node:fs'
fs.mkdirSync('supabase/functions/_shared', { recursive: true })
for (const name of ['view', 'domain', 'backend'])
  fs.copyFileSync('src/' + name + '.ts', 'supabase/functions/_shared/' + name + '.ts')
