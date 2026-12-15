import { describe, expect, it, vi } from 'vitest';
import { GrantCreditsUseCase } from '../../src/modules/credits/usecases/GrantCreditsUseCase';
import { ICreditGrantNotifier } from '../../src/modules/credits/domain/ICreditGrantNotifier';
import { IPaymentConfirmationNotifier } from '../../src/modules/credits/domain/IPaymentConfirmationNotifier';
import { IWalletRepository } from '../../src/modules/credits/domain/IWalletRepository';
import { IdentityCreditGrantNotifier } from '../../src/modules/credits/infra/IdentityCreditGrantNotifier';
import { IdentityPaymentConfirmationNotifier } from '../../src/modules/credits/infra/IdentityPaymentConfirmationNotifier';
import { IEmailQueue } from '../../src/modules/identity/domain/IEmailQueue';
import { IOrganizationRepository } from '../../src/modules/identity/domain/IOrganizationRepository';
import { IUserRepository } from '../../src/modules/identity/domain/IUserRepository';
import { User } from '../../src/modules/identity/domain/User';

function makeWalletRepo(): IWalletRepository {
  return {
    getBalance: vi.fn(),
    listEntries: vi.fn(),
    findOpenReservationId: vi.fn(),
    reserve: vi.fn(),
    confirm: vi.fn(),
    refund: vi.fn(),
    grant: vi.fn(async (_orgId, amount, authorId, note) => ({
      balance: amount,
      entry: {
        id: 'entry-1',
        type: 'GRANT',
        amount,
        recordId: null,
        purchaseId: null,
        reservationId: null,
        authorId,
        note,
        createdAt: new Date('2026-12-10T15:00:00.000Z'),
      },
    })),
  };
}

describe('EM-02 e REQ 07 — E-mails de concessão e confirmação de pagamento', () => {
  it('GrantCreditsUseCase enfileira notificação própria de concessão (creditsGranted)', async () => {
    const walletRepo = makeWalletRepo();
    const notifier: ICreditGrantNotifier = {
      notifyCreditsGranted: vi.fn(async () => {}),
    };

    const useCase = new GrantCreditsUseCase(walletRepo, notifier);
    const result = await useCase.execute({
      organizationId: 'org-1',
      authorId: 'user-1',
      amount: 5,
      note: 'Créditos do piloto',
    });

    expect(result.balance).toBe(5);
    expect(notifier.notifyCreditsGranted).toHaveBeenCalledWith({
      organizationId: 'org-1',
      userId: 'user-1',
      amountCredits: 5,
      newBalance: 5,
      note: 'Créditos do piloto',
      grantedAt: new Date('2026-12-10T15:00:00.000Z'),
    });
  });

  it('não desfaz a concessão se o enfileiramento de e-mail falhar (ADR 8)', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const walletRepo = makeWalletRepo();
    const notifier: ICreditGrantNotifier = {
      notifyCreditsGranted: vi.fn(async () => {
        throw new Error('Falha temporária na fila');
      }),
    };

    const useCase = new GrantCreditsUseCase(walletRepo, notifier);
    const result = await useCase.execute({
      organizationId: 'org-1',
      authorId: 'user-1',
      amount: 3,
      note: 'Ajuste administrativo',
    });

    expect(result.balance).toBe(3);
    spy.mockRestore();
  });

  it('IdentityCreditGrantNotifier envia template creditsGranted para a fila C05', async () => {
    const userRepo = {
      findById: vi.fn(async () =>
        new User({
          id: 'user-1',
          name: 'Dr. João',
          email: 'joao@escritorio.com',
          passwordHash: 'hash',
          accountType: 'lawyer',
          cpf: '12345678901',
          oab: 'BA 12345',
        })
      ),
    } as unknown as IUserRepository;
    const orgRepo = {
      findById: vi.fn(async () => ({ id: 'org-1', name: 'Escritório Silva', personal: false, createdBy: 'user-1' })),
    } as unknown as IOrganizationRepository;

    const emailQueue: IEmailQueue = { enqueue: vi.fn(async () => {}) };
    const adapter = new IdentityCreditGrantNotifier(userRepo, orgRepo, emailQueue, 'http://localhost:3000/carteira');

    await adapter.notifyCreditsGranted({
      organizationId: 'org-1',
      userId: 'user-1',
      amountCredits: 10,
      newBalance: 20,
      note: 'Cortesia do piloto',
      grantedAt: new Date('2026-12-10T15:00:00.000Z'),
    });

    expect(emailQueue.enqueue).toHaveBeenCalledWith({
      to: 'joao@escritorio.com',
      template: 'creditsGranted',
      data: {
        name: 'Dr. João',
        organizationName: 'Escritório Silva',
        amountCredits: 10,
        newBalance: 20,
        note: 'Cortesia do piloto',
        grantedAt: '2026-12-10T15:00:00.000Z',
        walletUrl: 'http://localhost:3000/carteira',
      },
    });
  });

  it('IdentityPaymentConfirmationNotifier envia template paymentConfirmed da compra para a fila C05', async () => {
    const userRepo = {
      findById: vi.fn(async () =>
        new User({
          id: 'user-1',
          name: 'Dr. João',
          email: 'joao@escritorio.com',
          passwordHash: 'hash',
          accountType: 'lawyer',
          cpf: '12345678901',
          oab: 'BA 12345',
        })
      ),
    } as unknown as IUserRepository;

    const emailQueue: IEmailQueue = { enqueue: vi.fn(async () => {}) };
    const adapter: IPaymentConfirmationNotifier = new IdentityPaymentConfirmationNotifier(
      userRepo,
      emailQueue,
      'http://localhost:3000/carteira'
    );

    await adapter.notifyPaymentConfirmed({
      userId: 'user-1',
      purchaseNumber: 'COMP-12345678',
      packageName: 'Básico',
      amountCredits: 10,
      totalCents: 5000,
      newBalance: 20,
      confirmationMethod: 'SELF_DECLARED',
      confirmedAt: new Date('2026-12-10T15:00:00.000Z'),
    });

    expect(emailQueue.enqueue).toHaveBeenCalledWith({
      to: 'joao@escritorio.com',
      template: 'paymentConfirmed',
      data: {
        name: 'Dr. João',
        purchaseNumber: 'COMP-12345678',
        packageName: 'Básico',
        amountCredits: 10,
        totalCents: 5000,
        newBalance: 20,
        confirmationMethod: 'SELF_DECLARED',
        confirmedAt: '2026-12-10T15:00:00.000Z',
        walletUrl: 'http://localhost:3000/carteira',
      },
    });
  });
});
