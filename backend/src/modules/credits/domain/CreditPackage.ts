export type CreditPackageCode = 'BASIC' | 'MEDIUM' | 'PREMIUM' | string;

export interface CreditPackageProps {
  id: string;
  code: CreditPackageCode;
  name: string;
  credits: number;
  pricePerCreditCents: number;
  benefits: readonly string[];
  active: boolean;
}

/**
 * R4 (REQ 05, Apêndice A, SOLID — S): representa um pacote de créditos ofertado pelo catálogo.
 * Mantém valores monetários em centavos para evitar erro de ponto flutuante.
 */
export class CreditPackage {
  public readonly id: string;
  public readonly code: CreditPackageCode;
  public readonly name: string;
  public readonly credits: number;
  public readonly pricePerCreditCents: number;
  public readonly benefits: readonly string[];
  public readonly active: boolean;

  constructor(props: CreditPackageProps) {
    this.id = props.id;
    this.code = props.code;
    this.name = props.name;
    this.credits = props.credits;
    this.pricePerCreditCents = props.pricePerCreditCents;
    this.benefits = [...props.benefits];
    this.active = props.active;
  }

  public get totalCents(): number {
    return this.credits * this.pricePerCreditCents;
  }
}
