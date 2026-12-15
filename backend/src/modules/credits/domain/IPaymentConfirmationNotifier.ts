export interface PaymentConfirmationNotification {
  userId: string;
  purchaseNumber: string;
  packageName: string;
  amountCredits: number;
  totalCents: number;
  newBalance: number;
  confirmationMethod: 'SELF_DECLARED';
  confirmedAt: Date;
}

/**
 * REQ 07 (C05, ADR 8, SOLID — D e I):
 * Porta de notificação de pagamento/compra confirmada no módulo de créditos.
 * Isola o módulo `credits` da fila de e-mails do módulo `identity`.
 */
export interface IPaymentConfirmationNotifier {
  notifyPaymentConfirmed(data: PaymentConfirmationNotification): Promise<void>;
}
