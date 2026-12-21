import { encodeAccountID } from 'xahau-address-codec'
import { encode, decode } from '../src'
import { BinaryParser } from '../src/serdes/binary-parser'
import { Int640 } from '../src/types'

const hexOf = (text: string): string => Int640.from(text).toHex()
const parse = (hex: string): Int640 => Int640.fromParser(new BinaryParser(hex))

describe('Int640', function () {
  it('encodes known wire vectors', function () {
    const vectors: Array<[string, string]> = [
      ['0', '00'],
      ['123.45', '025E3039'],
      ['-1', '816001'],
      ['1e-96', '010001'],
      ['-255e-96', '8100FF'],
      ['256e-96', '02000100'],
      ['1000e-96', '010301'],
      ['9999999999999999e80', '07B02386F26FC0FFFF'],
    ]
    vectors.forEach(([text, hex]) => {
      expect(hexOf(text)).toBe(hex)
      expect(parse(hex).toHex()).toBe(hex)
      expect(parse(hex).toJSON()).toBe(Int640.from(text).toJSON())
    })
  })

  it('round trips', function () {
    const texts = [
      '0',
      '1',
      '-1',
      '0.1',
      '1000000.000000000001',
      '-99999999999999990000000000000000000000000000000000',
      `0.${'0'.repeat(95)}1`,
      '123456789012345678901234567890.123456789012345678901234567890',
      '9999999999999999e80',
      '1e-81',
      '1e-96',
    ]
    texts.forEach((t) => {
      const hex = hexOf(t)
      expect(hexOf(Int640.from(t).toJSON())).toBe(hex)
      expect(parse(hex).toHex()).toBe(hex)
      if (t !== '0') {
        const neg = t.startsWith('-') ? t.slice(1) : `-${t}`
        expect(hexOf(Int640.from(neg).toJSON())).toBe(hexOf(neg))
      }
    })
  })

  it('accepts the widest mantissa', function () {
    // max magnitude - 1 quantum: 192 digits, none of them a trailing zero
    const widest = `${'9'.repeat(15)}8${'9'.repeat(80)}.${'9'.repeat(96)}`
    const hex = hexOf(widest)
    expect(hex.length / 2).toBe(82)
    expect(hex.startsWith('5000')).toBe(true)
    expect(parse(hex).toJSON()).toBe(widest)
    expect(parse(hexOf(`-${widest}`)).toJSON()).toBe(`-${widest}`)
  })

  it('rejects non-canonical or out of range wire data', function () {
    const rejects = [
      '',
      '80',
      '01',
      '0100',
      '020001',
      '010000',
      '02000001',
      '01000A',
      '010264',
      '01C101',
      '01C001',
      '07B12386F26FC0FFFF',
      `5100${'01'.repeat(81)}`,
    ]
    rejects.forEach((hex) => {
      expect(() => parse(hex)).toThrow()
    })
    // max magnitude + 1 quantum: 80 mantissa bytes, Z = 0
    const over = (
      BigInt(`${'9'.repeat(16)}${'0'.repeat(176)}`) + BigInt(1)
    ).toString(16)
    const hex = over.length % 2 ? `0${over}` : over
    expect(hex.length / 2).toBe(80)
    expect(() => parse(`5000${hex}`)).toThrow()
  })

  it('formats decimal text', function () {
    const checks: Array<[string, string]> = [
      ['0', '0'],
      ['-0', '0'],
      ['0.000', '0'],
      ['1', '1'],
      ['-1', '-1'],
      ['001.500', '1.5'],
      ['.5', '0.5'],
      ['5.', '5'],
      ['1e3', '1000'],
      ['1E+3', '1000'],
      ['12.5e-1', '1.25'],
      ['1000000.000000000001', '1000000.000000000001'],
      ['1e-96', `0.${'0'.repeat(95)}1`],
      ['9999999999999999e80', `9999999999999999${'0'.repeat(80)}`],
      ['10e-97', `0.${'0'.repeat(95)}1`],
    ]
    checks.forEach(([input, output]) => {
      expect(Int640.from(input).toJSON()).toBe(output)
    })
    const bad = [
      '',
      '-',
      '.',
      '+1',
      '1e',
      '1e+',
      '1x',
      '1.2.3',
      ' 1',
      '1 ',
      '0x10',
      '1e-97',
      '1e96',
      '10000000000000000e80',
      '1e99999',
    ]
    bad.forEach((text) => {
      expect(() => Int640.from(text)).toThrow()
    })
    expect(() => Int640.from(5 as never)).toThrow()
  })

  it('pins field ids and encodes inside an object', function () {
    expect(encode({ BalanceInt: '123.45' })).toBe('0128025E3039')
    expect(decode('0128025E3039')).toEqual({ BalanceInt: '123.45' })
    const prefixes: Array<[string, unknown, string]> = [
      ['BalanceInt', '1', '0128'],
      ['LowLimitInt', '1', '0228'],
      ['HighLimitInt', '1', '0328'],
      ['LockedBalanceInt', '1', '0428'],
      ['LineCurrency', 'USD', '0129'],
    ]
    prefixes.forEach(([field, value, prefix]) => {
      expect(encode({ [field]: value }).startsWith(prefix)).toBe(true)
    })
    const low = encodeAccountID(new Uint8Array(20).fill(1))
    expect(encode({ LowAccount: low }).startsWith('8061')).toBe(true)
    expect(encode({ HighAccount: low }).startsWith('8062')).toBe(true)
  })
})
