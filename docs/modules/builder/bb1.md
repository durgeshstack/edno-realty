 RESPONSIBILITY-BB-01 — Builder Dashboard

**Sequence:** BB-01 (Builder Portal #1)  
**Role:** Builder (external entity — single login)  
**Depends on:** #1 Auth, #7 Builder Onboarding, #9 Project Approval, #10 Inventory Verification, #11 Booking Verification, #13 Builder Commission  
**Blocks:** Main landing screen for builder

---

## 1. OVERVIEW

Builder ka main landing screen — **own business ka snapshot**. Sab data auto-filtered to own builder (`builder_id = currentUser.builder_id`).

**Core principle:**
- **Auto-scoped to own builder** — no builder filter
- **Own data only** — projects, inventory, bookings, commission
- **No other builders' data**
- **No partner/lead data** — builder sees booking info needed for confirmation only
- **No customer contact** — booking-level customer info only
- **Real API calls** — dynamic data
- **Manual refresh** — no polling
- **Redis cache** with TTL

**What Builder sees:**
- Total projects, published, pending approval, rejected, draft
- Total units, available, booked, sold, blocked
- Total bookings, pending confirmation, confirmed
- Builder commission: expected, received, pending
- Pending actions: projects pending approval, bookings pending confirmation
- Recent activity (own bookings, project approvals, commission receipts)
- Recent bookings (pending confirmation)
- Mapped cities

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Builder login (email + password + 2FA mandatory)
- [ ] #7 Builder Onboarding complete — builder active + password set + 2FA
- [ ] Builder has ≥1 active city mapping (`builder_city_mappings`)
- [ ] #9 Project Approval complete — projects exist
- [ ] #10 Inventory Verification complete — units exist
- [ ] #11 Booking Verification complete — bookings exist
- [ ] #13 Builder Commission complete — builder_commissions records
- [ ] Redis cache configured

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own builder** (`builder_id = currentUser.builder_id`) |
| D-2 | Refresh | **Manual** — Refresh button, no polling |
| D-3 | Date range | Default: current month; max **2 years** |
| D-4 | Delta % | **Yes** — previous period comparison |
| D-5 | Activity feed | **Last 10 events** (own) |
| D-6 | Pending bookings widget | **Top 5** (pending confirmation — actionable) |
| D-7 | Export | **❌ Not available** |
| D-8 | Cache TTL | **60s–5min** |
| D-9 | Partner info | **❌ Hidden** — no partner name/code |
| D-10 | Customer contact | **Booking-level only** — name + mobile in booking detail |
| D-11 | Lead info | **❌ Hidden** — no lead source/details |
| D-12 | Mapped cities widget | **Visible** (read-only) |
| D-13 | Commission widget | **View only** — expected, received, pending |
| D-14 | Pending actions CTA | **Clickable** → relevant module |

---

## 4. SCOPE

### ✅ IN SCOPE

- Dashboard with 6 widget sections (builder-scoped)
- Date range filter (only)
- Delta % vs previous period
- Manual refresh
- Recent activity feed (last 10)
- Pending bookings widget (top 5 — actionable)
- Pending actions widget (projects + bookings + inventory)
- Commission summary widget
- KPI cards (6)
- Mapped cities widget
- Redis caching

### ❌ OUT OF SCOPE

- Builder filter (auto-scoped)
- City filter (mapped cities shown as info)
- Other builders' data
- Partner/lead info — hidden
- Customer contact beyond booking
- Financial reports (Accountant only)
- Export (no dashboard export for builder)
- Real-time polling — Phase 2

---

## 5. DASHBOARD LAYOUT
┌──────────────────────────────────────────────────────────────────────┐
│ Builder Dashboard · ABC Developers · BLD0001 │
│ [Date Range: This Month ▾] [Refresh] [Last updated: 2 min ago] │
├──────────────────────────────────────────────────────────────────────┤
│ │
│ ROW 1 — KPI CARDS (6 cards) │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │Projects│ │Units │ │Bookings│ │Pending │ │Commission│ │Commission│
│ │ 3 │ │ 180 │ │ 45 │ │Confirm.│ │ Received │ │ Pending │
│ │ │ │ │ │ │ │ 5 │ │ ₹54L │ │ ₹12L │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│ │
│ ROW 2 — PENDING ACTIONS + COMMISSION SUMMARY │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ PENDING ACTIONS │ │ COMMISSION SUMMARY │ │
│ │ • Projects pending: 2 │ │ Expected: ₹66,00,000 │ │
│ │ • Bookings pending: 5 │ │ Received: ₹54,00,000 │ │
│ │ • Inventory pending: 15 │ │ Pending: ₹12,00,000 │ │
│ │ │ │ │ │
│ │ [View Pending →] │ │ [View Commission →] │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 3 — PENDING BOOKING CONFIRMATIONS (Top 5) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ PENDING CONFIRMATION (5) │ │
│ │ • BOOK-2026-0001 · Rahul Sharma · A-101 · Green Valley │ │
│ │ ₹45,00,000 · Auto-cancel in 6 days · [Confirm] [Reject] │ │
│ │ • BOOK-2026-0002 · Priya Singh · B-205 · Skyline │ │
│ │ ₹62,00,000 · Auto-cancel in 5 days · [Confirm] [Reject] │ │
│ │ ... │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 4 — PROJECT STATUS + INVENTORY STATUS │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ PROJECT STATUS │ │ INVENTORY STATUS │ │
│ │ Published: 1 │ │ Available: 120 │ │
│ │ Pending Approval: 1 │ │ Booked: 40 │ │
│ │ Draft: 1 │ │ Sold: 20 │ │
│ │ Rejected: 0 │ │ Blocked: 0 │ │
│ │ Archived: 0 │ │ On Hold: 0 │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 5 — MAPPED CITIES + ACTIVITY FEED │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ MAPPED CITIES (2) │ │ RECENT ACTIVITY (last 10) │ │
│ │ • Jaipur (RJ) │ │ • Booking BOOK-0001 created │ │
│ │ • Delhi (DL) │ │ (2 min ago) │ │
│ │ │ │ • Project Green Valley │ │
│ │ │ │ approved (1 hour ago) │ │
│ │ │ │ • Commission received ₹2.5L │ │
│ │ │ │ (2 hours ago) │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
└──────────────────────────────────────────────────────────────────────┘

text

---

## 6. FILTERS

**Only 2 filters:**

| Filter | Type | Default | Notes |
|---|---|---|---|
| **Date Range** | Preset + custom | This Month | Max 2 years |
| **Refresh** | Button | — | Bypass cache |

**URL persistence:**
/partner/dashboard?from=2026-12-01&to=2026-12-31

text

**Wait — Builder Portal URL:** `/builder/dashboard?from=...&to=...`

---

## 7. WIDGET SPECIFICATIONS

### A. KPI Cards (6 cards)

**All queries auto-filtered by `builder_id = :builderId`:**

| Card | SQL |
|---|---|
| **Projects** | `COUNT(*) FROM projects WHERE builder_id = :builderId AND deleted_at IS NULL` |
| **Units** | `COUNT(*) FROM units u JOIN projects p ON p.id = u.project_id WHERE p.builder_id = :builderId AND u.deleted_at IS NULL` |
| **Bookings** | `COUNT(*) FROM bookings b JOIN projects p ON p.id = b.project_id WHERE p.builder_id = :builderId AND b.status IN ('builder_confirmed','crm_verified','confirmed') AND b.booking_date BETWEEN :from AND :to` |
| **Pending Confirmation** | `COUNT(*) FROM bookings b JOIN projects p ON p.id = b.project_id WHERE p.builder_id = :builderId AND b.status = 'pending'` |
| **Commission Received** | `COALESCE(SUM(received_amount), 0) FROM builder_commissions WHERE builder_id = :builderId AND status = 'received' AND received_date BETWEEN :from AND :to` |
| **Commission Pending** | `COALESCE(SUM(expected_amount - received_amount), 0) FROM builder_commissions WHERE builder_id = :builderId AND status IN ('pending', 'partial')` |

**Delta calculation:** vs previous period (same length).

---

### B. Pending Actions Widget

| Action | Query | Link |
|---|---|---|
| Projects pending approval | `COUNT(*) FROM projects WHERE builder_id = :builderId AND status IN ('pending_approval', 'rejected')` | `/builder/projects?status=pending_approval,rejected` |
| Bookings pending confirmation | `COUNT(*) FROM bookings b JOIN projects p ON p.id = b.project_id WHERE p.builder_id = :builderId AND b.status = 'pending'` | `/builder/bookings?status=pending` |
| Inventory pending verification | `COUNT(*) FROM unit_change_requests ucr JOIN projects p ON p.id = ucr.project_id WHERE p.builder_id = :builderId AND ucr.status = 'pending'` | `/builder/inventory?status=pending` |

**Click each → filtered list**

---

### C. Pending Bookings Widget (Top 5 — actionable)

**Top 5 pending bookings needing builder confirmation:**

```sql
SELECT
    b.id, b.booking_code, b.booking_date,
    b.booking_amount, b.total_value, b.agreement_value,
    b.builder_action_deadline,
    c.first_name || ' ' || c.last_name AS customer_name,
    p.name AS project_name,
    u.unit_number, u.unit_type
FROM bookings b
JOIN customers c ON c.id = b.customer_id
JOIN projects p ON p.id = b.project_id
JOIN units u ON u.id = b.unit_id
WHERE p.builder_id = :builderId
  AND b.status = 'pending'
ORDER BY b.builder_action_deadline ASC
LIMIT 5;
Display per row:

Booking code

Customer name

Unit (number + type)

Project name

Total value

Days until auto-cancel (countdown)

[Confirm] + [Reject] buttons (quick action)

Behavior:

Click "Confirm" → opens confirm modal (or direct confirm)

Click "Reject" → opens reject modal (reason optional)

Click row → /builder/bookings/:id

Days until auto-cancel: Computed from builder_action_deadline - NOW(). If < 2 days → red highlight.

D. Project Status Widget
Counts by project status:

Status	Count
Published	COUNT(*) WHERE status = 'published'
Pending Approval	COUNT(*) WHERE status = 'pending_approval'
Draft	COUNT(*) WHERE status = 'draft'
Rejected	COUNT(*) WHERE status = 'rejected'
Archived	COUNT(*) WHERE status = 'archived'
Display: 5 counts with status badges. Click → filtered project list.

E. Inventory Status Widget
Unit counts by status (own projects):

Status	Count
Available	COUNT(*) WHERE status = 'available' AND deleted_at IS NULL
Booked	COUNT(*) WHERE status = 'booked'
Sold	COUNT(*) WHERE status = 'sold'
Blocked	COUNT(*) WHERE status = 'blocked'
On Hold	COUNT(*) WHERE status = 'on_hold'
Display: 5 counts. Click → filtered inventory list.

F. Commission Summary Widget
Value	SQL
Expected (all-time)	SUM(expected_amount) FROM builder_commissions WHERE builder_id = :builderId
Received (all-time)	SUM(received_amount) FROM builder_commissions WHERE builder_id = :builderId AND status = 'received'
Pending	SUM(expected_amount - received_amount) FROM builder_commissions WHERE builder_id = :builderId AND status IN ('pending', 'partial')
Reversed	SUM(expected_amount) FROM builder_commissions WHERE builder_id = :builderId AND status = 'reversed'
Note: Commission summary is all-time (not date-filtered). KPI cards show period-wise data; summary widget shows all-time.

Link: "View Commission →" → /builder/commission

G. Mapped Cities Widget
List of active mapped cities:

sql
SELECT c.id, c.name AS city_name, c.state AS state_name
FROM builder_city_mappings bcm
JOIN cities c ON c.id = bcm.city_id
WHERE bcm.builder_id = :builderId
  AND bcm.status = 'active'
  AND c.status = 'active'
ORDER BY c.name;
Display: City name + state badge. No actions.

H. Activity Feed (Last 10 events)
Sources (own only):

Event Type	Source
project_submitted	projects WHERE builder_id = :builderId AND status = 'pending_approval'
project_approved	projects WHERE builder_id = :builderId AND status = 'published'
project_rejected	projects WHERE builder_id = :builderId AND status = 'rejected'
booking_created	bookings WHERE project_id IN (projects of builder)
booking_confirmed	bookings WHERE status = 'confirmed'
booking_cancelled	bookings WHERE status IN ('cancelled', 'auto_cancelled')
commission_received	builder_commissions WHERE status = 'received'
commission_reversed	builder_commissions WHERE status = 'reversed'
Merge + sort by timestamp DESC → LIMIT 10

Response item:

json
{
  "type": "booking_created",
  "title": "New booking: BOOK-2026-0001",
  "description": "Green Valley Residency · A-101 · ₹45,00,000",
  "timestamp": "2026-12-24T10:00:00Z",
  "link": "/builder/bookings/100",
  "icon": "check-circle"
}
Note: No partner/customer name in activity feed (just booking code + unit info). Customer name visible in booking detail.

8. API ENDPOINTS
#	Method	Endpoint	Purpose	Cache TTL
1	GET	/api/builder/dashboard/summary	KPI cards + pending actions + commission	60s
2	GET	/api/builder/dashboard/pending-bookings	Top 5 pending bookings	30s
3	GET	/api/builder/dashboard/project-status	Project status counts	5m
4	GET	/api/builder/dashboard/inventory-status	Inventory status counts	5m
5	GET	/api/builder/dashboard/mapped-cities	Mapped cities	5m
6	GET	/api/builder/dashboard/activity-feed	Last 10 events	30s
Common query params:

text
from=YYYY-MM-DD              (required, default current month start)
to=YYYY-MM-DD                (required, default today)
bypass_cache=true|false      (optional, default false)
Role scoping: Middleware auto-filters by builder_id = currentUser.builder_id

9. REQUEST / RESPONSE EXAMPLES
Example 1: /summary
Request:

http
GET /api/builder/dashboard/summary?from=2026-12-01&to=2026-12-31
Authorization: Bearer <builder_token>
Response:

json
{
  "builder": {
    "id": 1,
    "builder_code": "BLD0001",
    "name": "ABC Developers",
    "type": "national"
  },
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "previous_period": { "from": "2026-10-31", "to": "2026-11-30" }
  },
  "kpi": {
    "total_projects": { "total": 3, "previous_total": 3, "delta_percent": 0 },
    "total_units": { "total": 180, "previous_total": 180, "delta_percent": 0 },
    "total_bookings": { "total": 45, "previous_total": 40, "delta_percent": 12.50 },
    "pending_confirmation": { "total": 5, "previous_total": 3, "delta_percent": 66.67 },
    "commission_received": { "total": 5400000, "previous_total": 4800000, "delta_percent": 12.50 },
    "commission_pending": { "total": 1200000, "previous_total": 1000000, "delta_percent": 20.00 }
  },
  "pending_actions": {
    "projects_pending_approval": 2,
    "bookings_pending_confirmation": 5,
    "inventory_pending_verification": 15
  },
  "commission_summary": {
    "expected_all_time": 6600000,
    "received_all_time": 5400000,
    "pending": 1200000,
    "reversed": 0
  },
  "generated_at": "2026-12-24T10:00:00Z",
  "cache_ttl_seconds": 60,
  "refreshed_manually": false
}
Example 2: /pending-bookings
Response:

json
{
  "bookings": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "customer": { "name": "Rahul Sharma" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "unit": { "unit_number": "A-101", "unit_type": "2 BHK" },
      "booking_date": "2026-12-24",
      "total_value": 4500000,
      "agreement_value": 4450000,
      "builder_action_deadline": "2026-12-31T10:00:00Z",
      "days_until_auto_cancel": 7
    },
    {
      "id": 101,
      "booking_code": "BOOK-2026-0002",
      "customer": { "name": "Priya Singh" },
      "project": { "id": 26, "name": "Skyline Towers" },
      "unit": { "unit_number": "B-205", "unit_type": "3 BHK" },
      "booking_date": "2026-12-25",
      "total_value": 6200000,
      "agreement_value": 6100000,
      "builder_action_deadline": "2026-12-30T10:00:00Z",
      "days_until_auto_cancel": 6
    }
  ],
  "total": 5
}
Note: Customer name visible (booking-level info needed for confirmation). No mobile in this list view (only in detail).

Example 3: /project-status
Response:

json
{
  "counts": {
    "published": 1,
    "pending_approval": 1,
    "draft": 1,
    "rejected": 0,
    "archived": 0
  },
  "total": 3
}
Example 4: /inventory-status
Response:

json
{
  "counts": {
    "available": 120,
    "booked": 40,
    "sold": 20,
    "blocked": 0,
    "on_hold": 0
  },
  "total": 180
}
Example 5: /mapped-cities
Response:

json
{
  "cities": [
    { "id": 1, "name": "Jaipur", "state_code": "RJ" },
    { "id": 2, "name": "Delhi", "state_code": "DL" }
  ]
}
Example 6: /activity-feed
Response:

json
{
  "events": [
    {
      "type": "booking_created",
      "title": "New booking: BOOK-2026-0001",
      "description": "Green Valley Residency · A-101 · ₹45,00,000",
      "timestamp": "2026-12-24T10:00:00Z",
      "link": "/builder/bookings/100",
      "icon": "check-circle"
    },
    {
      "type": "project_approved",
      "title": "Project approved: Green Valley Residency",
      "description": "PRJ0025 · Jaipur",
      "timestamp": "2026-12-21T10:00:00Z",
      "link": "/builder/projects/25",
      "icon": "check"
    },
    {
      "type": "commission_received",
      "title": "Commission received: ₹1,78,000",
      "description": "BOOK-2026-0001 · NEFT-20261220-0001",
      "timestamp": "2026-12-20T10:00:00Z",
      "link": "/builder/commission/50",
      "icon": "dollar-sign"
    },
    {
      "type": "booking_cancelled",
      "title": "Booking cancelled: BOOK-2026-0003",
      "description": "Reason: Customer backed out",
      "timestamp": "2026-12-18T10:00:00Z",
      "link": "/builder/bookings/101",
      "icon": "x-circle"
    }
  ],
  "total": 10
}
10. FRONTEND SCREENS
Screen 1: Builder Dashboard
URL: /builder/dashboard

Features:

Top bar: Builder name + code, Date range filter, Refresh button, "Last updated" indicator

6 KPI cards (with delta %)

Pending actions widget (3 counts + links)

Commission summary widget (expected, received, pending, reversed)

Pending bookings widget (top 5 with quick Confirm/Reject)

Project status widget (5 counts)

Inventory status widget (5 counts)

Mapped cities widget

Activity feed widget (last 10 events)

Behavior:

On load → fetch all 6 endpoints in parallel

Date change → re-fetch all 6

Refresh → re-fetch with ?bypass_cache=true

All clicks → drill-down to modules

Quick Confirm/Reject → opens respective modal

Empty states:

No projects → "You haven't created any projects yet" + "Create Project" CTA

No bookings → "No bookings yet"

No pending bookings → "All caught up! No pending confirmations." 🎉

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own builder	Backend middleware
BR-2	No builder filter shown	Frontend
BR-3	Date range max 2 years	Validation
BR-4	Delta % vs previous period	Backend
BR-5	Manual refresh bypasses cache	bypass_cache=true
BR-6	Cache TTL — 60s to 5min	Redis
BR-7	Activity feed — last 10 events (own)	Backend
BR-8	Pending bookings — top 5 (by deadline)	Backend
BR-9	Partner info NOT visible	Backend filter
BR-10	Lead info NOT visible	Backend filter
BR-11	Customer name visible in pending bookings	Backend (booking-level)
BR-12	Customer mobile only in detail	Backend (list masked)
BR-13	Mapped cities — active only	Backend
BR-14	Commission summary all-time	Backend
BR-15	KPI cards date-range filtered	Backend
BR-16	Drill-down links correct	Frontend
BR-17	Empty state friendly message	Frontend
BR-18	No export	No export endpoint
BR-19	Days until auto-cancel computed	Backend
BR-20	Quick Confirm/Reject from dashboard	Frontend → modal → API
12. AUDIT LOG EVENTS
None — dashboard views are not logged (read-only dashboard).

Note: Quick Confirm/Reject from dashboard → logs to audit log (as booking actions).

13. UI STATES
Loading states
KPI cards skeleton (6)

Pending actions skeleton

Commission summary skeleton

Pending bookings skeleton

Project/inventory status skeleton

Activity feed skeleton

Refresh spinner

Empty states
State	Display
No projects	"You haven't created any projects yet" + "Create Project" CTA
No bookings	"No bookings yet"
No pending bookings	"All caught up! No pending confirmations." 🎉
No commission	"No commission yet"
No activity	"No recent activity"
No mapped cities	"No cities mapped. Contact Super Admin."
Error states
API error → toast + retry

Cache failure → fallback to DB

Widget-level error boundary — one fails, others render

401 (session expired) → redirect to login

Success states
Refresh complete → toast "Data refreshed"

Quick confirm → toast "Booking confirmed"

Quick reject → toast "Booking rejected"

14. ACCEPTANCE CRITERIA
Dashboard Load
□ Dashboard loads < 2 sec (with cache)
□ Builder name + code shown in header
□ All 6 KPI cards show correct counts + delta %
□ Pending actions widget shows 3 counts
□ Commission summary shows expected/received/pending/reversed
□ Pending bookings widget shows top 5 (with days countdown)
□ Project status widget shows 5 counts
□ Inventory status widget shows 5 counts
□ Mapped cities widget shows active cities
□ Activity feed shows last 10 events
Filters
□ Date range filter works (default: current month)
□ Date range max 2 years enforced
□ Refresh button bypasses cache
□ "Last updated" shows correctly
□ Filter state in URL
Data Scoping
□ All data filtered to own builder
□ No other builders' data visible
□ No partner/lead info visible
□ Customer mobile masked in list views
Quick Actions
□ Pending bookings "Confirm" button works
□ Pending bookings "Reject" button works
□ Days until auto-cancel countdown correct
□ Red highlight if < 2 days
Drill-downs
□ KPI card click → correct module
□ Pending action click → filtered list
□ Pending booking click → booking detail
□ Project status click → projects filtered
□ Inventory status click → inventory filtered
□ Activity item click → relevant entity
General
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/builder/dashboard/summary — KPI + pending actions + commission
□ GET /api/builder/dashboard/pending-bookings — top 5
□ GET /api/builder/dashboard/project-status
□ GET /api/builder/dashboard/inventory-status
□ GET /api/builder/dashboard/mapped-cities
□ GET /api/builder/dashboard/activity-feed
□ Builder scope middleware (builder_id = currentUser.builder_id)
□ Redis cache with TTL per widget
□ Cache bypass (bypass_cache=true)
□ Previous period calculation
□ Delta % calculation
□ Activity feed merge + sort + limit 10
□ Days-until-auto-cancel computation
□ Data filtering (hide partner/lead info)
□ Customer mobile masked in pending bookings list
□ Date range validation (max 2 years)
Frontend
□ Dashboard page component
□ Date range filter
□ Refresh button + last updated indicator
□ 6 KPI cards with delta display
□ Pending actions widget
□ Commission summary widget
□ Pending bookings widget (with quick actions)
□ Project status widget
□ Inventory status widget
□ Mapped cities widget
□ Activity feed component
□ Quick confirm/reject modals
□ Days countdown display
□ Drill-down links
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ URL persistence
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-BB-01

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-BB-01-Builder-Dashboard.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-filtered to own builder (`builder_id`) |
| **KPI cards** | 6 cards (projects, units, bookings, pending confirmation, commission received, commission pending) |
| **Pending actions** | Projects + bookings + inventory |
| **Pending bookings** | Top 5 with quick Confirm/Reject |
| **Commission summary** | All-time (expected, received, pending, reversed) |
| **Activity feed** | Last 10 events (own) |
| **Partner/lead info** | ❌ Hidden |
| **Customer info** | Booking-level (name + masked mobile) |
| **Filters** | Date range only (max 2 years) |
| **Refresh** | Manual (bypass cache) |
| **Export** | ❌ Not available |

---

