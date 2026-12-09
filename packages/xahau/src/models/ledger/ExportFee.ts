import { BaseLedgerEntry, HasPreviousTxnID } from './BaseLedgerEntry'

/**
 * What the transactions on another network pay, as proven by `Ingest`
 * (Export amendment). There is one per network.
 *
 * @category Ledger Entries
 */
export default interface ExportFee extends BaseLedgerEntry, HasPreviousTxnID {
  LedgerEntryType: 'ExportFee'
  /** The other network. */
  RemoteNetworkID: number
  /**
   * The drops per signature that an export is priced by for a Hook that sets
   * no Fee.
   */
  ExportFeeUnit: number
  /** The index of the latest ledger proven. */
  LedgerSequence: number
  /**
   * The leaves its proof counted: the bar a rival proof offered in the same
   * ledger must exceed.
   */
  TransactionCount: number
  /**
   * This network's parent close time, in seconds since the Ripple epoch, when
   * the record was taken; the next proof is spaced from it.
   */
  ParentCloseTime: number
  /** The drops that the transactions of that ledger burned between them, as a hex string (UInt64). */
  BurnedDrops: string
  /** The median fee unit sampled among the transactions of that ledger. */
  SampleFee: number
}
