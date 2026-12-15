import { Pool } from 'pg';
import { CreditPackage } from '../domain/CreditPackage';
import { ICreditPackageCatalog } from '../domain/ICreditPackageCatalog';

const PACKAGE_COLUMNS = 'id, code, name, credits, price_per_credit_cents, benefits, active';

function toCreditPackage(row: any): CreditPackage {
  return new CreditPackage({
    id: row.id,
    code: row.code,
    name: row.name,
    credits: Number(row.credits),
    pricePerCreditCents: Number(row.price_per_credit_cents),
    benefits: Array.isArray(row.benefits) ? row.benefits.map(String) : [],
    active: Boolean(row.active),
  });
}

/**
 * R4 (REQ 05, SOLID — D e L): implementação PostgreSQL do catálogo de pacotes de crédito.
 */
export class PostgresCreditPackageCatalog implements ICreditPackageCatalog {
  constructor(private readonly pool: Pool) {}

  public async listActive(): Promise<CreditPackage[]> {
    const res = await this.pool.query(
      `SELECT ${PACKAGE_COLUMNS}
         FROM creditos.credit_packages
        WHERE active = true
        ORDER BY sort_order ASC, credits ASC`
    );
    return res.rows.map(toCreditPackage);
  }

  public async findById(packageId: string): Promise<CreditPackage | null> {
    const res = await this.pool.query(
      `SELECT ${PACKAGE_COLUMNS}
         FROM creditos.credit_packages
        WHERE id = $1`,
      [packageId]
    );
    return res.rows.length === 0 ? null : toCreditPackage(res.rows[0]);
  }
}
