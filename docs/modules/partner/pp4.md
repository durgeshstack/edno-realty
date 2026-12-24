 RESPONSIBILITY-PP-04 — My Bookings (Partner Portal)

**Sequence:** PP-04 (Partner Portal #4)  
**Role:** Partner  
**Depends on:** #1 Auth, #8 Partner Approval, #11 Booking Verification, #13 Commission Calculation, PP-02 Leads Management  
**Blocks:** Partner's booking visibility — commission tracking context

---

## 1. OVERVIEW

Partner apne **attributed bookings** dekh sakta hai — read-only. Jo bookings partner ke submitted leads se bani hain, wo sab yahan dikhti hain. Booking status, customer details, project, unit, amounts, commission link — sab visible.

**Core principle:**
- **Auto-scoped to own partner** — `bookings.partner_id = currentUser.partner_id`
- **Read-only** — no edit, no cancel, no status change
- **Own attributed bookings only** — no other partners' bookings
- **Commission link** — view commission for each booking
- **Attribution lock visible** — locked until date
- **Timeline** — booking status history (partner-friendly view)
- **No internal notes** — reviewer/CRM notes hidden
- **No employee names** — who handled booking hidden

**What Partner sees:**
- List of own attributed bookings
- Booking detail (customer, project, unit, amounts, status, timeline)
- Commission link (view own commission for this booking)
- Attribution lock info
- Booking status (partner-friendly labels)

**What Partner does NOT do:**
- Create booking (Sales Exec creates)
- Edit booking (immutable)
- Cancel booking (company handles)
- Change booking status (system-driven)
- View other partners' bookings
- View other partners' leads
- View employee names
- View internal notes
- View builder commission
- View partner commission rules detail (only own commission amount)
- Enter builder commission received (Accountant)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login
- [ ] #8 Partner Approval complete — partner approved
- [ ] #11 Booking Verification complete — bookings exist with `partner_id`
- [ ] #13 Commission Calculation complete — partner commission records
- [ ] PP-02 Leads Management complete — leads submission
- [ ] Phase 1 base tables: `bookings`, `booking_status_history`, `booking_documents`, `units`, `leads`, `customers`, `projects`, `partner_commissions`, `commission_clawbacks`
- [ ] `bookings` table has: `partner_id` (nullable — direct bookings), `status`, `booking_date`, `booking_amount`, `total_value`, `agreement_value`, `cancellation_category`, `cancellation_reason`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own partner** (`bookings.partner_id = currentUser.partner_id`) |
| D-2 | Access | **Read-only** — no create, edit, cancel |
| D-3 | Booking status | **Partner-friendly labels** |
| D-4 | Timeline | **Status changes visible** (no internal notes) |
| D-5 | Employee names | **❌ Hidden** |
| D-6 | Internal notes | **❌ Hidden** |
| D-7 | Builder commission | **❌ Hidden** |
| D-8 | Partner commission | **✅ Visible** (own commission for booking) |
| D-9 | Documents | **❌ Not visible** (booking docs are internal) |
| D-10 | Filters | Status, project, date range, commission status |
| D-11 | Pagination | **20/page**, newest first |
| D-12 | Export | **❌ Not available** (Phase 1) |
| D-13 | Booking detail | **Separate page** (drill-down) |
| D-14 | Commission link | **View Details** → PP-05 for commission detail |
| D-15 | Attribution lock | **Visible** (read-only) |
| D-16 | Direct bookings | **❌ Not shown** (only attributed bookings visible) |
| D-17 | Cancellation info | **Visible** (category, reason, date) |
| D-18 | Clawback info | **Visible** (if applied) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Bookings list** (own attributed) — filter + pagination
- **Booking detail** — customer, project, unit, amounts, status, timeline
- **Commission summary** — own commission for booking
- **Commission link** — view commission detail (PP-05)
- **Attribution lock** — visible
- **Cancellation info** — category, reason, date (if cancelled)
- **Clawback info** — if applied
- **Timeline** — partner-friendly status history
- **Filters** — status, project, date range, commission status
- **Search** — booking code, customer name, unit number
- **Pagination** — 20/page

### ❌ OUT OF SCOPE

- Create booking — Sales Exec only
- Edit booking — immutable
- Cancel booking — company handles
- Change status — system-driven
- View direct bookings (partner_id = null)
- View other partners' bookings
- View employee names — hidden
- View internal notes — hidden
- View builder commission — hidden
- View booking documents — hidden (internal)
- View CRM verify notes — hidden
- Enter builder commission received — Accountant
- Request commission payout from here — PP-06
- Export — Phase 1 no

---

## 5. BOOKING LISTING

### Filters

| Filter | Type | Default | Notes |
|---|---|---|---|
| Search | Text | — | Booking code, customer name, unit number |
| Status | Dropdown | All | Partner-friendly statuses |
| Project | Dropdown | All | Own bookings' projects |
| Commission Status | Dropdown | All | Pending/Payable/Paid/Clawback |
| Date Range | Preset + custom | This Month | Max 2 years |

### Sort Options

| Option | Description |
|---|---|
| **Newest Booking** (default) | Booking date DESC |
| Booking Value (High to Low) | Total value DESC |
| Commission (High to Low) | Commission amount DESC |

### Columns

| Column | Details |
|---|---|
| Booking Code | `BOOK-2026-0001` |
| Customer | Name (mobile masked) |
| Project | Project name |
| Unit | Unit number + type |
| Booking Value | Total value (₹) |
| Booking Date | Date |
| Status | Partner-friendly badge |
| Commission | Amount + status badge |
| Actions | View Detail |

**Note:** Mobile masked (`98765****0`) — partner submitted this, but list view is masked for privacy. Full mobile visible in detail.

**Card vs List view:** List view default (compact for many bookings)

---

## 6. BOOKING STATUS MAPPING — Partner View

| Internal Status | Partner-Friendly Display | Badge Color |
|---|---|---|
| `pending` | Pending | 🟡 Yellow |
| `builder_confirmed` | Under Verification | 🟡 Yellow |
| `crm_verified` | Under Verification | 🟡 Yellow |
| `confirmed` | Confirmed | 🟢 Green |
| `rejected` | Rejected | 🔴 Red |
| `cancelled` | Cancelled | 🔴 Red |
| `auto_cancelled` | Auto-Cancelled | 🔴 Red |

**Note:** Partner doesn't need to distinguish `pending` vs `builder_confirmed` vs `crm_verified` — all shown as "Under Verification" except `pending` (initial state). Status is partner-friendly.

### Commission Status Mapping

| Internal Status | Partner-Friendly Display | Badge Color |
|---|---|---|
| `calculated` | Pending | 🟡 Yellow |
| `payable` | Payable | 🔵 Blue |
| `paid` | Paid | 🟢 Green |
| `reversed` | Reversed | 🔴 Red |
| `clawback_pending` | Clawback Pending | ⚠️ Orange |

---

## 7. BOOKING DETAIL VIEW

**URL:** `/partner/bookings/:id`
┌──────────────────────────────────────────────────────────────┐
│ ← Back to Bookings BOOK-2026-0001 · Confirmed │
├──────────────────────────────────────────────────────────────┤
│ STATUS TIMELINE │
│ ┌────────────────────────────────────────────────────┐ │
│ │ ✅ Booking Created Dec 12, 2026 · 10:00 AM │ │
│ │ ✅ Under Verification Dec 13, 2026 · 2:00 PM │ │
│ │ ✅ Confirmed Dec 14, 2026 · 4:00 PM │ │
│ └────────────────────────────────────────────────────┘ │
│ │
│ CUSTOMER │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Name │ Rahul Sharma │ │
│ │ Mobile │ 9876543210 │ │
│ │ Email │ rahul@example.com │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ PROJECT & UNIT │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Project │ Green Valley Residency │ │
│ │ Builder │ ABC Developers │ │
│ │ City │ Jaipur (RJ) │ │
│ │ Location │ Ajmer Road, Jaipur │ │
│ │ Unit │ A-101 · 2 BHK · 1000 sqft │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ BOOKING DETAILS │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Booking Code │ BOOK-2026-0001 │ │
│ │ Booking Date │ Dec 12, 2026 │ │
│ │ Booking Value │ ₹45,00,000 │ │
│ │ Agreement Value │ ₹44,50,000 │ │
│ │ Booking Amount │ ₹2,00,000 │ │
│ │ Status │ ✅ Confirmed │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ ATTRIBUTION │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Attributed To │ Sharma Properties (You) │ │
│ │ Attribution Lock │ 🔒 Locked until Mar 5, 2027 │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ YOUR COMMISSION │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Commission Amount │ ₹65,625 │ │
│ │ Status │ 🔵 Payable │ │
│ │ Calculated At │ Dec 14, 2026 │ │
│ │ Paid At │ — │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ [View Commission Details →] (goes to PP-05)
│ │
│ CANCELLATION INFO (if cancelled) │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Cancelled At │ Dec 25, 2026 │ │
│ │ Category │ Customer backed out │ │
│ │ Reason │ Customer found another property│ │
│ │ Clawback │ ₹65,625 clawback pending │ │
│ └─────────────────────┴────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘

text

**Sections:**
- **Status timeline** — partner-friendly steps
- **Customer** — full mobile + email
- **Project & Unit** — read-only
- **Booking details** — dates, amounts, status
- **Attribution** — partner attribution + lock
- **Your Commission** — amount + status + link to PP-05
- **Cancellation info** — if cancelled

**NOT shown:**
- Employee names (Sales Exec, Call Center Exec)
- Internal notes
- CRM verify notes
- Builder commission details
- Booking documents
- Commission rule snapshot (partner doesn't need to see rules)
- Lead details (separate link — partner can view lead from PP-02)

---

## 8. COMMISSION LINKING

**Booking Detail → Commission Details:**

- If commission exists → "View Commission Details" button → navigates to `/partner/commission/:id` (PP-05)
- If commission not yet calculated → shows "Commission will be calculated after booking confirmation"
- If commission reversed/clawback → shows clawback info + link to PP-05

**Commission summary in booking detail:**

| Scenario | Display |
|---|---|
| Booking confirmed, commission calculated | Amount + status badge + link |
| Booking pending/under verification | "Commission not yet calculated" |
| Booking rejected/cancelled (before confirm) | "No commission" |
| Booking cancelled (after confirm, within 30 days) | "Clawback applied" + clawback info |
| Booking cancelled (after 30 days) | "Manual review" |

---

## 9. DATABASE SCHEMA

### Existing tables (no changes needed)

```sql
-- bookings (exists)
-- booking_status_history (exists)
-- units (exists)
-- leads (exists)
-- customers (exists)
-- projects (exists)
-- partner_commissions (exists)
-- commission_clawbacks (exists)
Query for bookings list (partner-scoped)
sql
SELECT
    b.id, b.booking_code, b.booking_date,
    b.total_value, b.agreement_value, b.booking_amount,
    b.status, b.cancellation_category,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile AS customer_mobile,
    p.name AS project_name,
    u.unit_number, u.unit_type,
    pc.id AS partner_commission_id,
    pc.total_amount AS commission_amount,
    pc.status AS commission_status
FROM bookings b
JOIN customers c ON c.id = b.customer_id
JOIN projects p ON p.id = b.project_id
JOIN units u ON u.id = b.unit_id
LEFT JOIN partner_commissions pc ON pc.booking_id = b.id
WHERE b.partner_id = :partnerId
  AND b.deleted_at IS NULL
ORDER BY b.booking_date DESC;
Note: partner_id filter — only attributed bookings visible. Direct bookings (partner_id = null) hidden from all partners.

Query for booking detail
sql
-- Similar + join commission_clawbacks + status history
10. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/partner/bookings	My Bookings list (filters + pagination)
2	GET	/api/partner/bookings/:id	Booking detail
3	GET	/api/partner/bookings/:id/timeline	Status timeline
4	GET	/api/partner/bookings/filters	Filter options
5	GET	/api/partner/bookings/stats	KPI counts
Note: All endpoints are read-only GET. No POST/PATCH/DELETE.

11. API DETAILS
11.1 GET /api/partner/bookings — Bookings List
Query params:

text
?search=BOOK-2026-0001             (booking_code, customer name, unit number)
&status=pending|builder_confirmed|crm_verified|confirmed|rejected|cancelled|auto_cancelled|all
&project_id=25
&commission_status=pending|payable|paid|reversed|clawback_pending|all
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=booking_date|total_value|commission_amount
&sort_order=desc
Role scoping: Middleware auto-filters bookings.partner_id = currentUser.partner_id

Response:

json
{
  "data": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "customer": {
        "name": "Rahul Sharma",
        "mobile": "98765****0"
      },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "unit": { "unit_number": "A-101", "unit_type": "2 BHK" },
      "booking_date": "2026-12-12",
      "total_value": 4500000,
      "agreement_value": 4450000,
      "status": "confirmed",
      "status_display": "Confirmed",
      "commission": {
        "id": 75,
        "amount": 65625,
        "status": "payable",
        "status_display": "Payable"
      }
    },
    {
      "id": 101,
      "booking_code": "BOOK-2026-0002",
      "customer": {
        "name": "Priya Singh",
        "mobile": "98765****1"
      },
      "project": { "id": 26, "name": "Skyline Towers" },
      "unit": { "unit_number": "B-205", "unit_type": "3 BHK" },
      "booking_date": "2026-12-15",
      "total_value": 6200000,
      "agreement_value": 6100000,
      "status": "builder_confirmed",
      "status_display": "Under Verification",
      "commission": null
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 8,
    "total_pages": 1
  },
  "filters": {
    "search": null,
    "status": "all",
    "project_id": null,
    "commission_status": "all"
  }
}
Note:

customer.mobile masked in list (98765****0)

status_display = partner-friendly label

commission = null if not yet calculated

Direct bookings (partner_id = null) NOT shown

11.2 GET /api/partner/bookings/:id — Booking Detail
Role scoping: Only if booking.partner_id = currentUser.partner_id — else 403

Response:

json
{
  "id": 100,
  "booking_code": "BOOK-2026-0001",
  "status": "confirmed",
  "status_display": "Confirmed",

  "customer": {
    "name": "Rahul Sharma",
    "mobile": "9876543210",
    "email": "rahul@example.com"
  },

  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "builder": { "id": 1, "name": "ABC Developers" },
    "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
    "location": "Ajmer Road, Jaipur"
  },

  "unit": {
    "unit_number": "A-101",
    "floor": "1",
    "unit_type": "2 BHK",
    "area_sqft": 1000,
    "price": 4500000
  },

  "booking_details": {
    "booking_date": "2026-12-12",
    "booking_amount": 200000,
    "total_value": 4500000,
    "agreement_value": 4450000,
    "booking_created_at": "2026-12-12T10:00:00Z",
    "builder_confirmed_at": "2026-12-13T14:00:00Z",
    "crm_verified_at": "2026-12-14T16:00:00Z",
    "confirmed_at": "2026-12-14T16:00:00Z"
  },

  "attribution": {
    "attributed_to_partner": {
      "id": 10,
      "partner_code": "PART0001",
      "name": "Sharma Properties",
      "referral_code": "RAJESH10"
    },
    "attribution_locked_until": "2027-03-05T10:00:00Z"
  },

  "commission": {
    "id": 75,
    "amount": 65625,
    "status": "payable",
    "status_display": "Payable",
    "calculated_at": "2026-12-14T16:00:00Z",
    "paid_at": null,
    "view_details_link": "/partner/commission/75"
  },

  "cancellation": null,

  "clawback": null,

  "timeline_preview": [
    { "date": "2026-12-12T10:00:00Z", "status": "pending", "display": "Booking Created" },
    { "date": "2026-12-13T14:00:00Z", "status": "builder_confirmed", "display": "Under Verification" },
    { "date": "2026-12-14T16:00:00Z", "status": "confirmed", "display": "Confirmed" }
  ],

  "actions_available": {
    "can_edit": false,
    "can_cancel": false,
    "can_view_commission": true,
    "can_view_lead": true
  }
}
Note:

Full mobile + email (partner submitted this customer)

No employee names

No internal notes

No documents

No builder commission

Cancellation info shown if status = 'cancelled':

json
"cancellation": {
  "cancelled_at": "2026-12-25T10:00:00Z",
  "category": "customer_backed_out",
  "category_display": "Customer Backed Out",
  "reason": "Customer found another property nearby"
}
Clawback info shown if clawback applied:

json
"clawback": {
  "id": 30,
  "amount": 65625,
  "status": "pending",
  "reason": "Booking cancelled",
  "created_at": "2026-12-25T10:00:00Z"
}
11.3 GET /api/partner/bookings/:id/timeline — Status Timeline
Response:

json
{
  "booking_id": 100,
  "booking_code": "BOOK-2026-0001",
  "events": [
    {
      "date": "2026-12-12T10:00:00Z",
      "status": "pending",
      "display": "Booking Created"
    },
    {
      "date": "2026-12-13T14:00:00Z",
      "status": "builder_confirmed",
      "display": "Under Verification"
    },
    {
      "date": "2026-12-14T16:00:00Z",
      "status": "confirmed",
      "display": "Confirmed"
    }
  ]
}
Note: Partner-friendly labels. Internal statuses shown as partner-friendly. No employee names, no internal notes.

Cancelled booking timeline:

json
{
  "events": [
    { "date": "2026-12-12", "status": "pending", "display": "Booking Created" },
    { "date": "2026-12-14", "status": "confirmed", "display": "Confirmed" },
    { "date": "2026-12-25", "status": "cancelled", "display": "Cancelled" }
  ]
}
11.4 GET /api/partner/bookings/filters — Filter Options
Response:

json
{
  "projects": [
    { "id": 25, "name": "Green Valley Residency", "city_id": 1 },
    { "id": 26, "name": "Skyline Towers", "city_id": 2 }
  ],
  "statuses": [
    { "value": "pending", "label": "Pending" },
    { "value": "builder_confirmed", "label": "Under Verification" },
    { "value": "crm_verified", "label": "Under Verification" },
    { "value": "confirmed", "label": "Confirmed" },
    { "value": "rejected", "label": "Rejected" },
    { "value": "cancelled", "label": "Cancelled" },
    { "value": "auto_cancelled", "label": "Auto-Cancelled" }
  ],
  "commission_statuses": [
    { "value": "calculated", "label": "Pending" },
    { "value": "payable", "label": "Payable" },
    { "value": "paid", "label": "Paid" },
    { "value": "reversed", "label": "Reversed" },
    { "value": "clawback_pending", "label": "Clawback Pending" }
  ]
}
11.5 GET /api/partner/bookings/stats — KPI Counts
Response:

json
{
  "partner_id": 10,
  "total_bookings": 8,
  "confirmed": 6,
  "under_verification": 1,
  "cancelled": 1,
  "total_business_value": 36000000,
  "total_commission_earned": 440000,
  "commission_payable": 140000,
  "commission_paid": 300000
}
Used by: Page header mini KPI cards

12. FRONTEND SCREENS
Screen 1: Bookings List
URL: /partner/bookings

text
┌──────────────────────────────────────────────────────────────┐
│  My Bookings · Sharma Properties                             │
├──────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                               │
│  ┌────────┬────────┬────────┬────────┬────────────┐          │
│  │Total   │Confirm.│Verif.  │Cancel. │Commission  │          │
│  │  8     │  6     │  1     │  1     │ ₹4,40,000  │          │
│  └────────┴────────┴────────┴────────┴────────────┘          │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Project ▾] [Comm. Status ▾]     │
│  [Date Range ▾]                                              │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬─────────────┬──────────┬───────┬────────┬───────┐ │
│  │Code  │Customer     │Project   │Unit   │Value   │Status │ │
│  ├──────┼─────────────┼──────────┼───────┼────────┼───────┤ │
│  │B0001 │Rahul Sharma │GreenVal. │A-101  │₹45L    │🟢 Cnf │ │
│  │B0002 │Priya Singh  │Skyline   │B-205  │₹62L    │🟡 Ver │ │
│  │B0003 │Amit Kumar   │GreenVal. │A-102  │₹46L    │🟢 Cnf │ │
│  │B0004 │Neha Gupta   │Skyline   │B-208  │₹61L    │🔴 Cnc │ │
│  └──────┴─────────────┴──────────┴───────┴────────┴───────┘ │
│                                                              │
│  ◀ 1 ▶   Showing 1–20 of 8         20 per page ▾          │
└──────────────────────────────────────────────────────────────┘
Features:

KPI mini cards (total, confirmed, under verification, cancelled, total commission)

Search (booking code, customer name, unit)

Filters (status, project, commission status, date range)

Table with pagination (20/page)

Row click → detail page

Status badges (partner-friendly)

Commission status column

Empty state:

text
┌──────────────────────────────────────────────────────┐
│  No bookings yet                                      │
│                                                       │
│  Bookings from your leads will appear here.          │
│                                                       │
│  [+ Submit Lead]  (goes to PP-02)                    │
└──────────────────────────────────────────────────────┘
Screen 2: Booking Detail
URL: /partner/bookings/:id

Sections:

Status timeline

Customer

Project & Unit

Booking details

Attribution

Your Commission (with link to PP-05)

Cancellation info (conditional)

Clawback info (conditional)

No edit/delete buttons — read-only.

13. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own partner	Backend middleware
BR-2	Direct bookings (partner_id = null) hidden	Backend filter
BR-3	Read-only — no POST/PATCH/DELETE	No write endpoints
BR-4	Status display uses partner-friendly labels	Backend + frontend
BR-5	Employee names NOT visible	Backend filter
BR-6	Internal notes NOT visible	Backend filter
BR-7	Builder commission NOT visible	Backend filter
BR-8	Booking documents NOT visible	Backend filter
BR-9	CRM verify notes NOT visible	Backend filter
BR-10	Partner commission visible (own)	Backend join
BR-11	Mobile masked in list, full in detail	Backend response
BR-12	Timeline shows status changes only	Backend filter
BR-13	Cancellation info visible if cancelled	Backend
BR-14	Clawback info visible if applied	Backend
BR-15	Attribution lock visible (read-only)	Backend
BR-16	Pagination 20/page, newest first	Backend
BR-17	Commission link → PP-05	Backend + frontend
BR-18	No export	No export endpoint
BR-19	Cross-partner access blocked (403)	Backend scope
BR-20	Views not logged	No log on read
14. AUDIT LOG EVENTS
None — booking views are not logged (read-only views).

15. UI STATES
Loading states
KPI cards skeleton

Table skeleton

Detail page skeleton

Timeline skeleton

Empty states
State	Display
No bookings yet	"No bookings yet" + "Bookings from your leads will appear here" + "Submit Lead" CTA
No filter results	"No bookings found matching filters" + "Clear Filters"
No commission yet	"Commission will be calculated after booking confirmation"
No timeline	"No status updates yet"
Error states
API error → toast + retry

Forbidden (403) → "You don't have access to this booking"

Not found (404) → "Booking not found"

Success states
No write actions — no success toasts needed

16. ACCEPTANCE CRITERIA
Bookings List
□ Page loads with header + KPI cards + filters + table
□ Only own attributed bookings visible
□ Direct bookings (partner_id = null) NOT shown
□ KPI counts correct
□ Search works (booking code, customer name, unit)
□ Filters work (status, project, commission status, date range)
□ Pagination: 20/page, newest first
□ Status badges (partner-friendly labels)
□ Commission column shows amount + status
□ Mobile masked (98765****0)
□ Empty state shown when no bookings
Booking Detail
□ Detail loads with all sections
□ Customer info (full mobile + email)
□ Project & Unit info
□ Booking details (dates, amounts)
□ Attribution (partner + lock)
□ Commission section (amount + status + link to PP-05)
□ Timeline (partner-friendly status changes)
□ Cancellation info (if cancelled)
□ Clawback info (if applied)
□ No edit/delete buttons
□ Employee names NOT shown
□ Internal notes NOT shown
□ Builder commission NOT shown
Commission Link
□ Commission section shows amount + status
□ "View Commission Details" → navigates to PP-05
□ If no commission yet → "Commission will be calculated after booking confirmation"
□ If clawback → shows clawback info + link
Security
□ Cross-partner access blocked (403)
□ No write endpoints accessible
□ No employee names leaked
□ No internal notes leaked
□ No builder commission leaked
□ No booking documents leaked
General
□ Data auto-scoped to own partner
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
17. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/partner/bookings — list (partner scope, filters, pagination)
□ GET /api/partner/bookings/:id — detail (partner validation)
□ GET /api/partner/bookings/:id/timeline — status changes only
□ GET /api/partner/bookings/filters — filter options
□ GET /api/partner/bookings/stats — KPI counts
□ Partner scope middleware (bookings.partner_id = currentUser.partner_id)
□ Status display mapping (internal → partner-friendly)
□ Data filtering (hide employee names, internal notes, builder commission, documents)
□ Commission join (partner_commissions)
□ Clawback join (commission_clawbacks)
□ Timeline filter (status changes only)
□ Cancellation info join
□ PII masking (list vs detail)
□ Cross-partner block check
Frontend
□ Bookings list page
□ KPI mini cards
□ Filter bar (search, status, project, commission status, date)
□ Table with pagination
□ Status badges (partner-friendly)
□ Commission column
□ Row click → detail
□ Booking detail page
□ Status timeline component
□ Customer section
□ Project & Unit section
□ Booking details section
□ Attribution section
□ Commission section (with PP-05 link)
□ Cancellation section (conditional)
□ Clawback section (conditional)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-PP-04

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-04-Partner-Bookings.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-filtered to own partner (`bookings.partner_id`) |
| **Access** | Read-only — no create/edit/cancel |
| **Direct bookings** | ❌ Hidden (only attributed bookings) |
| **Status display** | Partner-friendly labels |
| **Timeline** | Status changes only (no internal notes) |
| **Employee names** | ❌ Hidden |
| **Internal notes** | ❌ Hidden |
| **Builder commission** | ❌ Hidden |
| **Partner commission** | ✅ Visible (own) + link to PP-05 |
| **Documents** | ❌ Hidden |
| **Cancellation info** | ✅ Visible (category, reason, date) |
| **Clawback info** | ✅ Visible |
| **Attribution lock** | ✅ Visible (read-only) |
| **Filters** | Search, status, project, commission status, date range |
| **Pagination** | 20/page, newest first |
| **Export** | ❌ Not available |

---

