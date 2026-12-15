export const MAX_CONTENT_BYTES = 10 * 1024 * 1024

const HEX_BYTES = Array.from({ length: 256 }, (_, byte) =>
  byte.toString(16).padStart(2, '0'),
)
const HEX_DIGITS = '0123456789abcdef'

export function encodeByteaHex(bytes: Uint8Array) {
  const chunks = ['\\x']
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    const end = Math.min(offset + 8192, bytes.length)
    let chunk = ''
    for (let index = offset; index < end; index++) chunk += HEX_BYTES[bytes[index]]
    chunks.push(chunk)
  }
  return chunks.join('')
}

export function decodeByteaHex(hex: string) {
  if (!hex.startsWith('\\x') || hex.length % 2 !== 0)
    throw new Error('Invalid bytea hex format')

  const digits = hex.slice(2).toLowerCase()
  const bytes = new Uint8Array(digits.length / 2)
  for (let index = 0; index < bytes.length; index++) {
    const high = HEX_DIGITS.indexOf(digits[index * 2])
    const low = HEX_DIGITS.indexOf(digits[index * 2 + 1])
    if (high < 0 || low < 0) throw new Error('Invalid bytea hex digit')
    bytes[index] = high * 16 + low
  }
  return bytes
}
