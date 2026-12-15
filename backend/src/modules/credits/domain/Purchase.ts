import { BillingDetails } from './BillingDetails';
import { CreditPackageCode } from './CreditPackage';

export type PurchaseStatus = 'PENDING' | 'APPROVED' | 'CANCELLED' | 'EXPIRED';
export type PaymentMethod = 'PIX';
export type ConfirmationMethod = 'SELF_DECLARED';

export interface PurchasePackageSnapshot {
  packageId: string;
  code: CreditPackageCode;
  name: string;
  credits: number;
  pricePerCreditCents: number;
  totalCents: number;
}

export interface PurchaseProps {
  id: string;
  organizationId: string;
  buyerId: string;
  packageSnapshot: PurchasePackageSnapshot;
  billing: BillingDetails;
  paymentMethod: PaymentMethod;
  status: PurchaseStatus;
  confirmationMethod: ConfirmationMethod;
  pixTxId: string;
  pixCopyPaste: string;
  expiresAt: Date;
  confirmedBy?: string | null;
  approvedAt?: Date | null;
  cancelledBy?: string | null;
  cancelledAt?: Date | null;
  expiredAt?: Date | null;
  billingRedactedAt?: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * R4 (REQ 05/06, SOLID — S): entidade de compra de créditos com snapshot imutável do pacote,
 * dados de faturamento e ciclo de vida a partir de PENDING (APPROVED, CANCELLED ou EXPIRED).
 */
export class Purchase {
  public readonly id: string;
  public readonly organizationId: string;
  public readonly buyerId: string;
  public readonly packageSnapshot: PurchasePackageSnapshot;
  public readonly billing: BillingDetails;
  public readonly paymentMethod: PaymentMethod;
  public readonly status: PurchaseStatus;
  public readonly confirmationMethod: ConfirmationMethod;
  public readonly pixTxId: string;
  public readonly pixCopyPaste: string;
  public readonly expiresAt: Date;
  public readonly confirmedBy: string | null;
  public readonly approvedAt: Date | null;
  public readonly cancelledBy: string | null;
  public readonly cancelledAt: Date | null;
  public readonly expiredAt: Date | null;
  public readonly billingRedactedAt: Date | null;
  public readonly createdAt: Date;
  public readonly updatedAt: Date;

  constructor(props: PurchaseProps) {
    this.id = props.id;
    this.organizationId = props.organizationId;
    this.buyerId = props.buyerId;
    this.packageSnapshot = { ...props.packageSnapshot };
    this.billing = props.billing;
    this.paymentMethod = props.paymentMethod;
    this.status = props.status;
    this.confirmationMethod = props.confirmationMethod;
    this.pixTxId = props.pixTxId;
    this.pixCopyPaste = props.pixCopyPaste;
    this.expiresAt = props.expiresAt;
    this.confirmedBy = props.confirmedBy ?? null;
    this.approvedAt = props.approvedAt ?? null;
    this.cancelledBy = props.cancelledBy ?? null;
    this.cancelledAt = props.cancelledAt ?? null;
    this.expiredAt = props.expiredAt ?? null;
    this.billingRedactedAt = props.billingRedactedAt ?? null;
    this.createdAt = props.createdAt ?? new Date();
    this.updatedAt = props.updatedAt ?? new Date();
  }

  /** Número legível da compra exibido em e-mails, extrato e comprovante. */
  public get purchaseNumber(): string {
    return `COMP-${this.id.slice(0, 8).toUpperCase()}`;
  }

  /** Indica se a compra está expirada no instante informado. */
  public isExpired(now: Date = new Date()): boolean {
    if (this.status === 'EXPIRED') return true;
    return this.status === 'PENDING' && this.expiresAt.getTime() <= now.getTime();
  }

  /** Status efetivo na consulta: uma compra PENDING vencida é exibida como EXPIRED. */
  public effectiveStatus(now: Date = new Date()): PurchaseStatus {
    if (this.status === 'PENDING' && this.expiresAt.getTime() <= now.getTime()) {
      return 'EXPIRED';
    }
    return this.status;
  }
}
