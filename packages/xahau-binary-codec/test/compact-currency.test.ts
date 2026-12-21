import { encodeAccountID } from 'xahau-address-codec'
import { encode, decode } from '../src'
import { BinaryParser } from '../src/serdes/binary-parser'
import { CompactCurrency } from '../src/types'

const LONG = '0158415500000000C1F76FF6ECB0BAC600000000'
const parse = (hex: string): CompactCurrency =>
  CompactCurrency.fromParser(new BinaryParser(hex))

describe('CompactCurrency', function () {
  it('uses the short form for standard codes', function () {
    expect(CompactCurrency.from('USD').toHex()).toBe('03555344')
    expect(parse('03555344').toJSON()).toBe('USD')
  })

  it('uses the long form otherwise', function () {
    expect(CompactCurrency.from(LONG).toHex()).toBe(`14${LONG}`)
    expect(parse(`14${LONG}`).toJSON()).toBe(LONG)
    const xah = `14${'0'.repeat(40)}`
    expect(CompactCurrency.from('XAH').toHex()).toBe(xah)
    expect(parse(xah).toJSON()).toBe('XAH')
  })

  it('decides by byte rule, not string shape', function () {
    const hex = `${'0'.repeat(24)}010203${'0'.repeat(10)}`.toUpperCase()
    expect(CompactCurrency.from(hex).toHex()).toBe('03010203')
    expect(parse('03010203').toJSON()).toBe(hex)
  })

  it('rejects invalid wire data', function () {
    ;[
      '',
      '035553',
      '03000000',
      '0455534458',
      `14${'0'.repeat(24)}555344${'0'.repeat(10)}`,
    ].forEach((hex) => {
      expect(() => parse(hex)).toThrow()
    })
    expect(() => CompactCurrency.from(5 as never)).toThrow()
  })

  it('encodes a compact RippleState', function () {
    const txid = `${'00'.repeat(31)}07`
    const low = encodeAccountID(Uint8Array.from([...new Array(19).fill(0), 1]))
    const high = encodeAccountID(Uint8Array.from([...new Array(19).fill(0), 2]))
    const base = {
      LedgerEntryType: 'RippleState',
      Flags: 65536,
      PreviousTxnID: txid,
      PreviousTxnLgrSeq: 100,
      LowAccount: low,
      HighAccount: high,
      BalanceInt: '123.45',
      LowLimitInt: '1000000000',
      HighLimitInt: '0',
      LineCurrency: 'USD',
    }
    const hex =
      '110072' +
      '2200010000' +
      '2500000064' +
      `55${txid}` +
      `806114${'00'.repeat(19)}01` +
      `806214${'00'.repeat(19)}02` +
      '0128025E3039' +
      '0228016901' +
      '032800' +
      '012903555344'
    const encoded = encode(base)
    expect(encoded).toBe(hex)
    expect(encoded.length / 2).toBe(112)
    expect(decode(encoded)).toEqual(base)

    const longLine = { ...base, LineCurrency: LONG }
    expect(encode(longLine).length / 2).toBe(129)
    expect(decode(encode(longLine))).toEqual(longLine)
  })

  it('round trips metadata with compact fields', function () {
    const acct = (n: number): string =>
      encodeAccountID(Uint8Array.from([...new Array(19).fill(0), n]))
    const meta = {
      TransactionIndex: 0,
      TransactionResult: 'tesSUCCESS',
      AffectedNodes: [
        {
          ModifiedNode: {
            LedgerEntryType: 'RippleState',
            LedgerIndex: '00'.repeat(32),
            PreviousFields: { BalanceInt: '124.45' },
            FinalFields: {
              Flags: 65536,
              LowAccount: acct(1),
              HighAccount: acct(2),
              BalanceInt: '124.450000000000000001',
              LowLimitInt: '1000000000',
              HighLimitInt: '0',
              LineCurrency: 'USD',
            },
          },
        },
      ],
    }
    expect(decode(encode(meta))).toEqual(meta)
  })
})
