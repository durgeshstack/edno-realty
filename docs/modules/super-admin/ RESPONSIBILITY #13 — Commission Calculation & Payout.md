# RESPONSIBILITY #13 — Commission Calculation, Payout & Double-Entry Accounting

**Sequence:** #13  
**Role:** System (auto-calc) + Accountant (builder commission + payouts + clawback) + Partner (request payout)  
**Depends on:** #11 Booking Verification, #12 Commission Rule Configuration  
**Blocks:** Balance Sheet, P&L, Financial Reports, Partner Payouts

---

## 1. OVERVIEW

Commission engine execute karta hai — booking confirmation par partner commission calculate + ledger entries create + builder commission track + partner payout + clawback. **Proper double-entry accounting** use hoti hai — har transaction balanced (Debit = Credit).

**Critical change from earlier design (Q3 answer):**
- **D-18 OVERRIDDEN:** Partner commission **NOT tied** to builder commission receipt
- **Once booking confirmed → partner commission immediately payable**
- Accountant can pay partner anytime (company assumes risk if builder hasn't paid)
- **Builder commission tracked separately** (company's income, receivable management)

**Accounting principle:**
- Every transaction = header (transaction) + 2+ lines (ledger entries)
- Sum of debits = Sum of credits (mandatory)
- Party accounts maintained via sub-ledger (party_type + party_id)
- Immutable ledger — corrections via reversal transactions

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #11 Booking Verification complete
- [ ] #12 Commission Rule Configuration complete
- [ ] Phase 1 base tables: `bookings`, `partner_commissions`, `builder_commissions`, `partner_payouts`, `commission_clawbacks`, `audit_logs`
- [ ] New tables (Section 6): `chart_of_accounts`, `transactions`, `ledger_entries`, `quarterly_true_ups`, `party_accounts`
- [ ] Settings configured: min payout threshold, TDS %, GST %
- [ ] Scheduler/cron infrastructure for quarterly true-up

---

## 3. CONFIRMED DECISIONS

### Accounting Model (NEW)

| # | Decision | Value |
|---|---|---|
| A-1 | Accounting type | **Double-entry** (every transaction balanced) |
| A-2 | Tables | **`transactions`** (header) + **`ledger_entries`** (lines with `transaction_id`) |
| A-3 | Chart of accounts | Full COA with 5 account types (Asset/Liability/Income/Expense/Equity) |
| A-4 | Party accounts | **Sub-ledger** approach — `party_type` + `party_id` on each ledger entry |
| A-5 | Parties | **Builder**, **Partner**, **Company** (self) |
| A-6 | Reconciliation | Every transaction: total debits = total credits (DB constraint + app validation) |
| A-7 | Immutability | Ledger entries never edit/delete — corrections via reversal transactions |
| A-8 | Reports | Balance Sheet, P&L, Party Ledgers, Trial Balance |

### Q3 — Partner Commission Independence (CRITICAL CHANGE)

| # | Decision | Value |
|---|---|---|
| Q3-1 | Builder commission gate | ❌ **Removed** — partner commission NOT tied to builder receipt |
| Q3-2 | Partner commission payable | **Immediately on booking confirmed** |
| Q3-3 | Payout timing | Accountant can pay **anytime** after earned |
| Q3-4 | Risk | Company assumes risk if builder defaults |
| Q3-5 | Builder commission | Tracked separately (income + receivable) |
| Q3-6 | Ledger on booking confirm | Partner account **Credit**, Company expense account **Debit** |

### Other Questions (Recommended Defaults Applied)

| # | Question | Decision |
|---|---|---|
| Q1 | Calculation trigger | **Async queue** (booking confirm → job → calc within seconds) |
| Q1a | Calculation fail | Booking confirmed; commission flagged for manual review; alert |
| Q2 | Monthly advance | **Per booking** |
| Q2a | Advance timing | On booking confirmed (immediately) |
| Q4a | True-up run | **Day after grace window closes — `Jan 6 00:01 IST`** (for Q4; `Apr 6`, `Jul 6`, `Oct 6` for Q1–Q3) |
| Q4b | Late confirmation | **Booking date determines quarter** (confirmations received within grace window included; post-grace confirmations flagged as `late_booking_ids` for controlled adjustment — never silently mutate a finalized true-up) |
| Q4d | True-up window | **5 days** grace period after quarter end (configurable, default `Jan 1–Jan 5 IST`; finalized run starts `Jan 6 00:01 IST`) |
| Q5a | Builder commission | **Auto-create** on booking confirm |
| Q5c | Partial builder receipt | **Tracked** (`partial` status) |
| Q6a | Payable trigger | **Per booking** — immediately on confirm |
| Q6b | Multi-pending | Pay what's payable |
| Q6c | True-up payable | Immediately upon calculation |
| Q6d | Non-received builder comm | Excluded from true-up count if cancelled |
| Q7a | Min payout | **Configurable, default ₹1,000** |
| Q7b | Payout frequency | No limit |
| Q7c | Partial payout | ❌ No — all payable |
| Q7d | Clawback + payout | Auto-deduct from next payout |
| Q7e | Cancel payout request | Allowed before approval |
| Q7f | Receipt | **Receipt + itemized statement** |
| Q8a | Clawback beyond 30 days | Flag for manual review |
| Q8b | No future payout | Pending + manual invoice option |
| Q8c | Partial refund | **Proportional clawback** |
| Q8d | Builder commission reversal | Reverse per builder terms |
| Q9a | Ledger immutability | **Immutable** (no edits) |
| Q9b | Ledger access | Super Admin + Accountant full; Partner own; City Admin own city read |
| Q9c | Partner view | **Summary + expandable detail** |
| Q10a | Reconciliation | Dashboard + monthly report |
| Q10c | Discrepancy | Alert + flag (never auto-adjust) |
| Q11–Q14 | Lists, notifications, reports, exports | Standard |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Double-entry accounting engine**
- **Chart of Accounts** (COA) setup
- **Partner commission calculation** on booking confirm
- **Monthly advance** creation (per booking)
- **Quarterly true-up** calculation
- **Builder commission** auto-create + tracking
- **Builder commission receipt** entry
- **Partner payout** (request → approve → pay)
- **Clawback** processing
- **Party sub-ledgers** (builder, partner, company)
- **Balance Sheet** report
- **Profit & Loss** report
- **Trial Balance**
- **Party Ledger** reports
- **Reconciliation** checks
- **TDS** handling (deduction + payable)
- **GST** handling (if applicable)
- **Reversal transactions** (for corrections)
- **Excel exports**

### ❌ OUT OF SCOPE

- Booking creation/verification — #11
- Commission rule config — #12
- Payment gateway — Phase 2
- Bank reconciliation automation — Phase 2
- Full invoice management — separate module
- Multi-currency — Phase 2
- Financial year closing — Phase 2

---

## 5. DOUBLE-ENTRY ACCOUNTING MODEL

### 5.1 Chart of Accounts (COA)

```sql
CREATE TABLE chart_of_accounts (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    account_code        VARCHAR(20) NOT NULL UNIQUE,        -- 1001, 2001, 4001, etc.
    account_name        VARCHAR(200) NOT NULL,
    account_type        VARCHAR(20) NOT NULL,               -- asset | liability | income | expense | equity
    account_subtype     VARCHAR(50),                        -- current_asset, current_liability, etc.
    parent_id           BIGINT REFERENCES chart_of_accounts(id),
    is_system           BOOLEAN NOT NULL DEFAULT TRUE,      -- system accounts cannot be deleted
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    opening_balance     DECIMAL(15,2) DEFAULT 0,
    opening_balance_type VARCHAR(10) DEFAULT 'debit',       -- debit | credit
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_coa_type   ON chart_of_accounts(account_type);
CREATE INDEX idx_coa_parent ON chart_of_accounts(parent_id);
5.2 Seed Chart of Accounts
Assets (1000 series):

Code	Name	Type	Notes
1001	Bank Account	asset	Current asset
1002	Cash in Hand	asset	Current asset
1010	Receivable from Builder	asset	Control account (sub-ledger by party)
1020	Receivable from Partner	asset	Clawback recovery
1030	TDS Receivable	asset	Tax deducted by builder
1040	GST Input Credit	asset	GST paid on expenses
Liabilities (2000 series):

Code	Name	Type	Notes
2001	Payable to Partner	liability	Control account (sub-ledger by party)
2010	Payable to Builder	liability	Refund obligations
2020	TDS Payable	liability	TDS deducted from partner
2030	GST Payable	liability	GST collected on commission
Equity (3000 series):

Code	Name	Type	Notes
3001	Retained Earnings	equity	System
3002	Capital Account	equity	Owner's capital
Income (4000 series):

Code	Name	Type	Notes
4001	Commission Income - Builder	income	Builder commission earned
4002	Commission Income - Other	income	Miscellaneous
4010	Partner Commission Recovery	income	Clawback recovery (contra to expense)
Expenses (5000 series):

Code	Name	Type	Notes
5001	Partner Commission Expense	expense	Base commission + advances
5002	Partner Commission - True-Up	expense	Quarterly true-up delta
5003	Partner Commission - Bonuses	expense	Slab + campaign bonuses
5010	Bad Debts	expense	Unrecoverable amounts
5.3 Transactions Table (Header)
sql
CREATE TABLE transactions (
    id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transaction_code            VARCHAR(30) NOT NULL UNIQUE,        -- TXN-2026-00001
    transaction_date            DATE NOT NULL,
    description                 TEXT NOT NULL,
    
    -- Business reference
    reference_type              VARCHAR(50) NOT NULL,
    -- Values: booking | partner_commission | partner_payout | builder_commission | clawback | quarterly_true_up | adjustment | reversal
    reference_id                BIGINT,
    
    -- Reversal handling
    is_reversal                 BOOLEAN NOT NULL DEFAULT FALSE,
    reversal_of_transaction_id  BIGINT REFERENCES transactions(id),
    reversal_reason             TEXT,
    
    -- Status
    status                      VARCHAR(20) NOT NULL DEFAULT 'posted',  -- draft | posted | voided
    
    created_by                  BIGINT REFERENCES users(id),
    posted_by                   BIGINT REFERENCES users(id),
    posted_at                   TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_txn_code      ON transactions(transaction_code);
CREATE INDEX idx_txn_date      ON transactions(transaction_date);
CREATE INDEX idx_txn_ref       ON transactions(reference_type, reference_id);
CREATE INDEX idx_txn_status    ON transactions(status);
5.4 Ledger Entries Table (Lines)
sql
CREATE TABLE ledger_entries (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transaction_id  BIGINT NOT NULL REFERENCES transactions(id) ON DELETE RESTRICT,
    account_id      BIGINT NOT NULL REFERENCES chart_of_accounts(id),
    
    -- Party sub-ledger (for builder/partner accounts)
    party_type      VARCHAR(20),                       -- builder | partner | company | null
    party_id        BIGINT,                            -- FK to builder/partner (NULL for company)
    
    -- Amounts (exactly one must be > 0)
    debit_amount    DECIMAL(15,2) NOT NULL DEFAULT 0,
    credit_amount   DECIMAL(15,2) NOT NULL DEFAULT 0,
    
    narration       TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    -- CHECK constraints
    CONSTRAINT chk_debit_or_credit CHECK (
        (debit_amount > 0 AND credit_amount = 0) OR
        (debit_amount = 0 AND credit_amount > 0)
    ),
    CONSTRAINT chk_party_for_party_accounts CHECK (
        -- If account is Receivable/Payable (control), party must be set
        -- Else party can be null
        (party_type IS NULL OR party_id IS NOT NULL)
    )
);

CREATE INDEX idx_le_txn        ON ledger_entries(transaction_id);
CREATE INDEX idx_le_account    ON ledger_entries(account_id);
CREATE INDEX idx_le_party      ON ledger_entries(party_type, party_id);
CREATE INDEX idx_le_created    ON ledger_entries(created_at);
5.5 Balance Check & Immutability (Application + Hardened DB Triggers)
sql
-- Every transaction MUST start as 'draft', insert >= 2 balanced ledger lines,
-- and then UPDATE status = 'posted'. Direct posted inserts & mutations are rejected.
CREATE OR REPLACE FUNCTION guard_transaction_insert()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Transactions must be inserted as draft, populated with >= 2 lines, then posted.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION guard_posted_transaction_mutation()
RETURNS TRIGGER AS $$
DECLARE
    v_line_count INT;
    v_total_debit DECIMAL(15,2);
    v_total_credit DECIMAL(15,2);
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF OLD.status IN ('posted', 'voided') THEN
            RAISE EXCEPTION 'Cannot delete % transaction %; post a reversal transaction instead.', OLD.status, OLD.transaction_code;
        END IF;
        RETURN OLD;
    END IF;
    IF OLD.status IN ('posted', 'voided') THEN
        RAISE EXCEPTION '% transaction % is immutable; post a reversal transaction instead.', OLD.status, OLD.transaction_code;
    END IF;
    IF OLD.status = 'draft' AND NEW.status = 'posted' THEN
        SELECT COUNT(*), COALESCE(SUM(debit_amount), 0), COALESCE(SUM(credit_amount), 0)
        INTO v_line_count, v_total_debit, v_total_credit
        FROM ledger_entries WHERE transaction_id = NEW.id;
        IF v_line_count < 2 OR v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
            RAISE EXCEPTION 'Cannot post transaction %: lines=%, debit=%, credit=%.', NEW.transaction_code, v_line_count, v_total_debit, v_total_credit;
        END IF;
        NEW.posted_at := COALESCE(NEW.posted_at, NOW());
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION guard_ledger_entry_mutation()
RETURNS TRIGGER AS $$
DECLARE
    v_old_status VARCHAR(20);
    v_new_status VARCHAR(20);
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT status INTO v_new_status FROM transactions WHERE id = NEW.transaction_id;
        IF v_new_status IS DISTINCT FROM 'draft' THEN
            RAISE EXCEPTION 'Cannot insert ledger line into % transaction %.', v_new_status, NEW.transaction_id;
        END IF;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        SELECT status INTO v_old_status FROM transactions WHERE id = OLD.transaction_id;
        IF v_old_status IS DISTINCT FROM 'draft' THEN
            RAISE EXCEPTION 'Cannot delete ledger line from % transaction %.', v_old_status, OLD.transaction_id;
        END IF;
        RETURN OLD;
    ELSE
        SELECT status INTO v_old_status FROM transactions WHERE id = OLD.transaction_id;
        IF v_old_status IS DISTINCT FROM 'draft' THEN
            RAISE EXCEPTION 'Cannot update ledger line on % transaction %.', v_old_status, OLD.transaction_id;
        END IF;
        IF NEW.transaction_id <> OLD.transaction_id THEN
            SELECT status INTO v_new_status FROM transactions WHERE id = NEW.transaction_id;
            IF v_new_status IS DISTINCT FROM 'draft' THEN
                RAISE EXCEPTION 'Cannot move ledger line into % transaction %.', v_new_status, NEW.transaction_id;
            END IF;
        END IF;
        RETURN NEW;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Deferred balance check handles INSERT, UPDATE (both OLD & NEW when moving a line), and DELETE.
-- Implemented in full in migration 20260101000028_harden_accounting_allocations_and_immutability.ts
-- together with control-account party checks, BEFORE TRUNCATE guards, and REVOKE for real_estate_app.
Note: DEFERRABLE INITIALLY DEFERRED allows inserting/updating/deleting multiple lines on a draft inside a transaction — balance checked at COMMIT.

5.6 Party Accounts (Sub-Ledger Reports)
No separate table needed. Party balance queries:

sql
-- Partner ledger: Payable to Sharma Properties
SELECT 
    le.debit_amount,
    le.credit_amount,
    t.transaction_date,
    t.transaction_code,
    t.description,
    t.reference_type
FROM ledger_entries le
JOIN transactions t ON t.id = le.transaction_id
WHERE le.account_id = (SELECT id FROM chart_of_accounts WHERE account_code = '2001')
  AND le.party_type = 'partner'
  AND le.party_id = 10
ORDER BY t.transaction_date;

-- Balance at any time
SELECT SUM(credit_amount) - SUM(debit_amount) AS payable_balance
FROM ledger_entries
WHERE account_id = (SELECT id FROM chart_of_accounts WHERE account_code = '2001')
  AND party_type = 'partner'
  AND party_id = 10;
Balance Sheet view: account_code = '2001' total = sum across all parties.

Party-level view: filter by party_id.

6. TRANSACTION FLOWS (Complete Journal Entries)
Flow 1: Booking Confirmed → Partner Commission Earned + Builder Commission Receivable
Trigger: Booking confirmed (#11 — builder + CRM both verified)

Step 1a — Calculate partner commission (via #12 rules)

Step 1b — Create partner_commission record (snapshot)

Step 1c — Create builder_commission record (auto)

Step 1d — Create double-entry transactions

Transaction 1: Partner Commission Advance (earned)
text
transaction_code: TXN-2026-00001
date: 2026-12-14
description: "Partner commission advance - BOOK-2026-0001"
reference_type: partner_commission
reference_id: 1  (partner_commission_id)

Lines:
  Line 1 (Debit):  Partner Commission Expense (5001)     ₹10,000
                   party_type: company
                   narration: "Partner commission advance - Sharma Properties"
  
  Line 2 (Credit): Payable to Partner (2001)             ₹10,000
                   party_type: partner, party_id: 10 (Sharma Properties)
                   narration: "Payable to Sharma Properties - BOOK-2026-0001 advance"
Amount calculation: base_amount × lowest_slab_rate / 100 = 10L × 1% = ₹10,000

Partner can request payout immediately (no builder commission gate)

Transaction 2: Builder Commission Receivable
text
transaction_code: TXN-2026-00002
date: 2026-12-14
description: "Builder commission receivable - BOOK-2026-0001"
reference_type: builder_commission
reference_id: 50  (builder_commission_id)

Lines:
  Line 1 (Debit):  Receivable from Builder (1010)        ₹1,78,000
                   party_type: builder, party_id: 1 (ABC Developers)
                   narration: "Receivable - ABC Developers - BOOK-2026-0001"
  
  Line 2 (Credit): Commission Income - Builder (4001)    ₹1,78,000
                   party_type: company
                   narration: "Commission income earned - ABC Developers"
Amount calculation: agreement_value × builder_commission_percent / 100 = 44,50,000 × 4% = ₹1,78,000

Flow 2: Builder Commission Received
Trigger: Accountant enters received amount

Transaction 3: Builder Commission Receipt

text
transaction_code: TXN-2026-00020
date: 2026-12-20
description: "Builder commission received - ABC Developers - BOOK-2026-0001"
reference_type: builder_commission
reference_id: 50

Lines (with TDS):
  Line 1 (Debit):  Bank (1001)                           ₹1,74,440
                   party_type: company
                   narration: "Received from ABC Developers (net of TDS)"
  
  Line 2 (Debit):  TDS Receivable (1030)                 ₹3,560
                   party_type: company
                   narration: "TDS deducted by ABC Developers @2%"
  
  Line 3 (Credit): Receivable from Builder (1010)        ₹1,78,000
                   party_type: builder, party_id: 1
                   narration: "Settlement of receivable - BOOK-2026-0001"
Note: TDS handling — builder deducts TDS@2% before paying. Company can claim from IT department.

Verification: Total debits = 1,74,440 + 3,560 = ₹1,78,000 = Total credit. ✓

Flow 3: Partner Payout (Accountant Approves + Pays)
Trigger: Partner requests payout → Accountant approves → marks paid

Transaction 4: Partner Payout

text
transaction_code: TXN-2026-00025
date: 2026-12-25
description: "Partner payout - PAYOUT-2026-001"
reference_type: partner_payout
reference_id: 25  (partner_payout_id)

Lines (with TDS deduction):
  Line 1 (Debit):  Payable to Partner (2001)             ₹10,000
                   party_type: partner, party_id: 10
                   narration: "Settlement of payable - PAYOUT-2026-001"
  
  Line 2 (Credit): Bank (1001)                           ₹9,800
                   party_type: company
                   narration: "Paid to Sharma Properties (net of TDS)"
  
  Line 3 (Credit): TDS Payable (2020)                    ₹200
                   party_type: company
                   narration: "TDS deducted @2% on partner commission"
Note: TDS on partner payout — company deducts @2% (or as applicable) before paying. TDS Payable to government later.

Verification: Total debit = ₹10,000. Total credits = 9,800 + 200 = ₹10,000. ✓

Later — TDS paid to government:

text
transaction_code: TXN-2026-00030
date: 2027-01-15
description: "TDS payment to government - Q4 2026"
reference_type: tds_payment
reference_id: null

Lines:
  Line 1 (Debit):  TDS Payable (2020)                    ₹200
  Line 2 (Credit): Bank (1001)                           ₹200
Flow 4: Quarterly True-Up (Partner Commission Delta)
Trigger: `Jan 6, 00:01 IST` — ONLY AFTER the 5-day grace window (`Jan 1–Jan 5 IST`) closes (see `getQuarterSchedule()` / `canRunQuarterlyTrueUp()`). Late confirmations with Q4 `booking_date` received during `Jan 1–Jan 5` are included; post-grace confirmations are quarantined in `late_booking_ids` for controlled adjustment/reversal and never silently mutate a finalized true-up.

Calculation: (from #12)

text
aggregate_base = SUM(booking.commission_base_amount_snapshot for Q4)
slab = findSlab(total_units)
base_commission = aggregate_base × slab.rate_percent / 100
flat_bonus = slab.flat_bonus_amount
extra_rate_bonus = aggregate_base × slab.extra_rate_percent / 100
campaign_bonuses = calculate_campaigns()
total_commission_due = base_commission + flat_bonus + extra_rate_bonus + campaign_bonuses
advances_paid = SUM(monthly_advance ledger entries)
delta = total_commission_due - advances_paid
Example:

Q4 total units: 9 → slab 6-10 (1.5%, ₹25,000 flat, 0% extra)

Aggregate base: ₹90,00,000

Total due: 90L × 1.5% + 25,000 + 0 + 50,000 = ₹2,10,000

Advances paid: ₹90,000

Delta: ₹1,20,000

Transaction 5: Quarterly True-Up

text
transaction_code: TXN-2027-00001
date: 2027-01-06
description: "Q4 2026 True-Up - Sharma Properties"
reference_type: quarterly_true_up
reference_id: 20  (quarterly_true_up_id)

Lines:
  Line 1 (Debit):  Partner Commission - True-Up (5002)   ₹45,000
                   party_type: company
                   narration: "Q4 base commission delta (1.5% - 1%)"
  
  Line 2 (Debit):  Partner Commission - Bonuses (5003)   ₹25,000
                   party_type: company
                   narration: "Q4 flat bonus - slab 6-10"
  
  Line 3 (Debit):  Partner Commission - Bonuses (5003)   ₹50,000
                   party_type: company
                   narration: "December Festive Push - campaign bonus"
  
  Line 4 (Credit): Payable to Partner (2001)             ₹1,20,000
                   party_type: partner, party_id: 10
                   narration: "Q4 2026 true-up payable - Sharma Properties"
Verification: Total debit = 45,000 + 25,000 + 50,000 = ₹1,20,000 = Total credit. ✓

Partner can request payout of this delta immediately (no builder commission gate)

Flow 5: Clawback (Booking Cancelled After Confirmed)
Scenario: Booking cancelled within 30-day window

Case A: Partner NOT yet paid (₹10,000 advance still in payable)
Transaction 6a: Clawback — Reverse Payable

text
transaction_code: TXN-2027-00015
date: 2027-01-05
description: "Clawback - BOOK-2026-0001 cancelled"
reference_type: clawback
reference_id: 30

Lines:
  Line 1 (Debit):  Payable to Partner (2001)             ₹10,000
                   party_type: partner, party_id: 10
                   narration: "Reverse payable - BOOK-2026-0001 cancelled"
  
  Line 2 (Credit): Partner Commission Expense (5001)     ₹10,000
                   party_type: company
                   narration: "Reverse expense - BOOK-2026-0001 cancelled"
Result: Payable balance reduced by ₹10,000. Expense reversed.

Case B: Partner already paid (₹55,625 was paid)
Transaction 6b: Clawback — Create Receivable

text
transaction_code: TXN-2027-00020
date: 2027-01-05
description: "Clawback receivable - BOOK-2026-0001 cancelled"
reference_type: clawback
reference_id: 31

Lines:
  Line 1 (Debit):  Receivable from Partner (1020)        ₹55,625
                   party_type: partner, party_id: 10
                   narration: "Clawback receivable - Sharma Properties"
  
  Line 2 (Credit): Partner Commission Recovery (4010)    ₹55,625
                   party_type: company
                   narration: "Recovery - BOOK-2026-0001 cancelled"
Then — next payout (deduct from payable):

Transaction 7: Next Payout with Clawback Deduction

text
transaction_code: TXN-2027-00040
date: 2027-01-20
description: "Partner payout - PAYOUT-2027-002 (net of clawback)"
reference_type: partner_payout
reference_id: 40

Lines:
  Line 1 (Debit):  Payable to Partner (2001)             ₹80,000
                   party_type: partner, party_id: 10
                   narration: "Settlement of payable - PAYOUT-2027-002"
  
  Line 2 (Credit): Receivable from Partner (1020)        ₹55,625
                   party_type: partner, party_id: 10
                   narration: "Clawback recovery - BOOK-2026-0001"
  
  Line 3 (Credit): Bank (1001)                           ₹24,375
                   party_type: company
                   narration: "Net paid to Sharma Properties"
  
  -- Optional: TDS on net amount (₹24,375 × 2% = ₹487.50)
  Line 4 (Credit): TDS Payable (2020)                    ₹487.50
  
  -- Adjust line 3 to: Bank ₹23,887.50
Verification: Total debit = ₹80,000. Total credit = 55,625 + 23,887.50 + 487.50 = ₹80,000. ✓

Flow 6: Builder Commission Reversal (on cancellation)
Scenario: Booking cancelled → builder commission already received → refund to builder

Transaction 8: Builder Commission Reversal

text
transaction_code: TXN-2027-00025
date: 2027-01-05
description: "Builder commission reversal - BOOK-2026-0001 cancelled"
reference_type: builder_commission
reference_id: 50

Lines:
  Line 1 (Debit):  Commission Income - Builder (4001)    ₹1,78,000
                   party_type: company
                   narration: "Reverse income - BOOK-2026-0001 cancelled"
  
  Line 2 (Credit): Bank (1001)                           ₹1,78,000
                   party_type: company
                   narration: "Refund to ABC Developers"
Note: Per builder agreement terms. May be partial refund if partial cancellation.

7. DATABASE SCHEMA — Complete
7.1 chart_of_accounts
(Already defined in Section 5.1)

7.2 transactions + ledger_entries
(Already defined in Section 5.3 + 5.4)

7.3 partner_commissions — Calculation Snapshot (updated)
sql
CREATE TABLE partner_commissions (
    id                              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id                      BIGINT NOT NULL REFERENCES partners(id),
    booking_id                      BIGINT REFERENCES bookings(id),          -- NULL for true-up records
    
    -- Calculation snapshot (immutable)
    commission_rule_id              BIGINT REFERENCES commission_rules(id),
    commission_base_type_snapshot   VARCHAR(30),
    commission_base_amount_snapshot DECIMAL(15,2),
    rate_percent_snapshot           DECIMAL(5,2),
    flat_bonus_snapshot             DECIMAL(15,2) DEFAULT 0,
    extra_rate_bonus_snapshot       DECIMAL(15,2) DEFAULT 0,
    evaluation_period_snapshot      VARCHAR(20),
    slab_calculation_type_snapshot  VARCHAR(20),
    campaign_bonuses_snapshot       JSONB DEFAULT '[]',
    
    -- Calculated amounts
    base_commission_amount          DECIMAL(15,2) NOT NULL DEFAULT 0,
    flat_bonus_amount               DECIMAL(15,2) NOT NULL DEFAULT 0,
    extra_rate_bonus_amount         DECIMAL(15,2) NOT NULL DEFAULT 0,
    campaign_bonus_amount           DECIMAL(15,2) NOT NULL DEFAULT 0,
    total_amount                    DECIMAL(15,2) NOT NULL DEFAULT 0,
    
    -- Transaction linking
    advance_transaction_id          BIGINT REFERENCES transactions(id),
    true_up_transaction_id          BIGINT REFERENCES transactions(id),
    
    -- Status
    status                          VARCHAR(30) NOT NULL DEFAULT 'calculated',
    -- Values: calculated | payable | paid | partially_paid | reversed | clawback_pending
    
    -- Timestamps
    calculated_at                   TIMESTAMPTZ,
    payable_at                      TIMESTAMPTZ,
    paid_at                         TIMESTAMPTZ,
    
    created_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pc_partner  ON partner_commissions(partner_id);
CREATE INDEX idx_pc_booking  ON partner_commissions(booking_id);
CREATE INDEX idx_pc_status   ON partner_commissions(status);
Key change: status no longer has pending_builder_commission — partner commission immediately payable after calculation.

7.4 quarterly_true_ups — Quarterly True-Up Records
sql
CREATE TABLE quarterly_true_ups (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id              BIGINT NOT NULL REFERENCES partners(id),
    commission_rule_id      BIGINT NOT NULL REFERENCES commission_rules(id),
    
    -- Period
    period_year             INT NOT NULL,
    period_quarter          INT NOT NULL,            -- 1-4
    
    -- Calculation inputs
    total_units             INT NOT NULL,
    aggregate_base          DECIMAL(15,2) NOT NULL,
    slab_unlocked           JSONB NOT NULL,          -- { min_units, max_units, rate_percent, flat_bonus, extra_rate }
    
    -- Calculation outputs
    base_commission_due     DECIMAL(15,2) NOT NULL,
    flat_bonus_due          DECIMAL(15,2) NOT NULL DEFAULT 0,
    extra_rate_bonus_due    DECIMAL(15,2) NOT NULL DEFAULT 0,
    campaign_bonuses_due    DECIMAL(15,2) NOT NULL DEFAULT 0,
    total_commission_due    DECIMAL(15,2) NOT NULL,
    
    advances_paid           DECIMAL(15,2) NOT NULL,
    delta_amount            DECIMAL(15,2) NOT NULL,
    
    -- Transaction linking
    transaction_id          BIGINT REFERENCES transactions(id),
    
    -- Status
    status                  VARCHAR(20) NOT NULL DEFAULT 'calculated',
    -- Values: calculated | paid | reversed
    
    -- Timestamps
    calculated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at                 TIMESTAMPTZ,
    
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    UNIQUE (partner_id, commission_rule_id, period_year, period_quarter)
);

CREATE INDEX idx_qtu_partner ON quarterly_true_ups(partner_id);
CREATE INDEX idx_qtu_period  ON quarterly_true_ups(period_year, period_quarter);
7.5 builder_commissions — Builder Commission Tracking
sql
CREATE TABLE builder_commissions (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    builder_id              BIGINT NOT NULL REFERENCES builders(id),
    project_id              BIGINT NOT NULL REFERENCES projects(id),
    booking_id              BIGINT NOT NULL REFERENCES bookings(id),
    
    -- Calculation
    expected_amount         DECIMAL(15,2) NOT NULL,
    builder_commission_percent DECIMAL(5,2),
    base_amount_snapshot    DECIMAL(15,2),
    
    -- Receipt
    received_amount         DECIMAL(15,2) NOT NULL DEFAULT 0,
    tds_deducted            DECIMAL(15,2) NOT NULL DEFAULT 0,
    received_date           DATE,
    payment_reference       VARCHAR(100),
    
    -- Status
    status                  VARCHAR(20) NOT NULL DEFAULT 'pending',
    -- Values: pending | partial | received | reversed
    
    -- Transaction linking
    receivable_transaction_id BIGINT REFERENCES transactions(id),
    receipt_transaction_id    BIGINT REFERENCES transactions(id),
    reversal_transaction_id   BIGINT REFERENCES transactions(id),
    
    entry_by                BIGINT REFERENCES users(id),
    notes                   TEXT,
    
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    UNIQUE (booking_id)
);

CREATE INDEX idx_bc_builder ON builder_commissions(builder_id);
CREATE INDEX idx_bc_status  ON builder_commissions(status);
CREATE INDEX idx_bc_date    ON builder_commissions(received_date);
7.6 partner_payouts — Payout Records
sql
CREATE TABLE partner_payouts (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payout_code             VARCHAR(30) NOT NULL UNIQUE,        -- PAYOUT-2026-001
    partner_id              BIGINT NOT NULL REFERENCES partners(id),
    
    -- Amounts
    total_payable           DECIMAL(15,2) NOT NULL,             -- Sum of payable commissions
    clawback_deduction      DECIMAL(15,2) NOT NULL DEFAULT 0,
    tds_deduction           DECIMAL(15,2) NOT NULL DEFAULT 0,
    net_amount              DECIMAL(15,2) NOT NULL,             -- Actual paid
    
    -- Payment details
    payment_mode            VARCHAR(30),                        -- NEFT | RTGS | UPI | Cheque
    payment_reference       VARCHAR(150),
    payout_date             DATE,
    
    -- Status
    status                  VARCHAR(20) NOT NULL DEFAULT 'pending',
    -- Values: pending | approved | paid | cancelled | failed
    
    -- Transaction linking
    transaction_id          BIGINT REFERENCES transactions(id),
    
    -- Audit
    requested_by            BIGINT REFERENCES users(id),        -- Partner (user_id = partner_id)
    requested_at            TIMESTAMPTZ,
    approved_by             BIGINT REFERENCES users(id),
    approved_at             TIMESTAMPTZ,
    paid_by                 BIGINT REFERENCES users(id),
    paid_at                 TIMESTAMPTZ,
    cancelled_by            BIGINT REFERENCES users(id),
    cancelled_at            TIMESTAMPTZ,
    cancellation_reason     TEXT,
    
    notes                   TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pp_partner ON partner_payouts(partner_id);
CREATE INDEX idx_pp_status  ON partner_payouts(status);
CREATE INDEX idx_pp_date    ON partner_payouts(payout_date);
7.7 commission_clawbacks — Clawback Records
sql
CREATE TABLE commission_clawbacks (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id              BIGINT NOT NULL REFERENCES partners(id),
    partner_commission_id   BIGINT REFERENCES partner_commissions(id),
    booking_id              BIGINT NOT NULL REFERENCES bookings(id),
    
    -- Amount
    clawback_amount         DECIMAL(15,2) NOT NULL,
    reason                  VARCHAR(100) NOT NULL,
    -- Values: booking_cancelled | partial_refund | dispute
    
    -- Status
    status                  VARCHAR(20) NOT NULL DEFAULT 'pending',
    -- Values: pending | applied_to_payout | manual_invoice | resolved
    
    -- Transaction linking
    transaction_id          BIGINT REFERENCES transactions(id),
    
    -- Application
    applied_to_payout_id    BIGINT REFERENCES partner_payouts(id),
    applied_at              TIMESTAMPTZ,
    
    -- Manual handling (if no future payout)
    manual_invoice_number   VARCHAR(50),
    manual_notes            TEXT,
    
    created_by              BIGINT REFERENCES users(id),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_cc_partner ON commission_clawbacks(partner_id);
CREATE INDEX idx_cc_status  ON commission_clawbacks(status);
-- Added in migration 20260101000028:
--   • partner_payout_allocations (explicit commission & quarterly_true_up allocation per payout + partial unique indexes)
--   • partner_payout_clawback_allocations (explicit FIFO clawback deduction per payout + partial unique reserved index)
--   • commission_clawbacks: recovered_amount, outstanding_amount, refund_ratio, idempotency_key, uq_cc_booking_cancelled
--   • quarterly_true_ups: quarter_start_date, quarter_end_date, grace_window_days, grace_period_end_date,
--     timezone, scheduled_run_at, finalized_at, included_booking_ids, excluded_booking_ids, late_booking_ids,
--     allocated_amount, paid_amount, run_idempotency_key, correction_of_true_up_id
8. API ENDPOINTS
8.1 Chart of Accounts (Setup)
#	Method	Endpoint	Purpose
1	GET	/api/chart-of-accounts	List COA (tree view)
2	POST	/api/chart-of-accounts	Create custom account
3	GET	/api/chart-of-accounts/:id	Account detail
4	PATCH	/api/chart-of-accounts/:id	Update account
8.2 Transactions & Ledger (Read)
#	Method	Endpoint	Purpose
5	GET	/api/transactions	List transactions (filter + pagination)
6	GET	/api/transactions/:id	Transaction detail (with ledger lines)
7	GET	/api/ledger-entries	Ledger entries list (filter by account/party)
8	GET	/api/ledger-entries/party/:partyType/:partyId	Party ledger
9	GET	/api/transactions/export	Excel export
8.3 Partner Commission (View)
#	Method	Endpoint	Purpose
10	GET	/api/partner-commissions	List partner commissions
11	GET	/api/partner-commissions/:id	Detail
12	GET	/api/partner-commissions/export	Excel export
8.4 Partner Payout Flow
#	Method	Endpoint	Purpose
13	GET	/api/partner-payouts	List payouts
14	POST	/api/partner-payouts	Partner requests payout
15	GET	/api/partner-payouts/:id	Payout detail
16	POST	/api/partner-payouts/:id/approve	Accountant approves
17	POST	/api/partner-payouts/:id/mark-paid	Accountant marks paid
18	POST	/api/partner-payouts/:id/cancel	Cancel (partner before approve)
19	GET	/api/partner-payouts/:id/receipt	Download receipt (PDF)
20	GET	/api/partner-payouts/export	Excel export
8.5 Builder Commission
#	Method	Endpoint	Purpose
21	GET	/api/builder-commissions	List builder commissions
22	GET	/api/builder-commissions/:id	Detail
23	POST	/api/builder-commissions/:id/receive	Record received
24	POST	/api/builder-commissions/:id/reverse	Reverse (on cancel)
25	GET	/api/builder-commissions/export	Excel export
8.6 Clawback
#	Method	Endpoint	Purpose
26	GET	/api/clawbacks	List clawbacks
27	GET	/api/clawbacks/:id	Detail
28	POST	/api/clawbacks/:id/manual-invoice	Mark as manually invoiced
29	GET	/api/clawbacks/export	Excel export
8.7 Reports
#	Method	Endpoint	Purpose
30	GET	/api/reports/trial-balance	Trial Balance
31	GET	/api/reports/balance-sheet	Balance Sheet
32	GET	/api/reports/profit-loss	Profit & Loss
33	GET	/api/reports/party-ledger/:partyType/:partyId	Party Ledger
34	GET	/api/reports/partner-commission-summary	Partner-wise summary
35	GET	/api/reports/receivable-aging	Builder receivable aging
36	GET	/api/reports/payable-aging	Partner payable aging
8.8 Reconciliation & Adjustments
#	Method	Endpoint	Purpose
37	POST	/api/reconciliation/run	Run reconciliation check
38	GET	/api/reconciliation/discrepancies	List discrepancies
39	POST	/api/transactions/:id/reverse	Reverse a transaction
40	POST	/api/adjustments	Create manual adjustment entry
9. API DETAILS
9.1 POST /api/partner-payouts — Partner Requests Payout
Request:

json
{
  "notes": "Requesting payout for December commissions"
}
Validation:

Partner authenticated

Has payable commissions (sum > min threshold)

No pending payout request already

On success:

Calculate payable total: sum of partner_commissions where status = 'payable' OR quarterly_true_ups where status = 'calculated'

Calculate pending clawback deductions

Calculate TDS (if applicable)

Create partner_payouts record (status = 'pending')

Notify accountant

Success (201):

json
{
  "id": 25,
  "payout_code": "PAYOUT-2026-001",
  "partner_id": 10,
  "total_payable": 130000,
  "clawback_deduction": 0,
  "tds_deduction": 2600,
  "net_amount": 127400,
  "status": "pending",
  "requested_at": "2026-12-25T10:00:00Z"
}
9.2 POST /api/partner-payouts/:id/approve
Request:

json
{
  "notes": "Verified"
}
On success:

Update partner_payouts.status = 'approved'

approved_by, approved_at

Notify partner

Success (200):

json
{
  "id": 25,
  "status": "approved",
  "approved_at": "2026-12-25T11:00:00Z"
}
9.3 POST /api/partner-payouts/:id/mark-paid
Request:

json
{
  "payment_mode": "NEFT",
  "payment_reference": "NEFT-20261226-0001",
  "payout_date": "2026-12-26",
  "notes": "Paid via NEFT"
}
On success (implemented transaction-safely in `apps/api/src/modules/accounting/accounting.service.ts`):

sql
BEGIN;
  -- 1. Lock payout row & validate idempotency_key + status = 'approved'
  SELECT * FROM partner_payouts WHERE id = :payoutId FOR UPDATE;

  -- 2. Lock explicit reserved allocations (commissions + quarterly true-ups)
  SELECT * FROM partner_payout_allocations
  WHERE payout_id = :payoutId AND status = 'reserved' FOR UPDATE;

  -- 3. Lock explicit reserved clawback recovery allocations
  SELECT * FROM partner_payout_clawback_allocations
  WHERE payout_id = :payoutId AND status = 'reserved' FOR UPDATE;

  -- 4. Insert transaction as 'draft', insert balanced lines (Dr 2001 / Cr 1020, Cr 2020, Cr 1001),
  --    then UPDATE transactions SET status = 'posted' (DB posting gate verifies >= 2 lines, Dr = Cr > 0)
  INSERT INTO transactions (..., status, idempotency_key)
  VALUES (..., 'draft', :idempotencyKey) RETURNING id INTO v_txn_id;

  INSERT INTO ledger_entries (transaction_id, account_id, party_type, party_id, debit_amount, credit_amount)
  VALUES (v_txn_id, :acc2001, 'partner', :partnerId, :totalPayable, 0);

  IF :clawbackDeduction > 0 THEN
    INSERT INTO ledger_entries (...) VALUES (v_txn_id, :acc1020, 'partner', :partnerId, 0, :clawbackDeduction);
  END IF;
  IF :tdsDeduction > 0 THEN
    INSERT INTO ledger_entries (...) VALUES (v_txn_id, :acc2020, 'company', NULL, 0, :tdsDeduction);
  END IF;
  IF :netAmount > 0 THEN
    INSERT INTO ledger_entries (...) VALUES (v_txn_id, :acc1001, 'company', NULL, 0, :netAmount);
  END IF;

  UPDATE transactions SET status = 'posted', posted_by = :userId, posted_at = NOW() WHERE id = v_txn_id;

  -- 5. Settle ONLY the allocated partner_commissions and quarterly_true_ups rows
  -- 6. Settle ONLY the reserved commission_clawbacks rows (updates recovered_amount & outstanding_amount;
  --    sets 'applied_to_payout' when outstanding_amount = 0 else 'partially_recovered')
  -- 7. Mark payout 'paid' with transaction_id + mark_paid_idempotency_key + audit_logs
COMMIT;
Success (200):

json
{
  "id": 25,
  "status": "paid",
  "transaction_id": 100,
  "transaction_code": "TXN-2026-00025",
  "net_paid": 127400,
  "tds_deducted": 2600,
  "receipt_url": "https://s3.../payout-receipt-25.pdf",
  "message": "Payout marked as paid"
}
9.4 POST /api/builder-commissions/:id/receive
Request:

json
{
  "received_amount": 178000,
  "tds_deducted": 3560,
  "received_date": "2026-12-20",
  "payment_reference": "NEFT-20261220-0001"
}
On success:

sql
BEGIN;
  -- 1. Create transaction
  INSERT INTO transactions (...) VALUES ('TXN-2026-00020', ...);

  -- 2. Lines
  INSERT INTO ledger_entries (...) VALUES
    -- Bank (net received)
    (v_txn_id, 1001, 'company', NULL, 174440, 0),
    -- TDS Receivable
    (v_txn_id, 1030, 'company', NULL, 3560, 0),
    -- Receivable from Builder (credit)
    (v_txn_id, 1010, 'builder', 1, 0, 178000);

  -- 3. Update builder_commission
  UPDATE builder_commissions SET
    received_amount = 178000,
    tds_deducted = 3560,
    received_date = '2026-12-20',
    status = 'received',
    receipt_transaction_id = v_txn_id
  WHERE id = 50;
COMMIT;
Note: No partner commission status update — Q3 change (partner commission NOT gated by builder receipt).

9.5 Reports (Consistent with Initial Balanced Ledger)
Note: Every report below is derived directly from the exact same posted `transactions` + `ledger_entries` (see `packages/shared/src/accounting.ts`: `computeTrialBalance`, `computeBalanceSheet`, `computeProfitAndLoss`, `computePartyLedger`).
Sample scenario (posted txns: Opening Capital `₹45,00,000`, `BOOK-2026-0001` Advance `₹10,000`, Builder Receivable `₹1,78,000`, Builder Receipt `₹1,74,440` Bank + `₹3,560` TDS, Payout #1 `₹10,000` gross / `₹9,800` Bank + `₹200` TDS, Q4 2026 True-Up on `2027-01-06` `₹1,20,000`):

GET /api/reports/trial-balance?as_of=2027-01-06

json
{
  "as_of": "2027-01-06",
  "accounts": [
    { "account_code": "1001", "account_name": "Bank Account", "debit": 4674440, "credit": 9800, "net_balance": 4664640, "balance_type": "Dr" },
    { "account_code": "1010", "account_name": "Receivable from Builder", "debit": 178000, "credit": 178000, "net_balance": 0, "balance_type": "Nil" },
    { "account_code": "1030", "account_name": "TDS Receivable", "debit": 3560, "credit": 0, "net_balance": 3560, "balance_type": "Dr" },
    { "account_code": "2001", "account_name": "Payable to Partner", "debit": 10000, "credit": 130000, "net_balance": 120000, "balance_type": "Cr" },
    { "account_code": "2020", "account_name": "TDS Payable", "debit": 0, "credit": 200, "net_balance": 200, "balance_type": "Cr" },
    { "account_code": "3002", "account_name": "Capital Account", "debit": 0, "credit": 4500000, "net_balance": 4500000, "balance_type": "Cr" },
    { "account_code": "4001", "account_name": "Commission Income - Builder", "debit": 0, "credit": 178000, "net_balance": 178000, "balance_type": "Cr" },
    { "account_code": "5001", "account_name": "Partner Commission Expense", "debit": 10000, "credit": 0, "net_balance": 10000, "balance_type": "Dr" },
    { "account_code": "5002", "account_name": "Partner Commission - True-Up", "debit": 45000, "credit": 0, "net_balance": 45000, "balance_type": "Dr" },
    { "account_code": "5003", "account_name": "Partner Commission - Bonuses", "debit": 75000, "credit": 0, "net_balance": 75000, "balance_type": "Dr" }
  ],
  "total_debits": 4996000,
  "total_credits": 4996000,
  "balanced": true
}
GET /api/reports/balance-sheet?as_of=2027-01-06

json
{
  "as_of": "2027-01-06",
  "assets": {
    "current_assets": {
      "bank": 4664640,
      "cash": 0,
      "receivable_builder": 0,
      "receivable_partner": 0,
      "tds_receivable": 3560,
      "total": 4668200
    },
    "total_assets": 4668200
  },
  "liabilities": {
    "current_liabilities": {
      "payable_partner": 120000,
      "payable_builder": 0,
      "tds_payable": 200,
      "gst_payable": 0,
      "total": 120200
    },
    "total_liabilities": 120200
  },
  "equity": {
    "capital_account": 4500000,
    "retained_earnings": 48000,
    "total_equity": 4548000
  },
  "total_liabilities_and_equity": 4668200,
  "balanced": true
}
GET /api/reports/profit-loss?from=2026-04-01&to=2027-01-06

json
{
  "period": { "from": "2026-04-01", "to": "2027-01-06" },
  "income": {
    "commission_income_builder": 178000,
    "partner_commission_recovery": 0,
    "total_income": 178000
  },
  "expenses": {
    "partner_commission": 10000,
    "partner_commission_true_up": 45000,
    "partner_commission_bonuses": 75000,
    "bad_debts": 0,
    "total_expenses": 130000
  },
  "gross_profit": 48000,
  "net_profit": 48000
}
GET /api/reports/party-ledger/partner/10

json
{
  "party_type": "partner",
  "party_id": 10,
  "party_name": "Sharma Properties",
  "account": "Payable to Partner",
  "opening_balance": 0,
  "entries": [
    { "date": "2026-12-14", "code": "TXN-2026-00001", "description": "Partner commission advance - BOOK-2026-0001", "debit": 0, "credit": 10000, "balance": 10000 },
    { "date": "2026-12-25", "code": "TXN-2026-00025", "description": "Partner payout - PAYOUT-2026-001", "debit": 10000, "credit": 0, "balance": 0 },
    { "date": "2027-01-06", "code": "TXN-2027-00001", "description": "Q4 2026 True-Up (incl. ₹25k slab + ₹50k Festive bonus)", "debit": 0, "credit": 120000, "balance": 120000 }
  ],
  "closing_balance": 120000,
  "balance_type": "Cr"
}
10. FRONTEND SCREENS
10.1 Partner Commission Ledger (Partner Portal view)
text
┌──────────────────────────────────────────────────────────────┐
│  My Commission                                                │
├──────────────────────────────────────────────────────────────┤
│  SUMMARY                                                      │
│  ┌────────────┬────────────┬────────────┬────────────┐       │
│  │ Total      │ Paid       │ Payable    │ Clawback   │       │
│  │ ₹5,50,000  │ ₹2,50,000  │ ₹3,00,000  │ ₹0         │       │
│  └────────────┴────────────┴────────────┴────────────┘       │
│                                                               │
│  [Request Payout]  (Payable ₹3,00,000)                       │
│                                                               │
│  LEDGER ENTRIES                                               │
│  ┌────────┬───────────────┬────────────┬──────────┐          │
│  │Date    │Description    │Amount      │Balance   │          │
│  ├────────┼───────────────┼────────────┼──────────┤          │
│  │Dec 14  │Advance BOOK1  │+₹10,000    │₹10,000   │          │
│  │Dec 20  │Payout         │−₹10,000    │₹0        │          │
│  │Jan 6   │Q4 True-Up*    │+₹1,20,000  │₹1,20,000 │          │
│  └────────┴───────────────┴────────────┴──────────┘          │
│  *Includes ₹45,000 base delta + ₹25,000 slab bonus + ₹50,000 │
│   Festive campaign bonus (counted once; no duplicate line).  │
│                                                               │
│  [Export Statement]                                           │
└──────────────────────────────────────────────────────────────┘
10.2 Payout Request Modal (Partner)
text
┌──────────────────────────────────────┐
│  Request Payout                  ✕  │
├──────────────────────────────────────┤
│  Total Payable:      ₹3,00,000       │
│  Pending Clawback:   −₹0             │
│  TDS (2%):           −₹6,000         │
│  Net Payout:         ₹2,94,000       │
│                                      │
│  Notes: [________________________]   │
│                                      │
│  [Cancel]  [Request Payout]          │
└──────────────────────────────────────┘
10.3 Payout Queue (Accountant)
text
┌──────────────────────────────────────────────────────────────┐
│  Payout Requests (5 pending)                  [Export ▾]     │
├──────────────────────────────────────────────────────────────┤
│  ┌─────────┬──────────┬──────────┬───────────┬──────────┐   │
│  │Code     │Partner   │Net       │Status     │Actions   │   │
│  ├─────────┼──────────┼──────────┼───────────┼──────────┤   │
│  │PAYOUT001│Sharma    │₹2,94,000 │🟡 Pending │[⋮]       │   │
│  │PAYOUT002│Royal     │₹1,20,000 │🟡 Pending │[⋮]       │   │
│  └─────────┴──────────┴──────────┴───────────┴──────────┘   │
└──────────────────────────────────────────────────────────────┘
10.4 Mark Paid Modal (Accountant)
text
┌──────────────────────────────────────┐
│  Mark Payout Paid                ✕  │
├──────────────────────────────────────┤
│  PAYOUT-2026-001                     │
│  Sharma Properties                   │
│  Net Amount: ₹2,94,000               │
│                                      │
│  Payment Mode * [NEFT ▾]             │
│  Reference *    [________________]   │
│  Payout Date *  [Date picker]        │
│  Notes          [________________]   │
│                                      │
│  This will:                           │
│  ✅ Credit Bank (net amount)          │
│  ✅ Debit Payable to Partner          │
│  ✅ Credit TDS Payable                │
│  ✅ Create transaction + ledger entries│
│                                      │
│  [Cancel]  [Mark Paid]               │
└──────────────────────────────────────┘
10.5 Balance Sheet Report
text
┌──────────────────────────────────────────────────────────────┐
│  Balance Sheet · As of Dec 31, 2026    [Date Picker] [Export]│
├──────────────────────────────────────────────────────────────┤
│  ASSETS                                                       │
│  Current Assets                                               │
│  • Bank Account                    ₹45,00,000                │
│  • Receivable from Builder          ₹1,78,000                │
│  • TDS Receivable                       ₹3,560                │
│  ─────────────────────────────────────────────                │
│  Total Assets                      ₹46,81,560                │
│                                                               │
│  LIABILITIES                                                  │
│  Current Liabilities                                          │
│  • Payable to Partner               ₹1,20,000                │
│  • TDS Payable                          ₹2,600                │
│  ─────────────────────────────────────────────                │
│  Total Liabilities                    ₹1,22,600                │
│                                                               │
│  EQUITY                                                       │
│  • Retained Earnings               ₹45,58,960                │
│  ─────────────────────────────────────────────                │
│  Total Equity                      ₹45,58,960                │
│                                                               │
│  Total Liabilities + Equity        ₹46,81,560  ✅ Balanced   │
└──────────────────────────────────────────────────────────────┘
10.6 Profit & Loss Report
text
┌──────────────────────────────────────────────────────────────┐
│  Profit & Loss · Apr 1, 2026 – Dec 31, 2026   [Date] [Export]│
├──────────────────────────────────────────────────────────────┤
│  INCOME                                                       │
│  • Commission Income - Builder     ₹17,80,000                │
│  • Partner Commission Recovery          ₹55,625              │
│  ────────────────────────────────────────────                 │
│  Total Income                      ₹18,35,625                │
│                                                               │
│  EXPENSES                                                     │
│  • Partner Commission Expense       ₹9,00,000                │
│  • Partner Commission True-Up         ₹4,50,000              │
│  • Partner Commission Bonuses         ₹7,50,000              │
│  ────────────────────────────────────────────                 │
│  Total Expenses                    ₹21,00,000                │
│                                                               │
│  Net Profit / (Loss)                (−₹2,64,375)             │
└──────────────────────────────────────────────────────────────┘
10.7 Party Ledger Report
text
┌──────────────────────────────────────────────────────────────┐
│  Party Ledger · Sharma Properties           [Export]        │
├──────────────────────────────────────────────────────────────┤
│  Account: Payable to Partner                                  │
│  Opening Balance: ₹0                                         │
│                                                               │
│  ┌────────┬──────────┬─────────────────────┬─────┬─────┬────┐│
│  │Date    │Txn Code  │Description          │Dr   │Cr   │Bal ││
│  ├────────┼──────────┼─────────────────────┼─────┼─────┼────┤│
│  │Dec 14  │TXN00001  │Advance BOOK1        │     │10k  │10k ││
│  │Dec 25  │TXN00025  │Payout               │10k  │     │0   ││
│  │Jan 6   │TXN00001  │Q4 True-Up           │     │120k │120k││
│  └────────┴──────────┴─────────────────────┴─────┴─────┴────┘│
│                                                               │
│  Closing Balance: ₹1,20,000 (Cr)                             │
└──────────────────────────────────────────────────────────────┘
11. BUSINESS RULES
#	Rule	Enforcement
BR-1	Partner commission NOT tied to builder commission	Q3 change — no gate
BR-2	Partner commission payable immediately after booking confirm	Status = payable
BR-3	Builder commission tracked separately (income)	Separate transaction
BR-4	Every transaction: Total Debits = Total Credits	DB trigger
BR-5	Ledger entries immutable	No UPDATE/DELETE
BR-6	Corrections via reversal transactions	Reversal flow
BR-7	Party sub-ledger via party_type + party_id	Query filter
BR-8	Control accounts = sub-ledger sum	Balance query
BR-9	Monthly advance = lowest slab rate × base	Per booking
BR-10	Quarterly true-up at quarter end (5-day window)	Cron
BR-11	True-up delta = total due − advances paid	Formula
BR-12	Builder commission auto-create on booking confirm	Auto
BR-13	TDS deducted on builder receipt (2% default)	Configurable
BR-14	TDS deducted on partner payout (2% default)	Configurable
BR-15	TDS Receivable (from builder) tracked	Asset account
BR-16	TDS Payable (to government) tracked	Liability account
BR-17	Payout requires Accountant approval	Workflow
BR-18	Payout auto-deducts pending clawbacks	Pre-check
BR-19	Min payout threshold (default ₹1,000)	Validation
BR-20	Partner can cancel payout request before approval	Allowed
BR-21	Clawback within 30-day window — auto	Trigger
BR-22	Clawback beyond 30 days — manual review flag	Flag
BR-23	Clawback full or proportional (partial refund)	Calculation
BR-24	No future payout → clawback pending + manual invoice	Flow
BR-25	Builder commission reversal on cancellation	If received
BR-26	Reconciliation report — no auto-adjust	Alert only
BR-27	All writes audit logged	audit_logs
BR-28	Immutable ledger — no hard delete	DB trigger
BR-29	Excel exports supported	All list views
BR-30	Receipt + itemized statement on payout	PDF generation
12. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Partner commission calculated	partner_commission	create	booking, amounts, snapshot
Quarterly true-up calculated	quarterly_true_up	create	period, delta
Builder commission auto-created	builder_commission	create	expected amount
Builder commission received	builder_commission	receive	received, TDS
Partner payout requested	partner_payout	request	amount
Partner payout approved	partner_payout	approve	approver
Partner payout paid	partner_payout	pay	transaction, reference
Partner payout cancelled	partner_payout	cancel	reason
Clawback created	commission_clawback	create	amount, reason
Clawback applied	commission_clawback	apply	payout_id
Transaction posted	transaction	create	code, lines count
Transaction reversed	transaction	reverse	original txn, reason
Manual adjustment	transaction	adjustment	amount, reason
Reconciliation run	reconciliation	run	discrepancies
COA account created	chart_of_account	create	account details
13. ACCEPTANCE CRITERIA
Double-Entry Accounting
□ Every transaction has balanced debits and credits
□ DB trigger enforces balance
□ Ledger entries immutable (no UPDATE/DELETE)
□ Reversal creates new transaction (doesn't edit original)
□ Chart of accounts has all standard accounts
□ Party sub-ledger works (builder + partner)
□ Control account total = sum of all party balances
Partner Commission
□ Booking confirm → partner commission calculated (async)
□ Advance ledger entry created (base × lowest rate)
□ Partner commission immediately payable
□ NO dependency on builder commission receipt
□ Partner can request payout immediately
□ Quarterly true-up calculated (5-day window after quarter end)
□ True-up ledger entries created (base delta + bonuses)
□ True-up immediately payable
Builder Commission
□ Auto-created on booking confirm
□ Receivable transaction created
□ Accountant can enter received amount
□ TDS tracking works (deduction + receivable)
□ Full receipt → status = received
□ Partial receipt → status = partial
□ No impact on partner commission status
Payout Flow
□ Partner request payout → validates payable exists
□ Clawback auto-deducted
□ TDS auto-deducted
□ Net amount calculated correctly
□ Accountant approves → marks paid
□ Transaction created on mark-paid
□ Partner commission statuses updated to 'paid'
□ Receipt PDF generated
□ Partner can cancel before approval
Clawback
□ Cancellation triggers clawback (within 30-day window)
□ If partner not paid → reverse payable
□ If partner paid → create receivable
□ Next payout auto-deducts
□ Beyond 30 days → flag for manual review
□ Partial refund → proportional clawback
Reports
□ Trial Balance — balanced (total Dr = total Cr)
□ Balance Sheet — balanced (Assets = Liabilities + Equity)
□ P&L — shows income, expenses, net profit
□ Party Ledger — shows all entries + running balance
□ Receivable aging — builder wise
□ Payable aging — partner wise
Reconciliation
□ Dashboard widget shows reconciliation summary
□ Monthly reconciliation report generated
□ Discrepancy → flagged, alert to accountant
□ No auto-adjustments
General
□ All writes audit logged
□ Excel exports work (all lists)
□ Receipt PDF generated on payout
□ Empty / error / loading states
□ Responsive (desktop + tablet)
14. IMPLEMENTATION CHECKLIST
Backend
□ Create chart_of_accounts table
□ Seed COA (standard accounts)
□ Create transactions table
□ Create ledger_entries table
□ Create balance check trigger
□ Create partner_commissions table (updated schema)
□ Create quarterly_true_ups table
□ Create builder_commissions table
□ Create partner_payouts table
□ Create commission_clawbacks table
□ Async queue: partner commission calculation on booking confirm
□ Transaction creation helpers (DRY for each flow)
□ Monthly advance calculation
□ Quarterly true-up calculation (cron)
□ Builder commission auto-create
□ Payout flow endpoints (5)
□ Builder commission endpoints (4)
□ Clawback endpoints (3)
□ Report endpoints (7)
□ Reconciliation endpoint
□ Reversal endpoint
□ TDS calculation helpers
□ TDS config in settings
□ Receipt PDF generator
□ Excel export endpoints
□ All party sub-ledger queries
Frontend — Partner
□ Commission dashboard (summary + ledger)
□ Payout request modal
□ Payout history
□ Clawback view
□ Statement download (PDF + Excel)
Frontend — Accountant
□ Payout queue
□ Payout detail + approve/mark paid
□ Builder commission queue
□ Builder commission receive modal
□ Clawback queue
□ Transaction list
□ Transaction detail (with ledger lines)
□ Chart of accounts view
□ Reports (Trial Balance, BS, P&L, Party Ledger)
□ Reconciliation dashboard
□ Manual adjustment entry
□ Reversal modal
Frontend — Super Admin
□ Overview of finance
□ COA management
□ Settings (TDS %, min payout)
□ Reports access
Middleware / Scheduler
□ Quarterly true-up cron (6th day after quarter end 00:01 IST — Jan 6 / Apr 6 / Jul 6 / Oct 6)
□ 5-day grace window enforced (Jan 1–Jan 5 IST; late post-grace bookings quarantined in `late_booking_ids`)
□ TDS payment reminder (monthly)
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #13

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-13-Commission-Payout-Accounting.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Changes Summary

| Aspect | Old Design | New Design |
|---|---|---|
| **D-18** | Partner payable after builder commission | ❌ **Removed** — partner payable immediately |
| **Accounting** | Simple ledger | ✅ **Double-entry** (transactions + ledger_entries) |
| **COA** | Not defined | ✅ Full 5-type COA (Asset/Liability/Income/Expense/Equity) |
| **Parties** | Not tracked separately | ✅ **Sub-ledger** (builder + partner + company) |
| **Balance sheet** | ❌ Not supported | ✅ **Supported** |
| **P&L** | ❌ Not supported | ✅ **Supported** |
| **Trial Balance** | ❌ Not supported | ✅ **Supported** |
| **Party Ledger** | ❌ Not supported | ✅ **Supported** |
| **TDS** | Not tracked | ✅ Tracked (receivable + payable) |
| **Reversals** | Not formalized | ✅ Formal reversal transactions |
| **Balance check** | Manual | ✅ DB trigger (mandatory) |

---

## 🎯 Next: RESPONSIBILITY #14 — Reports Center


