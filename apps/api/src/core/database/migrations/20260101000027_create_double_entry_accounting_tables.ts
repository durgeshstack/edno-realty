import type { Knex } from 'knex';

/**
 * Migration: Responsibility #13 — Double-Entry Accounting, COA, Ledger Balance Trigger,
 * Immutable Entries, Quarterly True-Ups, Payouts & Clawback Columns.
 */
export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    -- 1. Chart of Accounts (5 standard types)
    CREATE TABLE IF NOT EXISTS chart_of_accounts (
      id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      account_code          VARCHAR(20) NOT NULL UNIQUE,
      account_name          VARCHAR(200) NOT NULL,
      account_type          VARCHAR(20) NOT NULL,
      account_subtype       VARCHAR(50),
      parent_id             BIGINT REFERENCES chart_of_accounts(id),
      is_system             BOOLEAN NOT NULL DEFAULT TRUE,
      is_active             BOOLEAN NOT NULL DEFAULT TRUE,
      opening_balance       DECIMAL(15,2) NOT NULL DEFAULT 0,
      opening_balance_type  VARCHAR(10) NOT NULL DEFAULT 'debit',
      created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_coa_type CHECK (account_type IN ('asset', 'liability', 'income', 'expense', 'equity')),
      CONSTRAINT chk_coa_opening_type CHECK (opening_balance_type IN ('debit', 'credit'))
    );

    ALTER TABLE chart_of_accounts
      ADD COLUMN IF NOT EXISTS account_subtype VARCHAR(50),
      ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS opening_balance DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS opening_balance_type VARCHAR(10) NOT NULL DEFAULT 'debit';

    CREATE INDEX IF NOT EXISTS idx_coa_type ON chart_of_accounts(account_type);
    CREATE INDEX IF NOT EXISTS idx_coa_parent ON chart_of_accounts(parent_id);

    -- Seed all 19 system accounts idempotently
    INSERT INTO chart_of_accounts (account_code, account_name, account_type, account_subtype, is_system) VALUES
      ('1001', 'Bank Account', 'asset', 'current_asset', TRUE),
      ('1002', 'Cash in Hand', 'asset', 'current_asset', TRUE),
      ('1010', 'Receivable from Builder', 'asset', 'current_asset', TRUE),
      ('1020', 'Receivable from Partner', 'asset', 'current_asset', TRUE),
      ('1030', 'TDS Receivable', 'asset', 'current_asset', TRUE),
      ('1040', 'GST Input Credit', 'asset', 'current_asset', TRUE),
      ('2001', 'Payable to Partner', 'liability', 'current_liability', TRUE),
      ('2010', 'Payable to Builder', 'liability', 'current_liability', TRUE),
      ('2020', 'TDS Payable', 'liability', 'current_liability', TRUE),
      ('2030', 'GST Payable', 'liability', 'current_liability', TRUE),
      ('3001', 'Retained Earnings', 'equity', 'equity', TRUE),
      ('3002', 'Capital Account', 'equity', 'equity', TRUE),
      ('4001', 'Commission Income - Builder', 'income', 'operating_income', TRUE),
      ('4002', 'Commission Income - Other', 'income', 'other_income', TRUE),
      ('4010', 'Partner Commission Recovery', 'income', 'contra_expense', TRUE),
      ('5001', 'Partner Commission Expense', 'expense', 'direct_expense', TRUE),
      ('5002', 'Partner Commission - True-Up', 'expense', 'direct_expense', TRUE),
      ('5003', 'Partner Commission - Bonuses', 'expense', 'direct_expense', TRUE),
      ('5010', 'Bad Debts', 'expense', 'operating_expense', TRUE)
    ON CONFLICT (account_code) DO NOTHING;

    -- 2. Double-entry Transactions Header
    CREATE TABLE IF NOT EXISTS transactions (
      id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      transaction_code            VARCHAR(30) NOT NULL UNIQUE,
      transaction_date            DATE NOT NULL,
      description                 TEXT NOT NULL,
      reference_type              VARCHAR(50) NOT NULL,
      reference_id                BIGINT,
      is_reversal                 BOOLEAN NOT NULL DEFAULT FALSE,
      reversal_of_transaction_id  BIGINT REFERENCES transactions(id),
      reversal_reason             TEXT,
      status                      VARCHAR(20) NOT NULL DEFAULT 'posted',
      created_by                  BIGINT REFERENCES users(id),
      posted_by                   BIGINT REFERENCES users(id),
      posted_at                   TIMESTAMPTZ,
      created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_txn_status CHECK (status IN ('draft', 'posted', 'voided'))
    );

    CREATE INDEX IF NOT EXISTS idx_txn_date ON transactions(transaction_date);
    CREATE INDEX IF NOT EXISTS idx_txn_ref ON transactions(reference_type, reference_id);
    CREATE INDEX IF NOT EXISTS idx_txn_status ON transactions(status);

    -- 3. Double-entry Ledger Lines (immutable + deferred balance trigger)
    CREATE TABLE IF NOT EXISTS ledger_entries (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      transaction_id  BIGINT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
      account_id      BIGINT NOT NULL REFERENCES chart_of_accounts(id),
      party_type      VARCHAR(20),
      party_id        BIGINT,
      debit_amount    DECIMAL(15,2) NOT NULL DEFAULT 0,
      credit_amount   DECIMAL(15,2) NOT NULL DEFAULT 0,
      narration       TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_le_debit_or_credit CHECK (
        (debit_amount > 0 AND credit_amount = 0) OR
        (debit_amount = 0 AND credit_amount > 0)
      ),
      CONSTRAINT chk_le_party_pair CHECK (
        party_type IS NULL OR party_type = 'company' OR party_id IS NOT NULL
      )
    );

    CREATE INDEX IF NOT EXISTS idx_le_txn ON ledger_entries(transaction_id);
    CREATE INDEX IF NOT EXISTS idx_le_account ON ledger_entries(account_id);
    CREATE INDEX IF NOT EXISTS idx_le_party ON ledger_entries(party_type, party_id);

    -- Deferred balance enforcement: SUM(debit) MUST equal SUM(credit) at COMMIT
    CREATE OR REPLACE FUNCTION check_transaction_balance()
    RETURNS TRIGGER AS $$
    DECLARE
      v_transaction_id BIGINT;
      v_total_debit DECIMAL(15,2);
      v_total_credit DECIMAL(15,2);
    BEGIN
      v_transaction_id := NEW.transaction_id;
      SELECT COALESCE(SUM(debit_amount), 0), COALESCE(SUM(credit_amount), 0)
      INTO v_total_debit, v_total_credit
      FROM ledger_entries
      WHERE transaction_id = v_transaction_id;

      IF v_total_debit <> v_total_credit THEN
        RAISE EXCEPTION 'Transaction % is unbalanced: debit=% credit=%',
          v_transaction_id, v_total_debit, v_total_credit;
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;

    CREATE CONSTRAINT TRIGGER trg_ledger_balance
      AFTER INSERT ON ledger_entries
      DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION check_transaction_balance();

    -- Immutability trigger: ledger entries can never be edited or deleted
    CREATE OR REPLACE FUNCTION forbid_accounting_ledger_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'ledger_entries is immutable; post a reversal transaction instead.';
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER trg_forbid_le_update_delete
      BEFORE UPDATE OR DELETE ON ledger_entries
      FOR EACH ROW EXECUTE FUNCTION forbid_accounting_ledger_mutation();

    -- 4. Quarterly True-Ups (unique per partner, rule, year, quarter for idempotency)
    CREATE TABLE IF NOT EXISTS quarterly_true_ups (
      id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      partner_id            BIGINT NOT NULL REFERENCES partners(id),
      commission_rule_id    BIGINT NOT NULL REFERENCES commission_rules(id),
      period_year           INT NOT NULL,
      period_quarter        INT NOT NULL,
      total_units           INT NOT NULL,
      aggregate_base        DECIMAL(15,2) NOT NULL,
      slab_unlocked         JSONB NOT NULL,
      base_commission_due   DECIMAL(15,2) NOT NULL,
      flat_bonus_due        DECIMAL(15,2) NOT NULL DEFAULT 0,
      extra_rate_bonus_due  DECIMAL(15,2) NOT NULL DEFAULT 0,
      campaign_bonuses_due  DECIMAL(15,2) NOT NULL DEFAULT 0,
      total_commission_due  DECIMAL(15,2) NOT NULL,
      advances_paid         DECIMAL(15,2) NOT NULL,
      delta_amount          DECIMAL(15,2) NOT NULL,
      transaction_id        BIGINT REFERENCES transactions(id),
      status                VARCHAR(20) NOT NULL DEFAULT 'calculated',
      calculated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      paid_at               TIMESTAMPTZ,
      created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_qtu_quarter CHECK (period_quarter BETWEEN 1 AND 4),
      CONSTRAINT uq_qtu_partner_rule_period UNIQUE (partner_id, commission_rule_id, period_year, period_quarter)
    );

    -- 5. Align existing tables with Responsibility #13 columns
    ALTER TABLE partner_commissions
      ADD COLUMN IF NOT EXISTS base_commission_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS flat_bonus_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS extra_rate_bonus_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS campaign_bonus_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS advance_transaction_id BIGINT REFERENCES transactions(id),
      ADD COLUMN IF NOT EXISTS true_up_transaction_id BIGINT REFERENCES transactions(id),
      ADD COLUMN IF NOT EXISTS calculated_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS payable_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

    ALTER TABLE builder_commissions
      ADD COLUMN IF NOT EXISTS builder_commission_percent DECIMAL(5,2),
      ADD COLUMN IF NOT EXISTS base_amount_snapshot DECIMAL(15,2),
      ADD COLUMN IF NOT EXISTS tds_deducted DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(100),
      ADD COLUMN IF NOT EXISTS receivable_transaction_id BIGINT REFERENCES transactions(id),
      ADD COLUMN IF NOT EXISTS receipt_transaction_id BIGINT REFERENCES transactions(id),
      ADD COLUMN IF NOT EXISTS reversal_transaction_id BIGINT REFERENCES transactions(id);

    ALTER TABLE partner_payouts
      ADD COLUMN IF NOT EXISTS tds_deduction DECIMAL(15,2) NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS transaction_id BIGINT REFERENCES transactions(id),
      ADD COLUMN IF NOT EXISTS requested_by BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cancelled_by BIGINT REFERENCES users(id),
      ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;

    ALTER TABLE commission_clawbacks
      ADD COLUMN IF NOT EXISTS transaction_id BIGINT REFERENCES transactions(id),
      ADD COLUMN IF NOT EXISTS applied_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS manual_invoice_number VARCHAR(50),
      ADD COLUMN IF NOT EXISTS manual_notes TEXT,
      ADD COLUMN IF NOT EXISTS created_by BIGINT REFERENCES users(id);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw(`
    ALTER TABLE commission_clawbacks
      DROP COLUMN IF EXISTS created_by,
      DROP COLUMN IF EXISTS manual_notes,
      DROP COLUMN IF EXISTS manual_invoice_number,
      DROP COLUMN IF EXISTS applied_at,
      DROP COLUMN IF EXISTS transaction_id;

    ALTER TABLE partner_payouts
      DROP COLUMN IF EXISTS cancellation_reason,
      DROP COLUMN IF EXISTS cancelled_at,
      DROP COLUMN IF EXISTS cancelled_by,
      DROP COLUMN IF EXISTS paid_at,
      DROP COLUMN IF EXISTS approved_at,
      DROP COLUMN IF EXISTS requested_at,
      DROP COLUMN IF EXISTS requested_by,
      DROP COLUMN IF EXISTS transaction_id,
      DROP COLUMN IF EXISTS tds_deduction;

    ALTER TABLE builder_commissions
      DROP COLUMN IF EXISTS reversal_transaction_id,
      DROP COLUMN IF EXISTS receipt_transaction_id,
      DROP COLUMN IF EXISTS receivable_transaction_id,
      DROP COLUMN IF EXISTS payment_reference,
      DROP COLUMN IF EXISTS tds_deducted,
      DROP COLUMN IF EXISTS base_amount_snapshot,
      DROP COLUMN IF EXISTS builder_commission_percent;

    ALTER TABLE partner_commissions
      DROP COLUMN IF EXISTS paid_at,
      DROP COLUMN IF EXISTS payable_at,
      DROP COLUMN IF EXISTS calculated_at,
      DROP COLUMN IF EXISTS true_up_transaction_id,
      DROP COLUMN IF EXISTS advance_transaction_id,
      DROP COLUMN IF EXISTS campaign_bonus_amount,
      DROP COLUMN IF EXISTS extra_rate_bonus_amount,
      DROP COLUMN IF EXISTS flat_bonus_amount,
      DROP COLUMN IF EXISTS base_commission_amount;

    DROP TABLE IF EXISTS quarterly_true_ups;
    DROP TRIGGER IF EXISTS trg_forbid_le_update_delete ON ledger_entries;
    DROP FUNCTION IF EXISTS forbid_accounting_ledger_mutation();
    DROP TRIGGER IF EXISTS trg_ledger_balance ON ledger_entries;
    DROP FUNCTION IF EXISTS check_transaction_balance();
    DROP TABLE IF EXISTS ledger_entries;
    DROP TABLE IF EXISTS transactions;
    DROP TABLE IF EXISTS chart_of_accounts;
  `);
}
