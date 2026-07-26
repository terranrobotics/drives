const crypto = require('crypto')
const SubEncoder = require('sub-encoder')
const unixResolve = require('unix-path-resolve')

const keyEncoding = new SubEncoder('files', 'utf-8')

module.exports = {
  entryRecord,
  fileKeyEncoding: keyEncoding,
  matchesPath,
  normalizePath,
  readBlobHash,
  validateVersion
}

function normalizePath (filename) {
  return unixResolve('/', filename || '/')
}

function matchesPath (key, exact, prefix) {
  if (exact) return key === exact
  if (!prefix || prefix === '/') return true
  return key === prefix || key.startsWith(prefix + '/')
}

function validateVersion (version, label, current) {
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new Error(`${label} must be an integer greater than or equal to 1`)
  }
  if (current !== undefined && version > current) {
    throw new Error(`${label} (${version}) is greater than the current drive version (${current})`)
  }
  return version
}

function entryRecord (entry) {
  if (!entry) return null

  const value = entry.value || null
  const blob = value && value.blob

  return {
    seq: entry.seq,
    bytes: blob ? blob.byteLength : null,
    executable: value ? value.executable : null,
    linkname: value ? value.linkname : null,
    blob: blob || null,
    metadata: value ? value.metadata : null
  }
}

async function readBlobHash (drive, value) {
  if (!value || !value.blob) return null

  const blobs = await drive.getBlobs()
  const contents = await blobs.get(value.blob)
  return crypto.createHash('sha256').update(contents).digest('hex')
}
