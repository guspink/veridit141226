import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../routes';
import { describeRequestError } from '../services/api';
import {
  cancelCreditPurchase,
  confirmCreditPurchase,
  derivePaymentViewState,
  fetchCreditPurchase,
  formatCurrencyBRL,
  type PaymentInstructionsDto,
  type PurchaseDto,
  type PurchaseResponse,
} from '../services/creditPurchase';

const outlineButton: React.CSSProperties = {
  padding: '0.75rem 1.5rem',
  backgroundColor: '#ffffff',
  border: '1px solid #111827',
  color: '#111827',
  fontSize: '0.75rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
};

const primaryButton: React.CSSProperties = {
  padding: '0.9rem 1.5rem',
  backgroundColor: '#000000',
  border: 'none',
  color: '#ffffff',
  fontSize: '0.8rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
};

const dangerButton: React.CSSProperties = {
  padding: '0.9rem 1.5rem',
  backgroundColor: '#ffffff',
  border: '1px solid #991b1b',
  color: '#991b1b',
  fontSize: '0.8rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
};

/**
 * R4 (REQ 06, Telas 10 e 11): pagamento PIX estático com QR Code, código copia e cola,
 * validade restante, confirmação declarada ("Já paguei") e cancelamento ("Cancelar").
 */
export const PurchasePaymentPage: React.FC = () => {
  const { purchaseId } = useParams<{ purchaseId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { activeOrganization, balance, refreshBalance } = useAuth();
  const organizationId = activeOrganization?.id;

  const initialState = (location.state as { initialData?: PurchaseResponse } | null)?.initialData;
  const [purchase, setPurchase] = useState<PurchaseDto | null>(
    initialState?.purchase.id === purchaseId ? initialState.purchase : null
  );
  const [instructions, setInstructions] = useState<PaymentInstructionsDto | null>(
    initialState?.purchase.id === purchaseId ? initialState.instructions : null
  );
  const [loading, setLoading] = useState(!purchase);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmingAction, setConfirmingAction] = useState<'confirm' | 'cancel' | null>(null);
  const [confirmedBalance, setConfirmedBalance] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadPurchase = useCallback(async () => {
    if (!purchaseId) return;
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchCreditPurchase(purchaseId);
      setPurchase(data.purchase);
      setInstructions(data.instructions);
    } catch (err) {
      setLoadError(describeRequestError(err));
    } finally {
      setLoading(false);
    }
  }, [purchaseId]);

  useEffect(() => {
    if (!organizationId || !purchaseId) return;
    // Se mudou de organização ou veio direto pela URL, busca da API
    if (!purchase || purchase.organizationId !== organizationId) {
      loadPurchase();
    }
  }, [organizationId, purchaseId, purchase, loadPurchase]);

  useEffect(() => {
    if (!purchase || purchase.status !== 'PENDING') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [purchase]);

  const handleCopyPix = async () => {
    if (!instructions?.copyPasteCode) return;
    try {
      await navigator.clipboard.writeText(instructions.copyPasteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      setActionError('Não foi possível copiar automaticamente. Selecione e copie o código PIX abaixo.');
    }
  };

  const executeConfirm = async () => {
    if (!purchaseId) return;
    setBusy(true);
    setActionError('');
    try {
      const res = await confirmCreditPurchase(purchaseId);
      setPurchase(res.purchase);
      setInstructions(null);
      setConfirmedBalance(res.balance);
      setConfirmingAction(null);
      await refreshBalance();
    } catch (err) {
      setActionError(describeRequestError(err));
      setConfirmingAction(null);
      await loadPurchase();
    } finally {
      setBusy(false);
    }
  };

  const executeCancel = async () => {
    if (!purchaseId) return;
    setBusy(true);
    setActionError('');
    try {
      const res = await cancelCreditPurchase(purchaseId);
      setPurchase(res.purchase);
      setInstructions(null);
      setConfirmingAction(null);
    } catch (err) {
      setActionError(describeRequestError(err));
      setConfirmingAction(null);
      await loadPurchase();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="page" style={{ maxWidth: '1000px', margin: '3rem auto', textAlign: 'center', color: '#6b7280' }}>
        Carregando dados da compra...
      </div>
    );
  }

  if (loadError || !purchase) {
    return (
      <div className="page" style={{ maxWidth: '800px', margin: '3rem auto' }}>
        <h1 style={{ fontSize: '2.25rem', fontWeight: 400, marginBottom: '1rem' }}>Compra não encontrada</h1>
        <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.85rem 1rem', borderLeft: '3px solid #991b1b', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
          {loadError || 'Não foi possível localizar esta compra na organização ativa.'}
        </div>
        <button type="button" onClick={() => navigate(ROUTES.wallet)} style={outlineButton}>
          ← Voltar para a carteira
        </button>
      </div>
    );
  }

  const viewState = derivePaymentViewState(purchase, nowMs, busy);
  const shownBalance = confirmedBalance ?? balance;

  // Tela 11: Compra aprovada
  if (viewState.effectiveStatus === 'APPROVED') {
    return (
      <div className="page" style={{ maxWidth: '900px', margin: '2.5rem auto' }}>
        <div style={{ borderBottom: '1px solid #111827', paddingBottom: '1rem', marginBottom: '2rem' }}>
          <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', color: '#15803d', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
            Créditos adicionados
          </span>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 400, color: '#000000' }}>
            Compra confirmada
          </h1>
        </div>

        <div style={{ backgroundColor: '#dcfce7', color: '#15803d', padding: '1rem 1.25rem', borderLeft: '3px solid #15803d', marginBottom: '2rem', fontSize: '0.95rem' }}>
          <strong>+{purchase.package.credits.toLocaleString('pt-BR')} créditos</strong> adicionados à carteira da organização.
          {shownBalance !== null && (
            <> Saldo atual: <strong>{shownBalance.toLocaleString('pt-BR')} créditos</strong>.</>
          )}
        </div>

        <div style={{ border: '1px solid #111827', padding: '1.5rem', marginBottom: '2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem' }}>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Número da compra</div>
            <strong className="mono" style={{ fontSize: '1rem' }}>{purchase.purchaseNumber}</strong>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Pacote</div>
            <strong>{purchase.package.name} ({purchase.package.credits} créditos)</strong>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Valor</div>
            <strong>{formatCurrencyBRL(purchase.package.totalCents)}</strong>
          </div>
          <div>
            <div style={{ fontSize: '0.7rem', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Confirmação</div>
            <span>Pagamento declarado pelo comprador</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          <button type="button" onClick={() => navigate(ROUTES.capture)} style={primaryButton}>
            Capturar evidência →
          </button>
          <button type="button" onClick={() => navigate(ROUTES.wallet)} style={outlineButton}>
            Ver carteira e extrato
          </button>
        </div>
      </div>
    );
  }

  // Cancelada ou Expirada
  if (viewState.effectiveStatus === 'CANCELLED' || viewState.effectiveStatus === 'EXPIRED') {
    const isExpired = viewState.effectiveStatus === 'EXPIRED';
    return (
      <div className="page" style={{ maxWidth: '850px', margin: '2.5rem auto' }}>
        <div style={{ borderBottom: '1px solid #111827', paddingBottom: '1rem', marginBottom: '2rem' }}>
          <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', color: '#991b1b', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
            Compra {purchase.purchaseNumber}
          </span>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 400, color: '#000000' }}>
            {isExpired ? 'Compra expirada' : 'Compra cancelada'}
          </h1>
        </div>

        <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '1rem 1.25rem', borderLeft: '3px solid #991b1b', marginBottom: '2rem', fontSize: '0.95rem' }}>
          {isExpired
            ? 'O prazo para pagamento deste PIX terminou. Nenhum crédito foi lançado. Faça uma nova compra para gerar outro código.'
            : 'Esta compra foi cancelada e nenhum crédito foi lançado na carteira.'}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
          <button type="button" onClick={() => navigate(ROUTES.buyCredits)} style={primaryButton}>
            Fazer nova compra →
          </button>
          <button type="button" onClick={() => navigate(ROUTES.wallet)} style={outlineButton}>
            Voltar para a carteira
          </button>
        </div>
      </div>
    );
  }

  // Tela 10: PENDING (QR Code + copia e cola + "Já paguei" / "Cancelar")
  return (
    <div className="page" style={{ maxWidth: '1100px', margin: '2.5rem auto' }}>
      <div className="toolbar" style={{ borderBottom: '1px solid #111827', paddingBottom: '1rem', marginBottom: '2rem' }}>
        <div>
          <span style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', color: '#6b7280', textTransform: 'uppercase' }}>
            Compra {purchase.purchaseNumber} · Pacote {purchase.package.name}
          </span>
          <h1 style={{ fontSize: '2.4rem', fontWeight: 400, color: '#000000' }}>
            Pagamento via PIX
          </h1>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#6b7280' }}>
            Validade restante
          </div>
          <strong className="mono" style={{ fontSize: '1.35rem', color: '#111827' }}>
            {viewState.countdownLabel}
          </strong>
        </div>
      </div>

      <div style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '0.9rem 1.25rem', borderLeft: '3px solid #92400e', marginBottom: '2rem', fontSize: '0.88rem', lineHeight: 1.5 }}>
        <strong>Aviso sobre confirmação (piloto):</strong> o sistema gera um PIX válido para a chave da plataforma, mas não confere automaticamente o recebimento bancário. Ao concluir o pagamento no seu banco, clique em <strong>&ldquo;Já paguei&rdquo;</strong> para declarar a confirmação e liberar os créditos.
      </div>

      {actionError && (
        <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderLeft: '3px solid #991b1b', marginBottom: '1.5rem', fontSize: '0.85rem', overflowWrap: 'anywhere' }}>
          {actionError}
        </div>
      )}

      <div className="split split--capture">
        {/* Esquerda: QR Code e copia e cola */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', alignItems: 'flex-start' }}>
          {instructions?.qrCodeDataUrl && (
            <div style={{ border: '1px solid #111827', padding: '1rem', backgroundColor: '#ffffff' }}>
              <img
                src={instructions.qrCodeDataUrl}
                alt={`QR Code PIX da compra ${purchase.purchaseNumber}`}
                style={{ width: '240px', height: '240px', display: 'block' }}
              />
            </div>
          )}

          {instructions?.copyPasteCode && (
            <div style={{ width: '100%' }}>
              <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '0.4rem', color: '#111827' }}>
                Código PIX copia e cola
              </label>
              <div
                className="mono"
                style={{
                  border: '1px solid #111827',
                  backgroundColor: '#f9fafb',
                  padding: '0.85rem',
                  fontSize: '0.78rem',
                  wordBreak: 'break-all',
                  marginBottom: '0.75rem',
                }}
              >
                {instructions.copyPasteCode}
              </div>
              <button type="button" onClick={handleCopyPix} style={outlineButton}>
                {copied ? '✓ Código PIX copiado' : 'Copiar código PIX'}
              </button>
            </div>
          )}
        </div>

        {/* Direita: resumo e ações com confirmação */}
        <aside className="aside">
          <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', color: '#6b7280', marginBottom: '0.5rem', textTransform: 'uppercase' }}>
            Detalhes da cobrança
          </span>
          <div style={{ borderTop: '1px solid #e5e7eb', borderBottom: '1px solid #e5e7eb', padding: '1rem 0', marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.65rem', fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#4b5563' }}>Pacote</span>
              <strong>{purchase.package.name}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#4b5563' }}>Créditos</span>
              <strong>+{purchase.package.credits.toLocaleString('pt-BR')}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#4b5563' }}>Valor</span>
              <strong style={{ fontSize: '1.2rem' }}>{formatCurrencyBRL(purchase.package.totalCents)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#4b5563' }}>Identificador PIX</span>
              <span className="mono" style={{ fontSize: '0.8rem' }}>{purchase.pixTxId}</span>
            </div>
          </div>

          {confirmingAction === null ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <button
                type="button"
                disabled={!viewState.canAct}
                onClick={() => setConfirmingAction('confirm')}
                style={{ ...primaryButton, opacity: viewState.canAct ? 1 : 0.6 }}
              >
                Já paguei →
              </button>
              <button
                type="button"
                disabled={!viewState.canAct}
                onClick={() => setConfirmingAction('cancel')}
                style={{ ...dangerButton, opacity: viewState.canAct ? 1 : 0.6 }}
              >
                Cancelar compra
              </button>
            </div>
          ) : (
            <div style={{ border: '1px solid #111827', padding: '1rem', backgroundColor: '#f9fafb' }}>
              <p style={{ fontSize: '0.88rem', marginBottom: '1rem', lineHeight: 1.45 }}>
                {confirmingAction === 'confirm'
                  ? `Confirmar que você já realizou o pagamento de ${formatCurrencyBRL(purchase.package.totalCents)} via PIX e creditar ${purchase.package.credits} créditos?`
                  : 'Tem certeza de que deseja cancelar esta compra? Nenhum crédito será adicionado.'}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={confirmingAction === 'confirm' ? executeConfirm : executeCancel}
                  style={confirmingAction === 'confirm' ? primaryButton : dangerButton}
                >
                  {busy ? 'Processando...' : confirmingAction === 'confirm' ? 'Confirmar pagamento' : 'Confirmar cancelamento'}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmingAction(null)}
                  style={outlineButton}
                >
                  Voltar
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
