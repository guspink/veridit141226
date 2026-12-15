export interface CreditGrantNotification {
  organizationId: string;
  userId: string;
  amountCredits: number;
  newBalance: number;
  note: string;
  grantedAt: Date;
}

/**
 * EM-02 (C05, ADR 8, SOLID — D e I):
 * Porta de notificação de concessão manual de créditos.
 * Separada de IPaymentConfirmationNotifier para não misturar concessão manual com compra.
 */
export interface ICreditGrantNotifier {
  notifyCreditsGranted(data: CreditGrantNotification): Promise<void>;
}
