/**
 * Validação pura de CPF compartilhada entre módulos (identidade e créditos).
 * Mantém apenas os 11 dígitos na normalização e valida dígitos verificadores (módulo 11).
 */
export function normalizeCpf(cpf: string): string {
  return cpf.replace(/\D/g, '');
}

/** Dígitos verificadores (módulo 11). Recusa também os de dígitos repetidos (000.000.000-00). */
export function isValidCpf(cpf: string): boolean {
  const digits = normalizeCpf(cpf);
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const checkDigit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(digits[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return checkDigit(9) === Number(digits[9]) && checkDigit(10) === Number(digits[10]);
}
