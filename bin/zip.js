/* eslint-disable @typescript-eslint/no-require-imports */

// A zip writer and reader on Node built-ins, for session bundles: the published
// package has no runtime dependency, and bin/ cannot have one. The reader takes
// archives made by somebody else, so it trusts the central directory only,
// checks every offset and CRC, and never inflates past the size it is given.
// Format: https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT

const zlib = require('zlib')

const LOCAL_HEADER = 0x04034b50
const CENTRAL_HEADER = 0x02014b50
const END_OF_DIRECTORY = 0x06054b50
const LOCAL_HEADER_BYTES = 30
const CENTRAL_HEADER_BYTES = 46
const END_OF_DIRECTORY_BYTES = 22
const MAX_COMMENT_BYTES = 0xffff

const STORED = 0
const DEFLATED = 8
const ENCRYPTED = 0x0001
const UTF8_NAMES = 0x0800
const ZIP_VERSION = 20
const MADE_ON_UNIX = 3 << 8
const REGULAR_FILE_0644 = (0o100644 << 16) >>> 0
// A field at its maximum means "see the zip64 record", which is not read here
const UINT16_MAX = 0xffff
const UINT32_MAX = 0xffffffff

const damaged = () => new Error('the zip is damaged')
const tooLarge = () => new Error('the bundle is too large to open')
const zip64 = () => new Error('the zip is in the zip64 format, which cc-tap does not read')

function dosDateTime(date) {
  const year = Math.max(date.getUTCFullYear(), 1980)
  return {
    time: (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(),
  }
}

/**
 * The bytes of a zip holding `files` ({ name, data }), names `/`-separated.
 * `data` is a Buffer or a string, written as UTF-8.
 */
function zipSync(files, modified = new Date()) {
  if (files.length >= UINT16_MAX) throw new Error('too many files for a zip')
  const { time, date } = dosDateTime(modified)
  const bodies = []
  const directory = []
  let offset = 0

  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8')
    const raw = Buffer.isBuffer(file.data) ? file.data : Buffer.from(file.data, 'utf8')
    const deflated = zlib.deflateRawSync(raw, { level: 6 })
    const [method, body] = deflated.length < raw.length ? [DEFLATED, deflated] : [STORED, raw]
    if (raw.length >= UINT32_MAX || offset >= UINT32_MAX) throw new Error('too large for a zip')

    // From "version needed" to "extra length": the same 26 bytes in both headers
    const fields = Buffer.alloc(26)
    fields.writeUInt16LE(ZIP_VERSION, 0)
    fields.writeUInt16LE(UTF8_NAMES, 2)
    fields.writeUInt16LE(method, 4)
    fields.writeUInt16LE(time, 6)
    fields.writeUInt16LE(date, 8)
    fields.writeUInt32LE(zlib.crc32(raw), 10)
    fields.writeUInt32LE(body.length, 14)
    fields.writeUInt32LE(raw.length, 18)
    fields.writeUInt16LE(name.length, 22)

    const local = Buffer.alloc(4)
    local.writeUInt32LE(LOCAL_HEADER, 0)
    bodies.push(local, fields, name, body)

    const central = Buffer.alloc(6)
    central.writeUInt32LE(CENTRAL_HEADER, 0)
    central.writeUInt16LE(MADE_ON_UNIX | ZIP_VERSION, 4)
    const placement = Buffer.alloc(14)
    placement.writeUInt32LE(REGULAR_FILE_0644, 6)
    placement.writeUInt32LE(offset, 10)
    directory.push(central, fields, placement, name)

    offset += LOCAL_HEADER_BYTES + name.length + body.length
  }

  const directoryBytes = Buffer.concat(directory)
  if (offset >= UINT32_MAX) throw new Error('too large for a zip')
  const end = Buffer.alloc(END_OF_DIRECTORY_BYTES)
  end.writeUInt32LE(END_OF_DIRECTORY, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(directoryBytes.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...bodies, directoryBytes, end])
}

function isZip(buffer) {
  if (buffer.length < END_OF_DIRECTORY_BYTES) return false
  const signature = buffer.readUInt32LE(0)
  return signature === LOCAL_HEADER || signature === END_OF_DIRECTORY
}

function findEndOfDirectory(buffer) {
  const lowest = Math.max(0, buffer.length - END_OF_DIRECTORY_BYTES - MAX_COMMENT_BYTES)
  for (let at = buffer.length - END_OF_DIRECTORY_BYTES; at >= lowest; at--) {
    if (buffer.readUInt32LE(at) === END_OF_DIRECTORY) return at
  }
  throw damaged()
}

/** The entries the central directory lists. Nothing is inflated. Throws past `maxEntries`. */
function listZipEntries(buffer, maxEntries) {
  const end = findEndOfDirectory(buffer)
  const count = buffer.readUInt16LE(end + 10)
  const size = buffer.readUInt32LE(end + 12)
  const start = buffer.readUInt32LE(end + 16)
  if (count === UINT16_MAX || size === UINT32_MAX || start === UINT32_MAX) throw zip64()
  if (count > maxEntries) throw new Error('the bundle holds too many files')
  if (start + size > end) throw damaged()

  const entries = []
  let at = start
  for (let i = 0; i < count; i++) {
    if (at + CENTRAL_HEADER_BYTES > end || buffer.readUInt32LE(at) !== CENTRAL_HEADER) throw damaged()
    const nameEnd = at + CENTRAL_HEADER_BYTES + buffer.readUInt16LE(at + 28)
    const next = nameEnd + buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32)
    if (next > end) throw damaged()
    entries.push({
      name: buffer.toString('utf8', at + CENTRAL_HEADER_BYTES, nameEnd),
      flags: buffer.readUInt16LE(at + 8),
      method: buffer.readUInt16LE(at + 10),
      crc: buffer.readUInt32LE(at + 16),
      compressedSize: buffer.readUInt32LE(at + 20),
      size: buffer.readUInt32LE(at + 24),
      offset: buffer.readUInt32LE(at + 42),
    })
    at = next
  }
  return entries
}

/** The content of one entry of `listZipEntries`, refused when it would exceed `maxBytes` */
function readZipEntry(buffer, entry, maxBytes) {
  if (entry.flags & ENCRYPTED) throw new Error('the zip is encrypted')
  if (entry.compressedSize === UINT32_MAX || entry.size === UINT32_MAX || entry.offset === UINT32_MAX) throw zip64()
  if (entry.size > maxBytes) throw tooLarge()

  const at = entry.offset
  if (at + LOCAL_HEADER_BYTES > buffer.length || buffer.readUInt32LE(at) !== LOCAL_HEADER) throw damaged()
  const start = at + LOCAL_HEADER_BYTES + buffer.readUInt16LE(at + 26) + buffer.readUInt16LE(at + 28)
  const packed = buffer.subarray(start, start + entry.compressedSize)
  if (packed.length !== entry.compressedSize) throw damaged()

  let data
  if (entry.method === STORED) {
    data = packed
  } else if (entry.method === DEFLATED) {
    try {
      data = zlib.inflateRawSync(packed, { maxOutputLength: Math.max(maxBytes, 1) })
    } catch (err) {
      throw err && err.code === 'ERR_BUFFER_TOO_LARGE' ? tooLarge() : damaged()
    }
  } else {
    throw new Error('the zip uses a compression cc-tap does not read')
  }
  if (data.length !== entry.size || zlib.crc32(data) !== entry.crc) throw damaged()
  return data
}

module.exports = { zipSync, isZip, listZipEntries, readZipEntry }
