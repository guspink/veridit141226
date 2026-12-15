import { IEmailQueue } from '../../identity/domain/IEmailQueue';
import { IOrganizationRepository } from '../../identity/domain/IOrganizationRepository';
import { IUserRepository } from '../../identity/domain/IUserRepository';
import { CreditGrantNotification, ICreditGrantNotifier } from '../domain/ICreditGrantNotifier';

/**
 * EM-02 (C05, ADR 8, SOLID — D):
 * Adaptador que consulta o usuário e a organização no módulo de identidade e enfileira
 * o e-mail próprio de concessão manual de créditos (creditsGranted).
 */
export class IdentityCreditGrantNotifier implements ICreditGrantNotifier {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly organizationRepository: IOrganizationRepository,
    private readonly emailQueue: IEmailQueue,
    private readonly walletUrl: string
  ) {}

  public async notifyCreditsGranted(data: CreditGrantNotification): Promise<void> {
    const [user, organization] = await Promise.all([
      this.userRepository.findById(data.userId),
      this.organizationRepository.findById(data.organizationId),
    ]);
    if (!user) return;

    await this.emailQueue.enqueue({
      to: user.email,
      template: 'creditsGranted',
      data: {
        name: user.name,
        organizationName: organization?.name ?? data.organizationId,
        amountCredits: data.amountCredits,
        newBalance: data.newBalance,
        note: data.note,
        grantedAt: data.grantedAt.toISOString(),
        walletUrl: this.walletUrl,
      },
    });
  }
}
