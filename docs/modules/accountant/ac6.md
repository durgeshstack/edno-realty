RESPONSIBILITY-AC-06 — Reports Center (Accountant)
Sequence: AC-06 (Accountant #6)
Role: Accountant (central — created by Super Admin)
Depends on: #1 Auth, #13 Commission Calculation & Payout Accounting, AC-01 Dashboard, AC-02 Builder Commission, AC-03 Partner Commission & Payouts, AC-04 Clawbacks, AC-05 Finance ERP
Blocks: Finance reporting, compliance reporting, management reporting

1. OVERVIEW
Accountant Reports Center — company ke sabhi financial reports ek jagah. Ye module read-only reporting hai — koi data modify nahi hota. Sabhi reports company-wide hain (no city filter).

Core principle:

Company-wide — no city filter

Read-only — no data modification

10 reports — Trial Balance, Balance Sheet, P&L, Party Ledger, Receivable Aging, Payable Aging, GST Reports, TDS Reports, Builder Commission Report, Partner Payout Report

Date range + period filters — per report

Drill-down — report line → underlying transactions

Excel export — every report

PDF export — Phase 2 (optional)

No configuration — report definitions fixed

Audit log — exports logged

What Accountant does:

View 10 financial reports

Filter by date range, period, party, project

Drill-down from report line to transactions

Export to Excel

View GST/TDS compliance reports

View commission reports (builder + partner)

View aging reports (receivable + payable)

View party ledger (builder / partner / customer)

What Accountant does NOT do:

Modify report definitions

Create custom reports — Phase 2

Edit data from reports

Delete reports

Bulk actions — Phase 1

View lead/site visit data

Configure tax rates

Process payouts

Enter builder commission received

2. PREREQUISITES
□ #1 Auth complete — Accountant login (2FA mandatory)
□ #13 Commission Calculation & Payout Accounting complete — transactions, ledger_entries, chart_of_accounts
□ AC-01 Dashboard complete — KPI patterns
□ AC-02 Builder Commission complete — builder_commissions
□ AC-03 Partner Commission & Payouts complete — partner_commissions, partner_payouts
□ AC-04 Clawbacks complete — commission_clawbacks
□ AC-05 Finance ERP complete — invoices, expenses, bank_transactions, journal_entries
□ Phase 1 base tables: chart_of_accounts, journal_entries, journal_entry_lines, transactions, ledger_entries, invoices, expenses, builder_commissions, partner_commissions, partner_payouts, commission_clawbacks, parties, builders, partners, projects, bookings, users, audit_logs
□ ledger_entries has: transaction_id, account_id, party_type, party_id, debit_amount, credit_amount, created_at
□ chart_of_accounts has: account_code, account_name, account_type (asset / liability / income / expense / equity), parent_id, is_active
□ invoices has: invoice_number, invoice_date, due_date, party_type, party_id, subtotal, gst_amount, tds_amount, total_amount, status, paid_amount
□ expenses has: expense_code, expense_date, category, amount, gst_amount, tds_amount, total_amount, status
□ builder_commissions has: expected_amount, received_amount, tds_deducted, status, received_date
□ partner_commissions has: total_amount, status, payable_at, paid_at
□ partner_payouts has: net_amount, tds_deducted, clawback_deduction, status, paid_at
□ Redis cache configured
3. CONFIRMED DECISIONS
#	Decision	Value
D-1	Data scope	Company-wide (no city filter)
D-2	Reports count	10 reports (fixed)
D-3	Report definitions	Fixed — no custom reports Phase 1
D-4	Date range	Per report — max 2 years
D-5	Period filter	Monthly / Quarterly / Yearly (where applicable)
D-6	Drill-down	Allowed — report line → transactions
D-7	Export	Excel only (PDF Phase 2)
D-8	Export logging	Logged in audit_logs
D-9	Cache TTL	5 min (reports are heavy)
D-10	Pagination	50/page for line items
D-11	Refresh	Manual — Refresh button
D-12	Party filter	Allowed (builder / partner / customer)
D-13	Project filter	Allowed (where applicable)
D-14	Bulk actions	❌ Phase 1
D-15	Report modification	❌ Not allowed
D-16	Trial Balance	Viewable — all accounts
D-17	Balance Sheet	Viewable — assets, liabilities, equity
D-18	P&L	Viewable — income, expenses, profit
D-19	Party Ledger	Viewable — builder / partner / customer
D-20	Receivable Aging	Viewable — 0-30 / 31-60 / 61-90 / 90+
D-21	Payable Aging	Viewable — 0-30 / 31-60 / 61-90 / 90+
D-22	GST Reports	Viewable — monthly / quarterly
D-23	TDS Reports	Viewable — monthly / quarterly
D-24	Builder Commission Report	Viewable — project-wise, builder-wise
D-25	Partner Payout Report	Viewable — partner-wise, period-wise
D-26	Audit log	All exports logged
D-27	Views not logged	No audit on report view
4. SCOPE
✅ IN SCOPE
Reports Center landing — 10 report cards

Trial Balance — all accounts, debit/credit

Balance Sheet — assets, liabilities, equity

Profit & Loss — income, expenses, profit

Party Ledger — builder / partner / customer

Receivable Aging — 0-30 / 31-60 / 61-90 / 90+

Payable Aging — 0-30 / 31-60 / 61-90 / 90+

GST Reports — monthly / quarterly

TDS Reports — monthly / quarterly

Builder Commission Report — project-wise, builder-wise

Partner Payout Report — partner-wise, period-wise

Date range + period filters (per report)

Party filter (where applicable)

Project filter (where applicable)

Drill-down — report line → transactions

Excel export (every report)

Audit log (exports)

❌ OUT OF SCOPE
Custom report builder — Phase 2

Report scheduling — Phase 2

PDF export — Phase 2

Report modification

Data editing from reports

Bulk actions — Phase 1

Lead/site visit reports

City-wise reports (Accountant is company-wide)

Real-time report updates — manual refresh

5. REPORTS CENTER LAYOUT
Main URL: /finance/reports

text
┌──────────────────────────────────────────────────────────────────────┐
│  Reports Center · Company-wide                                       │
├──────────────────────────────────────────────────────────────────────┤
│  FINANCIAL STATEMENTS                                                │
│  ┌────────────────────┐ ┌────────────────────┐ ┌────────────────────┐│
│  │ 📊 Trial Balance   │ │ 📊 Balance Sheet   │ │ 📊 Profit & Loss   ││
│  │                    │ │                    │ │                    ││
│  │ Debit = Credit     │ │ Assets = Liab+Eq   │ │ Income - Expense   ││
│  │ [View →]           │ │ [View →]           │ │ [View →]           ││
│  └────────────────────┘ └────────────────────┘ └────────────────────┘│
│                                                                      │
│  LEDGER & AGING                                                      │
│  ┌────────────────────┐ ┌────────────────────┐ ┌────────────────────┐│
│  │ 📒 Party Ledger    │ │ ⏳ Receivable Aging│ │ ⏳ Payable Aging   ││
│  │                    │ │                    │ │                    ││
│  │ Builder/Partner/   │ │ 0-30/31-60/61-90/  │ │ 0-30/31-60/61-90/  ││
│  │ Customer           │ │ 90+ days           │ │ 90+ days           ││
│  │ [View →]           │ │ [View →]           │ │ [View →]           ││
│  └────────────────────┘ └────────────────────┘ └────────────────────┘│
│                                                                      │
│  TAX COMPLIANCE                                                      │
│  ┌────────────────────┐ ┌────────────────────┐                      │
│  │ 🏛️ GST Reports     │ │ 🏛️ TDS Reports     │                      │
│  │                    │ │                    │                      │
│  │ Monthly/Quarterly  │ │ Monthly/Quarterly  │                      │
│  │ [View →]           │ │ [View →]           │                      │
│  └────────────────────┘ └────────────────────┘                      │
│                                                                      │
│  COMMISSION                                                          │
│  ┌────────────────────┐ ┌────────────────────┐                      │
│  │ 💰 Builder Comm.   │ │ 💸 Partner Payout  │                      │
│  │    Report          │ │    Report          │                      │
│  │ Project-wise,      │ │ Partner-wise,      │                      │
│  │ Builder-wise       │ │ Period-wise        │                      │
│  │ [View →]           │ │ [View →]           │                      │
│  └────────────────────┘ └────────────────────┘                      │
└──────────────────────────────────────────────────────────────────────┘
6. REPORT DETAILS
6.1 Trial Balance
URL: /finance/reports/trial-balance

Filters:

As of Date (default: today)

Date Range (optional — for period comparison)

Columns:

Column	Details
Account Code	1001
Account Name	Bank Account
Account Type	Asset / Liability / Income / Expense / Equity
Debit	₹ amount
Credit	₹ amount
Totals: Debit = Credit (must balance)

Drill-down: Click account → party ledger / journal entries

Export: Excel

6.2 Balance Sheet
URL: /finance/reports/balance-sheet

Filters:

As of Date (default: today)

Sections:

Section	Details
Assets	Bank, Receivable from Builder, Clawback Receivable, TDS Receivable
Liabilities	Accounts Payable - Partner, TDS Payable - Partner, GST Payable
Equity	Owner's Equity, Retained Earnings
Formula: Assets = Liabilities + Equity

Drill-down: Click line → party ledger / transactions

Export: Excel

6.3 Profit & Loss
URL: /finance/reports/profit-loss

Filters:

Date Range (default: this month)

Period: Monthly / Quarterly / Yearly

Sections:

Section	Details
Income	Commission Income - Builder, Other Income
Expenses	Partner Commission Expense, Salary, Rent, Marketing, Office, Travel, Other
Profit	Income - Expenses
Profit %	Profit / Income * 100
Drill-down: Click line → transactions

Export: Excel

6.4 Party Ledger
URL: /finance/reports/party-ledger

Filters:

Party Type: Builder / Partner / Customer

Party: Select party

Date Range (default: this month)

Columns:

Column	Details
Date	Transaction date
Entry Type	Commission / Payout / Clawback / Invoice / Expense / Manual
Description	Description
Reference	Reference code
Debit	₹ amount
Credit	₹ amount
Balance	Running balance
Export: Excel

6.5 Receivable Aging
URL: /finance/reports/receivable-aging

Filters:

As of Date (default: today)

Party: Builder (all)

Columns:

Column	Details
Builder	Builder name
Booking Code	BOOK-2026-0001
Expected	₹ amount
Received	₹ amount
Pending	₹ amount
Aging Bucket	0-30 / 31-60 / 61-90 / 90+ days
Aging Days	Days since created
Buckets: 0-30, 31-60, 61-90, 90+

Export: Excel

6.6 Payable Aging
URL: /finance/reports/payable-aging

Filters:

As of Date (default: today)

Partner: All

Columns:

Column	Details
Partner	Partner name
Booking Code	BOOK-2026-0001
Commission	₹ amount
Paid	₹ amount
Pending	₹ amount
Aging Bucket	0-30 / 31-60 / 61-90 / 90+ days
Aging Days	Days since payable_at
Buckets: 0-30, 31-60, 61-90, 90+

Export: Excel

6.7 GST Reports
URL: /finance/reports/gst

Filters:

Period: Monthly / Quarterly

Date Range

Summary:

Column	Details
Period	Month/Quarter
Output GST	₹ amount (from invoices)
Input GST	₹ amount (from expenses)
Net GST Payable	₹ amount
Status	Filed / Pending
Drill-down: Click period → invoices + expenses breakdown

Export: Excel

6.8 TDS Reports
URL: /finance/reports/tds

Filters:

Period: Monthly / Quarterly

Date Range

Summary:

Column	Details
Period	Month/Quarter
TDS Deducted	₹ amount (from invoices)
TDS Deposited	₹ amount
TDS Payable	₹ amount
Status	Deposited / Pending
Drill-down: Click period → TDS entries + deposits

Export: Excel

6.9 Builder Commission Report
URL: /finance/reports/builder-commission

Filters:

Date Range (default: this month)

Builder: All

Project: All

Status: All / Pending / Partial / Received / Reversed

Columns:

Column	Details
Booking Code	BOOK-2026-0001
Builder	Builder name
Project	Project name
Agreement Value	₹ amount
Commission %	%
Expected	₹ amount
Received	₹ amount
Pending	₹ amount
TDS Deducted	₹ amount
Status	Badge
Received Date	Date
Summary: Total expected, total received, total pending, total TDS

Export: Excel

6.10 Partner Payout Report
URL: /finance/reports/partner-payout

Filters:

Date Range (default: this month)

Partner: All

Status: All / Pending / Approved / Processed / Failed / Rejected

Columns:

Column	Details
Payout Code	PAYOUT-2026-001
Partner	Partner name
Total Commission	₹ amount
TDS Deducted	₹ amount
Clawback Deduction	₹ amount
Net Amount	₹ amount
Status	Badge
Requested At	Date
Paid At	Date
Payment Reference	Reference
Summary: Total commission, total TDS, total clawback, total net paid

Export: Excel

7. API ENDPOINTS
#	Method	Endpoint	Purpose	Cache TTL
1	GET	/api/finance/reports/trial-balance	Trial Balance	5m
2	GET	/api/finance/reports/balance-sheet	Balance Sheet	5m
3	GET	/api/finance/reports/profit-loss	Profit & Loss	5m
4	GET	/api/finance/reports/party-ledger	Party Ledger	5m
5	GET	/api/finance/reports/receivable-aging	Receivable Aging	5m
6	GET	/api/finance/reports/payable-aging	Payable Aging	5m
7	GET	/api/finance/reports/gst	GST Reports	5m
8	GET	/api/finance/reports/tds	TDS Reports	5m
9	GET	/api/finance/reports/builder-commission	Builder Commission Report	5m
10	GET	/api/finance/reports/partner-payout	Partner Payout Report	5m
11	GET	/api/finance/reports/:report/export	Excel export	—
12	GET	/api/finance/reports/:report/drill-down	Drill-down line items	—
Common query params:

text
from=YYYY-MM-DD              (date range start)
to=YYYY-MM-DD                (date range end)
as_of=YYYY-MM-DD             (for aging/balance sheet)
period=monthly|quarterly|yearly
party_type=builder|partner|customer
party_id=1
project_id=25
builder_id=1
partner_id=1
status=...
bypass_cache=true|false
8. API DETAILS
8.1 GET /api/finance/reports/trial-balance
Query params:

text
?as_of=2026-12-31
&from=2026-04-01
&to=2026-12-31
Response:

json
{
  "as_of": "2026-12-31",
  "period": { "from": "2026-04-01", "to": "2026-12-31" },
  "accounts": [
    {
      "account_code": "1001",
      "account_name": "Bank Account",
      "account_type": "asset",
      "debit": 4500000,
      "credit": 0
    },
    {
      "account_code": "4001",
      "account_name": "Commission Income - Builder",
      "account_type": "income",
      "debit": 0,
      "credit": 5400000
    }
  ],
  "totals": {
    "debit": 8500000,
    "credit": 8500000,
    "balanced": true
  },
  "generated_at": "2026-12-25T10:00:00Z"
}
8.2 GET /api/finance/reports/balance-sheet
Response:

json
{
  "as_of": "2026-12-31",
  "assets": {
    "total": 5350000,
    "items": [
      { "account_code": "1001", "account_name": "Bank Account", "amount": 4500000 },
      { "account_code": "1010", "account_name": "Receivable from Builder", "amount": 850000 }
    ]
  },
  "liabilities": {
    "total": 1800000,
    "items": [
      { "account_code": "2001", "account_name": "Accounts Payable - Partner", "amount": 1800000 }
    ]
  },
  "equity": {
    "total": 3550000,
    "items": [
      { "account_code": "3001", "account_name": "Owner's Equity", "amount": 3550000 }
    ]
  },
  "balanced": true,
  "generated_at": "2026-12-25T10:00:00Z"
}
8.3 GET /api/finance/reports/profit-loss
Query params:

text
?from=2026-12-01&to=2026-12-31&period=monthly
Response:

json
{
  "period": { "from": "2026-12-01", "to": "2026-12-31" },
  "income": {
    "total": 4500000,
    "items": [
      { "account_code": "4001", "account_name": "Commission Income - Builder", "amount": 4500000 }
    ]
  },
  "expenses": {
    "total": 3300000,
    "items": [
      { "account_code": "5001", "account_name": "Partner Commission Expense", "amount": 2200000 },
      { "account_code": "5002", "account_name": "Salary Expense", "amount": 800000 },
      { "account_code": "5003", "account_name": "Rent Expense", "amount": 150000 },
      { "account_code": "5004", "account_name": "Marketing Expense", "amount": 100000 },
      { "account_code": "5007", "account_name": "Other Expense", "amount": 50000 }
    ]
  },
  "profit": 1200000,
  "profit_percent": 26.67,
  "generated_at": "2026-12-25T10:00:00Z"
}
8.4 GET /api/finance/reports/party-ledger
Query params:

text
?party_type=builder&party_id=1&from=2026-12-01&to=2026-12-31
Response:

json
{
  "party": { "type": "builder", "id": 1, "name": "ABC Developers" },
  "period": { "from": "2026-12-01", "to": "2026-12-31" },
  "opening_balance": 0,
  "entries": [
    {
      "date": "2026-12-14",
      "entry_type": "commission",
      "description": "Builder commission - BOOK-2026-0001",
      "reference": "BC-50",
      "debit": 178000,
      "credit": 0,
      "balance": 178000
    },
    {
      "date": "2026-12-20",
      "entry_type": "receipt",
      "description": "Builder commission received - BOOK-2026-0001",
      "reference": "TXN-2026-00020",
      "debit": 0,
      "credit": 178000,
      "balance": 0
    }
  ],
  "closing_balance": 0,
  "generated_at": "2026-12-25T10:00:00Z"
}
8.5 GET /api/finance/reports/receivable-aging
Response:

json
{
  "as_of": "2026-12-25",
  "buckets": [
    { "bucket": "0-30", "count": 8, "amount": 500000 },
    { "bucket": "31-60", "count": 5, "amount": 400000 },
    { "bucket": "61-90", "count": 3, "amount": 200000 },
    { "bucket": "90+", "count": 2, "amount": 100000 }
  ],
  "total_pending": 1200000,
  "items": [
    {
      "builder_name": "ABC Developers",
      "booking_code": "BOOK-2026-0001",
      "expected": 178000,
      "received": 0,
      "pending": 178000,
      "aging_bucket": "0-30",
      "aging_days": 11
    }
  ],
  "generated_at": "2026-12-25T10:00:00Z"
}
8.6 GET /api/finance/reports/payable-aging
Response: Same structure as receivable aging, with partner data.

8.7 GET /api/finance/reports/gst
Response:

json
{
  "period_type": "monthly",
  "periods": [
    {
      "period": "2026-12",
      "output_gst": 810000,
      "input_gst": 450000,
      "net_gst_payable": 360000,
      "status": "pending"
    }
  ],
  "generated_at": "2026-12-25T10:00:00Z"
}
8.8 GET /api/finance/reports/tds
Response:

json
{
  "period_type": "monthly",
  "periods": [
    {
      "period": "2026-12",
      "tds_deducted": 108000,
      "tds_deposited": 0,
      "tds_payable": 108000,
      "status": "pending"
    }
  ],
  "generated_at": "2026-12-25T10:00:00Z"
}
8.9 GET /api/finance/reports/builder-commission
Response:

json
{
  "period": { "from": "2026-12-01", "to": "2026-12-31" },
  "summary": {
    "total_expected": 6600000,
    "total_received": 5400000,
    "total_pending": 1200000,
    "total_tds": 108000
  },
  "items": [
    {
      "booking_code": "BOOK-2026-0001",
      "builder_name": "ABC Developers",
      "project_name": "Green Valley Residency",
      "agreement_value": 4450000,
      "commission_percent": 4.00,
      "expected": 178000,
      "received": 178000,
      "pending": 0,
      "tds_deducted": 3560,
      "status": "received",
      "received_date": "2026-12-20"
    }
  ],
  "generated_at": "2026-12-25T10:00:00Z"
}
8.10 GET /api/finance/reports/partner-payout
Response:

json
{
  "period": { "from": "2026-12-01", "to": "2026-12-31" },
  "summary": {
    "total_commission": 1800000,
    "total_tds": 90000,
    "total_clawback": 130000,
    "total_net_paid": 1580000
  },
  "items": [
    {
      "payout_code": "PAYOUT-2026-001",
      "partner_name": "Sharma Properties",
      "total_commission": 65625,
      "tds_deducted": 3281,
      "clawback_deduction": 0,
      "net_amount": 62344,
      "status": "processed",
      "requested_at": "2026-12-24",
      "paid_at": "2026-12-25",
      "payment_reference": "NEFT-20261225-0001"
    }
  ],
  "generated_at": "2026-12-25T10:00:00Z"
}
8.11 GET /api/finance/reports/:report/export
Query params: same as report

Response: Excel file
Filename: {report_name}_{from}_{to}.xlsx

Audit log: report_export entry

9. FRONTEND SCREENS
Screen 1: Reports Center Landing
URL: /finance/reports

Features:

10 report cards (grouped: Financial Statements, Ledger & Aging, Tax Compliance, Commission)

Click card → report page

Screen 2: Trial Balance
URL: /finance/reports/trial-balance

Features:

As of date filter

Date range filter (optional)

Table with accounts

Totals row (debit = credit)

Export button

Screen 3: Balance Sheet
URL: /finance/reports/balance-sheet

Features:

As of date filter

Sections: Assets, Liabilities, Equity

Totals

Balanced indicator

Export button

Screen 4: Profit & Loss
URL: /finance/reports/profit-loss

Features:

Date range filter

Period filter (monthly/quarterly/yearly)

Sections: Income, Expenses, Profit

Profit %

Export button

Screen 5: Party Ledger
URL: /finance/reports/party-ledger

Features:

Party type filter

Party filter

Date range filter

Table with running balance

Export button

Screen 6: Receivable Aging
URL: /finance/reports/receivable-aging

Features:

As of date filter

Bucket cards (0-30, 31-60, 61-90, 90+)

Table with items

Export button

Screen 7: Payable Aging
URL: /finance/reports/payable-aging

Features:

As of date filter

Bucket cards

Table with items

Export button

Screen 8: GST Reports
URL: /finance/reports/gst

Features:

Period type filter (monthly/quarterly)

Date range filter

Table with periods

Drill-down to invoices + expenses

Export button

Screen 9: TDS Reports
URL: /finance/reports/tds

Features:

Period type filter

Date range filter

Table with periods

Drill-down to TDS entries + deposits

Export button

Screen 10: Builder Commission Report
URL: /finance/reports/builder-commission

Features:

Date range filter

Builder filter

Project filter

Status filter

Summary cards

Table with items

Export button

Screen 11: Partner Payout Report
URL: /finance/reports/partner-payout

Features:

Date range filter

Partner filter

Status filter

Summary cards

Table with items

Export button

10. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data company-wide	No city filter
BR-2	Reports are read-only	No write endpoints
BR-3	Date range max 2 years	Validation
BR-4	Trial Balance must balance	Backend validation
BR-5	Balance Sheet must balance	Backend validation
BR-6	Cache TTL 5 min	Redis
BR-7	Manual refresh bypasses cache	bypass_cache=true
BR-8	Drill-down allowed	Backend
BR-9	Export logged	audit_logs
BR-10	Views not logged	No audit on read
BR-11	No custom reports	Phase 2
BR-12	No report modification	No endpoint
BR-13	No bulk actions	Phase 1
BR-14	Pagination 50/page for line items	Backend
BR-15	Party filter (builder/partner/customer)	Backend
BR-16	Project filter (where applicable)	Backend
BR-17	Period filter (monthly/quarterly/yearly)	Backend
BR-18	Aging buckets fixed (0-30, 31-60, 61-90, 90+)	Backend
BR-19	GST reports monthly/quarterly	Backend
BR-20	TDS reports monthly/quarterly	Backend
11. AUDIT LOG EVENTS
Event	entity_type	action
Report exported	report_export	export
Report viewed	❌	Not logged
12. UI STATES
Loading States
Report landing skeleton

Report table skeleton

Summary cards skeleton

Export spinner

Empty States
State	Display
No data in period	"No data for this period."
No transactions	"No transactions found."
No aging items	"No pending items. 🎉"
No GST data	"No GST data for this period."
No TDS data	"No TDS data for this period."
Error States
API error → toast + retry

400 (invalid date range) → inline

403 → "You don't have access"

404 → not found

Cache failure → fallback to DB

Success States
Export → auto-download + toast "Report exported."

13. ACCEPTANCE CRITERIA
Reports Center
☐ Landing page shows 10 report cards

☐ Click card → report page

☐ Grouped by category (Financial Statements, Ledger & Aging, Tax Compliance, Commission)

Trial Balance
☐ Loads with as-of date

☐ Debit = Credit

☐ Drill-down works

☐ Export works

Balance Sheet
☐ Loads with as-of date

☐ Assets = Liabilities + Equity

☐ Drill-down works

☐ Export works

Profit & Loss
☐ Loads with date range

☐ Period filter works

☐ Income, Expenses, Profit shown

☐ Profit % shown

☐ Drill-down works

☐ Export works

Party Ledger
☐ Loads with party type + party + date range

☐ Running balance shown

☐ Export works

Receivable Aging
☐ Loads with as-of date

☐ Buckets shown

☐ Items table shown

☐ Export works

Payable Aging
☐ Loads with as-of date

☐ Buckets shown

☐ Items table shown

☐ Export works

GST Reports
☐ Period type filter works

☐ Periods table shown

☐ Drill-down works

☐ Export works

TDS Reports
☐ Period type filter works

☐ Periods table shown

☐ Drill-down works

☐ Export works

Builder Commission Report
☐ Filters work (date, builder, project, status)

☐ Summary cards shown

☐ Items table shown

☐ Export works

Partner Payout Report
☐ Filters work (date, partner, status)

☐ Summary cards shown

☐ Items table shown

☐ Export works

Security
☐ No write endpoints

☐ No custom reports

☐ Audit log on exports

☐ Views not logged

General
☐ Data company-wide

☐ Empty / error / loading states

☐ Responsive (desktop + tablet)

☐ Currency INR, timezone IST

14. IMPLEMENTATION CHECKLIST
Backend
☐ GET /api/finance/reports/trial-balance

☐ GET /api/finance/reports/balance-sheet

☐ GET /api/finance/reports/profit-loss

☐ GET /api/finance/reports/party-ledger

☐ GET /api/finance/reports/receivable-aging

☐ GET /api/finance/reports/payable-aging

☐ GET /api/finance/reports/gst

☐ GET /api/finance/reports/tds

☐ GET /api/finance/reports/builder-commission

☐ GET /api/finance/reports/partner-payout

☐ GET /api/finance/reports/:report/export

☐ GET /api/finance/reports/:report/drill-down

☐ Accountant scope middleware (company-wide)

☐ Trial Balance calculation (debit = credit)

☐ Balance Sheet calculation (assets = liabilities + equity)

☐ Profit & Loss calculation

☐ Party Ledger running balance

☐ Aging bucket calculation

☐ GST summary calculation

☐ TDS summary calculation

☐ Builder commission summary

☐ Partner payout summary

☐ Drill-down queries

☐ Excel export generation

☐ Audit log on export

☐ Redis cache (5 min per report)

☐ Date range validation (2 years max)

Frontend
☐ Reports Center landing page (10 cards)

☐ Trial Balance page

☐ Balance Sheet page

☐ Profit & Loss page

☐ Party Ledger page

☐ Receivable Aging page

☐ Payable Aging page

☐ GST Reports page

☐ TDS Reports page

☐ Builder Commission Report page

☐ Partner Payout Report page

☐ Filters per report

☐ Summary cards per report

☐ Tables per report

☐ Drill-down links

☐ Export buttons

☐ Loading skeletons

☐ Empty states

☐ Error states + retry

☐ Toast notifications

☐ Responsive layout

15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-AC-06

📥 Save Instructions
Upar code block copy karo

docs/modules/RESPONSIBILITY-AC-06-ReportsCenter.md naam se save karo

Coding agent ko de do

🔑 Key Points Summary
Aspect	Value
Data scope	Company-wide (no city filter)
Reports count	10 (fixed)
Report definitions	Fixed — no custom reports Phase 1
Date range	Per report — max 2 years
Period filter	Monthly / Quarterly / Yearly
Drill-down	Allowed — report line → transactions
Export	Excel only (PDF Phase 2)
Export logging	Logged in audit_logs
Cache TTL	5 min
Pagination	50/page for line items
Refresh	Manual
Party filter	Allowed (builder / partner / customer)
Project filter	Allowed (where applicable)
Bulk actions	❌ Phase 1
Report modification	❌ Not allowed
