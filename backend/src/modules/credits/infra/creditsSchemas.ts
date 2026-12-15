import { z } from 'zod';
import { MAX_GRANT_AMOUNT, NOTE_MAX_LENGTH, NOTE_MIN_LENGTH } from '../domain/LedgerEntry';
import { DEFAULT_STATEMENT_LIMIT, MAX_STATEMENT_LIMIT } from '../usecases/ListStatementUseCase';

/** E-06 (D89): concessão de créditos. */
export const grantCreditsSchema = z
  .object({
    amount: z
      .number({ required_error: 'Informe a quantidade de créditos.', invalid_type_error: 'A quantidade deve ser um número.' })
      .int('A quantidade deve ser um número inteiro.')
      .min(1, 'A quantidade deve ser de pelo menos 1 crédito.')
      .max(MAX_GRANT_AMOUNT, `A quantidade deve ser de no máximo ${MAX_GRANT_AMOUNT} créditos.`),
    note: z
      .string({ required_error: 'Informe o motivo da concessão.', invalid_type_error: 'O motivo deve ser um texto.' })
      .trim()
      .min(NOTE_MIN_LENGTH, `Informe o motivo da concessão (pelo menos ${NOTE_MIN_LENGTH} caracteres).`)
      .max(NOTE_MAX_LENGTH, `O motivo deve ter no máximo ${NOTE_MAX_LENGTH} caracteres.`),
  })
  .strict();

/** E-06 (D90) + R4: paginação de extrato e compras pela query string. */
export const statementQuerySchema = z
  .object({
    limit: z.coerce
      .number({ invalid_type_error: 'O limite deve ser um número.' })
      .int('O limite deve ser um número inteiro.')
      .min(1, 'O limite deve ser de pelo menos 1.')
      .max(MAX_STATEMENT_LIMIT, `O limite deve ser de no máximo ${MAX_STATEMENT_LIMIT}.`)
      .default(DEFAULT_STATEMENT_LIMIT),
    before: z.string().uuid('O cursor "before" é inválido.').optional(),
  })
  .strict();

/** R4 (REQ 05, Apêndice A): validação estrutural da criação de compra; regras semânticas ficam em BillingDetails. */
export const createPurchaseSchema = z
  .object({
    packageId: z
      .string({ required_error: 'Selecione um pacote de créditos.', invalid_type_error: 'O pacote deve ser um texto.' })
      .trim()
      .min(1, 'Selecione um pacote de créditos.'),
    billing: z
      .object({
        fullName: z.unknown(),
        email: z.unknown(),
        phone: z.unknown(),
        cpf: z.unknown(),
        zipCode: z.unknown(),
        street: z.unknown(),
        number: z.unknown(),
        complement: z.unknown().optional(),
        neighborhood: z.unknown(),
        city: z.unknown(),
        state: z.unknown(),
      })
      .strict(),
  })
  .strict();
