import { Response } from 'express';
import { AuthenticatedRequest } from '../../../shared/infra/authMiddleware';
import { formatValidationError } from '../../../shared/infra/validateBody';
import {
  BalanceCeilingError,
  BillingValidationError,
  CreditValidationError,
  PackageNotFoundError,
  PurchaseNotFoundError,
  PurchaseNotPendingError,
} from '../domain/CreditErrors';
import { CreditPackage } from '../domain/CreditPackage';
import { PaymentInstructions } from '../domain/IPaymentMethodGateway';
import { Purchase, PurchaseStatus } from '../domain/Purchase';
import { CancelPurchaseUseCase } from '../usecases/CancelPurchaseUseCase';
import { ConfirmPurchaseUseCase } from '../usecases/ConfirmPurchaseUseCase';
import { CreatePurchaseUseCase } from '../usecases/CreatePurchaseUseCase';
import { GetPurchaseUseCase, PurchaseAccessForbiddenError } from '../usecases/GetPurchaseUseCase';
import { ListCreditPackagesUseCase } from '../usecases/ListCreditPackagesUseCase';
import { ListPurchasesUseCase } from '../usecases/ListPurchasesUseCase';
import { statementQuerySchema } from './creditsSchemas';

function serializePackage(pkg: CreditPackage) {
  return {
    id: pkg.id,
    code: pkg.code,
    name: pkg.name,
    credits: pkg.credits,
    pricePerCreditCents: pkg.pricePerCreditCents,
    totalCents: pkg.totalCents,
    benefits: pkg.benefits,
  };
}

function serializePurchase(purchase: Purchase, status: PurchaseStatus) {
  return {
    id: purchase.id,
    purchaseNumber: purchase.purchaseNumber,
    organizationId: purchase.organizationId,
    buyerId: purchase.buyerId,
    package: purchase.packageSnapshot,
    billing: {
      fullName: purchase.billing.fullName,
      email: purchase.billing.email,
      redacted: purchase.billingRedactedAt !== null,
      city: purchase.billing.city,
      state: purchase.billing.state,
    },
    paymentMethod: purchase.paymentMethod,
    status,
    confirmationMethod: purchase.confirmationMethod,
    pixTxId: purchase.pixTxId,
    expiresAt: purchase.expiresAt.toISOString(),
    approvedAt: purchase.approvedAt?.toISOString() ?? null,
    cancelledAt: purchase.cancelledAt?.toISOString() ?? null,
    expiredAt: purchase.expiredAt?.toISOString() ?? null,
    createdAt: purchase.createdAt.toISOString(),
  };
}

function serializeInstructions(instructions: PaymentInstructions | null) {
  if (!instructions) return null;
  return {
    method: instructions.method,
    txId: instructions.txId,
    copyPasteCode: instructions.copyPasteCode,
    qrCodeDataUrl: instructions.qrCodeDataUrl,
  };
}

/**
 * R4 (REQ 05/06, SOLID — S e D): traduz apenas HTTP para os casos de uso de pacotes e compras.
 * Nunca registra dados pessoais de faturamento (CPF, telefone, endereço) nos logs.
 */
export class PurchasesController {
  constructor(
    private readonly listPackagesUseCase: ListCreditPackagesUseCase,
    private readonly createPurchaseUseCase: CreatePurchaseUseCase,
    private readonly getPurchaseUseCase: GetPurchaseUseCase,
    private readonly confirmPurchaseUseCase: ConfirmPurchaseUseCase,
    private readonly cancelPurchaseUseCase: CancelPurchaseUseCase,
    private readonly listPurchasesUseCase: ListPurchasesUseCase,
    private readonly manualGrantEnabled: boolean
  ) {}

  public listPackages = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
    await this.handle(res, 'listar os pacotes de créditos', async () => {
      const packages = await this.listPackagesUseCase.execute();
      res.status(200).json({
        packages: packages.map(serializePackage),
        manualGrantEnabled: this.manualGrantEnabled,
      });
    });
  };

  public list = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const query = statementQuerySchema.safeParse(req.query);
    if (!query.success) {
      res.status(400).json(formatValidationError(query.error));
      return;
    }
    await this.handle(res, 'listar as compras de créditos', async () => {
      const items = await this.listPurchasesUseCase.execute(req.user!.organizationId, query.data);
      res.status(200).json({
        purchases: items.map(({ purchase, effectiveStatus }) => serializePurchase(purchase, effectiveStatus)),
      });
    });
  };

  public create = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    await this.handle(res, 'iniciar a compra de créditos', async () => {
      const result = await this.createPurchaseUseCase.execute({
        organizationId: req.user!.organizationId,
        buyerId: req.user!.userId,
        packageId: req.body.packageId,
        billing: req.body.billing,
      });
      res.status(201).json({
        message: 'Compra iniciada. Pague o PIX e confirme quando concluir.',
        purchase: serializePurchase(result.purchase, result.purchase.status),
        instructions: serializeInstructions(result.instructions),
      });
    });
  };

  public getById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    await this.handle(res, 'consultar a compra de créditos', async () => {
      const result = await this.getPurchaseUseCase.execute({
        organizationId: req.user!.organizationId,
        purchaseId: req.params.id,
        requesterId: req.user!.userId,
        requesterRole: req.user!.organizationRole!,
      });
      res.status(200).json({
        purchase: serializePurchase(result.purchase, result.effectiveStatus),
        instructions: serializeInstructions(result.instructions),
      });
    });
  };

  public confirm = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    await this.handle(res, 'confirmar a compra de créditos', async () => {
      const result = await this.confirmPurchaseUseCase.execute({
        organizationId: req.user!.organizationId,
        purchaseId: req.params.id,
        actorId: req.user!.userId,
        actorRole: req.user!.organizationRole!,
      });
      res.status(200).json({
        message: 'Compra confirmada. Créditos adicionados à carteira.',
        purchase: serializePurchase(result.purchase, result.purchase.status),
        balance: result.balance,
        entry: result.entry,
      });
    });
  };

  public cancel = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    await this.handle(res, 'cancelar a compra de créditos', async () => {
      const cancelled = await this.cancelPurchaseUseCase.execute({
        organizationId: req.user!.organizationId,
        purchaseId: req.params.id,
        actorId: req.user!.userId,
        actorRole: req.user!.organizationRole!,
      });
      res.status(200).json({
        message: 'Compra cancelada.',
        purchase: serializePurchase(cancelled, cancelled.status),
      });
    });
  };

  private async handle(res: Response, action: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (err: any) {
      if (err instanceof BillingValidationError) {
        res.status(400).json({ error: err.message, fields: err.fields });
        return;
      }
      if (err instanceof CreditValidationError || err instanceof BalanceCeilingError) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err instanceof PurchaseAccessForbiddenError) {
        res.status(403).json({ error: err.message, code: 'FORBIDDEN_OPERATION' });
        return;
      }
      if (err instanceof PackageNotFoundError || err instanceof PurchaseNotFoundError) {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err instanceof PurchaseNotPendingError) {
        res.status(409).json({ error: err.message });
        return;
      }
      console.error(`Erro ao ${action}:`, err instanceof Error ? err.message : 'erro desconhecido');
      res.status(500).json({ error: `Não foi possível ${action}.` });
    }
  }
}
