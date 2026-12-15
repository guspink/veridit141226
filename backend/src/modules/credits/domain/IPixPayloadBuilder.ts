export interface PixPayloadInput {
  pixKey: string;
  merchantName: string;
  merchantCity: string;
  amountCents: number;
  txId: string;
}

/**
 * R4 (REQ 06, SOLID — S): gera o payload EMV (BR Code) do PIX estático.
 */
export interface IPixPayloadBuilder {
  build(input: PixPayloadInput): string;
}
