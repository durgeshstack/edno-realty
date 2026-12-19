import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.raw(`
    CREATE TABLE chart_of_accounts (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      account_code    VARCHAR(30) NOT NULL UNIQUE,
      account_name    VARCHAR(200) NOT NULL,
      account_type    VARCHAR(20) NOT NULL,
      parent_id       BIGINT REFERENCES chart_of_accounts(id),
      is_active       BOOLEAN NOT NULL DEFAULT TRUE,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_coa_parent ON chart_of_accounts(parent_id);
    CREATE INDEX idx_coa_type   ON chart_of_accounts(account_type);

    CREATE TABLE journal_entries (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      entry_code      VARCHAR(30) NOT NULL UNIQUE,
      entry_date      DATE NOT NULL,
      description     TEXT,
      reference_type  VARCHAR(50),
      reference_id    BIGINT,
      status          VARCHAR(20) NOT NULL DEFAULT 'draft',
      created_by      BIGINT REFERENCES users(id),
      posted_by       BIGINT REFERENCES users(id),
      posted_at       TIMESTAMPTZ,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_je_date   ON journal_entries(entry_date);
    CREATE INDEX idx_je_status ON journal_entries(status);
    CREATE INDEX idx_je_ref    ON journal_entries(reference_type, reference_id);

    CREATE TABLE journal_entry_lines (
      id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      journal_entry_id BIGINT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
      account_id       BIGINT NOT NULL REFERENCES chart_of_accounts(id),
      debit            DECIMAL(15,2) NOT NULL DEFAULT 0,
      credit           DECIMAL(15,2) NOT NULL DEFAULT 0,
      narration        TEXT,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT chk_debit_or_credit CHECK (
        (debit > 0 AND credit = 0) OR (debit = 0 AND credit > 0)
      )
    );

    CREATE INDEX idx_jel_entry   ON journal_entry_lines(journal_entry_id);
    CREATE INDEX idx_jel_account ON journal_entry_lines(account_id);

    CREATE TABLE invoices (
      id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      invoice_number      VARCHAR(50) NOT NULL UNIQUE,
      type                VARCHAR(30) NOT NULL,
      party_type          VARCHAR(20) NOT NULL,
      party_id            BIGINT NOT NULL,
      amount              DECIMAL(15,2) NOT NULL,
      gst_amount          DECIMAL(15,2) DEFAULT 0,
      tds_amount          DECIMAL(15,2) DEFAULT 0,
      total_amount        DECIMAL(15,2) NOT NULL,
      status              VARCHAR(20) NOT NULL DEFAULT 'draft',
      due_date            DATE,
      paid_at             TIMESTAMPTZ,
      reference_type      VARCHAR(50),
      reference_id        BIGINT,
      created_by          BIGINT REFERENCES users(id),
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_invoices_party  ON invoices(party_type, party_id);
    CREATE INDEX idx_invoices_status ON invoices(status);
    CREATE INDEX idx_invoices_type   ON invoices(type);

    CREATE TABLE expenses (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      expense_code    VARCHAR(30) NOT NULL UNIQUE,
      expense_date    DATE NOT NULL,
      category        VARCHAR(50) NOT NULL,
      amount          DECIMAL(15,2) NOT NULL,
      gst_amount      DECIMAL(15,2) DEFAULT 0,
      vendor          VARCHAR(200),
      description     TEXT,
      approved_by     BIGINT REFERENCES users(id),
      created_by      BIGINT REFERENCES users(id),
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_expenses_date     ON expenses(expense_date);
    CREATE INDEX idx_expenses_category ON expenses(category);

    CREATE TABLE bank_transactions (
      id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      bank_account    VARCHAR(100) NOT NULL,
      txn_date        DATE NOT NULL,
      txn_type        VARCHAR(20) NOT NULL,
      amount          DECIMAL(15,2) NOT NULL,
      reference       VARCHAR(150),
      statement_ref   VARCHAR(150),
      reconciled      BOOLEAN NOT NULL DEFAULT FALSE,
      reconciled_by   BIGINT REFERENCES users(id),
      reconciled_at   TIMESTAMPTZ,
      notes           TEXT,
      created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX idx_bt_date       ON bank_transactions(txn_date);
    CREATE INDEX idx_bt_reconciled ON bank_transactions(reconciled);
  `);
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('bank_transactions');
  await knex.schema.dropTableIfExists('expenses');
  await knex.schema.dropTableIfExists('invoices');
  await knex.schema.dropTableIfExists('journal_entry_lines');
  await knex.schema.dropTableIfExists('journal_entries');
  await knex.schema.dropTableIfExists('chart_of_accounts');
}
