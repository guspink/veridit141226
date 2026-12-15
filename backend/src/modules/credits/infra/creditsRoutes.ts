import { RequestHandler, Router } from 'express';
import { CreditsController } from './CreditsController';
import { PurchasesController } from './PurchasesController';
import { validateBody } from '../../../shared/infra/validateBody';
import { authorize } from '../../../shared/infra/authorize';
import { createPurchaseSchema, grantCreditsSchema } from './creditsSchemas';

/** P3: bloqueia a concessão manual quando desabilitada (ex.: produção). */
export function requireManualGrantEnabled(enabled: boolean): RequestHandler {
  return (_req, res, next) => {
    if (!enabled) {
      res.status(403).json({
        error: 'A concessão manual de créditos está desabilitada neste ambiente. Adquira créditos pela compra de pacotes.',
        code: 'MANUAL_GRANT_DISABLED',
      });
      return;
    }
    next();
  };
}

/** E-06 + R4: /api/credits. Todas exigem login e um papel na organização ativa (D85). */
export function createCreditsRoutes(
  controller: CreditsController,
  auth: RequestHandler,
  purchasesController?: PurchasesController,
  manualGrantEnabled = true
): Router {
  const router = Router();
  router.use(auth);
  router.get('/wallet', authorize('credits:read'), controller.balance);
  router.get('/wallet/entries', authorize('credits:statement'), controller.statement);
  router.post(
    '/wallet/grants',
    authorize('credits:grant'),
    requireManualGrantEnabled(manualGrantEnabled),
    validateBody(grantCreditsSchema),
    controller.grant
  );

  if (purchasesController) {
    router.get('/packages', authorize('credits:read'), purchasesController.listPackages);
    router.get('/purchases', authorize('credits:statement'), purchasesController.list);
    router.post('/purchases', authorize('credits:purchase'), validateBody(createPurchaseSchema), purchasesController.create);
    router.get('/purchases/:id', authorize('credits:read'), purchasesController.getById);
    router.post('/purchases/:id/confirm', authorize('credits:read'), purchasesController.confirm);
    router.post('/purchases/:id/cancel', authorize('credits:read'), purchasesController.cancel);
  }

  return router;
}
