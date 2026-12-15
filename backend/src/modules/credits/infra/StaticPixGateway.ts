import QRCode from 'qrcode';
import {
  IPaymentMethodGateway,
  PaymentInstructions,
  RenderPaymentInput,
  StartPaymentInput,
} from '../domain/IPaymentMethodGateway';
import { IPixPayloadBuilder } from '../domain/IPixPayloadBuilder';

export interface StaticPixConfig {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
}

/**
 * R4 (REQ 06, P4, SOLID — O, L e D): implementação simulada do meio de pagamento via PIX
 * estático local (BR Code + QR Code em data:image/png;base64), sem chamadas externas.
 */
export class StaticPixGateway implements IPaymentMethodGateway {
  constructor(
    private readonly payloadBuilder: IPixPayloadBuilder,
    private readonly config: StaticPixConfig
  ) {}

  public async start(input: StartPaymentInput): Promise<PaymentInstructions> {
    const copyPasteCode = this.payloadBuilder.build({
      pixKey: this.config.pixKey,
      merchantName: this.config.merchantName,
      merchantCity: this.config.merchantCity,
      amountCents: input.totalCents,
      txId: input.txId,
    });
    return this.renderInstructions({ txId: input.txId, copyPasteCode });
  }

  public async renderInstructions(input: RenderPaymentInput): Promise<PaymentInstructions> {
    const qrCodeDataUrl = await QRCode.toDataURL(input.copyPasteCode, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 280,
    });
    return {
      method: 'PIX',
      txId: input.txId,
      copyPasteCode: input.copyPasteCode,
      qrCodeDataUrl,
    };
  }
}
