import { OrganizationRole } from '../../identity/domain/Organization';
import { PurchaseNotFoundError } from '../domain/CreditErrors';
import { IPaymentMethodGateway, PaymentInstructions } from '../domain/IPaymentMethodGateway';
import { IPurchaseRepository } from '../domain/IPurchaseRepository';
import { Purchase, PurchaseStatus } from '../domain/Purchase';

export class PurchaseAccessForbiddenError extends Error {
  constructor() {
    super('Apenas o comprador ou um administrador da organização pode consultar esta compra.');
    this.name = 'PurchaseAccessForbiddenError';
  }
}

export interface GetPurchaseDTO {
  organizationId: string;
  purchaseId: string;
  requesterId: string;
  requesterRole: OrganizationRole;
}

export interface GetPurchaseResult {
  purchase: Purchase;
  effectiveStatus: PurchaseStatus;
  instructions: PaymentInstructions | null;
}

/**
 * R4 (REQ 05/06, SOLID — S): consulta os dados de uma compra da organização ativa
 * para o próprio comprador ou um ADMIN, refletindo expiração em tempo real.
 */
export class GetPurchaseUseCase {
  constructor(
    private readonly purchaseRepository: IPurchaseRepository,
    private readonly paymentGateway: IPaymentMethodGateway,
    private readonly now: () => Date = () => new Date()
  ) {}

  public async execute(dto: GetPurchaseDTO): Promise<GetPurchaseResult> {
    const purchase = await this.purchaseRepository.findByIdForOrganization(dto.purchaseId, dto.organizationId);
    if (!purchase) {
      throw new PurchaseNotFoundError();
    }

    if (dto.requesterRole !== 'ADMIN' && purchase.buyerId !== dto.requesterId) {
      throw new PurchaseAccessForbiddenError();
    }

    const effectiveStatus = purchase.effectiveStatus(this.now());
    const instructions =
      effectiveStatus === 'PENDING'
        ? await this.paymentGateway.renderInstructions({
            txId: purchase.pixTxId,
            copyPasteCode: purchase.pixCopyPaste,
          })
        : null;

    return { purchase, effectiveStatus, instructions };
  }
}
