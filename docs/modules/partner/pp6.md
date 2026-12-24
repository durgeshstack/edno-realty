# RESPONSIBILITY-PP-06 — My Payouts (Partner Portal)

**Sequence:** PP-06 (Partner Portal #6)  
**Role:** Partner  
**Depends on:** #1 Auth, #8 Partner Approval, #13 Commission Calculation, PP-05 My Commission  
**Blocks:** Partner's payout operations — withdraw available commission

---

## 1. OVERVIEW

Partner apni **commission payout** manage karta hai — request karna + history dekhna. On-demand payout request, Accountant approve karta hai, payment mark karta hai. Partner dekh sakta hai: payable amount, pending payout, payout history, clawback deduction, TDS deduction.

**Core principle:**
- **Auto-scoped to own partner** (`partner_payouts.partner_id = currentUser.partner_id`)
- **On-demand payout** — partner requests when ready (D-19)
- **Accountant approves** — no self-payment
- **Full payable amount only** — no partial payout (Q7c)
- **Min payout threshold** — configurable, default ₹1,000 (Q7a)
- **Clawback auto-deducted** — before net amount (Q7d)
- **TDS auto-deducted** — before net amount (from #13)
- **Cancel before approval** — partner can cancel pending request (Q7e)
- **No edit after approval** — locked
- **Receipt + itemized statement** — after paid (Q7f)

**What Partner does:**
- View payout summary (available, pending, paid)
- Request payout (when available ≥ threshold)
- View payout history (list + detail)
- Cancel pending payout request (before Accountant approval)
- Download payout receipt (PDF) after paid
- View itemized payout statement (which commissions included)
- Filters (status, date range)
- Search (payout code)

**What Partner does NOT do:**
- Approve own payout (Accountant only)
- Mark payout as paid (Accountant only)
- Enter payment reference (Accountant only)
- Partial payout (all payable at once)
- Edit payout amount
- Change bank details from here (PP-07 Profile)
- View other partners' payouts
- View internal notes

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login
- [ ] #8 Partner Approval complete — partner approved
- [ ] #13 Commission Calculation complete — partner commission + payout infra
- [ ] PP-05 My Commission complete — commission summary
- [ ] Phase 1 base tables: `partner_payouts`, `partner_commissions`, `commission_clawbacks`, `partner_commission_ledger`, `bank_transactions`, `audit_logs`
- [ ] `partner_payouts` table exists with: `payout_code`, `partner_id`, `total_payable`, `clawback_deduction`, `tds_deduction`, `net_amount`, `payment_mode`, `payment_reference`, `payout_date`, `status`, `transaction_id`, `requested_by`, `requested_at`, `approved_by`, `approved_at`, `paid_by`, `paid_at`, `cancelled_by`, `cancelled_at`, `cancellation_reason`
- [ ] Settings: `booking.min_payout_amount` (default ₹1,000), `tax.partner_tds_rate_percent` (default 2%)
- [ ] Partner bank details present (from #8 approval)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own partner** (`partner_id = currentUser.partner_id`) |
| D-2 | Payout request | **On-demand** — partner initiates (D-19) |
| D-3 | Approval | **Accountant approves** — no self-approval |
| D-4 | Partial payout | **❌ Not allowed** — full payable at once (Q7c) |
| D-5 | Min payout threshold | **Configurable, default ₹1,000** (Q7a) |
| D-6 | Payout frequency | **No limit** — request anytime (Q7b) |
| D-7 | Clawback deduction | **Auto-deducted** before net (Q7d) |
| D-8 | TDS deduction | **Auto-deducted** @2% (from #13) |
| D-9 | Cancel request | **Allowed before approval** (Q7e) |
| D-10 | Edit after approval | **❌ Not allowed** — locked |
| D-11 | Receipt | **PDF receipt + itemized statement** after paid (Q7f) |
| D-12 | Multiple pending | **One pending at a time** — cannot request new while one pending |
| D-13 | Bank details | **Read-only** in payout (edit via PP-07) |
| D-14 | Filters | Status, date range, search |
| D-15 | Pagination | **20/page**, newest first |
| D-16 | Export | **❌ Not available** (Phase 1) |
| D-17 | Payout detail | **Separate page** (drill-down) |
| D-18 | Cancellation | **Before approval only** — partner can cancel |
| D-19 | Payment mode | Visible after paid (NEFT/RTGS/UPI/Cheque) |
| D-20 | Audit | Payout request/cancel logged |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Payout summary** (3 KPI cards — available, pending, paid)
- **Request payout button** → confirmation modal
- **Payout history list** (filters + pagination)
- **Payout detail** (breakdown, itemized statement, status timeline)
- **Cancel payout request** (before approval)
- **Download receipt** (PDF, after paid)
- **Download itemized statement** (which commissions included)
- **Filters** — status, date range, search
- **Bank details display** (read-only — from profile)
- **TDS deduction visibility**
- **Clawback deduction visibility**
- **Status timeline** (requested → approved → paid)
- **Audit log** (request + cancel)

### ❌ OUT OF SCOPE

- Approve payout — Accountant only
- Mark paid — Accountant only
- Payment reference entry — Accountant only
- Partial payout — all payable at once
- Edit payout amount
- Change bank details — PP-07 Profile
- View other partners' payouts
- View internal notes
- Export (Phase 1)
- Auto-payout — no (on-demand)
- Scheduled payouts — Phase 2
- Payment gateway — Phase 2 (manual NEFT/RTGS)

---

## 5. PAYOUT SUMMARY (Top KPI Cards)

### 3 KPI Cards
┌──────────────────────────────────────────────────────────────┐
│ My Payouts · Sharma Properties │
├──────────────────────────────────────────────────────────────┤
│ KPI CARDS │
│ ┌─────────────────┬─────────────────┬─────────────────┐ │
│ │ Available │ Pending Payout │ Total Paid │ │
│ │ for Payout │ │ (all-time) │ │
│ │ ₹1,40,000 │ ₹0 │ ₹3,00,000 │ │
│ │ │ │ │ │
│ │ [Request Payout]│ (in review) │ 3 payouts │ │
│ └─────────────────┴─────────────────┴─────────────────┘ │
│ │
│ Bank: HDFC Bank · XXXX7890 · HDFC0001234 │
│ [Edit Bank Details →] (goes to PP-07 Profile) │
└──────────────────────────────────────────────────────────────┘

text

### KPI Definitions

| Card | SQL |
|---|---|
| **Available for Payout** | `SUM(total_amount) FROM partner_commissions WHERE partner_id = :partnerId AND status = 'payable'` − `SUM(clawback_amount) FROM commission_clawbacks WHERE partner_id = :partnerId AND status = 'pending'` |
| **Pending Payout** | `SUM(net_amount) FROM partner_payouts WHERE partner_id = :partnerId AND status IN ('pending','approved')` |
| **Total Paid (all-time)** | `SUM(net_amount) FROM partner_payouts WHERE partner_id = :partnerId AND status = 'paid'` |

**Note:** Available for Payout = commission payable minus clawback pending. Same calculation as PP-05.

### Request Payout Button States

| State | Button | Message |
|---|---|---|
| Available ≥ threshold, no pending payout | ✅ Enabled | "Request Payout" |
| Available < threshold | ❌ Disabled | "Minimum payout: ₹1,000. Current: ₹X. Need ₹Y more." |
| Available = 0 | ❌ Disabled | "No payable amount yet" |
| Pending payout exists (pending/approved) | ❌ Disabled | "You have a pending payout request. Wait for approval or cancel." |
| Bank details missing | ❌ Disabled | "Bank details missing. Update profile first." → link to PP-07 |

---

## 6. REQUEST PAYOUT FLOW

### Step 1: Click "Request Payout"

**Modal opens:**
┌──────────────────────────────────────────────────┐
│ Request Payout ✕ │
├──────────────────────────────────────────────────┤
│ PAYOUT SUMMARY │
│ ┌────────────────────────────────────────┐ │
│ │ Payable Commission: ₹1,40,000 │ │
│ │ Clawback Deduction: −₹0 │ │
│ │ TDS (2%): −₹2,800 │ │
│ │ ───────────────────────────────────── │ │
│ │ Net Payout: ₹1,37,200 │ │
│ └────────────────────────────────────────┘ │
│ │
│ BANK DETAILS (where payment will be sent) │
│ ┌────────────────────────────────────────┐ │
│ │ Bank: HDFC Bank │ │
│ │ Account Holder: Rajesh Kumar │ │
│ │ Account Number: XXXX7890 │ │
│ │ IFSC: HDFC0001234 │ │
│ └────────────────────────────────────────┘ │
│ [Change Bank Details →] (goes to PP-07) │
│ │
│ ITEMIZED COMMISSIONS INCLUDED (2) │
│ ┌────────────────────────────────────────┐ │
│ │ • BOOK-2026-0001 · ₹65,625 │ │
│ │ • BOOK-2026-0002 · ₹74,375 │ │
│ └────────────────────────────────────────┘ │
│ │
│ Notes (optional) │
│ [____________________________________] │
│ │
│ ⚠️ Payout will be processed by Accountant. │
│ You can cancel before approval. │
│ │
│ [Cancel] [Confirm Payout Request] │
└──────────────────────────────────────────────────┘

text

### Step 2: Confirm

**On submit:**

```sql
BEGIN;
  -- 1. Check no pending payout exists
  SELECT COUNT(*) FROM partner_payouts
  WHERE partner_id = :partnerId
    AND status IN ('pending', 'approved');
  IF count > 0 THEN
    ROLLBACK;
    RETURN 409 "You have a pending payout request";
  END IF;

  -- 2. Get payable commissions
  SELECT id, total_amount FROM partner_commissions
  WHERE partner_id = :partnerId AND status = 'payable';

  -- 3. Get pending clawbacks
  SELECT id, clawback_amount FROM commission_clawbacks
  WHERE partner_id = :partnerId AND status = 'pending';

  -- 4. Calculate totals
  total_payable = SUM(payable commissions);
  clawback_deduction = SUM(pending clawbacks);
  tds_deduction = total_payable * tds_rate_percent / 100;  -- 2% default
  net_amount = total_payable - clawback_deduction - tds_deduction;

  -- 5. Validate min payout
  IF available_for_payout < min_payout_amount THEN
    ROLLBACK;
    RETURN 400 "Minimum payout is ₹1,000";
  END IF;

  -- 6. Create payout record
  INSERT INTO partner_payouts (
    payout_code, partner_id, total_payable,
    clawback_deduction, tds_deduction, net_amount,
    status, requested_by, requested_at
  ) VALUES (
    'PAYOUT-2026-XXX', :partnerId, total_payable,
    clawback_deduction, tds_deduction, net_amount,
    'pending', :partnerId, NOW()
  );

  -- 7. Link commissions to payout (implicit — no table change; 
  --    commissions are linked via payout_id once applied)
  -- Note: commissions stay 'payable' until payout is paid

  -- 8. Notify accountant
  -- 9. Audit log
COMMIT;
Success (201):

json
{
  "id": 25,
  "payout_code": "PAYOUT-2026-001",
  "total_payable": 140000,
  "clawback_deduction": 0,
  "tds_deduction": 2800,
  "net_amount": 137200,
  "status": "pending",
  "requested_at": "2026-12-24T10:00:00Z",
  "message": "Payout requested. Accountant will review shortly."
}
Errors:

400 — below min payout threshold / no payable amount / invalid bank

409 — pending payout already exists

7. PAYOUT HISTORY LIST
Filters
Filter	Type	Default	Notes
Search	Text	—	Payout code
Status	Dropdown	All	Pending / Approved / Paid / Cancelled / Failed
Date Range	Preset + custom	This Year	Max 2 years
Columns
Column	Details
Payout Code	PAYOUT-2026-001
Requested At	Date/time
Total Payable	₹ amount (before deductions)
Clawback	−₹ amount (if any)
TDS	−₹ amount
Net Amount	₹ amount
Status	Badge
Paid At	Date (if paid)
Actions	View Detail
Status Mapping — Partner View
Internal Status	Partner-Friendly Display	Badge
pending	Pending Approval	🟡 Yellow
approved	Approved — Processing	🔵 Blue
paid	Paid	🟢 Green
cancelled	Cancelled	🔴 Red
failed	Failed	🔴 Red
8. PAYOUT DETAIL VIEW
URL: /partner/payouts/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Payouts   PAYOUT-2026-001 · Paid                  │
├──────────────────────────────────────────────────────────────┤
│  STATUS TIMELINE                                              │
│  ┌────────────────────────────────────────────────────┐      │
│  │ ✅ Requested    Dec 24, 2026 · 10:00 AM            │      │
│  │ ✅ Approved     Dec 25, 2026 · 11:00 AM            │      │
│  │ ✅ Paid         Dec 26, 2026 · 10:00 AM            │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  PAYOUT SUMMARY                                               │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Payout Code         │ PAYOUT-2026-001                │    │
│  │ Requested At        │ Dec 24, 2026 · 10:00 AM        │    │
│  │ Status              │ 🟢 Paid                        │    │
│  │ Paid At             │ Dec 26, 2026 · 10:00 AM        │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BREAKDOWN                                                    │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Total Payable       │ ₹1,40,000                      │    │
│  │ Clawback Deduction  │ −₹0                            │    │
│  │ TDS Deduction (2%)  │ −₹2,800                        │    │
│  │ ────────────────────────────────────────────────     │    │
│  │ Net Amount          │ ₹1,37,200                      │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BANK DETAILS (payment sent here)                             │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Bank                │ HDFC Bank                      │    │
│  │ Account Holder      │ Rajesh Kumar                   │    │
│  │ Account Number      │ XXXX7890                       │    │
│  │ IFSC                │ HDFC0001234                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  PAYMENT DETAILS                                              │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Payment Mode        │ NEFT                           │    │
│  │ Payment Reference   │ NEFT-20261226-0001             │    │
│  │ Payout Date         │ Dec 26, 2026                   │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  ITEMIZED COMMISSIONS INCLUDED (2)                            │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ BOOK-2026-0001 · Green Valley · ₹65,625              │    │
│  │ BOOK-2026-0002 · Skyline Towers · ₹74,375            │    │
│  │ ─────────────────────────────────────────────────    │    │
│  │ Total: ₹1,40,000                                      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  [Download Receipt (PDF)]  [Download Statement (PDF)]        │
└──────────────────────────────────────────────────────────────┘
Sections:

Status timeline — requested → approved → paid

Payout summary — code, dates, status

Breakdown — total payable, clawback, TDS, net

Bank details — where payment sent (read-only)

Payment details — mode, reference, date (after paid)

Itemized commissions — which bookings included

Downloads — receipt PDF + itemized statement PDF

Conditional sections:

Payment details — only after paid

Cancel button — only if status = pending

Receipt download — only after paid

9. CANCEL PAYOUT REQUEST
Allowed only while status = 'pending' (before Accountant approval).

Cancel Modal
text
┌──────────────────────────────────────────────────┐
│  Cancel Payout Request                       ✕  │
├──────────────────────────────────────────────────┤
│  PAYOUT-2026-001                                 │
│  Requested: Dec 24, 2026                         │
│  Net Amount: ₹1,37,200                           │
│                                                   │
│  ⚠️ This will cancel your payout request.        │
│  Your payable commission will remain available   │
│  for future payout requests.                     │
│                                                   │
│  Reason (optional)                               │
│  ┌────────────────────────────────────────┐     │
│  │ Need to update bank details            │     │
│  └────────────────────────────────────────┘     │
│                                                   │
│  [Keep Request]  [Cancel Payout]                 │
└──────────────────────────────────────────────────┘
On confirm:

status = 'cancelled'

cancelled_at = NOW(), cancelled_by = partner, cancellation_reason = reason

Commissions remain payable (available for next request)

Clawbacks remain pending (not applied)

Audit log

Success (200):

json
{
  "id": 25,
  "status": "cancelled",
  "message": "Payout request cancelled. Your commission is available for a new request."
}
Error (409) — already approved/paid:

json
{
  "error": "cannot_cancel",
  "message": "Payout already approved and cannot be cancelled. Contact Accountant for assistance.",
  "current_status": "approved"
}
10. DOWNLOAD RECEIPT
Available only for status = 'paid' payouts.

Receipt PDF includes:

Company header (name, logo, GSTIN, address)

Payout code, date

Partner info (name, partner code)

Breakdown (total payable, clawback, TDS, net)

Bank details

Payment mode + reference

Itemized commissions list

Company seal/signature area

Footer (page number, generated timestamp)

Filename: PAYOUT-RECEIPT-2026-001.pdf

Itemized statement PDF:

Detailed list of each commission included

Booking code, project, agreement value, rate, commission amount

Ledger entries breakdown

TDS calculation

Net amount

Filename: PAYOUT-STATEMENT-2026-001.pdf

11. DATABASE SCHEMA
Existing tables (no changes needed)
sql
-- partner_payouts (exists)
-- partner_commissions (exists)
-- commission_clawbacks (exists)
-- partner_commission_ledger (exists)
-- bank_transactions (exists)
-- audit_logs (exists)
partner_payouts — key columns
sql
-- payout_code, partner_id,
-- total_payable, clawback_deduction, tds_deduction, net_amount,
-- payment_mode, payment_reference, payout_date,
-- status (pending|approved|paid|cancelled|failed),
-- transaction_id,
-- requested_by, requested_at,
-- approved_by, approved_at,
-- paid_by, paid_at,
-- cancelled_by, cancelled_at, cancellation_reason,
-- notes, created_at, updated_at
Query for payout list (partner-scoped)
sql
SELECT
    pp.id, pp.payout_code, pp.total_payable,
    pp.clawback_deduction, pp.tds_deduction, pp.net_amount,
    pp.status, pp.requested_at, pp.paid_at
FROM partner_payouts pp
WHERE pp.partner_id = :partnerId
ORDER BY pp.requested_at DESC;
Query for payout detail
sql
SELECT
    pp.*,
    p.partner_code, p.name AS partner_name
FROM partner_payouts pp
JOIN partners p ON p.id = pp.partner_id
WHERE pp.id = :payoutId
  AND pp.partner_id = :partnerId;
Itemized commissions for payout
sql
-- Commissions linked to this payout
-- Note: Need to track which commissions were included in payout
-- Option A: Add payout_id to partner_commissions when payout created
-- Option B: Query by status change time
-- Recommended: Add `payout_id` column to partner_commissions

SELECT
    pc.id, pc.booking_id, pc.total_amount,
    b.booking_code, p.name AS project_name
FROM partner_commissions pc
JOIN bookings b ON b.id = pc.booking_id
JOIN projects p ON p.id = b.project_id
WHERE pc.payout_id = :payoutId;
⚠️ Schema note: partner_commissions needs payout_id column (nullable) — populated when payout is paid. Add via migration:

sql
ALTER TABLE partner_commissions
    ADD COLUMN payout_id BIGINT REFERENCES partner_payouts(id);

CREATE INDEX idx_pc_payout ON partner_commissions(payout_id);
Alternatively: payout_commissions junction table (for many-to-many). But since each commission belongs to one payout, payout_id column is simpler.

12. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/partner/payouts/summary	KPI cards (available, pending, paid)
2	GET	/api/partner/payouts	Payout history list (filters + pagination)
3	POST	/api/partner/payouts	Request payout
4	GET	/api/partner/payouts/:id	Payout detail
5	POST	/api/partner/payouts/:id/cancel	Cancel payout request (before approval)
6	GET	/api/partner/payouts/:id/receipt	Download receipt PDF (after paid)
7	GET	/api/partner/payouts/:id/statement	Download itemized statement PDF (after paid)
8	GET	/api/partner/payouts/filters	Filter options
13. API DETAILS
13.1 GET /api/partner/payouts/summary
Response:

json
{
  "partner_id": 10,
  "available_for_payout": 140000,
  "payable_commission": 140000,
  "clawback_pending": 0,
  "pending_payout": 0,
  "total_paid": 300000,
  "total_payouts_count": 3,
  "min_payout_amount": 1000,
  "can_request_payout": true,
  "request_payout_blocked_reason": null,
  "bank_details": {
    "bank_name": "HDFC Bank",
    "account_holder": "Rajesh Kumar",
    "account_number": "XXXX7890",
    "ifsc": "HDFC0001234",
    "verified": true
  },
  "bank_details_complete": true
}
When payout blocked:

json
{
  "can_request_payout": false,
  "request_payout_blocked_reason": "pending_payout_exists",
  "request_payout_blocked_message": "You have a pending payout request. Wait for approval or cancel."
}
Blocked reasons:

below_threshold — available < min_payout_amount

no_payable — available = 0

pending_payout_exists — pending/approved payout exists

bank_details_missing — bank details not verified

13.2 GET /api/partner/payouts — History List
Query params:

text
?search=PAYOUT-2026-001
&status=pending|approved|paid|cancelled|failed|all
&date_from=2026-01-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=requested_at|net_amount
&sort_order=desc
Role scoping: Middleware auto-filters partner_payouts.partner_id = currentUser.partner_id

Response:

json
{
  "data": [
    {
      "id": 25,
      "payout_code": "PAYOUT-2026-001",
      "total_payable": 140000,
      "clawback_deduction": 0,
      "tds_deduction": 2800,
      "net_amount": 137200,
      "status": "paid",
      "status_display": "Paid",
      "requested_at": "2026-12-24T10:00:00Z",
      "approved_at": "2026-12-25T11:00:00Z",
      "paid_at": "2026-12-26T10:00:00Z",
      "payment_mode": "NEFT",
      "payment_reference": "NEFT-20261226-0001"
    },
    {
      "id": 24,
      "payout_code": "PAYOUT-2026-002",
      "total_payable": 80000,
      "clawback_deduction": 55625,
      "tds_deduction": 1600,
      "net_amount": 22775,
      "status": "paid",
      "status_display": "Paid",
      "requested_at": "2026-12-15T10:00:00Z",
      "approved_at": "2026-12-16T11:00:00Z",
      "paid_at": "2026-12-17T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 3,
    "total_pages": 1
  }
}
13.3 POST /api/partner/payouts — Request Payout
Request:

json
{
  "notes": "Requesting payout for December commissions"
}
Validation:

No pending payout exists

Available for payout ≥ min_payout_amount

Available > 0

Bank details complete + verified

On success:

Create partner_payouts row (status = pending)

Calculate: total_payable, clawback_deduction, tds_deduction, net_amount

Notify Accountant (in-app + email)

Audit log

Success (201):

json
{
  "id": 25,
  "payout_code": "PAYOUT-2026-001",
  "total_payable": 140000,
  "clawback_deduction": 0,
  "tds_deduction": 2800,
  "net_amount": 137200,
  "status": "pending",
  "status_display": "Pending Approval",
  "requested_at": "2026-12-24T10:00:00Z",
  "message": "Payout requested. Accountant will review shortly."
}
Errors:

400 — below threshold / no payable / invalid bank

409 — pending payout exists

Error (409) — pending exists:

json
{
  "error": "pending_payout_exists",
  "message": "You have a pending payout request (PAYOUT-2026-001). Wait for approval or cancel it first.",
  "details": {
    "pending_payout_id": 25,
    "payout_code": "PAYOUT-2026-001",
    "status": "pending"
  }
}
13.4 GET /api/partner/payouts/:id — Payout Detail
Role scoping: Only if partner_payouts.partner_id = currentUser.partner_id — else 403

Response:

json
{
  "id": 25,
  "payout_code": "PAYOUT-2026-001",
  "status": "paid",
  "status_display": "Paid",

  "total_payable": 140000,
  "clawback_deduction": 0,
  "tds_deduction": 2800,
  "tds_rate_percent": 2.00,
  "net_amount": 137200,

  "timeline": {
    "requested_at": "2026-12-24T10:00:00Z",
    "approved_at": "2026-12-25T11:00:00Z",
    "paid_at": "2026-12-26T10:00:00Z",
    "cancelled_at": null
  },

  "bank_details": {
    "bank_name": "HDFC Bank",
    "account_holder": "Rajesh Kumar",
    "account_number": "XXXX7890",
    "ifsc": "HDFC0001234"
  },

  "payment_details": {
    "payment_mode": "NEFT",
    "payment_reference": "NEFT-20261226-0001",
    "payout_date": "2026-12-26"
  },

  "itemized_commissions": [
    {
      "commission_id": 75,
      "booking_code": "BOOK-2026-0001",
      "project_name": "Green Valley Residency",
      "agreement_value": 4450000,
      "commission_amount": 65625
    },
    {
      "commission_id": 74,
      "booking_code": "BOOK-2026-0002",
      "project_name": "Skyline Towers",
      "agreement_value": 6100000,
      "commission_amount": 74375
    }
  ],

  "clawback_details": [],

  "notes": "Requesting payout for December commissions",

  "downloads": {
    "receipt_url": "/api/partner/payouts/25/receipt",
    "statement_url": "/api/partner/payouts/25/statement"
  },

  "actions_available": {
    "can_cancel": false,
    "can_download_receipt": true,
    "can_download_statement": true,
    "can_edit": false
  }
}
Note: actions_available.can_cancel = true only if status = 'pending'.

13.5 POST /api/partner/payouts/:id/cancel — Cancel Request
Request:

json
{
  "reason": "Need to update bank details"  // optional
}
Validation:

Payout exists + belongs to partner

Status = pending (only pending can be cancelled)

Cannot cancel if approved/paid/cancelled/failed

On success:

status = 'cancelled'

cancelled_at = NOW(), cancelled_by = partner_id, cancellation_reason = reason

Commissions stay payable (available again)

Clawbacks stay pending (not applied)

Audit log

Success (200):

json
{
  "id": 25,
  "status": "cancelled",
  "message": "Payout request cancelled. Your commission is available for a new request.",
  "available_for_payout": 140000
}
Error (409):

json
{
  "error": "cannot_cancel",
  "message": "Payout is already approved and cannot be cancelled. Contact Accountant for assistance.",
  "current_status": "approved"
}
13.6 GET /api/partner/payouts/:id/receipt
Validation:

Payout exists + belongs to partner

Status = paid (only paid payouts have receipt)

Response:

PDF file download

Content-Type: application/pdf

Content-Disposition: attachment; filename="PAYOUT-RECEIPT-2026-001.pdf"

Errors:

400 — payout not paid yet

403 — cross-partner

404 — not found

13.7 GET /api/partner/payouts/:id/statement
Validation:

Payout exists + belongs to partner

Status = paid (only paid payouts have statement)

Response:

PDF file download

Content-Disposition: attachment; filename="PAYOUT-STATEMENT-2026-001.pdf"

13.8 GET /api/partner/payouts/filters
Response:

json
{
  "statuses": [
    { "value": "pending", "label": "Pending Approval" },
    { "value": "approved", "label": "Approved — Processing" },
    { "value": "paid", "label": "Paid" },
    { "value": "cancelled", "label": "Cancelled" },
    { "value": "failed", "label": "Failed" }
  ]
}
14. FRONTEND SCREENS
Screen 1: My Payouts (Main Page)
URL: /partner/payouts

text
┌──────────────────────────────────────────────────────────────┐
│  My Payouts · Sharma Properties                              │
├──────────────────────────────────────────────────────────────┤
│  KPI CARDS                                                    │
│  ┌─────────────────┬─────────────────┬─────────────────┐     │
│  │ Available       │ Pending Payout  │ Total Paid      │     │
│  │ ₹1,40,000       │ ₹0              │ ₹3,00,000       │     │
│  │                 │                 │                 │     │
│  │ [Request Payout]│ (in review)     │ 3 payouts       │     │
│  └─────────────────┴─────────────────┴─────────────────┘     │
│                                                               │
│  Bank: HDFC Bank · XXXX7890 · HDFC0001234                    │
│  [Edit Bank Details →]  (goes to PP-07)                      │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Date Range ▾]                   │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────┬────────────┬──────────┬────────┬────────┬─────┐│
│  │Code      │Requested   │Payable   │Net     │Status  │Paid ││
│  ├──────────┼────────────┼──────────┼────────┼────────┼─────┤│
│  │PAYOUT001 │Dec 24      │₹1,40,000 │₹1,37,200│🟢 Paid │Dec26││
│  │PAYOUT002 │Dec 15      │₹80,000   │₹22,775 │🟢 Paid │Dec17││
│  │PAYOUT003 │Dec 10      │₹50,000   │₹49,000 │🔴 Canc.│—    ││
│  └──────────┴────────────┴──────────┴────────┴────────┴─────┘│
│                                                              │
│  ◀ 1 ▶   Showing 1–20 of 3         20 per page ▾          │
└──────────────────────────────────────────────────────────────┘
Features:

KPI cards (available, pending, paid)

Request Payout button (conditional states)

Bank details display + "Edit Bank Details" link

Payout history list with filters + pagination

Row click → detail page

Empty state (no payouts):

text
┌──────────────────────────────────────────────────────┐
│  No payouts yet                                       │
│                                                       │
│  Your first payout will appear here once you         │
│  request it and it's processed.                      │
└──────────────────────────────────────────────────────┘
Screen 2: Request Payout Modal
Opens on: "Request Payout" button click

Features:

Payout summary (payable, clawback, TDS, net)

Bank details display (where payment will go)

"Change Bank Details" link

Itemized commissions included

Optional notes field

Confirm button

Behavior:

On confirm → POST /api/partner/payouts

Success → modal closes, toast "Payout requested", list refreshes, KPIs update

Error (409) → modal shows error, link to pending payout

Error (400) → modal shows error

Screen 3: Payout Detail
URL: /partner/payouts/:id

Features:

Status timeline (requested → approved → paid)

Payout summary (code, dates, status)

Breakdown (total payable, clawback, TDS, net)

Bank details (where payment sent)

Payment details (mode, reference, date) — after paid

Itemized commissions list

Download receipt + statement buttons (after paid)

Cancel button (if pending)

Back to payouts link

Conditional sections:

Payment details — only after paid

Cancel button — only if pending

Downloads — only after paid

Screen 4: Cancel Payout Modal
Opens on: "Cancel Payout" button click (in detail page or list row)

Features:

Payout summary

Warning text ("commission remains available")

Optional reason field

Keep Request / Cancel Payout buttons

15. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own partner	Backend middleware
BR-2	On-demand payout — partner initiates	No auto-payout
BR-3	Full payable amount only — no partial	Backend calculation
BR-4	Min payout threshold (from settings)	Backend validation
BR-5	One pending payout at a time	Backend check
BR-6	Bank details must be complete + verified	Backend check
BR-7	Clawback auto-deducted	Backend calculation
BR-8	TDS auto-deducted @2% (from settings)	Backend calculation
BR-9	Net amount = total_payable - clawback - TDS	Backend calculation
BR-10	Cancel allowed only when status = pending	Backend check
BR-11	Cannot cancel if approved/paid/cancelled/failed	Backend check
BR-12	Cancel → commissions stay payable	Backend (no status change)
BR-13	Cancel → clawbacks stay pending	Backend (no status change)
BR-14	Receipt download only for paid	Backend check
BR-15	Statement download only for paid	Backend check
BR-16	Cross-partner access blocked (403)	Backend scope
BR-17	Payout detail → 403 if not own	Backend scope
BR-18	No edit after approval	No PATCH endpoint
BR-19	Pagination 20/page, newest first	Backend
BR-20	No export	No export endpoint
BR-21	Audit log on request + cancel	audit_logs
BR-22	Views not logged	No log on read
BR-23	Bank details masked in display	Backend response
BR-24	Payout code auto-generated (PAYOUT-YYYY-XXX)	Backend
BR-25	Commission linking — partner_commissions.payout_id populated on paid	Backend
16. AUDIT LOG EVENTS
Event	entity_type	action
Payout requested	partner_payout	request
Payout cancelled	partner_payout	cancel
Payout receipt downloaded	partner_payout	receipt_download
Payout statement downloaded	partner_payout	statement_download
Payout viewed	❌	Not logged
Note: Receipt + statement downloads are logged (sensitive financial documents).

17. UI STATES
Loading states
KPI cards skeleton

Table skeleton

Detail page skeleton

Timeline skeleton

Modal loading

PDF generation spinner

Empty states
State	Display
No payouts yet	"No payouts yet. Your first payout will appear here once you request it."
No filter results	"No payouts found matching filters" + "Clear Filters"
No payable commission	"No payable commission yet. Submit leads to start earning!"
Below threshold	"Minimum payout: ₹1,000. Current: ₹X. Need ₹Y more."
Pending payout exists	"You have a pending payout request. Wait for approval or cancel."
Bank details missing	"Bank details missing. Update profile first." + link to PP-07
Error states
API error → toast + retry

Validation error → inline

409 (pending payout exists) → modal with link to pending

409 (cannot cancel approved) → modal with message

403 (cross-partner) → "You don't have access"

404 → "Payout not found"

Success states
Payout requested → modal closes + toast "Payout requested. Accountant will review shortly."

Payout cancelled → toast "Payout cancelled. Commission available for new request."

Receipt downloaded → auto-download + toast

Statement downloaded → auto-download + toast

18. ACCEPTANCE CRITERIA
Payout Summary
□ Available for payout correct (payable - clawback)
□ Pending payout correct
□ Total paid correct
□ Bank details display
□ Request Payout button state correct (enabled/disabled based on conditions)
□ Blocked reason message shown when disabled
Request Payout
□ Modal opens with payout summary
□ Breakdown shows total payable, clawback, TDS, net
□ Bank details shown
□ Itemized commissions listed
□ Confirm → POST /api/partner/payouts
□ Success → modal closes + toast + list refreshes
□ Pending payout exists error → shown with link
□ Below threshold error → shown
□ No payable error → shown
Payout List
□ List loads with filters + pagination
□ Only own payouts visible
□ Filters work (search, status, date range)
□ Status badges (partner-friendly)
□ Pagination: 20/page, newest first
□ Row click → detail page
□ Empty state shown when no payouts
Payout Detail
□ Detail loads with all sections
□ Status timeline shown
□ Breakdown correct (total payable, clawback, TDS, net)
□ Bank details shown
□ Payment details shown (after paid)
□ Itemized commissions listed
□ Receipt download works (after paid)
□ Statement download works (after paid)
□ Cancel button shown only if pending
□ Back to payouts link works
Cancel Payout
□ Cancel modal opens (only when pending)
□ Confirm → status = cancelled
□ Commissions available again
□ Cancel blocked if approved/paid (409)
□ Toast shown
Security
□ Cross-partner access blocked (403)
□ Cannot cancel approved payout
□ Cannot download receipt for non-paid
□ No edit endpoints accessible
□ Bank details masked in display
General
□ Data auto-scoped to own partner
□ Audit log on request + cancel + downloads
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
19. IMPLEMENTATION CHECKLIST
Backend
□ MIGRATION: Add payout_id column to partner_commissions
□ GET /api/partner/payouts/summary — KPI + bank details
□ GET /api/partner/payouts — history list (partner scope, filters, pagination)
□ POST /api/partner/payouts — request payout (validation + calculation)
□ GET /api/partner/payouts/:id — detail (partner validation)
□ POST /api/partner/payouts/:id/cancel — cancel request (pending only)
□ GET /api/partner/payouts/:id/receipt — PDF receipt (paid only)
□ GET /api/partner/payouts/:id/statement — PDF statement (paid only)
□ GET /api/partner/payouts/filters — filter options
□ Partner scope middleware
□ Payout code generator (PAYOUT-YYYY-XXX)
□ Available for payout calculation
□ Clawback deduction calculation
□ TDS deduction calculation
□ Min threshold validation
□ Pending payout check (one at a time)
□ Bank details validation
□ Cancel validation (pending only)
□ PDF receipt generator
□ PDF statement generator
□ Commission linking on paid (payout_id)
□ Audit log on request + cancel + downloads
□ Notification to Accountant on request
□ Cross-partner block check
Frontend
□ My Payouts page
□ KPI cards (available, pending, paid)
□ Request Payout button (conditional states)
□ Bank details display + edit link
□ Request Payout modal (breakdown + itemized)
□ Payout history list (table + filters + pagination)
□ Status badges
□ Row click → detail
□ Payout detail page
□ Status timeline component
□ Breakdown section
□ Bank details section
□ Payment details section (conditional)
□ Itemized commissions list
□ Receipt + statement download buttons
□ Cancel payout modal
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
20. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-PP-06

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-06-Partner-Payouts.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-filtered to own partner |
| **Payout type** | On-demand — partner initiates |
| **Approval** | Accountant approves (no self-approval) |
| **Partial payout** | ❌ Full payable only |
| **Min threshold** | Configurable, default ₹1,000 |
| **Clawback** | Auto-deducted |
| **TDS** | Auto-deducted @2% |
| **Cancel** | Allowed before approval only |
| **One pending** | Only 1 pending payout at a time |
| **Receipt** | PDF + itemized statement after paid |
| **Bank details** | Read-only (edit via PP-07) |
| **Filters** | Status, date range, search |
| **Pagination** | 20/page, newest first |
| **Export** | ❌ Not available |

---


