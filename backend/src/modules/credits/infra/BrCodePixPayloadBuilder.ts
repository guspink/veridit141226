import { IPixPayloadBuilder, PixPayloadInput } from '../domain/IPixPayloadBuilder';

function tlv(id: string, value: string): string {
  const length = String(value.length).padStart(2, '0');
  return `${id}${length}${value}`;
}

/** Remove acentos e caracteres fora da faixa ASCII imprimível exigida pelo EMV BR Code. */
export function sanitizeBrCodeText(value: string, maxLength: number): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Calcula o CRC16-CCITT (polinômio 0x1021, valor inicial 0xFFFF) conforme especificação
 * EMV / BR Code do Banco Central do Brasil.
 */
export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * R4 (REQ 06, P4, SOLID — S): gera o payload EMV do PIX estático (BR Code) com os campos
 * padronizados pelo Banco Central (00, 26, 52, 53=986, 54, 58=BR, 59, 60, 62/05 e 63 CRC16).
 */
export class BrCodePixPayloadBuilder implements IPixPayloadBuilder {
  public build(input: PixPayloadInput): string {
    const pixKey = input.pixKey.trim();
    if (!pixKey || pixKey.length > 77) {
      throw new Error('Chave PIX inválida para geração do BR Code.');
    }

    const merchantName = sanitizeBrCodeText(input.merchantName, 25);
    if (!merchantName) {
      throw new Error('Nome do recebedor PIX inválido para geração do BR Code.');
    }

    const merchantCity = sanitizeBrCodeText(input.merchantCity, 15);
    if (!merchantCity) {
      throw new Error('Cidade do recebedor PIX inválida para geração do BR Code.');
    }

    if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
      throw new Error('Valor em centavos deve ser um inteiro positivo para geração do BR Code.');
    }

    const txId = input.txId.trim();
    if (!/^[A-Za-z0-9]{1,25}$/.test(txId)) {
      throw new Error('O identificador da transação PIX (txId) deve ter de 1 a 25 caracteres alfanuméricos.');
    }

    const amount = (input.amountCents / 100).toFixed(2);
    const merchantAccountInfo = tlv('00', 'br.gov.bcb.pix') + tlv('01', pixKey);
    const additionalData = tlv('05', txId);

    const payloadWithoutCrc =
      tlv('00', '01') +
      tlv('26', merchantAccountInfo) +
      tlv('52', '0000') +
      tlv('53', '986') +
      tlv('54', amount) +
      tlv('58', 'BR') +
      tlv('59', merchantName) +
      tlv('60', merchantCity) +
      tlv('62', additionalData) +
      '6304';

    return payloadWithoutCrc + crc16Ccitt(payloadWithoutCrc);
  }
}
