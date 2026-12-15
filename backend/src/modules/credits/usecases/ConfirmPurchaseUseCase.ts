import { OrganizationRole } from '../../identity/domain/Organization';
import { PurchaseNotFoundError, PurchaseNotPendingError } from '../domain/CreditErrors';
import { ICreditPurchaseLedger } from '../domain/ICreditPurchaseLedger';
import { IPaymentConfirmationNotifier } from '../domain/IPaymentConfirmationNotifier';
import { IPurchaseRepository } from '../domain/IPurchaseRepository';
import { LedgerEntry } from '../domain/LedgerEntry';
import { Purchase } from '../domain/Purchase';
import { PurchaseAccessForbiddenError } from './GetPurchaseUseCase';

export interface ConfirmPurchaseDTO {
  organizationId: string;
  purchaseId: string;
  actorId: string;
  actorRole: OrganizationRole;
}

export interface ConfirmPurchaseResult {
  purchase: Purchase;
  entry: LedgerEntry;
  balance: number;
}

/**
 * R4 (REQ 06/07, P4, P6, SOLID — S e D): efetiva uma compra pendente mediante confirmação
 * declarada pelo comprador ("Já paguei"), creditando a carteira exatamente uma vez em
 * transação única e enfileirando o e-mail de confirmação após o commit.
 */
export class ConfirmPurchaseUseCase {
  constructor(
    private readonly purchaseRepository: IPurchaseRepository,
    private readonly creditPurchaseLedger: ICreditPurchaseLedger,
    private readonly paymentNotifier?: IPaymentConfirmationNotifier,
    private readonly now: () => Date = () => new Date()
  ) {}

  public async execute(dto: ConfirmPurchaseDTO): Promise<ConfirmPurchaseResult> {
    const purchase = await this.purchaseRepository.findByIdForOrganization(dto.purchaseId, dto.organizationId);
    if (!purchase) {
      throw new PurchaseNotFoundError();
    }

    if (dto.actorRole !== 'ADMIN' && purchase.buyerId !== dto.actorId) {
      throw new PurchaseAccessForbiddenError();
    }

    const now = this.now();
    if (purchase.status === 'APPROVED') {
      throw new PurchaseNotPendingError('Esta compra já foi confirmada.');
    }
    if (purchase.status === 'CANCELLED') {
      throw new PurchaseNotPendingError('Esta compra foi cancelada e não pode ser confirmada.');
    }
    if (purchase.isExpired(now)) {
      throw new PurchaseNotPendingError('A compra expirou; faça uma nova.');
    }

    const note = `Compra ${purchase.purchaseNumber} (${purchase.packageSnapshot.name}) — pagamento declarado pelo comprador`;
    const result = await this.creditPurchaseLedger.creditPurchase({
      organizationId: dto.organizationId,
      purchaseId: dto.purchaseId,
      actorId: dto.actorId,
      note,
      now,
    });

    // REQ 07 (ADR 8): falha no enfileiramento de e-mail não desfaz o crédito já confirmado
    if (this.paymentNotifier) {
      try {
        await this.paymentNotifier.notifyPaymentConfirmed({
          userId: result.purchase.buyerId,
          purchaseNumber: result.purchase.purchaseNumber,
          packageName: result.purchase.packageSnapshot.name,
          amountCredits: result.purchase.packageSnapshot.credits,
          totalCents: result.purchase.packageSnapshot.totalCents,
          newBalance: result.balance,
          confirmationMethod: result.purchase.confirmationMethod,
          confirmedAt: result.purchase.approvedAt ?? result.entry.createdAt,
        });
      } catch (err) {
        console.error(`Erro ao enfileirar e-mail de confirmação da compra ${result.purchase.id}:`, err);
      }
    }

    return result;
  }
}
