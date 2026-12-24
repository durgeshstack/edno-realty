# RESPONSIBILITY #20 — Finance ERP Complete (Invoices, Expenses, GST, TDS, Bank Reconciliation & Manual Journal Entries)

**Sequence:** #20  
**Role:** Super Admin (full control) + Accountant (full finance operations) + City Admin (own-city expense read-only)  
**Depends on:** #1 Auth, #4 Roles & Permissions, #11 Booking Verification, #13 Commission Calculation, Payout & Double-Entry Accounting, #15 Audit Logs, #16 Settings & Configuration, #19 Communication Log  
**Blocks:** #2 Super Admin Dashboard (`finance_snapshot` widget + overdue invoice / expense approval alerts), CA-ready statutory filing exports

---

## 1. OVERVIEW

[Responsibility #13](./%20RESPONSIBILITY%20%2313%20%E2%80%94%20Commission%20Calculation%20%26%20Payout.md) ne core double-entry foundation cover kiya tha — Chart of Accounts, Transactions, Ledger Entries, Builder Commission, Partner Payouts, Clawbacks, Trial Balance, Balance Sheet, aur P&L. **Ye module baaki sabhi Finance ERP workflows complete karta hai**:

1. **Invoices** — GST-compliant builder commission invoices & partner commission invoices, PDF generation, email dispatch, payment recording
2. **Expenses** — Operating expense capture, S3 receipt upload, maker-checker approval (Accountant enters, Super Admin/Manager approves)
3. **GST Reports** — Output GST collected, Input GST paid, net payable, GSTR-1 & GSTR-3B data preparation, CA-ready Excel export
4. **TDS Reports** — TDS deducted on partner payouts, TDS receivable from builders, TDS payable to govt, Section-wise (194H etc.), Form 26Q data, challan deposit tracking
5. **Bank Reconciliation** — Bank account list, CSV statement import, auto-match, manual match, unmatched review queue, reconciliation report export
6. **Manual Journal Entries** — Voucher-based manual entries (`payment` / `receipt` / `journal` / `contra`), draft editing, balanced commit posting, immutable reversal

**Core principle:** Har posted invoice, invoice payment, approved expense, TDS deposit, aur manual journal entry **ek hi double-entry ledger engine** (`transactions` + `ledger_entries` from #13) mein post hoti hai — koi duplicate parallel balance sheet ya shadow totals nahi.

---

## 2. PREREQUISITES

Before implementing this responsibility:

- [ ] #1 Auth complete
- [ ] #4 Roles & Permissions complete — `invoice.*`, `expense.*`, `gst.*`, `tds.*`, `bank_reconciliation.*`, `journal_entry.*` permissions seeded
- [ ] #13 Commission & Double-Entry Accounting complete:
  - `chart_of_accounts` (19+ seeded system accounts `1001`–`5010`, plus operating expense accounts added below)
  - `transactions` + `ledger_entries` with deferred balance trigger & immutability trigger (`20260101000027`, `20260101000028`)
  - `builder_commissions`, `partner_commissions`, `partner_payouts`
- [ ] #15 Audit Logs complete (`logAudit()` helper, immutable `audit_logs`)
- [ ] #16 Settings & Configuration complete (`company.name`, `company.gstin`, `company.pan`, `company.registered_address`, `company.bank_*`, `numbering.invoice_prefix`, `tax.gst_rate_percent`, `tax.builder_tds_rate_percent`, `tax.partner_tds_rate_percent`, `tax.tds_threshold_amount`, `integrations.email_*`)
- [ ] Existing migration `20260101000025_create_finance_erp_tables.ts` tables present: `invoices`, `expenses`, `bank_transactions`, `journal_entries`, `journal_entry_lines`
- [ ] AWS S3 bucket configured (invoice PDFs + expense receipts + imported bank statement CSVs)
- [ ] Email service (SMTP / AWS SES) wired to `communications` log (#19)
- [ ] PDF generator (e.g., server-side HTML-to-PDF / PDFKit) and streaming `.xlsx` generator configured

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Single ledger source of truth | `transactions` + `ledger_entries` (#13) hold ALL posted accounting balances; `journal_entries` acts as voucher header linked via `transaction_id` |
| D-2 | Invoice numbering | `INV-YYYY-XXXX` (yearly reset via `sequences` table from #16, prefix from `numbering.invoice_prefix`) |
| D-3 | GST treatment | **Single configurable GST rate** (`tax.gst_rate_percent`, default 18%) on company/builder commission invoices; **no GST on partner payout** (per #16 Q3) |
| D-4 | Expense workflow | **Maker-checker** — Accountant creates (`pending_approval`), Super Admin / approved Manager approves or rejects; self-approval blocked |
| D-5 | Expense numbering | `EXP-YYYY-XXXX` (yearly reset via `sequences`) |
| D-6 | Journal Entry numbering | `JE-YYYY-XXXX` (yearly reset via `sequences`) |
| D-7 | Journal Entry immutability | Draft entries editable; **posted entries immutable** — corrections ONLY via reversal entry |
| D-8 | Bank statement import | **CSV upload** (configurable column mapping preset per bank), duplicate line hash check |
| D-9 | Bank auto-match rule | Exact amount + date tolerance (±3 days) + optional reference/UTR match; ambiguous matches stay `unmatched` for manual review |
| D-10 | TDS section default | **Section 194H** (commission/brokerage) default configurable per party/rule; rate & threshold from #16 |
| D-11 | Overdue invoice rule | Daily cron flags `sent` / `partially_paid` invoices where `due_date < CURRENT_DATE` as `overdue` |
| D-12 | Soft delete only | `deleted_at` timestamp on drafts / rejected expenses; **posted financial docs are cancelled/reversed, never deleted** |
| D-13 | Export format | PDF for individual GST invoices; Excel (`.xlsx`) for lists, GST/GSTR, TDS/26Q, and bank reconciliation |
| D-14 | Browser URL IDs | Hex-encoded IDs (`encodeRouteId`/`decodeRouteId`) in all frontend URLs |
| D-15 | Audit logging | All creates, updates, sends, approvals, rejections, posts, reversals, imports, matches, deposits, and exports logged via `logAudit()` |

---

## 4. SCOPE

### ✅ IN SCOPE (Phase 1)

- **4.1 Invoices:** builder commission & partner commission invoices, line items, HSN/SAC (default `997222` / real estate brokerage), company GSTIN, GST/TDS computation, status workflow (`draft` → `sent` → `partially_paid`/`paid`/`overdue`/`cancelled`), PDF download, email dispatch (logged in #19), payment recording with auto journal entry
- **4.2 Expenses:** operating expense entry with 8 categories, GST input tracking, S3 receipt upload/download, approval/rejection workflow, soft delete for draft/rejected, auto journal entry on approval
- **4.3 GST Reports:** GST Collected, GST Paid (Input Credit), Net GST Payable, month-wise summary, GSTR-1 data prep, GSTR-3B data prep, CA-friendly Excel export
- **4.4 TDS Reports:** TDS Deducted (partner payouts), TDS Receivable (deducted by builders), TDS Payable to Govt, section-wise breakdown (194H etc.), Form 26Q data prep, TDS challan deposit entry + auto journal entry, Excel export
- **4.5 Bank Reconciliation:** bank account listing (company settings + active ledger banks), CSV statement import, auto-match engine, manual match/unmatch, unmatched queue, reconciliation status tracking, Excel export
- **4.6 Manual Journal Entries:** debit/credit line editor with live balance indicator, `is_manual` flag + `voucher_type` (`payment`/`receipt`/`journal`/`contra`), draft edit, post-to-ledger (DB balanced trigger), immutable reversal

### ❌ OUT OF SCOPE (Phase 1)

- Direct GST portal API / e-invoicing IRP filing (Phase 1 exports CA-ready GSTR-1/3B Excel)
- Direct TRACES / NSDL Form 26Q electronic filing (Phase 1 exports structured 26Q Excel)
- Live bank API feeds / Open Banking auto-sync (Phase 1 uses CSV upload)
- Multi-currency / forex accounting (INR `₹` only)
- Automated payroll processing / payslips (salary totals entered as expense/journal entries)
- Inventory / fixed asset depreciation schedules — Phase 2

---

## 5. SCHEMA RECONCILIATION (#13 + Migration 025 + #20)

> **Important architectural note for coding agents:**  
> Migration `20260101000025` created `chart_of_accounts`, `journal_entries`, `journal_entry_lines`, `invoices`, `expenses`, and `bank_transactions`. Migrations `20260101000027` + `028` created `transactions` + `ledger_entries` with strict immutability and balance triggers.  
> To guarantee **zero balance drift**, `journal_entries` stores voucher metadata (`voucher_type`, `is_manual`, `transaction_id`), and **posting a journal entry atomically creates a posted `transactions` + `ledger_entries` pair** using the exact same debit/credit lines. Trial Balance, Balance Sheet, P&L, GST, and TDS reports always query `ledger_entries` / `transactions` (single source of truth).

---

## 6. DATABASE SCHEMA

### 6.1 Additional Seeded COA Accounts (Operating Expenses & Bank Reconciliation)

```sql
INSERT INTO chart_of_accounts (account_code, account_name, account_type, account_subtype, is_system) VALUES
  ('5020', 'Rent Expense',                'expense', 'operating_expense', TRUE),
  ('5021', 'Salaries & Wages',            'expense', 'operating_expense', TRUE),
  ('5022', 'Marketing & Advertising',     'expense', 'operating_expense', TRUE),
  ('5023', 'Travel & Conveyance',         'expense', 'operating_expense', TRUE),
  ('5024', 'Professional & Legal Fees',   'expense', 'operating_expense', TRUE),
  ('5025', 'IT & Cloud Infrastructure',   'expense', 'operating_expense', TRUE),
  ('5026', 'Office Supplies & Utilities', 'expense', 'operating_expense', TRUE),
  ('5029', 'Miscellaneous Expense',       'expense', 'operating_expense', TRUE),
  ('2025', 'Accounts Payable - Vendors',  'liability', 'current_liability', TRUE)
ON CONFLICT (account_code) DO NOTHING;
```

### 6.2 Invoices Alignment + Line Items + Payments

```sql
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS invoice_date         DATE NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS party_name           VARCHAR(200),
  ADD COLUMN IF NOT EXISTS party_gstin          VARCHAR(15),
  ADD COLUMN IF NOT EXISTS party_pan            VARCHAR(10),
  ADD COLUMN IF NOT EXISTS party_address        TEXT,
  ADD COLUMN IF NOT EXISTS place_of_supply      VARCHAR(100),
  ADD COLUMN IF NOT EXISTS hsn_sac_code         VARCHAR(20) NOT NULL DEFAULT '997222',
  ADD COLUMN IF NOT EXISTS gst_rate_percent     DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_amount          DECIMAL(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_amount          DECIMAL(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_amount          DECIMAL(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tds_rate_percent     DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tds_section          VARCHAR(10),
  ADD COLUMN IF NOT EXISTS paid_amount          DECIMAL(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS balance_amount       DECIMAL(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sent_at              TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sent_to_email        VARCHAR(200),
  ADD COLUMN IF NOT EXISTS pdf_file_id          BIGINT REFERENCES files(id),
  ADD COLUMN IF NOT EXISTS notes                TEXT,
  ADD COLUMN IF NOT EXISTS cancelled_at         TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_by         BIGINT REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS cancellation_reason  TEXT,
  ADD COLUMN IF NOT EXISTS city_id              BIGINT REFERENCES cities(id),
  ADD COLUMN IF NOT EXISTS transaction_id       BIGINT REFERENCES transactions(id),
  ADD COLUMN IF NOT EXISTS deleted_at           TIMESTAMPTZ;

ALTER TABLE invoices DROP CONSTRAINT IF EXISTS chk_invoices_type;
ALTER TABLE invoices ADD CONSTRAINT chk_invoices_type
  CHECK (type IN ('builder_commission', 'partner_commission', 'manual_sales', 'debit_note', 'credit_note'));

ALTER TABLE invoices DROP CONSTRAINT IF EXISTS chk_invoices_status;
ALTER TABLE invoices ADD CONSTRAINT chk_invoices_status
  CHECK (status IN ('draft', 'sent', 'partially_paid', 'paid', 'overdue', 'cancelled'));

CREATE TABLE IF NOT EXISTS invoice_line_items (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id        BIGINT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  description       VARCHAR(500) NOT NULL,
  hsn_sac_code      VARCHAR(20) NOT NULL DEFAULT '997222',
  quantity          DECIMAL(10,2) NOT NULL DEFAULT 1,
  unit_price        DECIMAL(15,2) NOT NULL,
  taxable_amount    DECIMAL(15,2) NOT NULL,
  gst_rate_percent  DECIMAL(5,2) NOT NULL DEFAULT 0,
  gst_amount        DECIMAL(15,2) NOT NULL DEFAULT 0,
  line_total        DECIMAL(15,2) NOT NULL,
  reference_type    VARCHAR(50),
  reference_id      BIGINT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ili_invoice ON invoice_line_items(invoice_id);

CREATE TABLE IF NOT EXISTS invoice_payments (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id        BIGINT NOT NULL REFERENCES invoices(id),
  payment_date      DATE NOT NULL,
  amount            DECIMAL(15,2) NOT NULL,
  tds_deducted      DECIMAL(15,2) NOT NULL DEFAULT 0,
  payment_mode      VARCHAR(30) NOT NULL,
  reference_number  VARCHAR(100),
  bank_account      VARCHAR(100),
  notes             TEXT,
  transaction_id    BIGINT REFERENCES transactions(id),
  idempotency_key   VARCHAR(160) UNIQUE,
  recorded_by       BIGINT REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_inv_pay_positive CHECK (amount > 0 AND tds_deducted >= 0)
);

CREATE INDEX IF NOT EXISTS idx_ip_invoice ON invoice_payments(invoice_id);
```

### 6.3 Expenses Alignment

```sql
ALTER TABLE expenses
  ADD COLUMN IF NOT EXISTS city_id            BIGINT REFERENCES cities(id),
  ADD COLUMN IF NOT EXISTS gst_rate_percent   DECIMAL(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS vendor_gstin       VARCHAR(15),
  ADD COLUMN IF NOT EXISTS vendor_invoice_no  VARCHAR(50),
  ADD COLUMN IF NOT EXISTS total_amount       DECIMAL(15,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status             VARCHAR(30) NOT NULL DEFAULT 'pending_approval',
  ADD COLUMN IF NOT EXISTS receipt_file_id    BIGINT REFERENCES files(id),
  ADD COLUMN IF NOT EXISTS payment_mode       VARCHAR(30),
  ADD COLUMN IF NOT EXISTS payment_reference  VARCHAR(100),
  ADD COLUMN IF NOT EXISTS approved_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejected_by        BIGINT REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS rejected_at        TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason   TEXT,
  ADD COLUMN IF NOT EXISTS transaction_id     BIGINT REFERENCES transactions(id),
  ADD COLUMN IF NOT EXISTS deleted_at         TIMESTAMPTZ;

ALTER TABLE expenses DROP CONSTRAINT IF EXISTS chk_expenses_category;
ALTER TABLE expenses ADD CONSTRAINT chk_expenses_category CHECK (
  category IN (
    'rent', 'salary', 'marketing', 'travel',
    'professional_fees', 'it_infrastructure', 'office_supplies', 'other'
  )
);

ALTER TABLE expenses DROP CONSTRAINT IF EXISTS chk_expenses_status;
ALTER TABLE expenses ADD CONSTRAINT chk_expenses_status
  CHECK (status IN ('draft', 'pending_approval', 'approved', 'rejected', 'paid'));

CREATE INDEX IF NOT EXISTS idx_expenses_status ON expenses(status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_expenses_city   ON expenses(city_id) WHERE deleted_at IS NULL;
```

### 6.4 TDS Challan Deposits

```sql
CREATE TABLE IF NOT EXISTS tds_deposits (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  challan_number    VARCHAR(50) NOT NULL UNIQUE,
  bsr_code          VARCHAR(20),
  deposit_date      DATE NOT NULL,
  period_year       INT NOT NULL,
  period_month      INT NOT NULL,
  tds_section       VARCHAR(10) NOT NULL DEFAULT '194H',
  amount            DECIMAL(15,2) NOT NULL,
  bank_account      VARCHAR(100),
  payment_reference VARCHAR(100),
  receipt_file_id   BIGINT REFERENCES files(id),
  transaction_id    BIGINT REFERENCES transactions(id),
  notes             TEXT,
  created_by        BIGINT REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_tds_month CHECK (period_month BETWEEN 1 AND 12),
  CONSTRAINT chk_tds_amt CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_tds_period ON tds_deposits(period_year, period_month, tds_section);
```

### 6.5 Bank Statements & Reconciliation

```sql
CREATE TABLE IF NOT EXISTS bank_statement_imports (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  bank_account      VARCHAR(100) NOT NULL,
  file_id           BIGINT REFERENCES files(id),
  filename          VARCHAR(255) NOT NULL,
  period_from       DATE,
  period_to         DATE,
  total_rows        INT NOT NULL DEFAULT 0,
  imported_rows     INT NOT NULL DEFAULT 0,
  duplicate_rows    INT NOT NULL DEFAULT 0,
  imported_by       BIGINT REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bank_statement_entries (
  id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  import_id               BIGINT NOT NULL REFERENCES bank_statement_imports(id),
  bank_account            VARCHAR(100) NOT NULL,
  txn_date                DATE NOT NULL,
  value_date              DATE,
  description             TEXT,
  reference               VARCHAR(150),
  debit_amount            DECIMAL(15,2) NOT NULL DEFAULT 0,
  credit_amount           DECIMAL(15,2) NOT NULL DEFAULT 0,
  running_balance         DECIMAL(15,2),
  row_hash                VARCHAR(64) NOT NULL UNIQUE,
  match_status            VARCHAR(20) NOT NULL DEFAULT 'unmatched',
  matched_transaction_id  BIGINT REFERENCES transactions(id),
  matched_bank_txn_id     BIGINT REFERENCES bank_transactions(id),
  match_type              VARCHAR(20),
  reconciled_by           BIGINT REFERENCES users(id),
  reconciled_at           TIMESTAMPTZ,
  notes                   TEXT,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_bse_match_status CHECK (match_status IN ('unmatched', 'auto_matched', 'manual_matched', 'ignored')),
  CONSTRAINT chk_bse_dir CHECK (
    (debit_amount > 0 AND credit_amount = 0) OR (debit_amount = 0 AND credit_amount > 0)
  )
);

CREATE INDEX IF NOT EXISTS idx_bse_account_date ON bank_statement_entries(bank_account, txn_date);
CREATE INDEX IF NOT EXISTS idx_bse_status       ON bank_statement_entries(match_status);

ALTER TABLE bank_transactions
  ADD COLUMN IF NOT EXISTS transaction_id BIGINT REFERENCES transactions(id),
  ADD COLUMN IF NOT EXISTS statement_entry_id BIGINT REFERENCES bank_statement_entries(id);
```

### 6.6 Manual Journal Entries Alignment

```sql
ALTER TABLE journal_entries
  ADD COLUMN IF NOT EXISTS voucher_type               VARCHAR(20) NOT NULL DEFAULT 'journal',
  ADD COLUMN IF NOT EXISTS is_manual                  BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS transaction_id             BIGINT REFERENCES transactions(id),
  ADD COLUMN IF NOT EXISTS is_reversal                BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reversal_of_entry_id       BIGINT REFERENCES journal_entries(id),
  ADD COLUMN IF NOT EXISTS reversal_reason            TEXT,
  ADD COLUMN IF NOT EXISTS deleted_at                 TIMESTAMPTZ;

ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS chk_je_voucher_type;
ALTER TABLE journal_entries ADD CONSTRAINT chk_je_voucher_type
  CHECK (voucher_type IN ('payment', 'receipt', 'journal', 'contra'));

ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS chk_je_status;
ALTER TABLE journal_entries ADD CONSTRAINT chk_je_status
  CHECK (status IN ('draft', 'posted', 'reversed'));

-- Immutability guard: posted journal entries & lines cannot be edited/deleted
CREATE OR REPLACE FUNCTION forbid_posted_journal_mutation()
RETURNS TRIGGER AS $$
DECLARE
  v_status VARCHAR(20);
BEGIN
  IF TG_TABLE_NAME = 'journal_entries' THEN
    IF OLD.status IN ('posted', 'reversed') AND TG_OP IN ('UPDATE', 'DELETE') THEN
      -- Allow only one-way transition posted -> reversed when posting a reversal
      IF TG_OP = 'UPDATE' AND OLD.status = 'posted' AND NEW.status = 'reversed' THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION 'Posted journal entry % is immutable; create a reversal instead.', OLD.entry_code;
    END IF;
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT status INTO v_status FROM journal_entries
  WHERE id = COALESCE(OLD.journal_entry_id, NEW.journal_entry_id);
  IF v_status IN ('posted', 'reversed') THEN
    RAISE EXCEPTION 'Lines of posted journal entry cannot be modified or deleted.';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_forbid_posted_je ON journal_entries;
CREATE TRIGGER trg_forbid_posted_je
  BEFORE UPDATE OR DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION forbid_posted_journal_mutation();

DROP TRIGGER IF EXISTS trg_forbid_posted_jel ON journal_entry_lines;
CREATE TRIGGER trg_forbid_posted_jel
  BEFORE INSERT OR UPDATE OR DELETE ON journal_entry_lines
  FOR EACH ROW EXECUTE FUNCTION forbid_posted_journal_mutation();
```

---

## 7. AUTO JOURNAL ENTRY MAPPINGS

Every automated posting executes inside `withTransaction()` and writes balanced lines to `transactions` + `ledger_entries`:

| Business Event | Debit Line(s) | Credit Line(s) |
|---|---|---|
| **Builder Commission Invoice Sent** (e.g., Base ₹1,00,000 + 18% GST ₹18,000 = ₹1,18,000) | `1010 Receivable from Builder` ₹1,18,000 | `4001 Commission Income - Builder` ₹1,00,000 · `2030 GST Payable` ₹18,000 |
| **Invoice Payment Received** (₹1,16,000 bank + ₹2,000 TDS deducted by builder @ 2%) | `1001 Bank Account` ₹1,16,000 · `1030 TDS Receivable` ₹2,000 | `1010 Receivable from Builder` ₹1,18,000 |
| **Expense Approved** (e.g., Marketing ₹50,000 + 18% GST ₹9,000 = ₹59,000) | `5022 Marketing & Advertising` ₹50,000 · `1040 GST Input Credit` ₹9,000 | `2025 Accounts Payable - Vendors` ₹59,000 (or `1001 Bank` if paid immediately) |
| **TDS Challan Deposited** (₹22,000 paid to govt) | `2020 TDS Payable` ₹22,000 | `1001 Bank Account` ₹22,000 |
| **Manual Journal Entry Posted** | User-defined `Dr` lines (sum = `X`) | User-defined `Cr` lines (sum = `X`, min 2 lines) |

---

## 8. API ENDPOINTS

### 8.1 Invoices (9 endpoints)
| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 1 | `GET` | `/api/invoices` | `invoice.view` | List invoices (filters: date, type, status, party, city) |
| 2 | `POST` | `/api/invoices` | `invoice.create` | Create draft invoice with line items |
| 3 | `GET` | `/api/invoices/:id` | `invoice.view` | Invoice detail with line items, payments, journal link |
| 4 | `PATCH` | `/api/invoices/:id` | `invoice.update` | Edit draft invoice only |
| 5 | `POST` | `/api/invoices/:id/send` | `invoice.send` | Generate PDF, post invoice JE, email party, mark `sent` |
| 6 | `POST` | `/api/invoices/:id/mark-paid` | `invoice.mark_paid` | Record full/partial payment + post payment JE |
| 7 | `POST` | `/api/invoices/:id/cancel` | `invoice.cancel` | Cancel invoice (posts reversal JE if already `sent`) |
| 8 | `GET` | `/api/invoices/:id/pdf` | `invoice.view` | Stream GST-compliant invoice PDF |
| 9 | `GET` | `/api/invoices/export` | `invoice.export` | Export filtered invoices to Excel |

### 8.2 Expenses (9 endpoints)
| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 10 | `GET` | `/api/expenses` | `expense.view` | List expenses (filters: date, category, status, vendor, city) |
| 11 | `POST` | `/api/expenses` | `expense.create` | Create expense (multipart or S3 file_id) |
| 12 | `GET` | `/api/expenses/:id` | `expense.view` | Detail with receipt metadata & linked JE |
| 13 | `PATCH` | `/api/expenses/:id` | `expense.update` | Edit `draft` / `pending_approval` expense |
| 14 | `POST` | `/api/expenses/:id/approve` | `expense.approve` | Approve expense + post expense JE (maker ≠ checker) |
| 15 | `POST` | `/api/expenses/:id/reject` | `expense.approve` | Reject with mandatory reason |
| 16 | `DELETE` | `/api/expenses/:id` | `expense.delete` | Soft delete `draft` / `rejected` expense only |
| 17 | `GET` | `/api/expenses/:id/receipt` | `expense.view` | Signed S3 download URL for receipt |
| 18 | `GET` | `/api/expenses/export` | `expense.export` | Export filtered expenses to Excel |

### 8.3 GST Reports (5 endpoints)
| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 19 | `GET` | `/api/reports/gst/collected` | `gst.view` | Outward GST collected (`?from=&to=`) |
| 20 | `GET` | `/api/reports/gst/paid` | `gst.view` | Input GST paid on approved expenses |
| 21 | `GET` | `/api/reports/gst/summary` | `gst.view` | Month-wise collected − input = net payable |
| 22 | `GET` | `/api/reports/gst/gstr1-data` | `gst.view` | GSTR-1 B2B / B2C / HSN structured dataset |
| 23 | `GET` | `/api/reports/gst/export` | `gst.export` | Multi-sheet CA-friendly Excel (GSTR-1 + GSTR-3B) |

### 8.4 TDS Reports (7 endpoints)
| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 24 | `GET` | `/api/reports/tds/deducted` | `tds.view` | TDS deducted from partner payouts |
| 25 | `GET` | `/api/reports/tds/receivable` | `tds.view` | TDS deducted by builders on company commission |
| 26 | `GET` | `/api/reports/tds/payable` | `tds.view` | Outstanding TDS payable to govt (deducted − deposited) |
| 27 | `GET` | `/api/reports/tds/summary` | `tds.view` | Section-wise (194H etc.) + monthly summary |
| 28 | `GET` | `/api/reports/tds/form-26q-data` | `tds.view` | Quarterly Form 26Q deductee breakdown |
| 29 | `POST` | `/api/reports/tds/deposit` | `tds.deposit` | Record challan deposit + post JE (`Dr 2020 / Cr 1001`) |
| 30 | `GET` | `/api/reports/tds/export` | `tds.export` | Multi-sheet Excel export (incl. 26Q sheet) |

### 8.5 Bank Reconciliation (7 endpoints)
| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 31 | `GET` | `/api/bank-reconciliation` | `bank_reconciliation.view` | Bank accounts & reconciliation lines |
| 32 | `POST` | `/api/bank-reconciliation/import` | `bank_reconciliation.import` | Upload CSV bank statement (deduped via `row_hash`) |
| 33 | `POST` | `/api/bank-reconciliation/auto-match` | `bank_reconciliation.match` | Auto-match entries (exact amount, ±3 days, ref) |
| 34 | `POST` | `/api/bank-reconciliation/manual-match` | `bank_reconciliation.match` | Link statement entry to transaction(s) |
| 35 | `GET` | `/api/bank-reconciliation/unmatched` | `bank_reconciliation.view` | Queue of unmatched statement & book entries |
| 36 | `POST` | `/api/bank-reconciliation/:id/reconcile` | `bank_reconciliation.match` | Finalize reconciliation / ignore bank charge line |
| 37 | `GET` | `/api/bank-reconciliation/export` | `bank_reconciliation.export` | Reconciliation summary + BRS Excel |

### 8.6 Manual Journal Entries (6 endpoints)
| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 38 | `GET` | `/api/journal-entries` | `journal_entry.view` | List manual & system vouchers |
| 39 | `POST` | `/api/journal-entries` | `journal_entry.create` | Create draft manual journal entry |
| 40 | `GET` | `/api/journal-entries/:id` | `journal_entry.view` | Voucher detail with debit/credit lines |
| 41 | `PATCH` | `/api/journal-entries/:id` | `journal_entry.update` | Edit draft entry only |
| 42 | `POST` | `/api/journal-entries/:id/post` | `journal_entry.post` | Validate balance + post to `transactions`/`ledger_entries` |
| 43 | `POST` | `/api/journal-entries/:id/reverse` | `journal_entry.reverse` | Create & post balanced reversal voucher |

---

## 9. API DETAILS (Representative Request / Response Examples)

### 9.1 `POST /api/invoices` — Create Invoice

**Request:**
```json
{
  "type": "builder_commission",
  "party_type": "builder",
  "party_id": 5,
  "city_id": 1,
  "invoice_date": "2026-12-20",
  "due_date": "2027-01-04",
  "place_of_supply": "Rajasthan",
  "tds_section": "194H",
  "tds_rate_percent": 2,
  "notes": "Commission for verified bookings — Green Valley Residency (Dec 2026)",
  "line_items": [
    {
      "description": "Brokerage commission — Unit A-101 (BOOK-2026-0142)",
      "hsn_sac_code": "997222",
      "quantity": 1,
      "unit_price": 100000,
      "gst_rate_percent": 18,
      "reference_type": "builder_commission",
      "reference_id": 88
    }
  ]
}
```

**Response (`201 Created`):**
```json
{
  "id": 301,
  "invoice_number": "INV-2026-0301",
  "type": "builder_commission",
  "status": "draft",
  "party_name": "Sunrise Builders Pvt Ltd",
  "party_gstin": "08AAACS1234A1Z5",
  "amount": 100000.00,
  "gst_rate_percent": 18.00,
  "cgst_amount": 9000.00,
  "sgst_amount": 9000.00,
  "igst_amount": 0.00,
  "gst_amount": 18000.00,
  "tds_rate_percent": 2.00,
  "tds_amount": 2000.00,
  "total_amount": 118000.00,
  "paid_amount": 0.00,
  "balance_amount": 118000.00,
  "created_at": "2026-12-20T10:30:00Z"
}
```

### 9.2 `POST /api/invoices/:id/mark-paid` — Record Payment

**Request:**
```json
{
  "payment_date": "2026-12-28",
  "amount": 116000.00,
  "tds_deducted": 2000.00,
  "payment_mode": "neft",
  "reference_number": "UTR9988776655",
  "bank_account": "HDFC Current - 4421",
  "idempotency_key": "inv-pay-301-utr9988776655"
}
```

**Response (`200 OK`):**
```json
{
  "invoice_id": 301,
  "status": "paid",
  "paid_amount": 118000.00,
  "balance_amount": 0.00,
  "payment_id": 912,
  "transaction_code": "TXN-2026-01420"
}
```

### 9.3 `POST /api/expenses` & `POST /api/expenses/:id/approve`

**Create Request (`POST /api/expenses`):**
```json
{
  "expense_date": "2026-12-19",
  "category": "marketing",
  "city_id": 1,
  "vendor": "Meta Ads India",
  "vendor_gstin": "27AABCF1234M1Z1",
  "vendor_invoice_no": "META-2026-88412",
  "amount": 50000.00,
  "gst_rate_percent": 18.00,
  "gst_amount": 9000.00,
  "description": "Jaipur December lead generation campaign",
  "receipt_file_id": 745
}
```

**Approve Response (`200 OK`):**
```json
{
  "id": 412,
  "expense_code": "EXP-2026-0412",
  "status": "approved",
  "total_amount": 59000.00,
  "approved_by": { "id": 1, "name": "Super Admin" },
  "approved_at": "2026-12-20T11:00:00Z",
  "transaction_code": "TXN-2026-01421"
}
```

### 9.4 `GET /api/reports/gst/summary` & `GET /api/reports/tds/form-26q-data`

**GST Summary Response (`200 OK`):**
```json
{
  "period": { "from": "2026-10-01", "to": "2026-12-31" },
  "totals": {
    "gst_collected": 810000.00,
    "gst_paid_input": 216000.00,
    "net_gst_payable": 594000.00
  },
  "monthly": [
    { "month": "2026-10", "collected": 250000.00, "input_credit": 72000.00, "net_payable": 178000.00 },
    { "month": "2026-11", "collected": 270000.00, "input_credit": 68000.00, "net_payable": 202000.00 },
    { "month": "2026-12", "collected": 290000.00, "input_credit": 76000.00, "net_payable": 214000.00 }
  ],
  "gstr3b_boxes": {
    "table_3_1_a_taxable_outward": 4500000.00,
    "table_4_a_5_itc_available": 216000.00,
    "table_6_1_cash_payable": 594000.00
  }
}
```

**TDS Deposit Request (`POST /api/reports/tds/deposit`):**
```json
{
  "challan_number": "CH-281-202612-0042",
  "bsr_code": "0510002",
  "deposit_date": "2027-01-05",
  "period_year": 2026,
  "period_month": 12,
  "tds_section": "194H",
  "amount": 44000.00,
  "bank_account": "HDFC Current - 4421",
  "payment_reference": "CIN27010500981"
}
```

**Form 26Q Response (`200 OK`):**
```json
{
  "quarter": "Q3 FY26-27",
  "from": "2026-10-01",
  "to": "2026-12-31",
  "summary": {
    "total_paid_or_credited": 2200000.00,
    "total_tds_deducted": 44000.00,
    "total_tds_deposited": 44000.00,
    "pending_deposit": 0.00
  },
  "deductees": [
    {
      "partner_id": 14,
      "partner_name": "Sharma Properties",
      "pan": "ABCDE1234F",
      "section": "194H",
      "gross_amount": 540000.00,
      "tds_rate_percent": 2.00,
      "tds_deducted": 10800.00,
      "challan_number": "CH-281-202612-0042"
    }
  ]
}
```

### 9.5 `POST /api/bank-reconciliation/auto-match`

**Request:**
```json
{
  "bank_account": "HDFC Current - 4421",
  "from": "2026-12-01",
  "to": "2026-12-31",
  "date_tolerance_days": 3
}
```

**Response (`200 OK`):**
```json
{
  "evaluated_entries": 48,
  "auto_matched": 41,
  "ambiguous_skipped": 3,
  "still_unmatched": 4
}
```

### 9.6 `POST /api/journal-entries` & `POST /api/journal-entries/:id/post`

**Create Request:**
```json
{
  "voucher_type": "contra",
  "entry_date": "2026-12-20",
  "description": "Cash withdrawal for petty office expenses",
  "lines": [
    { "account_id": 2, "debit": 25000.00, "credit": 0, "narration": "Cash in Hand" },
    { "account_id": 1, "debit": 0, "credit": 25000.00, "narration": "HDFC Current - 4421" }
  ]
}
```

**Post Response (`200 OK`):**
```json
{
  "id": 904,
  "entry_code": "JE-2026-0904",
  "voucher_type": "contra",
  "is_manual": true,
  "status": "posted",
  "total_debit": 25000.00,
  "total_credit": 25000.00,
  "transaction_code": "TXN-2026-01425",
  "posted_at": "2026-12-20T12:00:00Z"
}
```

**Reversal Request (`POST /api/journal-entries/:id/reverse`):**
```json
{
  "reversal_date": "2026-12-21",
  "reason": "Duplicate contra entry posted in error; reversed with full audit link."
}
```

---

## 10. FRONTEND SCREENS (~12 Screens)

| # | Route | Screen | Key Elements |
|---|---|---|---|
| 1 | `/admin/invoices` | Invoices List | KPI strip (Pending, Overdue, Paid), filters, status badges, Excel export |
| 2 | `/admin/invoices/new` | Create Invoice | Party picker, dynamic line items, live CGST/SGST/IGST & TDS preview |
| 3 | `/admin/invoices/:encodedId` | Invoice Detail & PDF Viewer | Preview/download PDF, `[Send Email]`, `[Record Payment]`, `[Cancel]`, linked JE |
| 4 | `/admin/expenses` | Expenses List | Category/status/city filters, pending approval badge, Excel export |
| 5 | `/admin/expenses/new` | Create Expense | Category dropdown, GST split, S3 receipt drag-drop upload |
| 6 | `/admin/expenses/:encodedId` | Expense Detail & Approval | Receipt viewer, Approve/Reject modal (maker ≠ checker), linked JE |
| 7 | `/admin/finance/gst` | GST Reports (3 tabs: Collected / Paid / Summary) | Month-wise chart, GSTR-1 & GSTR-3B table previews, CA Excel export |
| 8 | `/admin/finance/tds` | TDS Reports (3 tabs: Deducted / Receivable / Payable) | Section 194H breakdown, Form 26Q view, `[Record Challan Deposit]` modal |
| 9 | `/admin/bank-reconciliation` | Bank Reconciliation | Account selector, matched vs unmatched tabs, `[Auto-Match]` button, BRS export |
| 10 | `/admin/bank-reconciliation/import` | Import Bank Statement | CSV upload, column mapper, duplicate preview before commit |
| 11 | `/admin/journal-entries` | Journal Entries List | Voucher type filter (`payment`/`receipt`/`journal`/`contra`), manual/system badge |
| 12 | `/admin/journal-entries/new` & `/:encodedId` | Create / Detail Manual JE | Multi-line Dr/Cr editor, live balance indicator (`Diff: ₹0.00`), Post & Reverse actions |

### Wireframe — Invoice List & Journal Entry Editor

```text
┌───────────────────────────────────────────────────────────────────────────┐
│  Invoices                             [Export Excel] [+ Create Invoice]   │
├───────────────────────────────────────────────────────────────────────────┤
│  Pending: 15 (₹14.2L)  │  Overdue: 2 (₹2.4L) 🔴  │  Paid (Dec): ₹45.0L   │
├───────────────────────────────────────────────────────────────────────────┤
│  [Date ▾] [Type ▾] [Status ▾] [Party Search_____]                         │
│  INV-2026-0301 │ Builder Comm. │ Sunrise Bldrs │ ₹1,18,000 │ Draft  │ [⋮] │
│  INV-2026-0298 │ Builder Comm. │ Royal Estates │ ₹2,36,000 │ Overdue│ [⋮] │
│  INV-2026-0295 │ Partner Comm. │ Sharma Prop.  │ ₹5,40,000 │ Paid   │ [⋮] │
└───────────────────────────────────────────────────────────────────────────┘

┌───────────────────────────────────────────────────────────────────────────┐
│  New Manual Journal Entry              Voucher: [Journal ▾]  Date: [____] │
├───────────────────────────────────────────────────────────────────────────┤
│  Account                   │ Debit (₹)   │ Credit (₹)  │ Narration        │
│  ──────────────────────────┼─────────────┼─────────────┼───────────────── │
│  [1001 Bank Account ▾]     │   25,000.00 │        0.00 │ Cash withdrawal  │
│  [1002 Cash in Hand ▾]     │        0.00 │   25,000.00 │ Petty cash       │
│  [+ Add Line]              │             │             │                  │
├───────────────────────────────────────────────────────────────────────────┤
│  Total Dr: ₹25,000.00   Total Cr: ₹25,000.00   Difference: ₹0.00 ✅       │
│                                      [Save Draft]  [Save & Post Entry]    │
└───────────────────────────────────────────────────────────────────────────┘
```

---

## 11. BUSINESS RULES

| # | Rule | Enforcement |
|---|---|---|
| BR-1 | Every posted journal entry / invoice / expense must balance (`SUM(debit) = SUM(credit)`) | Deferred DB trigger from #13 |
| BR-2 | Every posted JE requires at least 2 valid lines with positive debit OR credit | Service + DB trigger |
| BR-3 | Posted journal entries, invoices (`sent`/`paid`), and approved expenses are immutable | DB trigger + reversal/cancel only |
| BR-4 | Invoice number generated via atomic `sequences` table (`INV-YYYY-XXXX`, yearly reset) | `nextSequenceCodeTransactional()` |
| BR-5 | CGST + SGST used for intra-state supply; IGST for inter-state (same vs different state GSTIN prefix) | Service tax helper |
| BR-6 | No GST applied to partner commission payouts (per #16 Q3) | Calculation validation |
| BR-7 | Invoice `mark-paid` idempotent via `idempotency_key`; payment + TDS cannot exceed `balance_amount` | Unique index + `FOR UPDATE` lock |
| BR-8 | Maker-checker on expenses: `created_by !== approved_by` (unless single-owner override policy disabled) | HTTP 403 self-approval block |
| BR-9 | Expense rejection requires `rejection_reason` (10–500 chars) | Zod validation |
| BR-10 | Soft delete allowed only on `draft` / `rejected` expenses and `draft` invoices | Service guard |
| BR-11 | Overdue invoice job runs daily at 00:15 IST; marks `sent`/`partially_paid` past `due_date` as `overdue` | Idempotent cron job |
| BR-12 | CSV bank statement rows deduplicated via SHA-256 `row_hash(bank_account, date, amount, reference, desc)` | Unique index |
| BR-13 | Auto-match marks `auto_matched` only when **exactly 1** candidate matches within tolerance | Ambiguous left `unmatched` |
| BR-14 | GST & TDS reports aggregate strictly from **posted** ledger/invoice/expense records | Excludes `draft`/`cancelled`/`rejected` |
| BR-15 | TDS deposit updates payable balance via posted JE (`Dr 2020 / Cr 1001`) — never edits old payouts | Transactional posting |
| BR-16 | Invoice PDF email send records an outbound `email` entry in `communications` (#19) | Integration hook |
| BR-17 | City Admin can read expenses only for assigned cities; invoices/GST/TDS/BRS/JE restricted to Super Admin & Accountant | RBAC + repository scope |
| BR-18 | All exports audit logged (`entity_type = 'export'`); PAN/account numbers masked per #15 policy in UI lists where needed | `logAudit()` + `maskSensitiveData()` |
| BR-19 | Monetary columns strictly `DECIMAL(15,2)` with half-up 2-decimal rounding | PostgreSQL + shared helper |
| BR-20 | All frontend routes use hex-encoded IDs (`encodeRouteId`/`decodeRouteId`) | Next.js routing convention |

---

## 12. AUDIT LOG EVENTS

| Event | `entity_type` | `action` | Logged Data |
|---|---|---|---|
| Invoice created / updated / sent / paid / cancelled | `invoice` | `create` / `update` / `send` / `mark_paid` / `cancel` | `invoice_number`, amounts, status, `transaction_id`, reason |
| Expense created / updated / approved / rejected / deleted | `expense` | `create` / `update` / `approve` / `reject` / `delete` | `expense_code`, category, amount, `transaction_id`, reason |
| TDS challan deposited | `tds_deposit` | `deposit` | `challan_number`, `bsr_code`, period, amount, `transaction_id` |
| Bank statement imported | `bank_reconciliation` | `import` | `bank_account`, `filename`, `imported_rows`, `duplicate_rows` |
| Bank auto/manual match & reconcile | `bank_reconciliation` | `match` / `reconcile` | `statement_entry_id`, `transaction_id`, `match_type` |
| Journal entry created / updated / posted / reversed | `journal_entry` | `create` / `update` / `post` / `reverse` | `entry_code`, `voucher_type`, total Dr/Cr, `transaction_id`, reason |
| GST / TDS / Invoice / Expense / BRS exported | `export` | `export` | `report_type`, date range, row count |

---

## 13. UI STATES

- **Loading:** KPI skeletons, table row skeletons, PDF viewer spinner, balance-check spinner on JE post.
- **Empty:** Clear domain CTAs ("No invoices yet — Create Invoice", "No unmatched bank lines — All reconciled", "No expenses pending approval").
- **Error:** Inline validation for unbalanced JE (`Post` button disabled when `Dr !== Cr`), duplicate CSV notice, failed email send retry banner.
- **Success:** Toasts showing generated code (`INV-2026-0301`, `EXP-2026-0412`, `TXN-2026-01425`) with quick link to view linked journal entry.

---

## 14. ACCEPTANCE CRITERIA

- [ ] GST-compliant invoice creation supports multi-line items, HSN/SAC, CGST/SGST vs IGST, and TDS calculation
- [ ] Invoice numbering follows `INV-YYYY-XXXX` atomically with yearly reset (from #16 `sequences`)
- [ ] Sending an invoice generates a PDF, emails party (logged in #19), and posts a balanced JE to `transactions`/`ledger_entries`
- [ ] Recording partial/full invoice payment updates `paid_amount`, `balance_amount`, status, and posts a balanced payment JE idempotently
- [ ] Cancelling a `sent` invoice creates a reversal JE; hard delete is blocked
- [ ] Daily cron marks overdue invoices accurately and feeds #2 Dashboard `invoices_overdue` alert
- [ ] Expenses support all 8 categories, GST input tracking, and S3 receipt upload/download
- [ ] Expense maker-checker blocks self-approval (`created_by === approved_by`) and posts balanced JE upon approval
- [ ] Expense rejection requires 10–500 char reason; soft delete works only on `draft`/`rejected`
- [ ] GST Collected, Paid, Summary, GSTR-1, and GSTR-3B reports reconcile with posted ledger entries (`1040`, `2030`)
- [ ] GST Excel export produces CA-friendly multi-sheet `.xlsx`
- [ ] TDS Deducted, Receivable, Payable, Section 194H summary, and Form 26Q reconcile with `1030` and `2020`
- [ ] Recording TDS deposit challan posts `Dr 2020 / Cr 1001` and reduces `pending_deposit`
- [ ] Bank statement CSV import rejects duplicate rows via `row_hash` and reports imported vs skipped counts
- [ ] Bank auto-match links only unambiguous exact-amount matches within date tolerance
- [ ] Manual match and ignore actions update reconciliation status and BRS Excel export
- [ ] Manual JE editor supports `payment`, `receipt`, `journal`, `contra` with live Dr/Cr balance check
- [ ] Posting an unbalanced manual JE is blocked at both API and DB trigger levels
- [ ] Modifying or deleting a posted JE or its lines is blocked by DB trigger `trg_forbid_posted_je`
- [ ] Reversing a posted JE creates a linked opposite balanced JE without mutating original entries
- [ ] All 43 endpoints enforce RBAC permissions (`invoice.*`, `expense.*`, `gst.*`, `tds.*`, `bank_reconciliation.*`, `journal_entry.*`)
- [ ] City Admin restricted to own-city expense read-only; out-of-scope access returns HTTP 403
- [ ] Every write and export logs an immutable `audit_logs` record via `logAudit()`
- [ ] Trial Balance, P&L (#13), GST, and TDS reports all read from the same `ledger_entries` source
- [ ] Browser URLs use hex-encoded IDs; no sensitive credentials/full bank accounts exposed unmasked

---

## 15. IMPLEMENTATION CHECKLIST

### Backend (`apps/api/src/modules/finance-erp/`)
- [ ] Migration extending `invoices`, `expenses`, `bank_transactions`, `journal_entries`, creating `invoice_line_items`, `invoice_payments`, `tds_deposits`, `bank_statement_imports`, `bank_statement_entries`, seeding 9 COA accounts, and adding `trg_forbid_posted_je`
- [ ] Shared types & tax/GST/TDS/BRS helpers (`packages/shared/src/finance-erp.ts`) + Zod schemas (`packages/validation/src/finance-erp.ts`)
- [ ] Services: `invoices.service.ts`, `expenses.service.ts`, `gst-reports.service.ts`, `tds-reports.service.ts`, `bank-reconciliation.service.ts`, `journal-entries.service.ts` — all posting into #13 `accounting.service.ts`
- [ ] PDF invoice template generator + S3 upload/signed URL helpers + streaming Excel exports
- [ ] Daily cron for overdue invoice status update
- [ ] Fastify routes mounted + RBAC middleware + `logAudit()` on all writes/exports
- [ ] Unit + integration tests (CGST/SGST vs IGST, maker-checker, idempotent invoice payment, CSV dedupe, auto-match ambiguity, DB immutability trigger, reversal JE balance)

### Frontend (`apps/web/src/features/finance-erp/`)
- [ ] 12 App Router screens under `/admin/invoices`, `/admin/expenses`, `/admin/finance/gst`, `/admin/finance/tds`, `/admin/bank-reconciliation`, `/admin/journal-entries`
- [ ] Reusable `InvoiceForm`, `ExpenseForm`, `JournalEntryLineEditor`, `TdsDepositModal`, `BankCsvImporter`
- [ ] Sidebar links added under **Finance** — see [RESPONSIBILITY-02-SuperAdmin-Dashboard.md](./RESPONSIBILITY-02-SuperAdmin-Dashboard.md)

---

## 16. OPEN QUESTIONS

None — all Phase 1 requirements and accounting rules are confirmed.

**Estimated effort:** 5–7 days (backend + frontend).

---

END OF RESPONSIBILITY #20
