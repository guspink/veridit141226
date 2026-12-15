import { apiRequest } from './api';

export type PurchaseStatus = 'PENDING' | 'APPROVED' | 'CANCELLED' | 'EXPIRED';

export interface CreditPackageDto {
  id: string;
  code: string;
  name: string;
  credits: number;
  pricePerCreditCents: number;
  totalCents: number;
  benefits: string[];
}

export interface CreditPackagesResponse {
  packages: CreditPackageDto[];
  manualGrantEnabled: boolean;
}

export interface BillingFormValues {
  fullName: string;
  email: string;
  phone: string;
  cpf: string;
  zipCode: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface PurchaseDto {
  id: string;
  purchaseNumber: string;
  organizationId: string;
  buyerId: string;
  package: {
    packageId: string;
    code: string;
    name: string;
    credits: number;
    pricePerCreditCents: number;
    totalCents: number;
  };
  billing: {
    fullName: string;
    email: string;
    redacted: boolean;
    city: string | null;
    state: string | null;
  };
  paymentMethod: 'PIX';
  status: PurchaseStatus;
  confirmationMethod: 'SELF_DECLARED';
  pixTxId: string;
  expiresAt: string;
  approvedAt: string | null;
  cancelledAt: string | null;
  expiredAt: string | null;
  createdAt: string;
}

export interface PaymentInstructionsDto {
  method: 'PIX';
  txId: string;
  copyPasteCode: string;
  qrCodeDataUrl: string;
}

export interface PurchaseResponse {
  message?: string;
  purchase: PurchaseDto;
  instructions: PaymentInstructionsDto | null;
}

export interface ConfirmPurchaseResponse {
  message: string;
  purchase: PurchaseDto;
  balance: number;
}

export const BRAZILIAN_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

const VALID_STATE_SET = new Set<string>(BRAZILIAN_STATES);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Formata centavos em reais (ex.: 5000 -> "R$ 50,00"). */
export function formatCurrencyBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Aplica máscara 000.000.000-00 enquanto o usuário digita. */
export function maskCpf(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

/** Aplica máscara 00000-000 no CEP. */
export function maskZipCode(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

/** Aplica máscara (00) 0000-0000 ou (00) 00000-0000 no telefone. */
export function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** Valida dígitos verificadores do CPF (módulo 11). */
export function isValidCpfDigits(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const checkDigit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(digits[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return checkDigit(9) === Number(digits[9]) && checkDigit(10) === Number(digits[10]);
}

export type BillingValidationResult =
  | { ok: true; billing: BillingFormValues }
  | { ok: false; error: string };

/** Valida os campos do faturamento (Apêndice A) no cliente antes de enviar para a API. */
export function validateBillingForm(input: BillingFormValues): BillingValidationResult {
  const fullName = input.fullName.trim();
  const email = input.email.trim();
  const cpfDigits = input.cpf.replace(/\D/g, '');
  const phoneDigits = input.phone.replace(/\D/g, '');
  const zipDigits = input.zipCode.replace(/\D/g, '');
  const street = input.street.trim();
  const number = input.number.trim();
  const complement = input.complement.trim();
  const neighborhood = input.neighborhood.trim();
  const city = input.city.trim();
  const state = input.state.trim().toUpperCase();

  if (!fullName) return { ok: false, error: 'Informe o nome completo.' };
  if (!EMAIL_PATTERN.test(email)) return { ok: false, error: 'Informe um e-mail válido.' };
  if (!isValidCpfDigits(cpfDigits)) return { ok: false, error: 'CPF inválido: confira os dígitos.' };
  if (phoneDigits.length !== 10 && phoneDigits.length !== 11) {
    return { ok: false, error: 'Informe um telefone válido com DDD (10 ou 11 dígitos).' };
  }
  if (!/^\d{8}$/.test(zipDigits)) return { ok: false, error: 'Informe um CEP válido com 8 dígitos.' };
  if (!street) return { ok: false, error: 'Informe o endereço.' };
  if (!number) return { ok: false, error: 'Informe o número.' };
  if (!neighborhood) return { ok: false, error: 'Informe o bairro.' };
  if (!city) return { ok: false, error: 'Informe a cidade.' };
  if (!VALID_STATE_SET.has(state)) return { ok: false, error: 'Selecione uma UF válida.' };

  return {
    ok: true,
    billing: {
      fullName,
      email,
      phone: phoneDigits,
      cpf: cpfDigits,
      zipCode: zipDigits,
      street,
      number,
      complement,
      neighborhood,
      city,
      state,
    },
  };
}

export interface PaymentViewState {
  effectiveStatus: PurchaseStatus;
  remainingMs: number;
  countdownLabel: string;
  isPending: boolean;
  canAct: boolean;
}

/** D104: calcula o estado visível e a contagem regressiva da Tela 10 sem depender do DOM. */
export function derivePaymentViewState(
  purchase: Pick<PurchaseDto, 'status' | 'expiresAt'>,
  nowMs: number,
  busy = false
): PaymentViewState {
  const expiresAtMs = new Date(purchase.expiresAt).getTime();
  const remainingMs = Math.max(0, expiresAtMs - nowMs);
  const expiredByClock = purchase.status === 'PENDING' && remainingMs === 0;
  const effectiveStatus: PurchaseStatus = expiredByClock ? 'EXPIRED' : purchase.status;
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const countdownLabel = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isPending = effectiveStatus === 'PENDING';

  return {
    effectiveStatus,
    remainingMs,
    countdownLabel,
    isPending,
    canAct: isPending && !busy,
  };
}

export async function fetchCreditPackages(): Promise<CreditPackagesResponse> {
  return apiRequest('/credits/packages');
}

export async function createCreditPurchase(
  packageId: string,
  billing: BillingFormValues
): Promise<PurchaseResponse> {
  return apiRequest('/credits/purchases', {
    method: 'POST',
    body: JSON.stringify({ packageId, billing }),
  });
}

export async function fetchCreditPurchase(purchaseId: string): Promise<PurchaseResponse> {
  return apiRequest(`/credits/purchases/${purchaseId}`);
}

export async function confirmCreditPurchase(purchaseId: string): Promise<ConfirmPurchaseResponse> {
  return apiRequest(`/credits/purchases/${purchaseId}/confirm`, {
    method: 'POST',
  });
}

export async function cancelCreditPurchase(purchaseId: string): Promise<{ message: string; purchase: PurchaseDto }> {
  return apiRequest(`/credits/purchases/${purchaseId}/cancel`, {
    method: 'POST',
  });
}
