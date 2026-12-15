import { Pool } from 'pg';
import { BillingDetails } from '../domain/BillingDetails';
import { PurchaseNotPendingError } from '../domain/CreditErrors';
import { IPurchaseRepository } from '../domain/IPurchaseRepository';
import { Purchase } from '../domain/Purchase';

export const PURCHASE_COLUMNS = `
  id, organization_id, buyer_id, package_id, package_code, package_name,
  credits, price_per_credit_cents, total_cents,
  billing_name, billing_email, billing_phone, billing_cpf, billing_zip,
  billing_street, billing_number, billing_complement, billing_neighborhood,
  billing_city, billing_state,
  payment_method, status, confirmation_method, pix_txid, pix_copy_paste,
  expires_at, confirmed_by, approved_at, cancelled_by, cancelled_at,
  expired_at, billing_redacted_at, created_at, updated_at
`;

export function toPurchase(row: any): Purchase {
  return new Purchase({
    id: row.id,
    organizationId: row.organization_id,
    buyerId: row.buyer_id,
    packageSnapshot: {
      packageId: row.package_id,
      code: row.package_code,
      name: row.package_name,
      credits: Number(row.credits),
      pricePerCreditCents: Number(row.price_per_credit_cents),
      totalCents: Number(row.total_cents),
    },
    billing: BillingDetails.fromPersisted({
      fullName: row.billing_name,
      email: row.billing_email,
      phone: row.billing_phone ?? null,
      cpf: row.billing_cpf,
      zipCode: row.billing_zip ?? null,
      street: row.billing_street ?? null,
      number: row.billing_number ?? null,
      complement: row.billing_complement ?? null,
      neighborhood: row.billing_neighborhood ?? null,
      city: row.billing_city ?? null,
      state: row.billing_state ?? null,
    }),
    paymentMethod: row.payment_method,
    status: row.status,
    confirmationMethod: row.confirmation_method,
    pixTxId: row.pix_txid,
    pixCopyPaste: row.pix_copy_paste,
    expiresAt: new Date(row.expires_at),
    confirmedBy: row.confirmed_by ?? null,
    approvedAt: row.approved_at ? new Date(row.approved_at) : null,
    cancelledBy: row.cancelled_by ?? null,
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at) : null,
    expiredAt: row.expired_at ? new Date(row.expired_at) : null,
    billingRedactedAt: row.billing_redacted_at ? new Date(row.billing_redacted_at) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  });
}

/**
 * R4 (REQ 05/06, P5, SOLID — D e L): implementação PostgreSQL de compras de créditos.
 */
export class PostgresPurchaseRepository implements IPurchaseRepository {
  constructor(private readonly pool: Pool) {}

  public async create(purchase: Purchase): Promise<void> {
    await this.pool.query(
      `INSERT INTO creditos.purchases (
        id, organization_id, buyer_id, package_id, package_code, package_name,
        credits, price_per_credit_cents, total_cents,
        billing_name, billing_email, billing_phone, billing_cpf, billing_zip,
        billing_street, billing_number, billing_complement, billing_neighborhood,
        billing_city, billing_state,
        payment_method, status, confirmation_method, pix_txid, pix_copy_paste,
        expires_at, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9,
        $10, $11, $12, $13, $14,
        $15, $16, $17, $18,
        $19, $20,
        $21, $22, $23, $24, $25,
        $26, $27, $28
      )`,
      [
        purchase.id,
        purchase.organizationId,
        purchase.buyerId,
        purchase.packageSnapshot.packageId,
        purchase.packageSnapshot.code,
        purchase.packageSnapshot.name,
        purchase.packageSnapshot.credits,
        purchase.packageSnapshot.pricePerCreditCents,
        purchase.packageSnapshot.totalCents,
        purchase.billing.fullName,
        purchase.billing.email,
        purchase.billing.phone,
        purchase.billing.cpf,
        purchase.billing.zipCode,
        purchase.billing.street,
        purchase.billing.number,
        purchase.billing.complement,
        purchase.billing.neighborhood,
        purchase.billing.city,
        purchase.billing.state,
        purchase.paymentMethod,
        purchase.status,
        purchase.confirmationMethod,
        purchase.pixTxId,
        purchase.pixCopyPaste,
        purchase.expiresAt,
        purchase.createdAt,
        purchase.updatedAt,
      ]
    );
  }

  public async findByIdForOrganization(purchaseId: string, organizationId: string): Promise<Purchase | null> {
    const res = await this.pool.query(
      `SELECT ${PURCHASE_COLUMNS}
         FROM creditos.purchases
        WHERE id = $1 AND organization_id = $2`,
      [purchaseId, organizationId]
    );
    return res.rows.length === 0 ? null : toPurchase(res.rows[0]);
  }

  public async listByOrganization(
    organizationId: string,
    options: { limit: number; before?: string }
  ): Promise<Purchase[]> {
    const res = await this.pool.query(
      `SELECT ${PURCHASE_COLUMNS}
         FROM creditos.purchases p
        WHERE p.organization_id = $1
          AND ($3::text IS NULL OR (p.created_at, p.id) < (
                SELECT c.created_at, c.id FROM creditos.purchases c WHERE c.id = $3 AND c.organization_id = $1))
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT $2`,
      [organizationId, options.limit, options.before ?? null]
    );
    return res.rows.map(toPurchase);
  }

  public async cancelPending(
    purchaseId: string,
    organizationId: string,
    cancelledBy: string,
    now: Date
  ): Promise<Purchase | null> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query(
        `SELECT status, expires_at
           FROM creditos.purchases
          WHERE id = $1 AND organization_id = $2
          FOR UPDATE`,
        [purchaseId, organizationId]
      );
      if (existing.rows.length === 0) {
        await client.query('ROLLBACK');
        return null;
      }

      const row = existing.rows[0];
      if (row.status === 'APPROVED') {
        throw new PurchaseNotPendingError('Esta compra já foi confirmada e não pode ser cancelada.');
      }
      if (row.status === 'CANCELLED') {
        throw new PurchaseNotPendingError('Esta compra já foi cancelada.');
      }
      if (row.status === 'EXPIRED' || new Date(row.expires_at).getTime() <= now.getTime()) {
        throw new PurchaseNotPendingError('A compra expirou; faça uma nova.');
      }

      const updated = await client.query(
        `UPDATE creditos.purchases
            SET status = 'CANCELLED',
                cancelled_by = $3,
                cancelled_at = $4,
                updated_at = $4
          WHERE id = $1 AND organization_id = $2 AND status = 'PENDING'
          RETURNING ${PURCHASE_COLUMNS}`,
        [purchaseId, organizationId, cancelledBy, now]
      );
      await client.query('COMMIT');
      return toPurchase(updated.rows[0]);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  public async expirePending(now: Date): Promise<number> {
    const res = await this.pool.query(
      `UPDATE creditos.purchases
          SET status = 'EXPIRED',
              expired_at = $1,
              updated_at = $1
        WHERE status = 'PENDING' AND expires_at <= $1`,
      [now]
    );
    return res.rowCount ?? 0;
  }

  public async redactExpiredBilling(olderThan: Date, now: Date): Promise<number> {
    const res = await this.pool.query(
      `UPDATE creditos.purchases
          SET billing_phone = NULL,
              billing_zip = NULL,
              billing_street = NULL,
              billing_number = NULL,
              billing_complement = NULL,
              billing_neighborhood = NULL,
              billing_city = NULL,
              billing_state = NULL,
              billing_redacted_at = $2,
              updated_at = $2
        WHERE status IN ('CANCELLED', 'EXPIRED')
          AND billing_redacted_at IS NULL
          AND updated_at < $1`,
      [olderThan, now]
    );
    return res.rowCount ?? 0;
  }
}
