# RESPONSIBILITY-PP-05 — My Commission (Partner Portal)

**Sequence:** PP-05 (Partner Portal #5)  
**Role:** Partner  
**Depends on:** #1 Auth, #8 Partner Approval, #13 Commission Calculation, PP-04 My Bookings  
**Blocks:** Partner's commission transparency — payout context

---

## 1. OVERVIEW

Partner apni **commission** dekh sakta hai — read-only. Earned, payable, paid, clawback — sab visible. Booking-wise commission breakdown, ledger entries, quarterly true-ups, campaign bonuses — complete transparency.

**Core principle:**
- **Auto-scoped to own partner** (`partner_commissions.partner_id = currentUser.partner_id`)
- **Read-only** — no edit, no calculate, no payout action (payout request in PP-06)
- **Full breakdown** — base commission, bonuses, campaign bonuses
- **Immutable snapshot** — calculation snapshot visible (how much was calculated when)
- **Ledger entries visible** — monthly advance, true-up, bonuses
- **No rule config** — partner sees what was applied, not rule editor
- **No other partners' data**

**What Partner sees:**
- Commission summary (earned, payable, paid, clawback)
- Commission list (by booking)
- Commission detail (snapshot breakdown + ledger entries)
- Quarterly true-ups
- Campaign bonuses earned
- Filters (status, project, date range)

**What Partner does NOT do:**
- Edit commission
- Calculate commission manually
- Change commission rule
- View builder commission
- View other partners' commission
- Request payout from here (PP-06)
- View internal notes
- View admin actions

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login
- [ ] #8 Partner Approval complete — partner approved
- [ ] #13 Commission Calculation complete — commission records exist
- [ ] PP-04 My Bookings complete — booking context
- [ ] Phase 1 base tables: `partner_commissions`, `partner_commission_ledger`, `quarterly_true_ups`, `campaign_bonuses`, `commission_clawbacks`, `bookings`, `projects`
- [ ] `partner_commissions` table has: `base_amount`, `applicable_rate`, `base_commission_amount`, `flat_bonus_amount`, `extra_rate_bonus_amount`, `campaign_bonus_amount`, `total_amount`, `status`, `calculation_snapshot`
- [ ] `partner_commission_ledger` table has: `entry_type`, `amount`, `entry_date`, `period_type`, `period_year`, `period_quarter`, `booking_id`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own partner** (`partner_id = currentUser.partner_id`) |
| D-2 | Access | **Read-only** — no edit, no calculate |
| D-3 | Payout request | **❌ Not from here** (PP-06) |
| D-4 | Commission breakdown | **Full snapshot** (base, bonus, campaign) |
| D-5 | Ledger entries | **Visible** (per booking) |
| D-6 | Quarterly true-ups | **Visible** (aggregate periods) |
| D-7 | Campaign bonuses | **Visible** (which earned, when) |
| D-8 | Builder commission | **❌ Hidden** |
| D-9 | Rule configuration | **❌ Hidden** (only snapshot shown) |
| D-10 | Clawback info | **✅ Visible** |
| D-11 | Filters | Status, project, date range, entry type |
| D-12 | Pagination | **20/page**, newest first |
| D-13 | Export | **❌ Not available** (Phase 1) |
| D-14 | Commission detail | **Separate page** (drill-down) |
| D-15 | Layout | **Tabs** — By Booking / Ledger Entries / True-Ups / Campaigns |
| D-16 | Summary | **Top KPI cards** (all-time) |
| D-17 | Status display | Partner-friendly labels |
| D-18 | `commission_received` (builder paid company) | **❌ Hidden** (internal) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Commission summary** (4 KPI cards — all-time)
- **Commission list** (by booking) — filter + pagination
- **Commission detail** — snapshot breakdown + ledger entries
- **Ledger entries view** — all entries (advance, true-up, bonuses)
- **Quarterly true-ups view** — period aggregations
- **Campaign bonuses view** — promotional bonuses
- **Filters** — status, project, date range, entry type
- **Search** — booking code, project name
- **Clawback info** — visible if applicable
- **Payout status** — read-only (pending/payable/paid)
- **Link to payout** — navigates to PP-06

### ❌ OUT OF SCOPE

- Edit commission — immutable
- Calculate manually — system-driven
- Change rule — Super Admin only
- View builder commission — hidden
- View other partners' commission — hidden
- Request payout — PP-06
- Export — Phase 1 no
- View commission rule editor — Super Admin only
- View admin actions on commission — hidden
- Adjust amounts — no

---

## 5. COMMISSION SUMMARY (Top KPIs)

### 4 KPI Cards (All-time)
┌──────────────────────────────────────────────────────────────┐
│ My Commission · Sharma Properties │
├──────────────────────────────────────────────────────────────┤
│ KPI CARDS │
│ ┌────────────┬────────────┬────────────┬────────────┐ │
│ │ Total │ Payable │ Paid │ Clawback │ │
│ │ Earned │ │ │ Pending │ │
│ │ ₹4,40,000 │ ₹1,40,000 │ ₹3,00,000 │ ₹0 │ │
│ └────────────┴────────────┴────────────┴────────────┘ │
│ │
│ Available for Payout: ₹1,40,000 │
│ [Request Payout →] (goes to PP-06) │
└──────────────────────────────────────────────────────────────┘

text

### KPI Definitions

| Card | SQL |
|---|---|
| **Total Earned (all-time)** | `COALESCE(SUM(total_amount), 0) FROM partner_commissions WHERE partner_id = :partnerId AND status IN ('calculated','payable','paid')` |
| **Payable** | `COALESCE(SUM(total_amount), 0) FROM partner_commissions WHERE partner_id = :partnerId AND status = 'payable'` |
| **Paid** | `COALESCE(SUM(total_amount), 0) FROM partner_commissions WHERE partner_id = :partnerId AND status = 'paid'` |
| **Clawback Pending** | `COALESCE(SUM(clawback_amount), 0) FROM commission_clawbacks WHERE partner_id = :partnerId AND status = 'pending'` |

**Available for Payout** = `Payable - Clawback Pending`

---

## 6. TABS STRUCTURE

**Layout: 4 tabs below KPI summary**
┌──────────────────────────────────────────────────────────────┐
│ [📋 By Booking] [📒 Ledger Entries] [📊 True-Ups] [🎁 Campaigns]│
├──────────────────────────────────────────────────────────────┤
│ (tab content) │
└──────────────────────────────────────────────────────────────┘

text

| Tab | Shows | Use Case |
|---|---|---|
| **By Booking** | Partner commissions (one row per booking) | Most common view — see earnings per deal |
| **Ledger Entries** | Individual ledger entries (advance, true-up, bonus) | Detailed view — see every entry |
| **True-Ups** | Quarterly true-up records | Period-based view — see quarterly adjustments |
| **Campaigns** | Campaign bonuses earned | Promotional view — see bonuses from campaigns |

**Default tab:** "By Booking" (most relevant)

---

## 7. TAB 1 — BY BOOKING (Commission List)

### Columns

| Column | Details |
|---|---|
| Booking Code | `BOOK-2026-0001` |
| Project | Project name |
| Agreement Value | ₹ amount |
| Rate | Applied rate % |
| Base Commission | ₹ amount |
| Bonus | Flat + extra % (if any) |
| Campaign Bonus | ₹ amount (if any) |
| **Total Commission** | ₹ amount |
| Status | Partner-friendly badge |
| Actions | View Detail |

### Filters

| Filter | Type | Default | Notes |
|---|---|---|---|
| Search | Text | — | Booking code, project name |
| Status | Dropdown | All | Calculated / Payable / Paid / Reversed / Clawback |
| Project | Dropdown | All | Own commission's projects |
| Date Range | Preset + custom | This Month | Max 2 years |

### Status Mapping — Partner View

| Internal Status | Partner-Friendly Display | Badge |
|---|---|---|
| `calculated` | Pending | 🟡 Yellow |
| `payable` | Payable | 🔵 Blue |
| `paid` | Paid | 🟢 Green |
| `reversed` | Reversed | 🔴 Red |
| `clawback_pending` | Clawback Pending | ⚠️ Orange |

### Example Row Data

```json
{
  "id": 75,
  "booking_id": 100,
  "booking_code": "BOOK-2026-0001",
  "project_name": "Green Valley Residency",
  "agreement_value": 4450000,
  "applicable_rate": 1.25,
  "base_commission_amount": 55625,
  "flat_bonus_amount": 10000,
  "extra_rate_bonus_amount": 0,
  "campaign_bonus_amount": 0,
  "total_amount": 65625,
  "status": "payable",
  "status_display": "Payable",
  "calculated_at": "2026-12-14T16:00:00Z"
}
8. TAB 2 — LEDGER ENTRIES
What's a Ledger Entry?
Individual financial lines — monthly advance, quarterly true-up, base commission, slab flat bonus, extra rate bonus, campaign bonus, reversal, clawback.

Columns
Column	Details
Date	Entry date
Type	Entry type badge
Booking	Booking code (if linked)
Period	Month/Quarter
Rate	Applied rate (if applicable)
Amount	₹ amount (+/- for reversals)
Running Balance	₹ cumulative
Entry Type Labels (Partner-Friendly)
Internal Type	Partner-Friendly Label	Icon
monthly_advance	Monthly Advance	📅
quarterly_true_up	Quarterly True-Up	📊
base_commission	Base Commission	💰
slab_flat_bonus	Slab Bonus	🎁
extra_rate_bonus	Extra Rate Bonus	⭐
campaign_flat_bonus	Campaign Bonus	🏆
campaign_extra_rate	Campaign Bonus (%)	🏆
reversal	Reversal	↩️
clawback	Clawback	⚠️
Filters
Filter	Type	Default
Search	Text	—
Entry Type	Dropdown	All
Booking	Dropdown	All
Date Range	Preset + custom	This Month
Period	Month/Quarter picker	—
Pagination
20/page, newest first

9. TAB 3 — QUARTERLY TRUE-UPS
What's a True-Up?
For quarterly-evaluated commission rules: monthly advances are paid at lowest slab rate; at quarter end, true-up calculates the delta (higher slab rate achieved).

Columns
Column	Details
Period	Q4 2026
Project / Rule	Green Valley — Professional
Total Units	9
Slab Unlocked	6-10 units (1.50%)
Total Due	₹2,10,000
Advances Paid	₹90,000
True-Up Delta	₹1,20,000
Status	Paid / Pending
Filters
Filter	Type
Period Year	Dropdown
Quarter	Q1/Q2/Q3/Q4
Status	All/Pending/Paid
10. TAB 4 — CAMPAIGN BONUSES
What's a Campaign Bonus?
Time-bound promotional bonuses — e.g., "December Festive Push: ₹50,000 for 5+ units."

Columns
Column	Details
Campaign	"December Festive Push"
Type	Flat / Extra %
Value	₹50,000 / 0.25%
Period	Dec 1-31, 2026
Min Units	5 (if applicable)
Earned Amount	₹50,000
Applied At	Dec 31, 2026
Filters
Filter	Type
Campaign	Dropdown
Status	Applied / Pending
11. COMMISSION DETAIL VIEW
URL: /partner/commission/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Commission   BOOK-2026-0001 · ₹65,625              │
├──────────────────────────────────────────────────────────────┤
│  SUMMARY                                                      │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Booking             │ BOOK-2026-0001                 │    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Agreement Value     │ ₹44,50,000                     │    │
│  │ Commission Status   │ 🔵 Payable                     │    │
│  │ Total Commission    │ ₹65,625                        │    │
│  │ Calculated At       │ Dec 14, 2026                   │    │
│  │ Paid At             │ —                              │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BREAKDOWN                                                    │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Base Commission     │ ₹55,625  (1.25% of ₹44.5L)     │    │
│  │ Flat Bonus          │ ₹10,000 (slab 3-5 units)       │    │
│  │ Extra Rate Bonus    │ ₹0                              │    │
│  │ Campaign Bonus      │ ₹0                              │    │
│  │ ────────────────────────────────────────────────     │    │
│  │ Total               │ ₹65,625                        │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  RULE APPLIED                                                 │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Rule                │ Green Valley — Professional    │    │
│  │ Base Type           │ Agreement Value                │    │
│  │ Slab Period         │ Quarterly                      │    │
│  │ Calculation Type    │ All Units                      │    │
│  │ Slab                │ 6-10 units → 1.50%             │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  LEDGER ENTRIES (2)                                           │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Dec 14 · Monthly Advance · ₹10,000                    │    │
│  │ Jan 1 · Quarterly True-Up · ₹45,625                   │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  PAYOUT STATUS                                                │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Status: Pending Payout                                 │    │
│  │ [View Payouts →]  (goes to PP-06)                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  CLAWBACK (if applicable)                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ ⚠️ Clawback: ₹65,625 pending                          │    │
│  │ Reason: Booking cancelled                              │    │
│  │ Status: Applied to next payout                         │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Sections:

Summary — booking, project, amount, status

Breakdown — base commission + bonuses (line by line)

Rule Applied — snapshot of rule (read-only)

Ledger Entries — linked entries for this commission

Payout Status — link to PP-06

Clawback (if applicable)

NOT shown:

Builder commission

Internal notes

Admin actions

Other partners' data

12. DATABASE SCHEMA
Existing tables (no changes needed)
sql
-- partner_commissions (exists)
-- partner_commission_ledger (exists)
-- quarterly_true_ups (exists)
-- campaign_bonuses (exists)
-- commission_clawbacks (exists)
-- bookings (exists)
-- projects (exists)
Query for commission list (partner-scoped)
sql
SELECT
    pc.id, pc.booking_id, pc.total_amount, pc.status,
    pc.base_commission_amount, pc.flat_bonus_amount,
    pc.extra_rate_bonus_amount, pc.campaign_bonus_amount,
    pc.calculated_at, pc.paid_at,
    b.booking_code, b.agreement_value,
    p.name AS project_name
FROM partner_commissions pc
JOIN bookings b ON b.id = pc.booking_id
JOIN projects p ON p.id = b.project_id
WHERE pc.partner_id = :partnerId
ORDER BY pc.calculated_at DESC;
Query for ledger entries (partner-scoped)
sql
SELECT
    pcl.id, pcl.entry_type, pcl.entry_date,
    pcl.amount, pcl.period_type, pcl.period_year,
    pcl.period_quarter, pcl.period_month,
    b.booking_code
FROM partner_commission_ledger pcl
LEFT JOIN bookings b ON b.id = pcl.booking_id
WHERE pcl.partner_id = :partnerId
ORDER BY pcl.entry_date DESC;
13. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/partner/commission/summary	KPI cards (all-time)
2	GET	/api/partner/commission/by-booking	Commission list (Tab 1)
3	GET	/api/partner/commission/by-booking/:id	Commission detail
4	GET	/api/partner/commission/ledger	Ledger entries (Tab 2)
5	GET	/api/partner/commission/true-ups	Quarterly true-ups (Tab 3)
6	GET	/api/partner/commission/campaigns	Campaign bonuses (Tab 4)
7	GET	/api/partner/commission/filters	Filter options
8	GET	/api/partner/commission/booking/:bookingId	Commission for a specific booking (from PP-04)
Note: All endpoints are read-only GET. No POST/PATCH/DELETE.

14. API DETAILS
14.1 GET /api/partner/commission/summary
Response:

json
{
  "partner_id": 10,
  "total_earned": 440000,
  "payable": 140000,
  "paid": 300000,
  "clawback_pending": 0,
  "available_for_payout": 140000,
  "commission_count": {
    "total": 8,
    "payable": 2,
    "paid": 6,
    "reversed": 0,
    "clawback": 0
  },
  "generated_at": "2026-12-24T10:00:00Z"
}
14.2 GET /api/partner/commission/by-booking
Query params:

text
?search=BOOK-2026-0001             (booking code, project name)
&status=calculated|payable|paid|reversed|clawback_pending|all
&project_id=25
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=calculated_at|total_amount
&sort_order=desc
Response:

json
{
  "data": [
    {
      "id": 75,
      "booking": {
        "id": 100,
        "booking_code": "BOOK-2026-0001"
      },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "agreement_value": 4450000,
      "applicable_rate": 1.25,
      "base_commission_amount": 55625,
      "flat_bonus_amount": 10000,
      "extra_rate_bonus_amount": 0,
      "campaign_bonus_amount": 0,
      "total_amount": 65625,
      "status": "payable",
      "status_display": "Payable",
      "calculated_at": "2026-12-14T16:00:00Z",
      "paid_at": null
    },
    {
      "id": 74,
      "booking": {
        "id": 99,
        "booking_code": "BOOK-2026-0002"
      },
      "project": { "id": 26, "name": "Skyline Towers" },
      "agreement_value": 6100000,
      "applicable_rate": 1.50,
      "base_commission_amount": 91500,
      "flat_bonus_amount": 0,
      "extra_rate_bonus_amount": 0,
      "campaign_bonus_amount": 0,
      "total_amount": 91500,
      "status": "paid",
      "status_display": "Paid",
      "calculated_at": "2026-12-10T10:00:00Z",
      "paid_at": "2026-12-15T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 8,
    "total_pages": 1
  }
}
14.3 GET /api/partner/commission/by-booking/:id — Detail
Role scoping: Only if partner_commissions.partner_id = currentUser.partner_id — else 403

Response:

json
{
  "id": 75,
  "booking": {
    "id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_date": "2026-12-12",
    "agreement_value": 4450000
  },
  "project": {
    "id": 25,
    "name": "Green Valley Residency",
    "builder": { "id": 1, "name": "ABC Developers" }
  },

  "breakdown": {
    "base_commission_amount": 55625,
    "flat_bonus_amount": 10000,
    "extra_rate_bonus_amount": 0,
    "campaign_bonus_amount": 0,
    "total_amount": 65625
  },

  "rule_snapshot": {
    "commission_rule_code": "CR-2026-001",
    "rule_name": "Green Valley — Professional Monthly",
    "commission_base_type": "agreement_value",
    "commission_base_amount": 4450000,
    "rate_percent": 1.25,
    "flat_bonus_amount": 10000,
    "extra_rate_bonus": 0,
    "evaluation_period": "quarterly",
    "slab_calculation_type": "all_units",
    "slab_unlocked": {
      "min_units": 6,
      "max_units": 10,
      "rate_percent": 1.50
    }
  },

  "ledger_entries": [
    {
      "id": 1000,
      "entry_type": "monthly_advance",
      "entry_date": "2026-12-14",
      "amount": 10000,
      "rate_applied": 1.00,
      "notes": "Monthly advance at lowest slab rate"
    },
    {
      "id": 1001,
      "entry_type": "quarterly_true_up",
      "entry_date": "2027-01-01",
      "amount": 45625,
      "notes": "Q4 true-up: base delta + flat bonus"
    }
  ],

  "status": "payable",
  "status_display": "Payable",
  "calculated_at": "2026-12-14T16:00:00Z",
  "payable_at": "2026-12-14T16:00:00Z",
  "paid_at": null,

  "payout_info": {
    "status": "pending_payout",
    "payout_id": null,
    "paid_at": null
  },

  "clawback": null,

  "actions_available": {
    "can_view_booking": true,
    "can_view_payouts": true,
    "can_edit": false,
    "can_request_payout": false
  }
}
Note: rule_snapshot shows what was applied — but partner-friendly view (no internal admin notes, no builder commission). slab_unlocked shows the slab that was applied.

14.4 GET /api/partner/commission/ledger — Ledger Entries
Query params:

text
?entry_type=monthly_advance|quarterly_true_up|base_commission|slab_flat_bonus|extra_rate_bonus|campaign_flat_bonus|campaign_extra_rate|reversal|clawback|all
&booking_id=100
&period_year=2026
&period_quarter=4
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=entry_date|amount
&sort_order=desc
Response:

json
{
  "data": [
    {
      "id": 1001,
      "entry_type": "quarterly_true_up",
      "entry_type_display": "Quarterly True-Up",
      "entry_date": "2027-01-01",
      "amount": 45625,
      "period_type": "quarterly",
      "period_year": 2026,
      "period_quarter": 4,
      "booking": null,
      "notes": "Q4 true-up: base delta + flat bonus"
    },
    {
      "id": 1000,
      "entry_type": "monthly_advance",
      "entry_type_display": "Monthly Advance",
      "entry_date": "2026-12-14",
      "amount": 10000,
      "period_type": "monthly",
      "period_year": 2026,
      "period_month": 12,
      "booking": {
        "id": 100,
        "booking_code": "BOOK-2026-0001"
      },
      "notes": "Monthly advance at lowest slab rate"
    }
  ],
  "pagination": { ... }
}
14.5 GET /api/partner/commission/true-ups — Quarterly True-Ups
Query params:

text
?period_year=2026
&period_quarter=4
&status=calculated|paid|reversed|all
&page=1&limit=20
Response:

json
{
  "data": [
    {
      "id": 20,
      "period": { "year": 2026, "quarter": 4 },
      "commission_rule": {
        "id": 1,
        "rule_code": "CR-2026-001",
        "rule_name": "Green Valley — Professional Monthly"
      },
      "total_units": 9,
      "aggregate_base": 9000000,
      "slab_unlocked": {
        "min_units": 6,
        "max_units": 10,
        "rate_percent": 1.50,
        "flat_bonus": 25000,
        "extra_rate": 0
      },
      "components": {
        "base_commission_due": 135000,
        "flat_bonus_due": 25000,
        "extra_rate_bonus_due": 0,
        "campaign_bonuses_due": 50000,
        "total_commission_due": 210000
      },
      "advances_paid": 90000,
      "delta_amount": 120000,
      "status": "paid",
      "calculated_at": "2027-01-01T00:01:00Z",
      "paid_at": "2027-01-15T10:00:00Z"
    }
  ],
  "pagination": { ... }
}
14.6 GET /api/partner/commission/campaigns — Campaign Bonuses
Response:

json
{
  "data": [
    {
      "id": 5,
      "campaign_code": "CMP-2026-001",
      "name": "December Festive Push",
      "description": "Flat ₹50,000 bonus if 5+ units in December",
      "bonus_type": "flat",
      "bonus_value": 50000,
      "applicability": "once_per_partner",
      "min_units": 5,
      "start_date": "2026-12-01",
      "end_date": "2026-12-31",
      "earned_amount": 50000,
      "applied_at": "2027-01-01T00:01:00Z",
      "status": "applied"
    }
  ],
  "total": 1
}
14.7 GET /api/partner/commission/filters
Response:

json
{
  "projects": [
    { "id": 25, "name": "Green Valley Residency" },
    { "id": 26, "name": "Skyline Towers" }
  ],
  "statuses": [
    { "value": "calculated", "label": "Pending" },
    { "value": "payable", "label": "Payable" },
    { "value": "paid", "label": "Paid" },
    { "value": "reversed", "label": "Reversed" },
    { "value": "clawback_pending", "label": "Clawback Pending" }
  ],
  "entry_types": [
    { "value": "monthly_advance", "label": "Monthly Advance" },
    { "value": "quarterly_true_up", "label": "Quarterly True-Up" },
    { "value": "base_commission", "label": "Base Commission" },
    { "value": "slab_flat_bonus", "label": "Slab Bonus" },
    { "value": "extra_rate_bonus", "label": "Extra Rate Bonus" },
    { "value": "campaign_flat_bonus", "label": "Campaign Bonus" },
    { "value": "reversal", "label": "Reversal" },
    { "value": "clawback", "label": "Clawback" }
  ],
  "period_years": [2026, 2025]
}
14.8 GET /api/partner/commission/booking/:bookingId — Commission for Booking
Purpose: Quick lookup from PP-04 booking detail

Response: Same as 14.3 (commission detail)

15. FRONTEND SCREENS
Screen 1: My Commission (Main Page)
URL: /partner/commission

text
┌──────────────────────────────────────────────────────────────┐
│  My Commission · Sharma Properties                           │
├──────────────────────────────────────────────────────────────┤
│  KPI CARDS                                                    │
│  ┌────────────┬────────────┬────────────┬────────────┐       │
│  │ Total      │ Payable    │ Paid       │ Clawback   │       │
│  │ Earned     │            │            │ Pending    │       │
│  │ ₹4,40,000  │ ₹1,40,000  │ ₹3,00,000  │ ₹0         │       │
│  └────────────┴────────────┴────────────┴────────────┘       │
│  Available for Payout: ₹1,40,000    [Request Payout →]       │
├──────────────────────────────────────────────────────────────┤
│  [📋 By Booking] [📒 Ledger Entries] [📊 True-Ups] [🎁 Camp.] │
├──────────────────────────────────────────────────────────────┤
│  FILTERS (context-dependent per tab)                          │
│  [Search______] [Status ▾] [Project ▾] [Date Range ▾]       │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────┬────────┬───────┬───────┬────────┬──────┐│
│  │Book. │Project   │Value   │Rate   │Bonus  │Total   │Status││
│  ├──────┼──────────┼────────┼───────┼───────┼────────┼──────┤│
│  │B0001 │GreenVal. │₹44.5L  │1.25%  │₹10k   │₹65,625 │🔵 Pay││
│  │B0002 │Skyline   │₹61L    │1.50%  │₹0     │₹91,500 │🟢 Paid││
│  │B0003 │GreenVal. │₹44L    │1.25%  │₹10k   │₹65,000 │🟢 Paid││
│  └──────┴──────────┴────────┴───────┴───────┴────────┴──────┘│
│                                                              │
│  ◀ 1 ▶   Showing 1–20 of 8         20 per page ▾          │
└──────────────────────────────────────────────────────────────┘
Features:

KPI cards (all-time)

Available for payout + CTA

4 tabs (By Booking / Ledger Entries / True-Ups / Campaigns)

Tab-specific filters

Pagination per tab

Screen 2: Commission Detail
URL: /partner/commission/by-booking/:id

Sections:

Summary (booking, project, amount, status)

Breakdown (base + bonuses)

Rule applied (snapshot)

Ledger entries (linked)

Payout status (link to PP-06)

Clawback (if applicable)

No edit buttons — read-only.

Screen 3: Ledger Entries Tab
text
┌──────────────────────────────────────────────────────────────┐
│  LEDGER ENTRIES                                               │
├──────────────────────────────────────────────────────────────┤
│  [Entry Type ▾] [Booking ▾] [Period ▾] [Date Range ▾]       │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────┬────────────────────┬──────────┬──────────┐   │
│  │Date        │Type                │Booking   │Amount    │   │
│  ├────────────┼────────────────────┼──────────┼──────────┤   │
│  │Jan 1, 2027 │📊 Quarterly True-Up│—         │+₹45,625  │   │
│  │Jan 1, 2027 │🏆 Campaign Bonus   │—         │+₹50,000  │   │
│  │Dec 14, 2026│📅 Monthly Advance  │B0001     │+₹10,000  │   │
│  │Dec 10, 2026│📅 Monthly Advance  │B0002     │+₹15,000  │   │
│  └────────────┴────────────────────┴──────────┴──────────┘   │
└──────────────────────────────────────────────────────────────┘
Screen 4: True-Ups Tab
text
┌──────────────────────────────────────────────────────────────┐
│  QUARTERLY TRUE-UPS                                           │
├──────────────────────────────────────────────────────────────┤
│  [Year ▾] [Quarter ▾] [Status ▾]                             │
├──────────────────────────────────────────────────────────────┤
│  ┌────────┬──────────────────┬──────┬────────┬───────────┐  │
│  │Period  │Rule              │Units │Delta   │Status     │  │
│  ├────────┼──────────────────┼──────┼────────┼───────────┤  │
│  │Q4 2026 │GreenVal — Prof.  │  9   │+₹1.2L  │🟢 Paid    │  │
│  │Q3 2026 │GreenVal — Prof.  │  6   │+₹75K   │🟢 Paid    │  │
│  └────────┴──────────────────┴──────┴────────┴───────────┘  │
└──────────────────────────────────────────────────────────────┘
Click row → True-Up detail modal:

Period, rule, units, slab unlocked

Components (base, flat bonus, extra %, campaign)

Total due, advances paid, delta

Screen 5: Campaigns Tab
text
┌──────────────────────────────────────────────────────────────┐
│  CAMPAIGN BONUSES                                             │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────────────┬──────────┬──────────┬──────────┐    │
│  │Campaign            │Type      │Value     │Earned    │    │
│  ├────────────────────┼──────────┼──────────┼──────────┤    │
│  │December Festive    │Flat      │₹50,000   │₹50,000   │    │
│  │3BHK Special        │Extra %   │0.25%     │₹16,000   │    │
│  └────────────────────┴──────────┴──────────┴──────────┘    │
└──────────────────────────────────────────────────────────────┘
16. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own partner	Backend middleware
BR-2	Read-only — no POST/PATCH/DELETE	No write endpoints
BR-3	No payout request from here	PP-06 handles
BR-4	Builder commission NOT visible	Backend filter
BR-5	Rule config NOT editable	No edit endpoints
BR-6	Rule snapshot visible (read-only)	Backend
BR-7	Status display uses partner-friendly labels	Backend + frontend
BR-8	Commission summary is all-time	Backend
BR-9	Available for payout = payable - clawback pending	Backend
BR-10	Clawback info visible if applied	Backend
BR-11	Pagination 20/page, newest first	Backend
BR-12	Cross-partner access blocked (403)	Backend scope
BR-13	No export	No export endpoint
BR-14	Views not logged	No log on read
BR-15	Ledger entries visible (granular)	Backend
BR-16	True-ups visible (aggregate)	Backend
BR-17	Campaign bonuses visible	Backend
BR-18	commission_received internal status hidden	Backend filter
BR-19	Commission detail links to PP-06 (payout)	Frontend
BR-20	Booking link → PP-04 detail	Frontend
17. AUDIT LOG EVENTS
None — commission views are not logged (read-only views).

18. UI STATES
Loading states
KPI cards skeleton

Tab content skeleton

Table skeleton

Detail page skeleton

Empty states
State	Display
No commission yet	"No commission earned yet. Submit leads to start earning!"
No ledger entries	"No ledger entries yet"
No true-ups	"No quarterly true-ups yet"
No campaigns	"No campaign bonuses earned yet"
No filter results	"No data found matching filters" + "Clear Filters"
Error states
API error → toast + retry

Forbidden (403) → "You don't have access to this commission"

Not found (404) → "Commission not found"

Success states
No write actions — no success toasts needed

19. ACCEPTANCE CRITERIA
Summary (KPI Cards)
□ Total earned shown (all-time)
□ Payable shown
□ Paid shown
□ Clawback pending shown
□ Available for payout = payable - clawback
□ CTA button to PP-06 if available > 0
□ CTA hidden/disabled if available = 0
By Booking Tab
□ List loads with filters + pagination
□ Only own commission visible
□ Columns: Booking, Project, Value, Rate, Bonus, Total, Status
□ Filters work (search, status, project, date range)
□ Pagination: 20/page, newest first
□ Status badges (partner-friendly)
□ Row click → detail page
□ Empty state shown when no commission
Commission Detail
□ Summary section (booking, project, amount, status)
□ Breakdown section (base + flat bonus + extra + campaign)
□ Rule snapshot shown (read-only)
□ Ledger entries linked shown
□ Payout status shown + link to PP-06
□ Clawback info (if applicable)
□ No edit buttons
□ Builder commission NOT shown
□ Internal notes NOT shown
Ledger Entries Tab
□ All entries visible (advance, true-up, bonus, reversal, clawback)
□ Entry type labels (partner-friendly)
□ Filters work (entry type, booking, period, date)
□ Pagination
□ Running amount displayed
True-Ups Tab
□ True-up records visible
□ Filters work (year, quarter, status)
□ Detail modal shows components + delta
□ Pagination
Campaigns Tab
□ Campaign bonuses earned visible
□ Campaign name, type, value, earned amount
□ Status (applied/pending)
Security
□ Cross-partner access blocked (403)
□ No write endpoints accessible
□ No builder commission leaked
□ No rule config edit possible
General
□ Data auto-scoped to own partner
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
20. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/partner/commission/summary — KPIs (all-time)
□ GET /api/partner/commission/by-booking — list (partner scope, filters, pagination)
□ GET /api/partner/commission/by-booking/:id — detail (partner validation)
□ GET /api/partner/commission/ledger — ledger entries (filters, pagination)
□ GET /api/partner/commission/true-ups — quarterly true-ups
□ GET /api/partner/commission/campaigns — campaign bonuses
□ GET /api/partner/commission/filters — filter options
□ GET /api/partner/commission/booking/:bookingId — lookup from PP-04
□ Partner scope middleware (partner_id = currentUser.partner_id)
□ Status display mapping (internal → partner-friendly)
□ Data filtering (hide builder commission, internal notes)
□ Available for payout calculation
□ Rule snapshot formatting (partner-friendly)
□ Ledger entries join
□ Clawback join (conditional)
□ Cross-partner block check
Frontend
□ My Commission page
□ KPI cards (4)
□ Available for payout + CTA
□ Tabs component (4 tabs)
□ By Booking tab (table + filters + pagination)
□ Ledger Entries tab (table + filters + pagination)
□ True-Ups tab (table + filters + detail modal)
□ Campaigns tab (table + filters)
□ Commission detail page
□ Breakdown section
□ Rule snapshot section
□ Ledger entries section (within detail)
□ Payout status section (link to PP-06)
□ Clawback section (conditional)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
21. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-PP-05

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-05-Partner-Commission.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-filtered to own partner |
| **Access** | Read-only — no edit, no payout action |
| **Layout** | 4 tabs — By Booking / Ledger Entries / True-Ups / Campaigns |
| **KPI cards** | Total Earned, Payable, Paid, Clawback (all-time) |
| **Available for payout** | = payable - clawback pending |
| **Payout request** | ❌ Not here — PP-06 |
| **Commission breakdown** | Full snapshot (base, flat bonus, extra %, campaign) |
| **Builder commission** | ❌ Hidden |
| **Rule config** | ❌ Not editable (snapshot only) |
| **Status display** | Partner-friendly labels |
| **Filters** | Status, project, date range, entry type |
| **Pagination** | 20/page, newest first |
| **Export** | ❌ Not available |

---

