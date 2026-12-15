import { CreditPackage } from '../domain/CreditPackage';
import { ICreditPackageCatalog } from '../domain/ICreditPackageCatalog';

/**
 * R4 (REQ 05, SOLID — S e D): lista os pacotes de créditos ativos disponíveis para compra.
 */
export class ListCreditPackagesUseCase {
  constructor(private readonly catalog: ICreditPackageCatalog) {}

  public async execute(): Promise<CreditPackage[]> {
    return this.catalog.listActive();
  }
}
