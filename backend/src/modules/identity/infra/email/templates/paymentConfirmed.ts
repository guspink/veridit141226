import { EmailTemplateData } from '../../../domain/EmailMessage';
import { EmailTemplate } from './EmailTemplate';
import { emailLayout, escapeHtml, formatDateTimeBR } from './html';

type Data = EmailTemplateData['paymentConfirmed'];

function formatCurrencyBRL(cents: number): string {
  const reais = (cents / 100).toFixed(2).replace('.', ',');
  return `R$ ${reais}`;
}

function describeConfirmationMethod(method: Data['confirmationMethod']): string {
  return method === 'SELF_DECLARED' ? 'Pagamento declarado pelo comprador' : method;
}

/**
 * REQ 07 (C05, ADR 8, P6): confirmação de compra de créditos aprovada na carteira.
 * Sem anexos e sem links públicos para download — direciona apenas ao Portal Web autenticado.
 */
export const paymentConfirmedTemplate: EmailTemplate<Data> = {
  subject: (data) =>
    `Compra confirmada (${data.purchaseNumber}): +${data.amountCredits} ${data.amountCredits === 1 ? 'crédito' : 'créditos'} no Veridit`,

  text: (data) => {
    const plural = data.amountCredits === 1 ? 'crédito' : 'créditos';
    const saldoPlural = data.newBalance === 1 ? 'crédito' : 'créditos';
    const valor = formatCurrencyBRL(data.totalCents);
    const confirmacao = describeConfirmationMethod(data.confirmationMethod);
    return [
      `Olá, ${data.name}.`,
      '',
      `A compra ${data.purchaseNumber} foi confirmada em ${formatDateTimeBR(data.confirmedAt)} (horário de Brasília).`,
      '',
      `Compra: ${data.purchaseNumber}`,
      `Pacote: ${data.packageName}`,
      `Créditos adicionados: ${data.amountCredits} ${plural}`,
      `Valor: ${valor}`,
      `Saldo atual da organização: ${data.newBalance} ${saldoPlural}`,
      `Forma de confirmação: ${confirmacao}`,
      '',
      `Acesse sua carteira no Veridit para consultar o extrato: ${data.walletUrl}`,
    ].join('\n');
  },

  html: (data) => {
    const plural = data.amountCredits === 1 ? 'crédito' : 'créditos';
    const saldoPlural = data.newBalance === 1 ? 'crédito' : 'créditos';
    const valor = formatCurrencyBRL(data.totalCents);
    const confirmacao = describeConfirmationMethod(data.confirmationMethod);
    return emailLayout(
      'Pagamento confirmado',
      `<p style="margin:0 0 16px">Olá, ${escapeHtml(data.name)}.</p>
    <p style="margin:0 0 16px">Confirmamos a compra de créditos <strong>${escapeHtml(data.purchaseNumber)}</strong> na carteira da sua organização em
      <strong>${escapeHtml(formatDateTimeBR(data.confirmedAt))}</strong> (horário de Brasília).</p>
    <table style="width:100%;border-collapse:collapse;margin:0 0 20px;font-size:14px">
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Número da compra</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right;font-family:monospace">${escapeHtml(data.purchaseNumber)}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Pacote</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right">${escapeHtml(data.packageName)}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Créditos adicionados</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right"><strong>+${data.amountCredits} ${plural}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Valor</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right"><strong>${escapeHtml(valor)}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Saldo atual</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right"><strong>${data.newBalance} ${saldoPlural}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Confirmação</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right">${escapeHtml(confirmacao)}</td>
      </tr>
    </table>
    <p style="margin:0"><a href="${escapeHtml(data.walletUrl)}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;text-decoration:none;font-size:13px;letter-spacing:0.06em;text-transform:uppercase">Abrir carteira no Veridit</a></p>`
    );
  },

  sensitiveFields: [],
};
