import { IPurchaseRepository } from '../domain/IPurchaseRepository';

export interface ExpirePurchasesResult {
  expiredCount: number;
  redactedCount: number;
}

/**
 * R4 (P5, LGPD, SOLID — S): marca compras pendentes vencidas como EXPIRED e apaga
 * telefone e endereço de compras canceladas ou expiradas após o prazo de retenção.
 */
export class ExpirePurchasesUseCase {
  constructor(
    private readonly purchaseRepository: IPurchaseRepository,
    private readonly now: () => Date = () => new Date()
  ) {}

  public async execute(retentionDays: number): Promise<ExpirePurchasesResult> {
    const now = this.now();
    const expiredCount = await this.purchaseRepository.expirePending(now);
    const olderThan = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
    const redactedCount = await this.purchaseRepository.redactExpiredBilling(olderThan, now);
    return { expiredCount, redactedCount };
  }
}
