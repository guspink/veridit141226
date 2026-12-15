/**
 * CPF (D62): guardado só com os 11 dígitos, para que "123.456.789-09" e "12345678909"
 * sejam o mesmo CPF. Reexporta a validação pura de shared/domain para preservar os
 * contratos do módulo de identidade sem duplicação.
 */
export { isValidCpf, normalizeCpf } from '../../../shared/domain/cpf';
