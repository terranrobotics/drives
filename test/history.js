const { spawn } = require('child_process')
const crypto = require('crypto')
const fs = require('fs/promises')
const path = require('path')
const { once } = require('events')
const Corestore = require('corestore')
const Hyperdrive = require('hyperdrive')
const HypercoreId = require('hypercore-id-encoding')
const test = require('brittle')
const tmpDir = require('test-tmp')

const executable = path.join(__dirname, '..', 'bin.js')

test('history, diff, and extract', async t => {
  const dir = await tmpDir(t)
  const storage = path.join(dir, 'storage')
  const key = await makeHistoryFixture(path.join(storage, 'corestore'))

  const history = await run([
    'history',
    key,
    '/robot.py',
    '--storage',
    storage,
    '--json',
    '--hash'
  ])
  t.is(history.code, 0, 'history exits successfully')
  t.is(history.stderr.toString(), '', 'history has no stderr')

  const records = parseJsonLines(history.stdout)
  t.alike(records.map(record => record.version), [2, 4, 5, 6], 'reports versions containing each operation')
  t.alike(records.map(record => record.type), ['put', 'put', 'del', 'put'], 'reports puts and deletes')
  t.is(
    records[0].sha256,
    crypto.createHash('sha256').update('v1\n').digest('hex'),
    'hashes the historical blob'
  )

  const diff = await run([
    'diff',
    key,
    '2',
    '6',
    '--storage',
    storage,
    '--json'
  ])
  t.is(diff.code, 0, 'diff exits successfully')
  t.is(diff.stderr.toString(), '', 'diff has no stderr')

  const changes = parseJsonLines(diff.stdout)
  t.alike(
    changes.map(change => [change.type, change.path]),
    [['add', '/other.txt'], ['change', '/robot.py']],
    'diff reports the shallow changes between snapshots'
  )

  const extract = await run([
    'extract',
    key,
    '/robot.py',
    '--version',
    '2',
    '--storage',
    storage
  ])
  t.is(extract.code, 0, 'extract exits successfully')
  t.is(extract.stderr.toString(), '', 'extract has no stderr')
  t.alike(extract.stdout, Buffer.from('v1\n'), 'extract writes only the historical file bytes')
})

test('mirror journal records wall-clock version ranges', async t => {
  const dir = await tmpDir(t)
  const source = path.join(dir, 'source')
  const storage = path.join(dir, 'storage')
  const journal = path.join(dir, 'journal', 'sync.jsonl')
  await fs.mkdir(source)
  await fs.writeFile(path.join(source, 'one.txt'), 'one\n')
  await fs.writeFile(path.join(source, 'two.txt'), 'two\n')

  const key = await makeDrive(path.join(storage, 'corestore'))
  const mirror = await run([
    'mirror',
    source,
    key,
    '--storage',
    storage,
    '--journal',
    journal,
    '--batch',
    '--silent'
  ])
  t.is(mirror.code, 0, 'mirror exits successfully')
  t.is(mirror.stderr.toString(), '', 'mirror has no stderr')

  const records = parseJsonLines(await fs.readFile(journal))
  t.is(records.length, 1, 'writes one journal record per mirror pass')
  t.is(records[0].destination.versionBefore, 1, 'records the version before the sync')
  t.is(records[0].destination.versionAfter, 3, 'records the version after the sync')
  t.alike(
    records[0].changes.map(change => change.path).sort(),
    ['/one.txt', '/two.txt'],
    'records changed paths'
  )
  t.ok(Date.parse(records[0].startedAt), 'records a start time')
  t.ok(Date.parse(records[0].completedAt), 'records a completion time')
})

async function makeHistoryFixture (corestorePath) {
  return makeDrive(corestorePath, async drive => {
    await drive.put('/robot.py', Buffer.from('v1\n'))
    await drive.put('/other.txt', Buffer.from('other\n'))
    await drive.put('/robot.py', Buffer.from('v2\n'))
    await drive.del('/robot.py')
    await drive.put('/robot.py', Buffer.from('v3\n'))
  })
}

async function makeDrive (corestorePath, populate) {
  const store = new Corestore(corestorePath)
  const drive = new Hyperdrive(store)
  await drive.ready()
  if (populate) await populate(drive)
  const key = HypercoreId.encode(drive.key)
  await drive.close()
  return key
}

async function run (args) {
  const child = spawn(process.execPath, [executable, ...args])
  const stdout = []
  const stderr = []
  child.stdout.on('data', data => stdout.push(data))
  child.stderr.on('data', data => stderr.push(data))
  const [code] = await once(child, 'exit')
  return {
    code,
    stdout: Buffer.concat(stdout),
    stderr: Buffer.concat(stderr)
  }
}

function parseJsonLines (contents) {
  return contents.toString().trim().split('\n').filter(Boolean).map(JSON.parse)
}
