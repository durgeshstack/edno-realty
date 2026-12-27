RESPONSIBILITY-AC-05 — Finance ERP (Accountant)
Sequence: AC-05 (Accountant #5)
Role: Accountant (central — created by Super Admin)
Depends on: #1 Auth, #13 Commission Calculation & Payout Accounting, AC-01 Dashboard, AC-02 Builder Commission, AC-03 Partner Commission & Payouts, AC-04 Clawbacks
Blocks: Finance operations — invoices, expenses, GST/TDS, bank transactions, journal entries

1. OVERVIEW
Accountant Finance ERP manage karta hai — company ke sabhi financial transactions: invoices, expenses, GST/TDS, bank transactions, aur journal entries. Ye double-entry accounting ka core hai — har transaction ledger entries create karta hai.

Core principle:

Company-wide — no city filter

Double-entry accounting — every transaction creates journal entries

Chart of Accounts — seeded + configurable by Super Admin

Auto journal entries — from commission receipts (AC-02), partner payouts (AC-03), clawbacks (AC-04)

Manual journal entries — Accountant can create (with approval if needed)

GST/TDS compliance — India tax rules

Bank reconciliation — manual + auto-match

Audit trail — every entry logged

No commission rule edit — Super Admin only

No booking edit — read-only reference

What Accountant does:

Chart of Accounts — view (read-only; Super Admin configures)

Invoices — create, view, edit (draft only), mark sent, mark paid, cancel

Expenses — create, view, approve, reject, mark paid

GST/TDS — view GST reports, TDS deductions, TDS deposits

Bank Transactions — view, import, reconcile, match

Journal Entries — view (read-only; auto-created from transactions), manual entry (with approval)

Reports — Trial Balance, Balance Sheet, P&L, Party Ledger, Aging (from AC-06)

Audit log

What Accountant does NOT do:

Configure Chart of Accounts (Super Admin)

Configure tax rates (Super Admin)

Edit auto-generated journal entries

Delete posted transactions

Approve own manual journal entries (needs Super Admin approval if above threshold)

Process partner payout (AC-03)

Enter builder commission received (AC-02)

Edit booking (read-only)

View lead/site visit data

Bulk actions — Phase 1

2. PREREQUISITES
□ #1 Auth complete — Accountant login (2FA mandatory)
□ #13 Commission Calculation & Payout Accounting complete — transactions, ledger_entries, chart_of_accounts
□ AC-01 Dashboard complete — KPI patterns
□ AC-02 Builder Commission complete — receipt transactions
□ AC-03 Partner Commission & Payouts complete — payout transactions
□ AC-04 Clawbacks complete — clawback entries
□ Phase 1 base tables: chart_of_accounts, journal_entries, journal_entry_lines, transactions, ledger_entries, invoices, invoice_items, expenses, bank_transactions, bank_accounts, gst_returns, tds_deposits, tds_entries, parties, users, audit_logs
□ chart_of_accounts has: account_code, account_name, account_type (asset / liability / income / expense / equity), parent_id, is_active, is_bank_account
□ invoices has: invoice_number, invoice_date, due_date, party_type (builder / partner / customer / other), party_id, invoice_type (sales / builder_commission / partner_payout / other), subtotal, gst_amount, tds_amount, total_amount, status (draft / sent / partially_paid / paid / overdue / cancelled), paid_amount, paid_at, notes, created_by
□ expenses has: expense_code, expense_date, category, vendor_name, amount, gst_amount, tds_amount, total_amount, status (pending / approved / rejected / paid), approved_by, approved_at, paid_at, payment_reference, notes, created_by
□ bank_transactions has: bank_account_id, transaction_date, transaction_type (credit / debit), amount, reference, description, status (unreconciled / reconciled / matched), matched_transaction_id, statement_reference
□ tds_deposits has: deposit_date, period, tds_amount, challan_number, status (pending / deposited), due_date
□ Settings: tax.gst_rate_percent (18%), tax.tds_rate_percent (varies), invoice.prefix (INV), expense.approval_threshold (₹50,000)
□ Chart of accounts seeded (see Section 11)
□ Redis cache configured
3. CONFIRMED DECISIONS
#	Decision	Value
D-1	Data scope	Company-wide (no city filter)
D-2	Chart of Accounts	Read-only (Super Admin configures)
D-3	Invoice creation	Allowed — Accountant creates
D-4	Invoice edit	Draft only — after sent, no edit (cancel + reissue)
D-5	Invoice numbering	Auto — INV-YYYY-XXXX
D-6	Invoice GST	Auto-calculated — 18% default (configurable)
D-7	Invoice TDS	Manual — Accountant enters if applicable
D-8	Invoice mark sent	Allowed — manual
D-9	Invoice mark paid	Allowed — manual (with payment reference)
D-10	Invoice cancel	Allowed — draft/sent only (reason required)
D-11	Expense creation	Allowed — Accountant creates
D-12	Expense approval	Accountant — approve/reject (if below threshold)
D-13	Expense above threshold	Super Admin approval required (₹50,000 default)
D-14	Expense payment	Manual — mark paid with reference
D-15	Expense edit	Pending only — after approved, no edit
D-16	GST reports	Viewable — monthly/quarterly
D-17	TDS entries	Auto from invoices + manual
D-18	TDS deposits	Manual — Accountant records deposit
D-19	Bank transactions	Manual + import (CSV)
D-20	Bank reconciliation	Manual — match with transactions
D-21	Journal entries	Auto-created from transactions; manual with Super Admin approval
D-22	Manual journal entry threshold	₹10,000 — above requires Super Admin approval
D-23	Edit posted journal entry	❌ Not allowed — reverse + re-entry
D-24	Delete posted transaction	❌ Not allowed
D-25	Filters	Date range, status, party, type, search
D-26	Pagination	20/page, newest first
D-27	Export	Excel only
D-28	Detail view	Separate page (drill-down)
D-29	Bulk actions	❌ Phase 1
D-30	Audit log	All entries, approvals, payments logged
4. SCOPE
✅ IN SCOPE
Chart of Accounts — view (read-only)

Invoices — list, detail, create, edit (draft), mark sent, mark paid, cancel

Expenses — list, detail, create, edit (pending), approve/reject, mark paid

GST/TDS — view GST reports, TDS entries, TDS deposits

Bank Transactions — list, detail, import (CSV), reconcile, match

Journal Entries — list, detail, view (auto-created), manual entry (with approval)

Filters (date range, status, party, type, search)

Excel export

Audit log

❌ OUT OF SCOPE
Configure Chart of Accounts (Super Admin)

Configure tax rates (Super Admin)

Edit auto-generated journal entries

Delete posted transactions

Approve own manual journal entries (Super Admin approval if above threshold)

Process partner payout (AC-03)

Enter builder commission received (AC-02)

Edit booking (read-only)

View lead/site visit data

Bulk actions — Phase 1

GST return filing (external — view only)

Bank API integration — Phase 2 (CSV import only)

5. FINANCE ERP LAYOUT
Main URL: /finance/erp

text
┌──────────────────────────────────────────────────────────────────────┐
│  Finance ERP · Company-wide                                          │
├──────────────────────────────────────────────────────────────────────┤
│  TABS                                                                │
│  [Invoices] [Expenses] [GST/TDS] [Bank] [Journal Entries]           │
├──────────────────────────────────────────────────────────────────────┤
│  KPI CARDS (depends on tab)                                          │
│  ┌────────────┬────────────┬────────────┬────────────┐              │
│  │Total       │Paid        │Unpaid      │Overdue     │              │
│  │Invoices    │            │            │            │              │
│  │₹45,00,000  │₹32,00,000  │₹10,00,000  │₹3,00,000   │              │
│  └────────────┴────────────┴────────────┴────────────┘              │
├──────────────────────────────────────────────────────────────────────┤
│  [Search________] [Status ▾] [Party ▾] [Date Range ▾]               │
│  [+ Create Invoice] [Export ▾]                                      │
├──────────────────────────────────────────────────────────────────────┤
│  ┌────────────┬──────────────┬────────────┬──────────┬──────┬──────┐│
│  │Invoice #   │Party         │Date        │Amount    │Status│Action││
│  ├────────────┼──────────────┼────────────┼──────────┼──────┼──────┤│
│  │INV-2026-001│ABC Developers│Dec 12      │₹1,78,000 │Paid  │[→]   ││
│  │INV-2026-002│XYZ Builders  │Dec 14      │₹2,44,000 │Sent  │[→]   ││
│  └────────────┴──────────────┴────────────┴──────────┴──────┴──────┘│
│                                                                      │
│  ◀ 1 ▶   Showing 1–20 of 45        20 per page ▾                    │
└──────────────────────────────────────────────────────────────────────┘
6. INVOICES
6.1 Invoice List
URL: /finance/erp/invoices

Filters:

Filter	Type	Default	Notes
Search	Text	—	Invoice number, party name
Status	Dropdown	All	Draft / Sent / Partially Paid / Paid / Overdue / Cancelled
Invoice Type	Dropdown	All	Sales / Builder Commission / Partner Payout / Other
Party Type	Dropdown	All	Builder / Partner / Customer / Other
Date Range	Preset + custom	This Month	Invoice date range
Columns:

Column	Details
Invoice #	INV-2026-001
Party	Name + type
Invoice Date	Date
Due Date	Date
Subtotal	₹ amount
GST	₹ amount
TDS	₹ amount
Total	₹ amount
Paid	₹ amount
Status	Badge
Actions	View / Edit (draft) / Mark Sent / Mark Paid / Cancel
6.2 Create Invoice Modal
text
┌──────────────────────────────────────────────────┐
│  Create Invoice                              ✕  │
├──────────────────────────────────────────────────┤
│  INVOICE DETAILS                                  │
│  Party Type *    [Builder ▾]                      │
│  Party *         [ABC Developers ▾]               │
│  Invoice Type *  [Builder Commission ▾]           │
│  Invoice Date *  [Dec 25, 2026]                   │
│  Due Date *      [Jan 24, 2027]                   │
│                                                   │
│  LINE ITEMS                                       │
│  ┌────────────────────────────────────────────┐  │
│  │ Description          Qty    Rate    Amount │  │
│  │ Builder commission   1      1,78,000 1,78,000│ │
│  │ [+ Add Line]                               │  │
│  └────────────────────────────────────────────┘  │
│                                                   │
│  Subtotal: ₹1,78,000                              │
│  GST (18%): ₹32,040                               │
│  TDS (2%): ₹3,560                                 │
│  Total: ₹2,06,480                                 │
│                                                   │
│  Notes: [________________________________]       │
│                                                   │
│  [Cancel]  [Save as Draft]  [Save & Send]         │
└──────────────────────────────────────────────────┘
On success:

Invoice created with auto-number INV-YYYY-XXXX

Journal entries auto-created (if sent)

Audit log

6.3 Invoice Detail
URL: /finance/erp/invoices/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back    Invoice · INV-2026-001                            │
├──────────────────────────────────────────────────────────────┤
│  INVOICE INFO                                                │
│  ┌─────────────────────┬────────────────────────────────┐   │
│  │ Invoice Number      │ INV-2026-001                    │   │
│  │ Party               │ ABC Developers (Builder)        │   │
│  │ Invoice Type        │ Builder Commission              │   │
│  │ Invoice Date        │ Dec 12, 2026                    │   │
│  │ Due Date            │ Jan 11, 2027                    │   │
│  │ Status              │ 🟢 Paid                         │   │
│  └─────────────────────┴────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────┤
│  LINE ITEMS                                                  │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Description          Qty    Rate       Amount        │   │
│  │ Builder commission   1      ₹1,78,000  ₹1,78,000     │   │
│  └──────────────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────┤
│  TOTALS                                                      │
│  │ Subtotal:        ₹1,78,000                             │   │
│  │ GST (18%):       ₹32,040                               │   │
│  │ TDS (2%):        ₹3,560                                │   │
│  │ Total:           ₹2,06,480                             │   │
│  │ Paid:            ₹2,06,480                             │   │
│  │ Balance:         ₹0                                    │   │
├──────────────────────────────────────────────────────────────┤
│  PAYMENT HISTORY (1)                                         │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Dec 20 · ₹2,06,480 · NEFT-20261220-0001              │   │
│  │ [View Transaction →]                                  │   │
│  └──────────────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────┤
│  ACTIONS                                                     │
│  [Mark Paid] [Cancel] (if sent)                              │
│  [Edit] (if draft)                                           │
└──────────────────────────────────────────────────────────────┘
7. EXPENSES
7.1 Expense List
URL: /finance/erp/expenses

Filters:

Filter	Type	Default	Notes
Search	Text	—	Expense code, vendor name, category
Status	Dropdown	All	Pending / Approved / Rejected / Paid
Category	Dropdown	All	Rent / Salary / Marketing / Travel / Office / Other
Date Range	Preset + custom	This Month	Expense date range
Columns:

Column	Details
Expense Code	EXP-2026-001
Category	Category name
Vendor	Vendor name
Expense Date	Date
Amount	₹ amount
GST	₹ amount
TDS	₹ amount
Total	₹ amount
Status	Badge
Actions	View / Edit (pending) / Approve / Reject / Mark Paid
7.2 Create Expense Modal
text
┌──────────────────────────────────────────────────┐
│  Create Expense                              ✕  │
├──────────────────────────────────────────────────┤
│  EXPENSE DETAILS                                  │
│  Category *       [Rent ▾]                        │
│  Vendor *         [___________]                   │
│  Expense Date *   [Dec 25, 2026]                  │
│  Amount *         [₹1,50,000]                     │
│  GST Amount       [₹27,000] (auto 18%)            │
│  TDS Amount       [₹0]                            │
│  Total Amount     ₹1,77,000                       │
│                                                   │
│  Notes            [Office rent for December____] │
│                                                   │
│  ⚠️ Above ₹50,000 requires Super Admin approval.  │
│                                                   │
│  [Cancel]  [Save Expense]                         │
└──────────────────────────────────────────────────┘
On success:

Expense created (status = pending)

If amount > ₹50,000 → Super Admin approval required

If amount ≤ ₹50,000 → Accountant can approve

Audit log

7.3 Expense Approval Flow
Accountant (below threshold):

Click "Approve" → status = approved → mark paid → journal entries created

Super Admin (above threshold):

Accountant submits → status = pending_approval

Super Admin approves → status = approved → Accountant marks paid → journal entries created

7.4 Expense Detail
URL: /finance/erp/expenses/:id

Similar to invoice detail — expense info, totals, approval history, payment history, actions.

8. GST / TDS
8.1 GST Reports
URL: /finance/erp/gst-tds

Tabs:

GST Summary (monthly/quarterly)

TDS Summary

TDS Deposits

GST Summary:

Column	Details
Period	Month/Quarter
Output GST	₹ amount (from invoices)
Input GST	₹ amount (from expenses)
Net GST Payable	₹ amount
Status	Filed / Pending
TDS Summary:

Column	Details
Period	Month/Quarter
TDS Deducted	₹ amount (from invoices)
TDS Deposited	₹ amount
TDS Payable	₹ amount
Status	Deposited / Pending
8.2 TDS Deposit Entry
text
┌──────────────────────────────────────────────────┐
│  Record TDS Deposit                          ✕  │
├──────────────────────────────────────────────────┤
│  DEPOSIT DETAILS                                  │
│  Period *         [Dec 2026 ▾]                    │
│  TDS Amount *     [₹1,08,000]                     │
│  Deposit Date *   [Dec 31, 2026]                  │
│  Challan Number * [TDS-20261231-001]              │
│  Notes            [Quarterly TDS deposit_______]  │
│                                                   │
│  [Cancel]  [Record Deposit]                       │
└──────────────────────────────────────────────────┘
On success:

TDS deposit record created

Status updated to deposited

Journal entries created

Audit log

9. BANK TRANSACTIONS
9.1 Bank Transactions List
URL: /finance/erp/bank-transactions

Filters:

Filter	Type	Default	Notes
Search	Text	—	Reference, description
Bank Account	Dropdown	All	Bank accounts from COA
Type	Dropdown	All	Credit / Debit
Status	Dropdown	All	Unreconciled / Reconciled / Matched
Date Range	Preset + custom	This Month	Transaction date range
Columns:

Column	Details
Bank Account	Account name + number (masked)
Transaction Date	Date
Type	Credit / Debit
Amount	₹ amount
Reference	Reference number
Description	Description
Status	Badge
Actions	View / Match / Reconcile
9.2 Import Bank Transactions (CSV)
text
┌──────────────────────────────────────────────────┐
│  Import Bank Transactions                    ✕  │
├──────────────────────────────────────────────────┤
│  Bank Account *  [HDFC Bank - 1001 ▾]             │
│  Date Range *    [Dec 1 – Dec 31, 2026]           │
│                                                   │
│  CSV FILE *      [Choose File]                    │
│  Template: [Download Template]                    │
│                                                   │
│  ⚠️ CSV columns: date, type, amount, reference,   │
│  description                                      │
│                                                   │
│  [Cancel]  [Import]                               │
└──────────────────────────────────────────────────┘
On success:

Bank transactions imported (status = unreconciled)

Audit log

9.3 Bank Reconciliation
Auto-match: System matches bank transactions with journal entries based on amount + date + reference.

Manual match: Accountant can manually match unreconciled transactions with journal entries.

10. JOURNAL ENTRIES
10.1 Journal Entries List
URL: /finance/erp/journal-entries

Filters:

Filter	Type	Default	Notes
Search	Text	—	Entry code, description
Type	Dropdown	All	Auto / Manual
Status	Dropdown	All	Draft / Posted / Reversed
Reference Type	Dropdown	All	Builder Commission / Partner Payout / Invoice / Expense / Clawback / Manual
Date Range	Preset + custom	This Month	Entry date range
Columns:

Column	Details
Entry Code	JE-2026-001
Date	Date
Description	Description
Reference Type	Badge
Debit Total	₹ amount
Credit Total	₹ amount
Status	Badge
Actions	View
10.2 Journal Entry Detail
URL: /finance/erp/journal-entries/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back    Journal Entry · JE-2026-001                       │
├──────────────────────────────────────────────────────────────┤
│  ENTRY INFO                                                  │
│  ┌─────────────────────┬────────────────────────────────┐   │
│  │ Entry Code          │ JE-2026-001                     │   │
│  │ Date                │ Dec 20, 2026                    │   │
│  │ Description         │ Builder commission received     │   │
│  │ Reference Type      │ Builder Commission              │   │
│  │ Status              │ 🟢 Posted                       │   │
│  └─────────────────────┴────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────┤
│  LINES                                                       │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ Account                  Debit      Credit           │   │
│  │ Bank Account (1001)      ₹1,74,440  —                │   │
│  │ TDS Receivable (1030)    ₹3,560     —                │   │
│  │ Receivable from Builder  —          ₹1,78,000        │   │
│  │ (1010)                                               │   │
│  └──────────────────────────────────────────────────────┘   │
├──────────────────────────────────────────────────────────────┤
│  TOTALS                                                      │
│  Debit: ₹1,78,000  |  Credit: ₹1,78,000                     │
└──────────────────────────────────────────────────────────────┘
10.3 Manual Journal Entry
text
┌──────────────────────────────────────────────────┐
│  Create Manual Journal Entry                 ✕  │
├──────────────────────────────────────────────────┤
│  ENTRY DETAILS                                    │
│  Date *           [Dec 25, 2026]                  │
│  Description *    [Adjustment entry____________] │
│                                                   │
│  LINES                                            │
│  ┌────────────────────────────────────────────┐  │
│  │ Account         Debit      Credit          │  │
│  │ [Select ▾]      [______]   [______]        │  │
│  │ [Select ▾]      [______]   [______]        │  │
│  │ [+ Add Line]                               │  │
│  └────────────────────────────────────────────┘  │
│                                                   │
│  ⚠️ Above ₹10,000 requires Super Admin approval.  │
│                                                   │
│  [Cancel]  [Save Draft]  [Post Entry]             │
└──────────────────────────────────────────────────┘
On success:

Journal entry created

If above threshold → status = pending_approval (Super Admin approves)

If below threshold → status = posted

Audit log

11. CHART OF ACCOUNTS (Seeded)
Code	Account Name	Type	Notes
1001	Bank Account	Asset	Bank accounts
1010	Receivable from Builder	Asset	Builder commission receivable
1020	Clawback Receivable	Asset	Partner clawback receivable
1030	TDS Receivable	Asset	TDS deducted by builders
2001	Accounts Payable - Partner	Liability	Partner commission payable
2010	TDS Payable - Partner	Liability	TDS deducted on partner payout
2020	GST Payable	Liability	GST payable
3001	Owner's Equity	Equity	—
4001	Commission Income - Builder	Income	Builder commission income
4002	Other Income	Income	—
5001	Partner Commission Expense	Expense	Partner commission expense
5002	Salary Expense	Expense	—
5003	Rent Expense	Expense	—
5004	Marketing Expense	Expense	—
5005	Office Expense	Expense	—
5006	Travel Expense	Expense	—
5007	Other Expense	Expense	—
Note: Super Admin can add/edit accounts. Accountant can only view.

12. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/finance/erp/invoices	Invoice list
2	GET	/api/finance/erp/invoices/:id	Invoice detail
3	POST	/api/finance/erp/invoices	Create invoice
4	PATCH	/api/finance/erp/invoices/:id	Edit invoice (draft)
5	POST	/api/finance/erp/invoices/:id/mark-sent	Mark sent
6	POST	/api/finance/erp/invoices/:id/mark-paid	Mark paid
7	POST	/api/finance/erp/invoices/:id/cancel	Cancel invoice
8	GET	/api/finance/erp/expenses	Expense list
9	GET	/api/finance/erp/expenses/:id	Expense detail
10	POST	/api/finance/erp/expenses	Create expense
11	PATCH	/api/finance/erp/expenses/:id	Edit expense (pending)
12	POST	/api/finance/erp/expenses/:id/approve	Approve expense
13	POST	/api/finance/erp/expenses/:id/reject	Reject expense
14	POST	/api/finance/erp/expenses/:id/mark-paid	Mark paid
15	GET	/api/finance/erp/gst	GST summary
16	GET	/api/finance/erp/tds	TDS summary
17	GET	/api/finance/erp/tds-deposits	TDS deposits list
18	POST	/api/finance/erp/tds-deposits	Record TDS deposit
19	GET	/api/finance/erp/bank-transactions	Bank transactions list
20	POST	/api/finance/erp/bank-transactions/import	Import CSV
21	POST	/api/finance/erp/bank-transactions/:id/match	Match transaction
22	GET	/api/finance/erp/journal-entries	Journal entries list
23	GET	/api/finance/erp/journal-entries/:id	Journal entry detail
24	POST	/api/finance/erp/journal-entries	Create manual journal entry
25	GET	/api/finance/erp/chart-of-accounts	Chart of accounts (read-only)
26	GET	/api/finance/erp/invoices/export	Invoice export
27	GET	/api/finance/erp/expenses/export	Expense export
13. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data company-wide	No city filter
BR-2	Chart of Accounts read-only	No config endpoint
BR-3	Invoice edit — draft only	Backend (409 after sent)
BR-4	Invoice cancel — draft/sent only	Backend (409 after paid)
BR-5	Invoice numbering — auto	Backend
BR-6	Invoice GST — auto-calculated	Backend
BR-7	Expense approval — below threshold Accountant; above threshold Super Admin	Backend
BR-8	Expense edit — pending only	Backend (409 after approved)
BR-9	TDS deposits — manual entry	Backend
BR-10	Bank transactions — manual + CSV import	Backend
BR-11	Journal entries — auto from transactions; manual with approval	Backend
BR-12	Manual journal entry above threshold — Super Admin approval	Backend
BR-13	Edit posted journal entry — not allowed	No endpoint
BR-14	Delete posted transaction — not allowed	No endpoint
BR-15	Bulk actions — Phase 1	No endpoint
BR-16	Audit log all writes	audit_logs
BR-17	Views not logged	No audit on read
BR-18	Export logged	audit_logs
BR-19	Partner payout — AC-03 only	No endpoint here
BR-20	Builder commission entry — AC-02 only	No endpoint here
14. AUDIT LOG EVENTS
Event	entity_type	action
Invoice created	invoice	create
Invoice sent	invoice	send
Invoice paid	invoice	pay
Invoice cancelled	invoice	cancel
Expense created	expense	create
Expense approved	expense	approve
Expense rejected	expense	reject
Expense paid	expense	pay
TDS deposit recorded	tds_deposit	create
Bank transaction imported	bank_transaction	import
Bank transaction matched	bank_transaction	match
Journal entry created (manual)	journal_entry	create
Journal entry posted	journal_entry	post
Export	report_export	export
15. UI STATES
Loading States
KPI cards skeleton

Table skeleton

Detail page skeleton

Modal loading

Import spinner

Approval spinner

Empty States
State	Display
No invoices	"No invoices yet. Create your first invoice."
No expenses	"No expenses yet. Add your first expense."
No bank transactions	"No bank transactions. Import CSV or add manually."
No journal entries	"No journal entries yet."
No GST data	"No GST data for this period."
No TDS data	"No TDS data for this period."
Error States
API error → toast + retry

409 (invalid status) → modal with message

403 → "You don't have access"

404 → not found

Validation error → inline

Success States
Invoice created → toast "Invoice created."

Invoice sent → toast "Invoice marked as sent."

Invoice paid → toast "Invoice marked as paid."

Expense created → toast "Expense created."

Expense approved → toast "Expense approved."

TDS deposit recorded → toast "TDS deposit recorded."

Bank transactions imported → toast "X transactions imported."

Journal entry created → toast "Journal entry created."

16. ACCEPTANCE CRITERIA
Invoices
☐ Invoice list loads with filters + pagination

☐ Create invoice modal works

☐ Invoice detail loads

☐ Mark sent works

☐ Mark paid works

☐ Cancel works (draft/sent only)

☐ Edit works (draft only)

☐ GST auto-calculated

☐ TDS manual entry works

☐ Export works

Expenses
☐ Expense list loads with filters + pagination

☐ Create expense modal works

☐ Expense detail loads

☐ Approve works (below threshold — Accountant)

☐ Above threshold — Super Admin approval flow

☐ Reject works (with reason)

☐ Mark paid works

☐ Edit works (pending only)

☐ Export works

GST/TDS
☐ GST summary loads

☐ TDS summary loads

☐ TDS deposits list loads

☐ Record TDS deposit works

Bank Transactions
☐ Bank transactions list loads

☐ CSV import works

☐ Auto-match works

☐ Manual match works

☐ Reconcile works

Journal Entries
☐ Journal entries list loads

☐ Journal entry detail loads

☐ Auto-created entries visible

☐ Manual entry creation works

☐ Above threshold — Super Admin approval flow

☐ Edit posted entry — blocked

Chart of Accounts
☐ View works (read-only)

☐ No edit button

Security
☐ No config endpoints

☐ No delete posted transactions

☐ No edit posted journal entries

☐ Audit log on all writes

General
☐ Data company-wide

☐ Empty / error / loading states

☐ Responsive (desktop + tablet)

☐ Currency INR, timezone IST

17. IMPLEMENTATION CHECKLIST
Backend
☐ GET /api/finance/erp/invoices — list

☐ GET /api/finance/erp/invoices/:id — detail

☐ POST /api/finance/erp/invoices — create

☐ PATCH /api/finance/erp/invoices/:id — edit (draft)

☐ POST /api/finance/erp/invoices/:id/mark-sent

☐ POST /api/finance/erp/invoices/:id/mark-paid

☐ POST /api/finance/erp/invoices/:id/cancel

☐ GET /api/finance/erp/expenses — list

☐ GET /api/finance/erp/expenses/:id — detail

☐ POST /api/finance/erp/expenses — create

☐ PATCH /api/finance/erp/expenses/:id — edit (pending)

☐ POST /api/finance/erp/expenses/:id/approve

☐ POST /api/finance/erp/expenses/:id/reject

☐ POST /api/finance/erp/expenses/:id/mark-paid

☐ GET /api/finance/erp/gst — GST summary

☐ GET /api/finance/erp/tds — TDS summary

☐ GET /api/finance/erp/tds-deposits

☐ POST /api/finance/erp/tds-deposits

☐ GET /api/finance/erp/bank-transactions

☐ POST /api/finance/erp/bank-transactions/import

☐ POST /api/finance/erp/bank-transactions/:id/match

☐ GET /api/finance/erp/journal-entries

☐ GET /api/finance/erp/journal-entries/:id

☐ POST /api/finance/erp/journal-entries

☐ GET /api/finance/erp/chart-of-accounts

☐ Auto journal entries from transactions (AC-02, AC-03, AC-04)

☐ Invoice numbering auto

☐ GST auto-calculation

☐ Expense threshold approval logic

☐ Manual journal entry approval logic

☐ Bank CSV import

☐ Bank auto-match

☐ Audit log integration

☐ Redis cache (list 60s, detail 60s)

Frontend
☐ Finance ERP main page (tabs)

☐ Invoice list page

☐ Invoice create modal

☐ Invoice detail page

☐ Expense list page

☐ Expense create modal

☐ Expense detail page

☐ GST/TDS page

☐ TDS deposit modal

☐ Bank transactions list page

☐ Bank CSV import modal

☐ Bank match modal

☐ Journal entries list page

☐ Journal entry detail page

☐ Manual journal entry modal

☐ Chart of accounts view

☐ Loading skeletons

☐ Empty states

☐ Error states + retry

☐ Toast notifications

☐ Responsive layout

18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-AC-05

📥 Save Instructions
Upar code block copy karo

docs/modules/RESPONSIBILITY-AC-05-FinanceERP.md naam se save karo

Coding agent ko de do

🔑 Key Points Summary
Aspect	Value
Data scope	Company-wide (no city filter)
Chart of Accounts	Read-only (Super Admin configures)
Invoices	Create, edit (draft), mark sent, mark paid, cancel
Invoice numbering	Auto INV-YYYY-XXXX
GST	Auto-calculated (18% default)
TDS	Manual entry
Expenses	Create, approve/reject, mark paid
Expense threshold	₹50,000 — above requires Super Admin approval
TDS deposits	Manual entry
Bank transactions	Manual + CSV import
Bank reconciliation	Auto + manual match
Journal entries	Auto from transactions; manual with approval
Manual journal entry threshold	₹10,000 — above requires Super Admin approval
Edit posted journal entry	❌ Not allowed
Delete posted transaction	❌ Not allowed
Bulk actions	❌ Phase 1
Export	Excel only
Pagination	20/page
AC-05 ready. Confirm karo, main AC-06 — Reports Center ka full MD banaunga (next in sequence — Trial Balance, Balance Sheet, P&L, Party Ledger, Aging, GST/TDS Reports, Commission Reports).

