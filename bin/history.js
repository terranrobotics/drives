const Hyperdrive = require('hyperdrive')
const Hyperswarm = require('hyperswarm')
const byteSize = require('tiny-byte-size')
const goodbye = require('graceful-goodbye')
const errorAndExit = require('../lib/exit.js')
const getDrive = require('../lib/get-drive.js')
const swarming = require('../lib/swarming.js')
const { findCorestore, noticeStorage } = require('../lib/find-corestore.js')
const {
  entryRecord,
  fileKeyEncoding,
  matchesPath,
  normalizePath,
  readBlobHash
} = require('../lib/history.js')

module.exports = async function cmd (src, filename, options = {}) {
  if (options.storage && typeof options.storage !== 'string') errorAndExit('--storage <path> must be a string')
  if (options.prefix && typeof options.prefix !== 'string') errorAndExit('--prefix <path> must be a string')
  if (filename && options.prefix) errorAndExit('Use either [path] or --prefix, not both')
  if (options.limit !== undefined && (!Number.isSafeInteger(options.limit) || options.limit < 1)) {
    errorAndExit('--limit must be a positive integer')
  }

  const storage = await findCorestore(options)
  if (!options.json) await noticeStorage(storage, [src])

  const drive = getDrive(src, storage)
  if (!(drive instanceof Hyperdrive)) errorAndExit('history requires a Hyperdrive key')

  goodbye(() => drive.close())
  await drive.ready()

  const swarm = new Hyperswarm()
  goodbye(() => swarm.destroy(), 1)
  swarming(swarm, drive, options)
  await drive.update()

  const exact = filename ? normalizePath(filename) : null
  const prefix = options.prefix ? normalizePath(options.prefix) : null
  let matched = 0

  try {
    const stream = drive.db.createHistoryStream({
      keyEncoding: fileKeyEncoding,
      reverse: !!options.reverse
    })

    if (!options.json) {
      console.log(['VERSION', 'OP', 'PATH', 'BYTES', options.hash ? 'SHA256' : null].filter(Boolean).join('\t'))
    }

    for await (const entry of stream) {
      if (!matchesPath(entry.key, exact, prefix)) continue

      const record = {
        version: entry.seq + 1,
        type: entry.type,
        path: entry.key,
        ...entryRecord(entry)
      }
      if (options.hash) record.sha256 = await readBlobHash(drive, entry.value)

      if (options.json) {
        console.log(JSON.stringify(record))
      } else {
        const bytes = record.bytes === null ? '-' : byteSize(record.bytes)
        console.log([
          record.version,
          record.type,
          record.path,
          bytes,
          options.hash ? (record.sha256 || '-') : null
        ].filter(value => value !== null).join('\t'))
      }

      matched++
      if (options.limit && matched >= options.limit) break
    }
  } catch (err) {
    errorAndExit(err.message)
  } finally {
    goodbye.exit()
  }
}
