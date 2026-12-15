import { Purchase } from './Purchase';

/**
 * R4 (REQ 05/06, P5, SOLID — I e D): repositório de compras da carteira da organização.
 */
export interface IPurchaseRepository {
  create(purchase: Purchase): Promise<void>;
  findByIdForOrganization(purchaseId: string, organizationId: string): Promise<Purchase | null>;
  listByOrganization(organizationId: string, options: { limit: number; before?: string }): Promise<Purchase[]>;
  /**
   * Cancela uma compra apenas se ainda estiver PENDING e não vencida.
   * Retorna null se a compra não existir nesta organização.
   * Lança PurchaseNotPendingError se já foi aprovada, cancelada ou expirou.
   */
  cancelPending(purchaseId: string, organizationId: string, cancelledBy: string, now: Date): Promise<Purchase | null>;
  /** Marca compras PENDING vencidas como EXPIRED e devolve quantas foram atualizadas. */
  expirePending(now: Date): Promise<number>;
  /** P5 (LGPD): remove telefone e endereço de compras CANCELLED/EXPIRED antigas. */
  redactExpiredBilling(olderThan: Date, now: Date): Promise<number>;
}
