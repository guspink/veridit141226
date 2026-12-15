import { LedgerEntry } from './LedgerEntry';
import { Purchase } from './Purchase';

export interface CreditPurchaseInput {
  organizationId: string;
  purchaseId: string;
  actorId: string;
  note: string;
  now: Date;
}

export interface CreditPurchaseResult {
  purchase: Purchase;
  entry: LedgerEntry;
  balance: number;
}

/**
 * R4 (REQ 06, SOLID — I e D): porta dedicada à efetivação idempotente de uma compra.
 * Executa numa única transação a transição PENDING -> APPROVED e o lançamento PURCHASE,
 * mantendo IWalletRepository intacta para os clientes antigos.
 */
export interface ICreditPurchaseLedger {
  creditPurchase(input: CreditPurchaseInput): Promise<CreditPurchaseResult>;
}
