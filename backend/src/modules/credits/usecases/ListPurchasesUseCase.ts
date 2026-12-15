import { IPurchaseRepository } from '../domain/IPurchaseRepository';
import { Purchase, PurchaseStatus } from '../domain/Purchase';

export interface ListedPurchase {
  purchase: Purchase;
  effectiveStatus: PurchaseStatus;
}

/**
 * R4 (SOLID — S): lista as compras da organização ativa para consulta do administrador.
 */
export class ListPurchasesUseCase {
  constructor(
    private readonly purchaseRepository: IPurchaseRepository,
    private readonly now: () => Date = () => new Date()
  ) {}

  public async execute(organizationId: string, options: { limit: number; before?: string }): Promise<ListedPurchase[]> {
    const purchases = await this.purchaseRepository.listByOrganization(organizationId, options);
    const now = this.now();
    return purchases.map((purchase) => ({
      purchase,
      effectiveStatus: purchase.effectiveStatus(now),
    }));
  }
}
