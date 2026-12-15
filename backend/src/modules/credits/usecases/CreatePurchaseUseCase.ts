import { v4 as uuidv4 } from 'uuid';
import { BillingDetails, BillingDetailsInput } from '../domain/BillingDetails';
import { BalanceCeilingError, PackageNotFoundError } from '../domain/CreditErrors';
import { ICreditPackageCatalog } from '../domain/ICreditPackageCatalog';
import { IPaymentMethodGateway, PaymentInstructions } from '../domain/IPaymentMethodGateway';
import { IPurchaseRepository } from '../domain/IPurchaseRepository';
import { IWalletRepository } from '../domain/IWalletRepository';
import { MAX_BALANCE } from '../domain/LedgerEntry';
import { Purchase } from '../domain/Purchase';

export interface CreatePurchaseDTO {
  organizationId: string;
  buyerId: string;
  packageId: string;
  billing: BillingDetailsInput;
}

export interface CreatePurchaseResult {
  purchase: Purchase;
  instructions: PaymentInstructions;
}

/** Gera um txId alfanumérico de até 25 caracteres conforme o padrão EMV BR Code. */
function buildPixTxId(purchaseId: string): string {
  const compact = purchaseId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return `VRD${compact}`.slice(0, 25);
}

/**
 * R4 (REQ 05/06, SOLID — S e D): valida pacote, dados de faturamento (Apêndice A) e
 * teto da carteira (D89), cria a compra PENDING e gera as instruções do PIX estático.
 */
export class CreatePurchaseUseCase {
  constructor(
    private readonly packageCatalog: ICreditPackageCatalog,
    private readonly purchaseRepository: IPurchaseRepository,
    private readonly walletRepository: IWalletRepository,
    private readonly paymentGateway: IPaymentMethodGateway,
    private readonly expirationMinutes: number,
    private readonly now: () => Date = () => new Date(),
    private readonly generateId: () => string = () => uuidv4()
  ) {}

  public async execute(dto: CreatePurchaseDTO): Promise<CreatePurchaseResult> {
    const pkg = await this.packageCatalog.findById(dto.packageId);
    if (!pkg || !pkg.active) {
      throw new PackageNotFoundError();
    }

    const billing = BillingDetails.create(dto.billing);

    const currentBalance = await this.walletRepository.getBalance(dto.organizationId);
    if (currentBalance + pkg.credits > MAX_BALANCE) {
      throw new BalanceCeilingError(currentBalance, MAX_BALANCE);
    }

    const id = this.generateId();
    const txId = buildPixTxId(id);
    const createdAt = this.now();
    const expiresAt = new Date(createdAt.getTime() + this.expirationMinutes * 60_000);

    const instructions = await this.paymentGateway.start({
      txId,
      totalCents: pkg.totalCents,
    });

    const purchase = new Purchase({
      id,
      organizationId: dto.organizationId,
      buyerId: dto.buyerId,
      packageSnapshot: {
        packageId: pkg.id,
        code: pkg.code,
        name: pkg.name,
        credits: pkg.credits,
        pricePerCreditCents: pkg.pricePerCreditCents,
        totalCents: pkg.totalCents,
      },
      billing,
      paymentMethod: instructions.method,
      status: 'PENDING',
      confirmationMethod: 'SELF_DECLARED',
      pixTxId: instructions.txId,
      pixCopyPaste: instructions.copyPasteCode,
      expiresAt,
      createdAt,
      updatedAt: createdAt,
    });

    await this.purchaseRepository.create(purchase);

    return { purchase, instructions };
  }
}
