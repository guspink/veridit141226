import { OrganizationRole } from '../../identity/domain/Organization';
import { PurchaseNotFoundError, PurchaseNotPendingError } from '../domain/CreditErrors';
import { IPurchaseRepository } from '../domain/IPurchaseRepository';
import { Purchase } from '../domain/Purchase';
import { PurchaseAccessForbiddenError } from './GetPurchaseUseCase';

export interface CancelPurchaseDTO {
  organizationId: string;
  purchaseId: string;
  actorId: string;
  actorRole: OrganizationRole;
}

/**
 * R4 (REQ 06, P4, SOLID — S): cancela uma compra ainda pendente e dentro da validade,
 * sem lançar créditos na carteira.
 */
export class CancelPurchaseUseCase {
  constructor(
    private readonly purchaseRepository: IPurchaseRepository,
    private readonly now: () => Date = () => new Date()
  ) {}

  public async execute(dto: CancelPurchaseDTO): Promise<Purchase> {
    const purchase = await this.purchaseRepository.findByIdForOrganization(dto.purchaseId, dto.organizationId);
    if (!purchase) {
      throw new PurchaseNotFoundError();
    }

    if (dto.actorRole !== 'ADMIN' && purchase.buyerId !== dto.actorId) {
      throw new PurchaseAccessForbiddenError();
    }

    const now = this.now();
    if (purchase.status === 'APPROVED') {
      throw new PurchaseNotPendingError('Esta compra já foi confirmada e não pode ser cancelada.');
    }
    if (purchase.status === 'CANCELLED') {
      throw new PurchaseNotPendingError('Esta compra já foi cancelada.');
    }
    if (purchase.isExpired(now)) {
      throw new PurchaseNotPendingError('A compra expirou; faça uma nova.');
    }

    const cancelled = await this.purchaseRepository.cancelPending(dto.purchaseId, dto.organizationId, dto.actorId, now);
    if (!cancelled) {
      throw new PurchaseNotFoundError();
    }
    return cancelled;
  }
}
