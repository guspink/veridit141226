/** E-06 (D88): saldo insuficiente. A captura (E-07) não começa. */
export class InsufficientCreditsError extends Error {
  constructor(
    public readonly required: number,
    public readonly balance: number
  ) {
    super(
      `Saldo insuficiente: a captura custa ${required} crédito${required === 1 ? '' : 's'} ` +
        `e a organização tem ${balance}. Peça créditos ao administrador da organização.`
    );
    this.name = 'InsufficientCreditsError';
  }
}

/** A reserva não existe nesta carteira, ou já foi confirmada ou estornada. */
export class ReservationNotOpenError extends Error {
  constructor() {
    super('A reserva de créditos não existe ou já foi concluída.');
    this.name = 'ReservationNotOpenError';
  }
}

/** Já há uma reserva aberta para o registro, ou a captura dele já foi cobrada (D64). */
export class CaptureAlreadyReservedError extends Error {
  constructor() {
    super('A captura deste registro já tem créditos reservados ou já foi cobrada.');
    this.name = 'CaptureAlreadyReservedError';
  }
}

/** Dados inválidos numa concessão (valor fora dos limites, motivo vazio). */
export class CreditValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CreditValidationError';
  }
}

/** R4 (REQ 05): pacote de créditos inexistente ou inativo. */
export class PackageNotFoundError extends Error {
  constructor() {
    super('Pacote de créditos não encontrado ou indisponível.');
    this.name = 'PackageNotFoundError';
  }
}

/** R4 (REQ 05/06): compra não encontrada ou de outra organização (padrão D02: 404). */
export class PurchaseNotFoundError extends Error {
  constructor() {
    super('Compra de créditos não encontrada.');
    this.name = 'PurchaseNotFoundError';
  }
}

/** R4 (Apêndice A): dados de faturamento inválidos. */
export class BillingValidationError extends Error {
  constructor(
    message: string,
    public readonly fields: Record<string, string> = {}
  ) {
    super(message);
    this.name = 'BillingValidationError';
  }
}

/** R4 (REQ 06): tentativa de confirmar ou cancelar compra que não está mais pendente. */
export class PurchaseNotPendingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PurchaseNotPendingError';
  }
}

/** D89: operação ultrapassaria o teto máximo do saldo da carteira. */
export class BalanceCeilingError extends Error {
  constructor(currentBalance: number, maxBalance: number) {
    super(`A carteira tem ${currentBalance} créditos e não pode passar de ${maxBalance}.`);
    this.name = 'BalanceCeilingError';
  }
}
