const fs = require('fs')
const path = require('path')
const { pipeline } = require('stream/promises')
const Hyperdrive = require('hyperdrive')
const Hyperswarm = require('hyperswarm')
const goodbye = require('graceful-goodbye')
const errorAndExit = require('../lib/exit.js')
const getDrive = require('../lib/get-drive.js')
const swarming = require('../lib/swarming.js')
const { findCorestore, noticeStorage } = require('../lib/find-corestore.js')
const { normalizePath, validateVersion } = require('../lib/history.js')

module.exports = async function cmd (src, filename, options = {}) {
  if (options.storage && typeof options.storage !== 'string') errorAndExit('--storage <path> must be a string')
  if (options.output && typeof options.output !== 'string') errorAndExit('--output <path> must be a string')

  const storage = await findCorestore(options)
  if (options.output) await noticeStorage(storage, [src])

  const drive = getDrive(src, storage)
  if (!(drive instanceof Hyperdrive)) errorAndExit('extract requires a Hyperdrive key')

  goodbye(() => drive.close())
  await drive.ready()

  const swarm = new Hyperswarm()
  goodbye(() => swarm.destroy(), 1)
  swarming(swarm, drive, options)
  await drive.update()

  let selected = drive
  try {
    if (options.version !== undefined) {
      validateVersion(options.version, 'version', drive.version)
      selected = drive.checkout(options.version)
      goodbye(() => selected.close())
      await selected.ready()
    }

    filename = normalizePath(filename)
    const entry = await selected.entry(filename)
    if (!entry) throw new Error(`Entry not found at version ${selected.version}: ${filename}`)
    if (!entry.value.blob) throw new Error(`Entry is not a regular file: ${filename}`)

    const output = options.output
      ? fs.createWriteStream(path.resolve(options.output))
      : process.stdout
    await pipeline(selected.createReadStream(entry), output)
  } catch (err) {
    errorAndExit(err.message)
  } finally {
    goodbye.exit()
  }
}
