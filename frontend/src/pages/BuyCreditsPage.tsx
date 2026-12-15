import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../routes';
import { describeRequestError } from '../services/api';
import {
  BRAZILIAN_STATES,
  createCreditPurchase,
  fetchCreditPackages,
  formatCurrencyBRL,
  maskCpf,
  maskPhone,
  maskZipCode,
  validateBillingForm,
  type BillingFormValues,
  type CreditPackageDto,
} from '../services/creditPurchase';

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.7rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  marginBottom: '0.35rem',
  color: '#111827',
  textTransform: 'uppercase',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.5rem 0',
  border: 'none',
  borderBottom: '1px solid #111827',
  backgroundColor: 'transparent',
  color: '#000000',
  fontSize: '0.95rem',
  outline: 'none',
};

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

/**
 * R4 (REQ 05, Tela 9): escolha de pacote (Básico, Médio, Premium) e preenchimento
 * dos dados de faturamento do Apêndice A para iniciar o pagamento PIX.
 */
export const BuyCreditsPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, activeOrganization, canDo } = useAuth();
  const canPurchase = canDo('credits:purchase');

  const [packages, setPackages] = useState<CreditPackageDto[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [loadingPackages, setLoadingPackages] = useState(true);
  const [loadError, setLoadError] = useState('');

  // P7: nome e e-mail vêm preenchidos da conta e são editáveis; CPF é digitado
  const [billing, setBilling] = useState<BillingFormValues>(() => ({
    fullName: user?.name ?? '',
    email: user?.email ?? '',
    phone: '',
    cpf: '',
    zipCode: '',
    street: '',
    number: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: 'BA',
  }));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    setBilling((current) => ({
      ...current,
      fullName: current.fullName || user?.name || '',
      email: current.email || user?.email || '',
    }));
  }, [user]);

  useEffect(() => {
    if (!canPurchase) {
      setLoadingPackages(false);
      return;
    }
    let cancelled = false;
    setLoadingPackages(true);
    setLoadError('');
    fetchCreditPackages()
      .then((data) => {
        if (cancelled) return;
        const list = data.packages || [];
        setPackages(list);
        if (list.length > 0) {
          setSelectedPackageId((current) => (list.some((p) => p.id === current) ? current : list[0].id));
        }
      })
      .catch((err) => {
        if (!cancelled) setLoadError(describeRequestError(err));
      })
      .finally(() => {
        if (!cancelled) setLoadingPackages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canPurchase]);

  const selectedPackage = packages.find((p) => p.id === selectedPackageId) ?? null;

  const updateField = <K extends keyof BillingFormValues>(field: K, value: BillingFormValues[K]) => {
    setBilling((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!selectedPackage) {
      setSubmitError('Selecione um pacote de créditos.');
      return;
    }

    const validation = validateBillingForm(billing);
    if (!validation.ok) {
      setSubmitError(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      const response = await createCreditPurchase(selectedPackage.id, validation.billing);
      navigate(ROUTES.purchaseDetails(response.purchase.id), {
        state: { initialData: response },
      });
    } catch (err) {
      setSubmitError(describeRequestError(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (!activeOrganization) {
    return (
      <div className="page" style={{ maxWidth: '1200px', margin: '2.5rem auto', textAlign: 'center', color: '#6b7280' }}>
        Carregando organização...
      </div>
    );
  }

  if (!canPurchase) {
    return (
      <div className="page" style={{ maxWidth: '800px', margin: '3rem auto' }}>
        <h1 style={{ fontSize: '2.25rem', fontWeight: 400, color: '#000000', marginBottom: '1rem' }}>
          Comprar créditos
        </h1>
        <div style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '1rem 1.25rem', borderLeft: '3px solid #92400e', marginBottom: '1.5rem', fontSize: '0.9rem' }}>
          Apenas o administrador da organização ativa pode comprar pacotes de créditos.
        </div>
        <button type="button" onClick={() => navigate(ROUTES.wallet)} style={outlineButton}>
          ← Voltar para a carteira
        </button>
      </div>
    );
  }

  const organizationLabel = activeOrganization.personal ? 'sua organização pessoal' : `"${activeOrganization.name}"`;

  return (
    <div className="page" style={{ maxWidth: '1200px', margin: '2.5rem auto' }}>
      <div className="toolbar" style={{ borderBottom: '1px solid #111827', paddingBottom: '1rem', marginBottom: '2rem' }}>
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 400, color: '#000000', marginBottom: '0.25rem' }}>
            Comprar créditos
          </h1>
          <p style={{ color: '#6b7280', fontSize: '0.875rem', overflowWrap: 'anywhere' }}>
            Os créditos entram na carteira de {organizationLabel} e ficam disponíveis para todos os membros.
          </p>
        </div>
        <button type="button" onClick={() => navigate(ROUTES.wallet)} style={outlineButton}>
          ← Carteira
        </button>
      </div>

      {/* Passo 1: seleção do pacote (REQ 05, D2) */}
      <section style={{ marginBottom: '3rem' }}>
        <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', color: '#6b7280', marginBottom: '1rem', textTransform: 'uppercase' }}>
          1. Escolha o pacote
        </span>

        {loadError && (
          <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderLeft: '3px solid #991b1b', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
            {loadError}
          </div>
        )}

        {loadingPackages ? (
          <div style={{ padding: '2rem 0', color: '#6b7280' }}>Carregando pacotes...</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
            {packages.map((pkg) => {
              const selected = pkg.id === selectedPackageId;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPackageId(pkg.id)}
                  aria-pressed={selected}
                  style={{
                    textAlign: 'left',
                    padding: '1.5rem',
                    border: selected ? '2px solid #000000' : '1px solid #d1d5db',
                    backgroundColor: selected ? '#111827' : '#ffffff',
                    color: selected ? '#ffffff' : '#111827',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '1rem',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: selected ? '#d1d5db' : '#6b7280' }}>
                        Pacote {pkg.name}
                      </span>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700 }}>
                        {selected ? '● Selecionado' : '○ Selecionar'}
                      </span>
                    </div>
                    <div style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: '2.25rem', lineHeight: 1.1, marginBottom: '0.25rem' }}>
                      {pkg.credits.toLocaleString('pt-BR')} créditos
                    </div>
                    <div style={{ fontSize: '0.85rem', color: selected ? '#d1d5db' : '#4b5563', marginBottom: '1rem' }}>
                      {formatCurrencyBRL(pkg.pricePerCreditCents)} por crédito
                    </div>
                    <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.8rem', color: selected ? '#e5e7eb' : '#4b5563' }}>
                      {pkg.benefits.map((benefit, idx) => (
                        <li key={idx}>• {benefit}</li>
                      ))}
                    </ul>
                  </div>
                  <div style={{ borderTop: `1px solid ${selected ? '#374151' : '#e5e7eb'}`, paddingTop: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: selected ? '#d1d5db' : '#6b7280' }}>
                      Total via PIX
                    </span>
                    <strong style={{ fontSize: '1.25rem' }}>{formatCurrencyBRL(pkg.totalCents)}</strong>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Passo 2: Faturamento (Apêndice A) + Resumo */}
      <div className="split split--capture">
        <section>
          <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', color: '#6b7280', marginBottom: '1rem', textTransform: 'uppercase' }}>
            2. Dados de faturamento
          </span>

          {submitError && (
            <div style={{ backgroundColor: '#fee2e2', color: '#991b1b', padding: '0.75rem 1rem', borderLeft: '3px solid #991b1b', marginBottom: '1.5rem', fontSize: '0.85rem', overflowWrap: 'anywhere' }}>
              {submitError}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
            <div>
              <label style={labelStyle} htmlFor="billing-fullName">Nome completo</label>
              <input
                id="billing-fullName"
                type="text"
                required
                maxLength={255}
                value={billing.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
                style={inputStyle}
                placeholder="Nome completo do responsável"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
              <div>
                <label style={labelStyle} htmlFor="billing-email">E-mail</label>
                <input
                  id="billing-email"
                  type="email"
                  required
                  maxLength={255}
                  value={billing.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  style={inputStyle}
                  placeholder="voce@exemplo.com.br"
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="billing-phone">Telefone</label>
                <input
                  id="billing-phone"
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={15}
                  value={billing.phone}
                  onChange={(e) => updateField('phone', maskPhone(e.target.value))}
                  style={inputStyle}
                  placeholder="(71) 99999-9999"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
              <div>
                <label style={labelStyle} htmlFor="billing-cpf">CPF</label>
                <input
                  id="billing-cpf"
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={14}
                  value={billing.cpf}
                  onChange={(e) => updateField('cpf', maskCpf(e.target.value))}
                  style={inputStyle}
                  placeholder="000.000.000-00"
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="billing-zipCode">CEP</label>
                <input
                  id="billing-zipCode"
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={9}
                  value={billing.zipCode}
                  onChange={(e) => updateField('zipCode', maskZipCode(e.target.value))}
                  style={inputStyle}
                  placeholder="40000-000"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.25rem' }}>
              <div>
                <label style={labelStyle} htmlFor="billing-street">Endereço</label>
                <input
                  id="billing-street"
                  type="text"
                  required
                  maxLength={255}
                  value={billing.street}
                  onChange={(e) => updateField('street', e.target.value)}
                  style={inputStyle}
                  placeholder="Rua, Avenida..."
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="billing-number">Número</label>
                <input
                  id="billing-number"
                  type="text"
                  required
                  maxLength={30}
                  value={billing.number}
                  onChange={(e) => updateField('number', e.target.value)}
                  style={inputStyle}
                  placeholder="100"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
              <div>
                <label style={labelStyle} htmlFor="billing-complement">Complemento (opcional)</label>
                <input
                  id="billing-complement"
                  type="text"
                  maxLength={120}
                  value={billing.complement}
                  onChange={(e) => updateField('complement', e.target.value)}
                  style={inputStyle}
                  placeholder="Sala, bloco..."
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="billing-neighborhood">Bairro</label>
                <input
                  id="billing-neighborhood"
                  type="text"
                  required
                  maxLength={120}
                  value={billing.neighborhood}
                  onChange={(e) => updateField('neighborhood', e.target.value)}
                  style={inputStyle}
                  placeholder="Centro"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '1.25rem' }}>
              <div>
                <label style={labelStyle} htmlFor="billing-city">Cidade</label>
                <input
                  id="billing-city"
                  type="text"
                  required
                  maxLength={120}
                  value={billing.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  style={inputStyle}
                  placeholder="Salvador"
                />
              </div>
              <div>
                <label style={labelStyle} htmlFor="billing-state">Estado (UF)</label>
                <select
                  id="billing-state"
                  required
                  value={billing.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  style={inputStyle}
                >
                  {BRAZILIAN_STATES.map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedPackage}
              style={{
                marginTop: '0.5rem',
                padding: '1rem',
                backgroundColor: '#000000',
                color: '#ffffff',
                border: 'none',
                fontWeight: 700,
                fontSize: '0.85rem',
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                opacity: submitting || !selectedPackage ? 0.65 : 1,
              }}
            >
              {submitting ? 'Gerando PIX...' : 'Gerar PIX para pagamento →'}
            </button>
          </form>
        </section>

        {/* Coluna direita: resumo e transparência */}
        <aside className="aside">
          <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.12em', color: '#6b7280', marginBottom: '0.5rem', textTransform: 'uppercase' }}>
            Resumo do pedido
          </span>
          {selectedPackage ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <h2 style={{ fontSize: '2rem', fontWeight: 400, color: '#000000' }}>
                Pacote {selectedPackage.name}
              </h2>
              <div style={{ borderTop: '1px solid #e5e7eb', borderBottom: '1px solid #e5e7eb', padding: '1rem 0', display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#4b5563' }}>Créditos incluídos</span>
                  <strong>{selectedPackage.credits.toLocaleString('pt-BR')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#4b5563' }}>Valor por crédito</span>
                  <span>{formatCurrencyBRL(selectedPackage.pricePerCreditCents)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#4b5563' }}>Forma de pagamento</span>
                  <span>PIX (Veridit)</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.5rem', borderTop: '1px solid #e5e7eb', fontSize: '1.05rem' }}>
                  <strong>Total</strong>
                  <strong>{formatCurrencyBRL(selectedPackage.totalCents)}</strong>
                </div>
              </div>
              <p style={{ fontSize: '0.8rem', color: '#6b7280', lineHeight: 1.5 }}>
                Na próxima tela, você receberá o QR Code e o código PIX copia e cola. No modo piloto, a confirmação do pagamento é declarada pelo comprador ao clicar em &ldquo;Já paguei&rdquo;.
              </p>
            </div>
          ) : (
            <p style={{ color: '#6b7280', fontSize: '0.9rem' }}>Selecione um pacote acima para ver o resumo.</p>
          )}
        </aside>
      </div>
    </div>
  );
};
