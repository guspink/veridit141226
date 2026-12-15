import { EmailTemplateData } from '../../../domain/EmailMessage';
import { EmailTemplate } from './EmailTemplate';
import { emailLayout, escapeHtml, formatDateTimeBR } from './html';

type Data = EmailTemplateData['creditsGranted'];

/**
 * EM-02 (C05, ADR 8): confirmação de concessão manual de créditos na carteira da organização.
 * Separado do paymentConfirmed, que é exclusivo de compras de créditos (REQ 07).
 */
export const creditsGrantedTemplate: EmailTemplate<Data> = {
  subject: (data) =>
    `Créditos concedidos: +${data.amountCredits} ${data.amountCredits === 1 ? 'crédito' : 'créditos'} no Veridit`,

  text: (data) => {
    const plural = data.amountCredits === 1 ? 'crédito' : 'créditos';
    const saldoPlural = data.newBalance === 1 ? 'crédito' : 'créditos';
    return [
      `Olá, ${data.name}.`,
      '',
      `A concessão manual de créditos para a organização "${data.organizationName}" foi registrada em ${formatDateTimeBR(data.grantedAt)} (horário de Brasília).`,
      '',
      `Organização: ${data.organizationName}`,
      `Créditos concedidos: ${data.amountCredits} ${plural}`,
      `Saldo atual da organização: ${data.newBalance} ${saldoPlural}`,
      `Concedido por: ${data.name}`,
      `Motivo: ${data.note}`,
      '',
      `Acesse sua carteira no Veridit para consultar o extrato: ${data.walletUrl}`,
    ].join('\n');
  },

  html: (data) => {
    const plural = data.amountCredits === 1 ? 'crédito' : 'créditos';
    const saldoPlural = data.newBalance === 1 ? 'crédito' : 'créditos';
    return emailLayout(
      'Créditos concedidos',
      `<p style="margin:0 0 16px">Olá, ${escapeHtml(data.name)}.</p>
    <p style="margin:0 0 16px">Registramos uma concessão manual de créditos na carteira da organização
      <strong>${escapeHtml(data.organizationName)}</strong> em
      <strong>${escapeHtml(formatDateTimeBR(data.grantedAt))}</strong> (horário de Brasília).</p>
    <table style="width:100%;border-collapse:collapse;margin:0 0 20px;font-size:14px">
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Organização</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right">${escapeHtml(data.organizationName)}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Créditos concedidos</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right"><strong>+${data.amountCredits} ${plural}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Saldo atual</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right"><strong>${data.newBalance} ${saldoPlural}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Concedido por</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right">${escapeHtml(data.name)}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;color:#555">Motivo</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5e7eb;text-align:right">${escapeHtml(data.note)}</td>
      </tr>
    </table>
    <p style="margin:0"><a href="${escapeHtml(data.walletUrl)}" style="display:inline-block;padding:10px 18px;background:#111;color:#fff;text-decoration:none;font-size:13px;letter-spacing:0.06em;text-transform:uppercase">Abrir carteira no Veridit</a></p>`
    );
  },

  sensitiveFields: [],
};
