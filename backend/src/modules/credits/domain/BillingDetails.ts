import { isValidCpf, normalizeCpf } from '../../../shared/domain/cpf';
import { BillingValidationError } from './CreditErrors';

export const BRAZILIAN_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

const VALID_STATE_SET = new Set<string>(BRAZILIAN_STATES);
const CPF_FORMAT = /^(\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/;
const ZIP_FORMAT = /^(\d{8}|\d{5}-\d{3})$/;
const PHONE_CHARS = /^[\d\s()-]+$/;
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface BillingDetailsInput {
  fullName: unknown;
  email: unknown;
  phone: unknown;
  cpf: unknown;
  zipCode: unknown;
  street: unknown;
  number: unknown;
  complement?: unknown;
  neighborhood: unknown;
  city: unknown;
  state: unknown;
}

export interface BillingDetailsProps {
  fullName: string;
  email: string;
  phone: string | null;
  cpf: string;
  zipCode: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
}

function readRequiredString(
  raw: unknown,
  field: string,
  label: string,
  maxLength: number,
  fields: Record<string, string>,
  messages: string[]
): string {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    const msg = `Informe ${label}.`;
    fields[field] = msg;
    messages.push(msg);
    return '';
  }
  const trimmed = raw.trim();
  if (trimmed.length > maxLength) {
    const msg = `${label.charAt(0).toUpperCase() + label.slice(1)} deve ter no máximo ${maxLength} caracteres.`;
    fields[field] = msg;
    messages.push(msg);
    return '';
  }
  return trimmed;
}

/**
 * R4 (Apêndice A, SOLID — S): objeto de valor que valida e normaliza os dados de faturamento
 * exigidos na compra de créditos. CPF, CEP e telefone são armazenados só com dígitos.
 */
export class BillingDetails {
  public readonly fullName: string;
  public readonly email: string;
  public readonly phone: string | null;
  public readonly cpf: string;
  public readonly zipCode: string | null;
  public readonly street: string | null;
  public readonly number: string | null;
  public readonly complement: string | null;
  public readonly neighborhood: string | null;
  public readonly city: string | null;
  public readonly state: string | null;

  private constructor(props: BillingDetailsProps) {
    this.fullName = props.fullName;
    this.email = props.email;
    this.phone = props.phone;
    this.cpf = props.cpf;
    this.zipCode = props.zipCode;
    this.street = props.street;
    this.number = props.number;
    this.complement = props.complement;
    this.neighborhood = props.neighborhood;
    this.city = props.city;
    this.state = props.state;
  }

  /** Reconstrói dados já persistidos no banco (incluindo registros redigidos pela LGPD). */
  public static fromPersisted(props: BillingDetailsProps): BillingDetails {
    return new BillingDetails(props);
  }

  /** Valida e normaliza uma entrada vinda da API. Lança BillingValidationError se inválida. */
  public static create(input: BillingDetailsInput): BillingDetails {
    const fields: Record<string, string> = {};
    const messages: string[] = [];

    const fullName = readRequiredString(input.fullName, 'fullName', 'o nome completo', 255, fields, messages);

    let email = readRequiredString(input.email, 'email', 'o e-mail', 255, fields, messages);
    if (email && !EMAIL_FORMAT.test(email)) {
      const msg = 'Informe um e-mail válido.';
      fields.email = msg;
      messages.push(msg);
    } else if (email) {
      email = email.toLowerCase();
    }

    let phone = '';
    if (typeof input.phone !== 'string' || input.phone.trim().length === 0) {
      const msg = 'Informe o telefone.';
      fields.phone = msg;
      messages.push(msg);
    } else {
      const rawPhone = input.phone.trim();
      const digits = rawPhone.replace(/\D/g, '');
      if (!PHONE_CHARS.test(rawPhone) || (digits.length !== 10 && digits.length !== 11)) {
        const msg = 'Informe um telefone válido com DDD (10 ou 11 dígitos).';
        fields.phone = msg;
        messages.push(msg);
      } else {
        phone = digits;
      }
    }

    let cpf = '';
    if (typeof input.cpf !== 'string' || input.cpf.trim().length === 0) {
      const msg = 'Informe o CPF.';
      fields.cpf = msg;
      messages.push(msg);
    } else {
      const rawCpf = input.cpf.trim();
      if (!CPF_FORMAT.test(rawCpf) || !isValidCpf(rawCpf)) {
        const msg = 'CPF inválido: confira os dígitos.';
        fields.cpf = msg;
        messages.push(msg);
      } else {
        cpf = normalizeCpf(rawCpf);
      }
    }

    let zipCode = '';
    if (typeof input.zipCode !== 'string' || input.zipCode.trim().length === 0) {
      const msg = 'Informe o CEP.';
      fields.zipCode = msg;
      messages.push(msg);
    } else {
      const rawZip = input.zipCode.trim();
      if (!ZIP_FORMAT.test(rawZip)) {
        const msg = 'Informe um CEP válido com 8 dígitos.';
        fields.zipCode = msg;
        messages.push(msg);
      } else {
        zipCode = rawZip.replace(/\D/g, '');
      }
    }

    const street = readRequiredString(input.street, 'street', 'o endereço', 255, fields, messages);
    const number = readRequiredString(input.number, 'number', 'o número', 30, fields, messages);

    let complement: string | null = null;
    if (input.complement !== undefined && input.complement !== null) {
      if (typeof input.complement !== 'string') {
        const msg = 'O complemento deve ser um texto.';
        fields.complement = msg;
        messages.push(msg);
      } else {
        const trimmed = input.complement.trim();
        if (trimmed.length > 120) {
          const msg = 'O complemento deve ter no máximo 120 caracteres.';
          fields.complement = msg;
          messages.push(msg);
        } else {
          complement = trimmed.length > 0 ? trimmed : null;
        }
      }
    }

    const neighborhood = readRequiredString(input.neighborhood, 'neighborhood', 'o bairro', 120, fields, messages);
    const city = readRequiredString(input.city, 'city', 'a cidade', 120, fields, messages);

    let state = '';
    if (typeof input.state !== 'string' || input.state.trim().length === 0) {
      const msg = 'Informe o estado (UF).';
      fields.state = msg;
      messages.push(msg);
    } else {
      const uf = input.state.trim().toUpperCase();
      if (!VALID_STATE_SET.has(uf)) {
        const msg = 'Informe uma UF brasileira válida (ex.: BA, SP).';
        fields.state = msg;
        messages.push(msg);
      } else {
        state = uf;
      }
    }

    if (messages.length > 0) {
      throw new BillingValidationError(messages.join(' '), fields);
    }

    return new BillingDetails({
      fullName,
      email,
      phone,
      cpf,
      zipCode,
      street,
      number,
      complement,
      neighborhood,
      city,
      state,
    });
  }
}
