const Hyperdrive = require('hyperdrive')
const Hyperswarm = require('hyperswarm')
const byteSize = require('tiny-byte-size')
const goodbye = require('graceful-goodbye')
const errorAndExit = require('../lib/exit.js')
const getDrive = require('../lib/get-drive.js')
const swarming = require('../lib/swarming.js')
const { findCorestore, noticeStorage } = require('../lib/find-corestore.js')
const { entryRecord, normalizePath, validateVersion } = require('../lib/history.js')

module.exports = async function cmd (src, from, to, options = {}) {
  if (options.storage && typeof options.storage !== 'string') errorAndExit('--storage <path> must be a string')
  if (options.prefix && typeof options.prefix !== 'string') errorAndExit('--prefix <path> must be a string')

  const storage = await findCorestore(options)
  if (!options.json) await noticeStorage(storage, [src])

  const drive = getDrive(src, storage)
  if (!(drive instanceof Hyperdrive)) errorAndExit('diff requires a Hyperdrive key')

  goodbye(() => drive.close())
  await drive.ready()

  const swarm = new Hyperswarm()
  goodbye(() => swarm.destroy(), 1)
  swarming(swarm, drive, options)
  await drive.update()

  let target = null
  try {
    validateVersion(from, 'from', drive.version)
    if (to === undefined) to = drive.version
    validateVersion(to, 'to', drive.version)
    if (from > to) throw new Error(`from (${from}) must not be greater than to (${to})`)

    target = drive.checkout(to)
    goodbye(() => target.close())
    await target.ready()

    if (!options.json) console.log('OP\tPATH\tFROM_BYTES\tTO_BYTES')

    for await (const change of target.diff(from, normalizePath(options.prefix))) {
      const previous = entryRecord(change.right)
      const next = entryRecord(change.left)
      const operation = previous === null ? 'add' : next === null ? 'del' : 'change'
      const record = {
        from,
        to,
        type: operation,
        path: (change.left || change.right).key,
        previous,
        next
      }

      if (options.json) {
        console.log(JSON.stringify(record))
      } else {
        console.log([
          operation,
          record.path,
          previous && previous.bytes !== null ? byteSize(previous.bytes) : '-',
          next && next.bytes !== null ? byteSize(next.bytes) : '-'
        ].join('\t'))
      }
    }
  } catch (err) {
    errorAndExit(err.message)
  } finally {
    goodbye.exit()
  }
}
