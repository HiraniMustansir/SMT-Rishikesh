import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
const directory = join(homedir(), '.config', 'detour')
const owner = process.env.DETOUR_OWNER?.toLowerCase()
if (!owner || !/^[-a-z0-9._+]+@[-a-z0-9.]+$/.test(owner)) throw Error('Set DETOUR_OWNER first')
mkdirSync(directory, { recursive: true, mode: 0o700 })
const file = join(directory, 'owner-code.txt'),
  config = join(directory, 'edge.private.env')
const trip = readFileSync(join(directory, 'trip.private.json'))
const { names, fares, dates, trains } = JSON.parse(trip)
if (
  names?.length !== 3 ||
  trains?.length !== 2 ||
  String(fares) !== '780860,528860' ||
  String(dates) !== '2027-01-28,2027-02-04'
)
  throw Error('Check private trip configuration')
if (!existsSync(file))
  writeFileSync(file, randomBytes(15).toString('base64url') + '\n', { mode: 0o600, flag: 'wx' })
const code = readFileSync(file, 'utf8').trim()
if (code.length < 16) throw Error('Invalid bootstrap code')
const digest = createHash('sha256').update(code).digest('hex')
writeFileSync(
  config,
  'DETOUR_OWNER=' +
    owner +
    '\nDETOUR_TRIP=' +
    trip.toString('base64') +
    '\nDETOUR_BOOTSTRAP_HASH=' +
    digest +
    '\n',
  { mode: 0o600 },
)
chmodSync(file, 0o600)
chmodSync(config, 0o600)
