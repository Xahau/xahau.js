import { SerializedType } from './serialized-type'
import { BinaryParser } from '../serdes/binary-parser'

const MAX_MANTISSA_BYTES = 80
const MAX_ZEROS = 192
// 1 quantum = 10^-96 token
const QUANTUM_EXPONENT = 96
const MAX_TEXT_LENGTH = 512
const DECIMAL_REGEX =
  /^(?<sign>-?)(?<int>\d*)(?<frac>(?:\.\d*)?)(?<exp>(?:[eE][+-]?\d{1,4})?)$/

const ZERO = BigInt(0)
const TEN = BigInt(10)
function pow10(n: number): bigint {
  return BigInt(`1${'0'.repeat(n)}`)
}
// (10^16 - 1) * 10^176
const MAX_MAGNITUDE = (pow10(16) - BigInt(1)) * pow10(176)

function bytesToBigInt(bytes: Uint8Array): bigint {
  let hex = ''
  bytes.forEach((b) => {
    hex += b.toString(16).padStart(2, '0')
  })
  return BigInt(`0x${hex}`)
}

function inRange(digits: string, shift: number): boolean {
  return (
    shift >= 0 &&
    digits.length + shift <= MAX_ZEROS &&
    BigInt(digits) * pow10(shift) <= MAX_MAGNITUDE
  )
}

/**
 * Parse decimal text into digits * 10^shift quanta, or null if invalid or out of range.
 * Zero is reported as empty digits.
 */
function parseDecimal(
  value: string,
): { negative: boolean; digits: string; shift: number } | null {
  const groups = DECIMAL_REGEX.exec(value)?.groups
  if (value.length > MAX_TEXT_LENGTH || groups == null) {
    return null
  }
  const fraction = groups.frac.slice(1)
  if ((groups.int + fraction).length === 0) {
    return null
  }
  const negative = groups.sign === '-'
  let digits = (groups.int + fraction).replace(/^0+/, '')
  if (digits === '') {
    return { negative, digits, shift: 0 }
  }
  let shift =
    Number(groups.exp.slice(1) || 0) - fraction.length + QUANTUM_EXPONENT
  while (shift < 0 && digits.endsWith('0')) {
    digits = digits.slice(0, -1)
    shift++
  }
  if (!inRange(digits, shift)) {
    return null
  }
  return { negative, digits, shift }
}

/**
 * Serialized signed decimal with 10^-96 resolution (Int640).
 * Wire: 0x00 for zero, else header (bit7 sign, bits0-6 mantissa length),
 * zero count, big-endian mantissa.
 */
class Int640 extends SerializedType {
  constructor(bytes?: Uint8Array) {
    super(bytes ?? new Uint8Array(1))
  }

  static fromParser(parser: BinaryParser): Int640 {
    const header = parser.readUInt8()
    if (header === 0) {
      return new Int640(new Uint8Array(1))
    }
    const n = header & 0x7f
    if (n === 0 || n > MAX_MANTISSA_BYTES) {
      throw new Error('Int640: invalid mantissa length')
    }
    const zeros = parser.readUInt8()
    if (zeros > MAX_ZEROS) {
      throw new Error('Int640: invalid zero count')
    }
    const raw = parser.read(n)
    if (raw[0] === 0) {
      throw new Error('Int640: leading zero byte')
    }
    const mantissa = bytesToBigInt(raw)
    if (mantissa % TEN === ZERO) {
      throw new Error('Int640: uncompressed decimal zero')
    }
    if (mantissa.toString().length + zeros > MAX_ZEROS) {
      throw new Error('Int640: value out of range')
    }
    if (mantissa * pow10(zeros) > MAX_MAGNITUDE) {
      throw new Error('Int640: value out of range')
    }
    const bytes = new Uint8Array(2 + n)
    bytes[0] = header
    bytes[1] = zeros
    bytes.set(raw, 2)
    return new Int640(bytes)
  }

  /**
   * Construct an Int640 from a decimal string in tokens (e.g. "123.45", "-1e-6").
   */
  static from(value: Int640 | string): Int640 {
    if (value instanceof Int640) {
      return value
    }
    if (typeof value !== 'string') {
      throw new Error('Cannot construct Int640 from given value')
    }
    const parsed = parseDecimal(value)
    if (parsed === null) {
      throw new Error(`Invalid Int640 value: ${value}`)
    }
    if (parsed.digits === '') {
      return new Int640(new Uint8Array(1))
    }
    const { negative, digits, shift } = parsed
    // canonical form: all trailing decimal zeros move into the zero count
    const trimmed = digits.replace(/0+$/, '')
    const zeros = shift + digits.length - trimmed.length
    let hex = BigInt(trimmed).toString(16)
    if (hex.length % 2) {
      hex = `0${hex}`
    }
    const n = hex.length / 2
    const bytes = new Uint8Array(2 + n)
    bytes[0] = n | (negative ? 0x80 : 0)
    bytes[1] = zeros
    for (let i = 0; i < n; i++) {
      bytes[2 + i] = parseInt(hex.slice(2 * i, 2 * i + 2), 16)
    }
    return new Int640(bytes)
  }

  /**
   * @returns exact decimal string in tokens, no exponent
   */
  toJSON(): string {
    if (this.bytes[0] === 0) {
      return '0'
    }
    const n = this.bytes[0] & 0x7f
    const zeros = this.bytes[1]
    const digits =
      bytesToBigInt(this.bytes.slice(2, 2 + n)).toString() + '0'.repeat(zeros)
    const padded = digits.padStart(QUANTUM_EXPONENT + 1, '0')
    const integer = padded.slice(0, padded.length - QUANTUM_EXPONENT)
    const fraction = padded
      .slice(padded.length - QUANTUM_EXPONENT)
      .replace(/0+$/, '')
    return `${this.bytes[0] & 0x80 ? '-' : ''}${integer}${fraction ? `.${fraction}` : ''}`
  }
}

export { Int640 }
