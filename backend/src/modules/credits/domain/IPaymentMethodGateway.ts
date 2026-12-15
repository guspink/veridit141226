import { PaymentMethod } from './Purchase';

export interface PaymentInstructions {
  method: PaymentMethod;
  txId: string;
  copyPasteCode: string;
  qrCodeDataUrl: string;
}

export interface StartPaymentInput {
  txId: string;
  totalCents: number;
}

export interface RenderPaymentInput {
  txId: string;
  copyPasteCode: string;
}

/**
 * R4 (REQ 06, SOLID — O, L e D): porta para meios de pagamento da compra de créditos.
 * Hoje atendida pelo PIX estático local; um gateway real (ex.: Mercado Pago) entra
 * como outra implementação sem alterar os casos de uso.
 */
export interface IPaymentMethodGateway {
  start(input: StartPaymentInput): Promise<PaymentInstructions>;
  renderInstructions(input: RenderPaymentInput): Promise<PaymentInstructions>;
}
