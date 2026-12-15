import { describe, expect, it } from 'vitest';
import { renderEmail, stripSensitiveData } from '../../../src/modules/identity/infra/email/templates';

describe('Template paymentConfirmed (REQ 07, ADR 8, P6)', () => {
  it('renderiza assunto, texto e HTML com número da compra, pacote, valor, saldo e confirmação declarada', () => {
    const rendered = renderEmail({
      to: 'advogado@veridit.local',
      template: 'paymentConfirmed',
      data: {
        name: 'Dra. Ana <Silva>',
        purchaseNumber: 'COMP-1234ABCD',
        packageName: 'Médio',
        amountCredits: 50,
        totalCents: 22500,
        newBalance: 65,
        confirmationMethod: 'SELF_DECLARED',
        confirmedAt: '2026-12-10T15:00:00.000Z',
        walletUrl: 'http://localhost:3000/carteira',
      },
    });

    expect(rendered.to).toBe('advogado@veridit.local');
    expect(rendered.subject).toContain('COMP-1234ABCD');
    expect(rendered.subject).toContain('+50 créditos');
    expect(rendered.text).toContain('COMP-1234ABCD');
    expect(rendered.text).toContain('Médio');
    expect(rendered.text).toContain('R$ 225,00');
    expect(rendered.text).toContain('50 créditos');
    expect(rendered.text).toContain('65 créditos');
    expect(rendered.text).toContain('Pagamento declarado pelo comprador');
    expect(rendered.text).toContain('http://localhost:3000/carteira');
    expect(rendered.html).toContain('Dra. Ana &lt;Silva&gt;');
    expect(rendered.html).toContain('Abrir carteira no Veridit');
  });

  it('usa singular para 1 crédito e mantém histórico sem remoção de dados não sensíveis', () => {
    const data = {
      name: 'Carlos',
      purchaseNumber: 'COMP-00000001',
      packageName: 'Teste',
      amountCredits: 1,
      totalCents: 500,
      newBalance: 1,
      confirmationMethod: 'SELF_DECLARED' as const,
      confirmedAt: '2026-12-10T15:00:00.000Z',
      walletUrl: 'http://localhost:3000/carteira',
    };

    const rendered = renderEmail({ to: 'c@v.local', template: 'paymentConfirmed', data });
    expect(rendered.subject).toContain('+1 crédito ');
    expect(stripSensitiveData('paymentConfirmed', data)).toEqual(data);
  });
});

describe('Template creditsGranted (EM-02)', () => {
  it('renderiza concessão manual separada de compra, escapando HTML', () => {
    const rendered = renderEmail({
      to: 'admin@veridit.local',
      template: 'creditsGranted',
      data: {
        name: 'Admin <Teste>',
        organizationName: 'Escritório & Associados',
        amountCredits: 15,
        newBalance: 30,
        note: 'Saldo para testes internos',
        grantedAt: '2026-12-10T15:00:00.000Z',
        walletUrl: 'http://localhost:3000/carteira',
      },
    });

    expect(rendered.subject).toContain('Créditos concedidos');
    expect(rendered.subject).toContain('+15 créditos');
    expect(rendered.text).toContain('Escritório & Associados');
    expect(rendered.text).toContain('Saldo para testes internos');
    expect(rendered.html).toContain('Admin &lt;Teste&gt;');
    expect(rendered.html).toContain('Escritório &amp; Associados');
    expect(rendered.html).not.toContain('Pagamento confirmado');
  });
});
