-- ========================================================
-- R4 (REQ 05, 06, 07): pacotes de crédito, compras com PIX simulado
-- e lançamento PURCHASE no extrato da carteira (esquema creditos).
--
-- Regras garantidas no banco:
--   - pacotes de crédito (Básico, Médio, Premium) em centavos;
--   - total da compra sempre igual a credits * price_per_credit_cents;
--   - lançamento PURCHASE tem amount > 0, record_id nulo e purchase_id único;
--   - compras aprovadas preservam os dados de faturamento (comprovante);
--     canceladas ou expiradas podem ter telefone e endereço redigidos (LGPD).
-- ========================================================

-- Up Migration

CREATE TABLE IF NOT EXISTS creditos.credit_packages (
    id VARCHAR(36) PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE CONSTRAINT ck_credit_packages_code CHECK (code ~ '^[A-Z0-9_]{2,20}$'),
    name VARCHAR(100) NOT NULL,
    credits INTEGER NOT NULL CONSTRAINT ck_credit_packages_credits_positive CHECK (credits > 0),
    price_per_credit_cents INTEGER NOT NULL CONSTRAINT ck_credit_packages_unit_price_positive CHECK (price_per_credit_cents > 0),
    benefits JSONB NOT NULL DEFAULT '[]'::jsonb CONSTRAINT ck_credit_packages_benefits_array CHECK (jsonb_typeof(benefits) = 'array'),
    active BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO creditos.credit_packages (id, code, name, credits, price_per_credit_cents, benefits, active, sort_order)
VALUES
    (
        '10000000-0000-4000-8000-000000000001',
        'BASIC',
        'Básico',
        10,
        500,
        '["10 créditos para capturas e gravações", "R$ 5,00 por crédito", "Ideal para uso pontual"]'::jsonb,
        true,
        1
    ),
    (
        '10000000-0000-4000-8000-000000000002',
        'MEDIUM',
        'Médio',
        50,
        450,
        '["50 créditos para capturas e gravações", "R$ 4,50 por crédito (economia de 10%)", "Indicado para escritórios em rotina mensal"]'::jsonb,
        true,
        2
    ),
    (
        '10000000-0000-4000-8000-000000000003',
        'PREMIUM',
        'Premium',
        200,
        400,
        '["200 créditos para capturas e gravações", "R$ 4,00 por crédito (economia de 20%)", "Melhor custo por registro para equipes"]'::jsonb,
        true,
        3
    )
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS creditos.purchases (
    id VARCHAR(36) PRIMARY KEY,
    organization_id VARCHAR(36) NOT NULL,
    buyer_id VARCHAR(36) NOT NULL,
    package_id VARCHAR(36) NOT NULL REFERENCES creditos.credit_packages (id),
    package_code VARCHAR(20) NOT NULL,
    package_name VARCHAR(100) NOT NULL,
    credits INTEGER NOT NULL CONSTRAINT ck_purchases_credits_positive CHECK (credits > 0),
    price_per_credit_cents INTEGER NOT NULL CONSTRAINT ck_purchases_unit_price_positive CHECK (price_per_credit_cents > 0),
    total_cents INTEGER NOT NULL CONSTRAINT ck_purchases_total_matches CHECK (total_cents = credits * price_per_credit_cents),
    billing_name VARCHAR(255) NOT NULL,
    billing_email VARCHAR(255) NOT NULL,
    billing_phone VARCHAR(20),
    billing_cpf VARCHAR(11) NOT NULL CONSTRAINT ck_purchases_billing_cpf_digits CHECK (billing_cpf ~ '^\d{11}$'),
    billing_zip VARCHAR(8) CONSTRAINT ck_purchases_billing_zip_digits CHECK (billing_zip IS NULL OR billing_zip ~ '^\d{8}$'),
    billing_street VARCHAR(255),
    billing_number VARCHAR(30),
    billing_complement VARCHAR(120),
    billing_neighborhood VARCHAR(120),
    billing_city VARCHAR(120),
    billing_state CHAR(2) CONSTRAINT ck_purchases_billing_state_uf CHECK (billing_state IS NULL OR billing_state ~ '^[A-Z]{2}$'),
    payment_method VARCHAR(20) NOT NULL DEFAULT 'PIX' CONSTRAINT ck_purchases_payment_method CHECK (payment_method IN ('PIX')),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CONSTRAINT ck_purchases_status CHECK (status IN ('PENDING', 'APPROVED', 'CANCELLED', 'EXPIRED')),
    confirmation_method VARCHAR(30) NOT NULL DEFAULT 'SELF_DECLARED' CONSTRAINT ck_purchases_confirmation_method CHECK (confirmation_method IN ('SELF_DECLARED')),
    pix_txid VARCHAR(25) NOT NULL,
    pix_copy_paste TEXT NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    confirmed_by VARCHAR(36),
    approved_at TIMESTAMP WITH TIME ZONE,
    cancelled_by VARCHAR(36),
    cancelled_at TIMESTAMP WITH TIME ZONE,
    expired_at TIMESTAMP WITH TIME ZONE,
    billing_redacted_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_purchases_billing_present_unless_redacted CHECK (
        billing_redacted_at IS NOT NULL OR (
            billing_phone IS NOT NULL
            AND billing_zip IS NOT NULL
            AND billing_street IS NOT NULL
            AND billing_number IS NOT NULL
            AND billing_neighborhood IS NOT NULL
            AND billing_city IS NOT NULL
            AND billing_state IS NOT NULL
        )
    ),
    CONSTRAINT ck_purchases_redacted_only_closed CHECK (
        billing_redacted_at IS NULL OR status IN ('CANCELLED', 'EXPIRED')
    )
);

CREATE INDEX IF NOT EXISTS idx_purchases_org_created
    ON creditos.purchases (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_purchases_pending_expires
    ON creditos.purchases (expires_at)
    WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_purchases_retention
    ON creditos.purchases (updated_at)
    WHERE status IN ('CANCELLED', 'EXPIRED') AND billing_redacted_at IS NULL;

-- Extensão de creditos.ledger_entries para o tipo PURCHASE
ALTER TABLE creditos.ledger_entries
    ADD COLUMN IF NOT EXISTS purchase_id VARCHAR(36) REFERENCES creditos.purchases (id);

ALTER TABLE creditos.ledger_entries
    DROP CONSTRAINT IF EXISTS ck_ledger_type,
    DROP CONSTRAINT IF EXISTS ck_ledger_amount_sign,
    DROP CONSTRAINT IF EXISTS ck_ledger_record_only_for_captures,
    DROP CONSTRAINT IF EXISTS ck_ledger_purchase_only_for_purchases;

ALTER TABLE creditos.ledger_entries
    ADD CONSTRAINT ck_ledger_type CHECK (type IN ('GRANT', 'PURCHASE', 'RESERVE', 'CONFIRM', 'REFUND')),
    ADD CONSTRAINT ck_ledger_amount_sign CHECK (
        (type IN ('GRANT', 'PURCHASE') AND amount > 0)
        OR (type = 'RESERVE' AND amount < 0)
        OR (type = 'CONFIRM' AND amount = 0)
        OR (type = 'REFUND' AND amount > 0)
    ),
    ADD CONSTRAINT ck_ledger_record_only_for_captures CHECK ((type IN ('GRANT', 'PURCHASE')) = (record_id IS NULL)),
    ADD CONSTRAINT ck_ledger_purchase_only_for_purchases CHECK ((type = 'PURCHASE') = (purchase_id IS NOT NULL));

-- Barreira final contra crédito em dobro para a mesma compra
CREATE UNIQUE INDEX IF NOT EXISTS uq_ledger_one_purchase_per_purchase
    ON creditos.ledger_entries (purchase_id)
    WHERE type = 'PURCHASE';

CREATE OR REPLACE FUNCTION creditos.guard_ledger_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    reservation RECORD;
BEGIN
    IF NEW.type IN ('GRANT', 'PURCHASE') THEN
        RETURN NEW;
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('creditos.ledger_entries:' || NEW.record_id));

    IF NEW.type = 'RESERVE' THEN
        IF EXISTS (
            SELECT 1 FROM creditos.ledger_entries r
             WHERE r.record_id = NEW.record_id AND r.type = 'RESERVE'
               AND NOT EXISTS (SELECT 1 FROM creditos.ledger_entries c WHERE c.reservation_id = r.id)
        ) THEN
            RAISE EXCEPTION 'Registro %: já há uma reserva aberta.', NEW.record_id
                USING ERRCODE = 'integrity_constraint_violation';
        END IF;
        IF EXISTS (SELECT 1 FROM creditos.ledger_entries WHERE record_id = NEW.record_id AND type = 'CONFIRM') THEN
            RAISE EXCEPTION 'Registro %: a captura já foi cobrada.', NEW.record_id
                USING ERRCODE = 'integrity_constraint_violation';
        END IF;
        RETURN NEW;
    END IF;

    SELECT wallet_id, record_id, type, amount INTO reservation
      FROM creditos.ledger_entries WHERE id = NEW.reservation_id;
    IF NOT FOUND OR reservation.type <> 'RESERVE'
        OR reservation.wallet_id <> NEW.wallet_id OR reservation.record_id <> NEW.record_id THEN
        RAISE EXCEPTION 'Registro %: % sem a reserva correspondente nesta carteira.', NEW.record_id, NEW.type
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF NEW.type = 'REFUND' AND NEW.amount <> -reservation.amount THEN
        RAISE EXCEPTION 'Registro %: o estorno (%) deve devolver exatamente o reservado (%).', NEW.record_id, NEW.amount, -reservation.amount
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN NEW;
END
$$;

-- Down Migration

CREATE OR REPLACE FUNCTION creditos.guard_ledger_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    reservation RECORD;
BEGIN
    IF NEW.type = 'GRANT' THEN
        RETURN NEW;
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('creditos.ledger_entries:' || NEW.record_id));

    IF NEW.type = 'RESERVE' THEN
        IF EXISTS (
            SELECT 1 FROM creditos.ledger_entries r
             WHERE r.record_id = NEW.record_id AND r.type = 'RESERVE'
               AND NOT EXISTS (SELECT 1 FROM creditos.ledger_entries c WHERE c.reservation_id = r.id)
        ) THEN
            RAISE EXCEPTION 'Registro %: já há uma reserva aberta.', NEW.record_id
                USING ERRCODE = 'integrity_constraint_violation';
        END IF;
        IF EXISTS (SELECT 1 FROM creditos.ledger_entries WHERE record_id = NEW.record_id AND type = 'CONFIRM') THEN
            RAISE EXCEPTION 'Registro %: a captura já foi cobrada.', NEW.record_id
                USING ERRCODE = 'integrity_constraint_violation';
        END IF;
        RETURN NEW;
    END IF;

    SELECT wallet_id, record_id, type, amount INTO reservation
      FROM creditos.ledger_entries WHERE id = NEW.reservation_id;
    IF NOT FOUND OR reservation.type <> 'RESERVE'
        OR reservation.wallet_id <> NEW.wallet_id OR reservation.record_id <> NEW.record_id THEN
        RAISE EXCEPTION 'Registro %: % sem a reserva correspondente nesta carteira.', NEW.record_id, NEW.type
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    IF NEW.type = 'REFUND' AND NEW.amount <> -reservation.amount THEN
        RAISE EXCEPTION 'Registro %: o estorno (%) deve devolver exatamente o reservado (%).', NEW.record_id, NEW.amount, -reservation.amount
            USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN NEW;
END
$$;

DROP INDEX IF EXISTS creditos.uq_ledger_one_purchase_per_purchase;

ALTER TABLE creditos.ledger_entries
    DROP CONSTRAINT IF EXISTS ck_ledger_purchase_only_for_purchases,
    DROP CONSTRAINT IF EXISTS ck_ledger_record_only_for_captures,
    DROP CONSTRAINT IF EXISTS ck_ledger_amount_sign,
    DROP CONSTRAINT IF EXISTS ck_ledger_type,
    DROP COLUMN IF EXISTS purchase_id;

ALTER TABLE creditos.ledger_entries
    ADD CONSTRAINT ck_ledger_type CHECK (type IN ('GRANT', 'RESERVE', 'CONFIRM', 'REFUND')),
    ADD CONSTRAINT ck_ledger_amount_sign CHECK (
        (type = 'GRANT' AND amount > 0)
        OR (type = 'RESERVE' AND amount < 0)
        OR (type = 'CONFIRM' AND amount = 0)
        OR (type = 'REFUND' AND amount > 0)
    ),
    ADD CONSTRAINT ck_ledger_record_only_for_captures CHECK ((type = 'GRANT') = (record_id IS NULL));

DROP TABLE IF EXISTS creditos.purchases;
DROP TABLE IF EXISTS creditos.credit_packages;
