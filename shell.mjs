import fs from 'node:fs'
const paths = fs
  .readdirSync('dist', { recursive: true })
  .filter((f) => fs.statSync('dist/' + f).isFile() && f !== 'sw.js')
  .map((f) => '/' + f)
fs.writeFileSync(
  'dist/sw.js',
  fs
    .readFileSync('public/sw.js', 'utf8')
    .replace('BUILD', Date.now())
    .replaceAll('ASSETS', JSON.stringify(['/', ...paths])),
)
