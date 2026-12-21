import { SerializedType } from './serialized-type'
import { BinaryParser } from '../serdes/binary-parser'
import { Currency } from './currency'

const CODE_OFFSET = 12
const CODE_LENGTH = 3
const CURRENCY_LENGTH = 20

function allZero(bytes: Uint8Array): boolean {
  return bytes.every((b) => b === 0)
}

/**
 * A 3-byte code with every other byte zero is "short" (standard currency code).
 */
function isShort(currency: Uint8Array): boolean {
  return (
    allZero(currency.slice(0, CODE_OFFSET)) &&
    allZero(currency.slice(CODE_OFFSET + CODE_LENGTH)) &&
    !allZero(currency.slice(CODE_OFFSET, CODE_OFFSET + CODE_LENGTH))
  )
}

/**
 * Currency with a compact wire form: `03` + 3-byte code, or `14` + 20 bytes.
 */
class CompactCurrency extends SerializedType {
  static fromParser(parser: BinaryParser): CompactCurrency {
    const length = parser.readUInt8()
    if (length === CODE_LENGTH) {
      const code = parser.read(CODE_LENGTH)
      if (allZero(code)) {
        throw new Error('CompactCurrency: empty currency code')
      }
      const bytes = new Uint8Array(1 + CODE_LENGTH)
      bytes[0] = length
      bytes.set(code, 1)
      return new CompactCurrency(bytes)
    }
    if (length === CURRENCY_LENGTH) {
      const currency = parser.read(CURRENCY_LENGTH)
      if (isShort(currency)) {
        throw new Error('CompactCurrency: standard code in long form')
      }
      const bytes = new Uint8Array(1 + CURRENCY_LENGTH)
      bytes[0] = length
      bytes.set(currency, 1)
      return new CompactCurrency(bytes)
    }
    throw new Error('CompactCurrency: invalid length')
  }

  static from(value: CompactCurrency | string): CompactCurrency {
    if (value instanceof CompactCurrency) {
      return value
    }
    if (typeof value !== 'string') {
      throw new Error('Cannot construct CompactCurrency from given value')
    }
    const currency = Currency.from(value).toBytes()
    if (isShort(currency)) {
      const bytes = new Uint8Array(1 + CODE_LENGTH)
      bytes[0] = CODE_LENGTH
      bytes.set(currency.slice(CODE_OFFSET, CODE_OFFSET + CODE_LENGTH), 1)
      return new CompactCurrency(bytes)
    }
    const bytes = new Uint8Array(1 + CURRENCY_LENGTH)
    bytes[0] = CURRENCY_LENGTH
    bytes.set(currency, 1)
    return new CompactCurrency(bytes)
  }

  toJSON(): string {
    if (this.bytes[0] === CURRENCY_LENGTH) {
      return new Currency(this.bytes.slice(1)).toJSON()
    }
    const currency = new Uint8Array(CURRENCY_LENGTH)
    currency.set(this.bytes.slice(1), CODE_OFFSET)
    return new Currency(currency).toJSON()
  }
}

export { CompactCurrency }
