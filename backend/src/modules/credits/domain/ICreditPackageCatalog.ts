import { CreditPackage } from './CreditPackage';

/**
 * R4 (REQ 05, SOLID — I e D): porta somente de leitura do catálogo de pacotes de crédito.
 */
export interface ICreditPackageCatalog {
  listActive(): Promise<CreditPackage[]>;
  findById(packageId: string): Promise<CreditPackage | null>;
}
