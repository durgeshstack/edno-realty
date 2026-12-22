# RESPONSIBILITY-CA-01 — City Admin Dashboard

**Sequence:** CA-01 (City Admin #1)  
**Role:** City Admin  
**Depends on:** #1 Auth, #5 City Admin Creation, #3 Cities, all CA modules  
**Blocks:** Nothing — dashboard is read/analytics layer

---

## 1. OVERVIEW

City Admin ka main landing screen — **own city ka complete snapshot**. Super Admin dashboard ka city-scoped version. Sab data auto-filtered to own city. City Admin apne city ke operations monitor kar sakta hai — leads, bookings, team performance, pending actions, alerts.

**Core principle:**
- **Auto-scoped to own city** — no city filter needed
- **Own city team performance** — Call Center + Sales teams
- **Pending actions** — projects, inventory, bookings, duplicate leads
- **Real API calls** — dynamic data from DB
- **Manual refresh** — no polling
- **Redis cache** with TTL (same as Super Admin)

---

## 2. PREREQUISITES

- [ ] Auth complete — City Admin login kar sakta hai
- [ ] #5 City Admin Creation complete — city_admin_id assigned
- [ ] #3 Cities setup complete — city exists + active
- [ ] #4 Roles & Permissions complete — `city_admin` role configured
- [ ] Employee Management (CA-02) complete — team exists
- [ ] Leads (CA-03), Site Visits (CA-04), Bookings (CA-05) complete
- [ ] Project Approval (CA-07), Inventory Verification (CA-08) complete
- [ ] Redis cache configured
- [ ] Materialized views created (from Super Admin #2)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city** — no city filter |
| D-2 | Refresh | **Manual** — Refresh button, no polling |
| D-3 | Date range | Default: current month; max **2 years** |
| D-4 | Delta % | **Yes** — previous period comparison |
| D-5 | Activity feed | **Last 20 events** (own city) |
| D-6 | Top partners | **Top 5** (own city only) |
| D-7 | Top employees | **Top 5** (own city team) |
| D-8 | Export | **PDF + Excel** (full dashboard + per-widget) |
| D-9 | Cache TTL | Same as Super Admin (60s–5min) |
| D-10 | Alerts | Own city alerts only |

---

## 4. SCOPE

### ✅ IN SCOPE

- Dashboard with 10 widget sections (city-scoped)
- Date range filter (only — city filter removed)
- Delta % vs previous period
- Manual refresh (bypass cache)
- Export PDF + Excel
- Drill-down links to modules
- Team performance widget
- Pending actions widget
- Alerts widget (own city)
- Redis caching

### ❌ OUT OF SCOPE

- City filter (auto-scoped)
- Multi-city comparison
- Financial reports (Accountant only)
- Super Admin-only widgets
- Partner payout/clawback widgets
- Real-time polling — Phase 2
- Scheduled email reports — Phase 2

---

## 5. DASHBOARD LAYOUT
┌──────────────────────────────────────────────────────────────────────┐
│ City Admin Dashboard · Jaipur │
│ [Date Range: This Month ▾] [Refresh] [Last updated: 2 min ago] │
│ [Export ▾] │
├──────────────────────────────────────────────────────────────────────┤
│ │
│ ROW 1 — KPI CARDS (5 cards) │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │Leads │ │Site │ │Bookings│ │Partners│ │Customers│ │
│ │ 2,400 │ │ Visits │ │ 140 │ │ 15 │ │ 1,250 │ │
│ │ +12.5% │ │ 320 │ │ +8.3% │ │ +5.0% │ │ +10.2% │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│ │
│ ROW 2 — LEAD FUNNEL + COMMISSION VIEW │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ LEAD FUNNEL (own city) │ │ COMMISSION VIEW │ │
│ │ 2,400 → 2,100 → 900 │ │ Builder Received: ₹22,00,000 │ │
│ │ → 320 → 140 → 120 │ │ Partner Payable: ₹8,80,000 │ │
│ │ Conversion: 5.83% │ │ Partner Paid: ₹5,00,000 │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 3 — TEAM PERFORMANCE + TOP PARTNERS │
│ ┌────────────────────────────┐ ┌────────────────────────────┐ │
│ │ TOP EMPLOYEES (own team) │ │ TOP PARTNERS (own city) │ │
│ │ Top 5 by bookings │ │ Top 5 by bookings │ │
│ └────────────────────────────┘ └────────────────────────────┘ │
│ │
│ ROW 4 — PROJECT PERFORMANCE + PENDING ACTIONS │
│ ┌────────────────────────────┐ ┌────────────────────────────┐ │
│ │ PROJECT PERFORMANCE │ │ PENDING ACTIONS │ │
│ │ Top 5 projects by leads │ │ Projects pending: 3 │ │
│ │ │ │ Inventory pending: 15 │ │
│ │ │ │ Bookings pending: 5 │ │
│ │ │ │ Duplicate leads: 3 │ │
│ └────────────────────────────┘ └────────────────────────────┘ │
│ │
│ ROW 5 — ACTIVITY FEED (last 20 events) │
│ ┌─────────────────────────────────────────────────────────────┐ │
│ │ • Booking verified: BOOK-2026-0001 (2 min ago) │ │
│ │ • Project approved: Green Valley (1 hour ago) │ │
│ │ • Partner approved: Sharma Properties (2 hours ago) │ │
│ └─────────────────────────────────────────────────────────────┘ │
│ │
└──────────────────────────────────────────────────────────────────────┘

text

---

## 6. FILTERS

**Only 2 filters (city is fixed):**

| Filter | Type | Default | Notes |
|---|---|---|---|
| **Date Range** | Preset + custom | This Month | Max 2 years |
| **Refresh** | Button | — | Bypass cache |

**Removed from Super Admin:**
- ❌ City filter (auto-scoped to own city)
- ❌ Builder filter (removed — too narrow for city view)
- ❌ Project filter (removed — project performance widget shows top 5)
- ❌ Source filter (removed — lead funnel already complete)

**URL persistence:**
/dashboard?from=2026-12-01&to=2026-12-31

text

---

## 7. WIDGET SPECIFICATIONS

### A. KPI Cards (5 cards)

| Card | SQL (auto-filtered by `city_id = :currentCityId`) |
|---|---|
| **Leads** | `COUNT(*) FROM leads WHERE city_id = :cityId AND deleted_at IS NULL AND created_at BETWEEN :from AND :to` |
| **Site Visits** | `COUNT(*) FROM site_visits sv JOIN leads l ON l.id = sv.lead_id WHERE l.city_id = :cityId AND sv.scheduled_date BETWEEN :from AND :to` |
| **Bookings** | `COUNT(*) FROM bookings b JOIN projects p ON p.id = b.project_id WHERE p.city_id = :cityId AND b.booking_date BETWEEN :from AND :to AND b.status = 'confirmed'` |
| **Partners** | `COUNT(*) FROM partner_city_mappings WHERE city_id = :cityId AND status = 'active'` |
| **Customers** | `COUNT(*) FROM customers WHERE city_id = :cityId AND deleted_at IS NULL AND created_at BETWEEN :from AND :to` |

**Delta %:** Same as Super Admin — `(current - previous) / previous * 100`

---

### B. Lead Funnel (Own City)

**6 stages** — same as Super Admin but filtered by `city_id = :cityId`:

| Stage | Status values |
|---|---|
| Total Leads | All |
| Assigned | `assigned, first_call_completed, interested, follow_up, site_visit_scheduled, site_visit_completed, booking_completed, booking_verified` |
| Interested | `interested, follow_up, site_visit_scheduled, site_visit_completed, booking_completed, booking_verified` |
| Site Visit | `site_visit_scheduled, site_visit_completed, booking_completed, booking_verified` |
| Booking | `booking_completed, booking_verified` |
| Verified | `booking_verified` |

**Conversion %** — same calculation as Super Admin

**Delta per stage** — vs previous period

---

### C. Commission View (Own City — Read Only)

| Value | SQL |
|---|---|
| Builder Received | `SUM(bc.received_amount) FROM builder_commissions bc JOIN bookings b ON b.id = bc.booking_id JOIN projects p ON p.id = b.project_id WHERE p.city_id = :cityId AND bc.status = 'received' AND bc.received_date BETWEEN :from AND :to` |
| Partner Payable | `SUM(pc.total_amount) FROM partner_commissions pc JOIN bookings b ON b.id = pc.booking_id JOIN projects p ON p.id = b.project_id WHERE p.city_id = :cityId AND pc.status = 'payable'` |
| Partner Paid | Same but `status = 'paid'` |

**Note:** City Admin can **view** commission but not modify. No action buttons.

---

### D. Top Employees (Own City Team)

**Top 5 employees by bookings** (own city team only)

```sql
SELECT
    u.id,
    u.first_name || ' ' || u.last_name AS name,
    u.role_slug,
    COUNT(b.id) AS bookings,
    COUNT(sv.id) AS site_visits
FROM users u
LEFT JOIN bookings b ON b.sales_exec_id = u.id
LEFT JOIN site_visits sv ON sv.assigned_sales_executive = u.id
WHERE u.city_id = :cityId
  AND u.role_category = 'internal'
  AND u.status = 'active'
  AND u.deleted_at IS NULL
  AND b.booking_date BETWEEN :from AND :to
GROUP BY u.id, u.first_name, u.last_name, u.role_slug
ORDER BY bookings DESC
LIMIT 5;
Click: → /admin/employees/:id

E. Top Partners (Own City — Read Only)
Top 5 partners by bookings (mapped to own city only)

sql
SELECT
    p.id,
    p.name AS partner_name,
    COUNT(b.id) AS bookings,
    COALESCE(SUM(pc.total_amount), 0) AS commission
FROM partners p
JOIN partner_city_mappings pcm ON pcm.partner_id = p.id AND pcm.city_id = :cityId
LEFT JOIN bookings b ON b.partner_id = p.id
LEFT JOIN partner_commissions pc ON pc.partner_id = p.id
WHERE p.status = 'approved'
  AND p.deleted_at IS NULL
GROUP BY p.id, p.name
ORDER BY bookings DESC
LIMIT 5;
Click: → /admin/partners/:id (view only page)

F. Project Performance (Own City — Top 5)
Top 5 projects by leads (own city only)

sql
SELECT
    p.id,
    p.name,
    COUNT(l.id) AS leads,
    COUNT(b.id) AS bookings
FROM projects p
LEFT JOIN leads l ON l.project_id = p.id AND l.deleted_at IS NULL AND l.created_at BETWEEN :from AND :to
LEFT JOIN bookings b ON b.project_id = p.id AND b.booking_date BETWEEN :from AND :to AND b.status = 'confirmed'
WHERE p.city_id = :cityId
  AND p.status = 'published'
  AND p.deleted_at IS NULL
GROUP BY p.id, p.name
ORDER BY leads DESC
LIMIT 5;
G. Pending Actions (Own City — Actionable)
Action	Query	Link
Projects pending approval	COUNT(*) FROM projects WHERE city_id = :cityId AND status = 'pending_approval'	/admin/projects/approval-queue
Inventory pending verification	COUNT(*) FROM unit_change_requests ucr JOIN projects p ON p.id = ucr.project_id WHERE p.city_id = :cityId AND ucr.status = 'pending'	/admin/inventory/verification-queue
Bookings pending CRM verify	COUNT(*) FROM bookings b JOIN projects p ON p.id = b.project_id WHERE p.city_id = :cityId AND b.status = 'builder_confirmed'	/admin/bookings/verification-queue
Duplicate leads pending	COUNT(*) FROM leads WHERE city_id = :cityId AND duplicate_status = 'pending_review'	/admin/leads/duplicate-queue
SLA breached leads	COUNT(*) FROM lead_assignments la JOIN leads l ON l.id = la.lead_id WHERE l.city_id = :cityId AND la.sla_breached = true AND l.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified')	/admin/leads?sla_breached=true
Each pending action = clickable → filtered list

H. Activity Feed (Last 20 Events — Own City)
Sources (filtered to own city):

Event	Source
Partner approved	partners WHERE status='approved' AND partner_city_mappings.city_id = :cityId
Project approved	projects WHERE status='published' AND city_id = :cityId
Booking verified	bookings WHERE status IN ('builder_confirmed','crm_verified','confirmed') AND project_id IN (SELECT id FROM projects WHERE city_id = :cityId)
Inventory verified	unit_change_requests WHERE status='verified' AND project_id IN (SELECT id FROM projects WHERE city_id = :cityId)
Lead submitted	leads WHERE city_id = :cityId AND created_at > NOW() - INTERVAL '7 days'
Builder commission received	builder_commissions WHERE status='received' AND project_id IN (SELECT id FROM projects WHERE city_id = :cityId)
Merge + sort by timestamp DESC → LIMIT 20

I. Alerts Widget (5 types — Own City)
Alert	Query	Link
Projects pending approval	COUNT(*) FROM projects WHERE city_id = :cityId AND status = 'pending_approval'	/admin/projects/approval-queue
Inventory pending verification	COUNT(*) FROM unit_change_requests ucr JOIN projects p ON p.id = ucr.project_id WHERE p.city_id = :cityId AND ucr.status = 'pending'	/admin/inventory/verification-queue
Bookings pending CRM verify	COUNT(*) FROM bookings b JOIN projects p ON p.id = b.project_id WHERE p.city_id = :cityId AND b.status = 'builder_confirmed'	/admin/bookings/verification-queue
Duplicate leads	COUNT(*) FROM leads WHERE city_id = :cityId AND duplicate_status = 'pending_review'	/admin/leads/duplicate-queue
SLA breached leads	COUNT(*) FROM lead_assignments la JOIN leads l ON l.id = la.lead_id WHERE l.city_id = :cityId AND la.sla_breached = true AND l.status NOT IN (...)	/admin/leads?sla_breached=true
8. API ENDPOINTS
#	Method	Endpoint	Purpose	Cache
1	GET	/api/dashboard/city-admin/summary	KPI cards + alerts + filters	60s
2	GET	/api/dashboard/city-admin/lead-funnel	Funnel data	60s
3	GET	/api/dashboard/city-admin/commission	Commission view	60s
4	GET	/api/dashboard/city-admin/top-employees	Top 5 employees	5m
5	GET	/api/dashboard/city-admin/top-partners	Top 5 partners	5m
6	GET	/api/dashboard/city-admin/project-performance	Top 5 projects	5m
7	GET	/api/dashboard/city-admin/pending-actions	Pending counts	60s
8	GET	/api/dashboard/city-admin/activity-feed	Last 20 events	30s
9	GET	/api/dashboard/city-admin/export/pdf	Full dashboard PDF	—
10	GET	/api/dashboard/city-admin/export/excel	Full dashboard Excel	—
Common query params:

text
from=YYYY-MM-DD              (required, default current month start)
to=YYYY-MM-DD                (required, default today)
bypass_cache=true|false      (optional, default false)
Role scoping: Middleware auto-filters by currentUser.city_id

9. REQUEST / RESPONSE EXAMPLES
Example: /summary
Request:

http
GET /api/dashboard/city-admin/summary?from=2026-12-01&to=2026-12-31
Authorization: Bearer <token>
Response:

json
{
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "previous_period": { "from": "2026-10-31", "to": "2026-11-30" }
  },
  "kpi": {
    "leads": { "total": 2400, "previous_total": 2133, "delta_percent": 12.52 },
    "site_visits": { "total": 320, "previous_total": 290, "delta_percent": 10.34 },
    "bookings": { "total": 140, "previous_total": 129, "delta_percent": 8.53 },
    "partners": { "total": 15, "previous_total": 14, "delta_percent": 7.14 },
    "customers": { "total": 1250, "previous_total": 1134, "delta_percent": 10.23 }
  },
  "lead_funnel": {
    "stages": {
      "total_leads": 2400,
      "assigned": 2100,
      "interested": 900,
      "site_visit": 320,
      "booking": 140,
      "verified": 120
    },
    "conversion": {
      "lead_to_booking_percent": 5.83,
      "lead_to_verified_percent": 5.00
    }
  },
  "commission": {
    "builder_received": 2200000,
    "partner_payable": 880000,
    "partner_paid": 500000
  },
  "pending_actions": {
    "projects_pending_approval": 3,
    "inventory_pending_verification": 15,
    "bookings_pending_verification": 5,
    "duplicate_leads_pending": 3,
    "sla_breached_leads": 8
  },
  "generated_at": "2026-12-21T10:00:00Z",
  "cache_ttl_seconds": 60,
  "refreshed_manually": false
}
10. FRONTEND SCREENS
Screen 1: City Admin Dashboard
URL: /dashboard

Features:

Top bar: City name (read-only badge), Date range filter, Refresh button, Export dropdown

5 KPI cards (with delta %)

Lead funnel widget (chart + conversion)

Commission view widget (read-only)

Top employees widget (click → employee detail)

Top partners widget (click → partner detail)

Project performance widget (click → project detail)

Pending actions widget (click → filtered queue)

Activity feed widget (last 20, relative time)

Alerts widget (5 types with badges)

Role-based visibility:

All widgets auto-scoped to own city

No city filter (removed)

Commission view = read-only (no action buttons)

Partner/Builder view = read-only

Behavior:

On load → fetch all 8 endpoints

Refresh → re-fetch with ?bypass_cache=true

Date change → re-fetch

Export → full dashboard PDF/Excel

All clicks → drill-down to module

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to city_id = currentUser.city_id	Middleware
BR-2	No city filter shown	Frontend
BR-3	Date range max 2 years	Validation
BR-4	Delta % vs previous period (same length)	Backend
BR-5	Manual refresh bypasses cache	bypass_cache=true
BR-6	Cache TTL — 60s to 5min (widget-specific)	Redis
BR-7	Activity feed — last 20 events (own city)	Backend
BR-8	Top employees — own city team only	Backend
BR-9	Top partners — partners mapped to own city	Backend
BR-10	Pending actions — own city only	Backend
BR-11	Export — PDF + Excel	Backend
BR-12	Drill-down links — correct module routes	Frontend
BR-13	Commission view — read-only	No action buttons
BR-14	Financial reports — not visible	RBAC
BR-15	Empty state — "No data for selected filters"	Frontend
12. AUDIT LOG EVENTS
Event	entity_type	action
Dashboard exported (PDF)	report_export	export
Dashboard exported (Excel)	report_export	export
Note: Dashboard views not logged (heavy). Only exports logged.

13. UI STATES
Loading states
KPI cards skeleton

Funnel chart skeleton

Table skeleton

Refresh spinner

Empty states
State	Display
No leads yet	"No leads in your city yet"
No bookings	"No bookings yet"
No team performance	"No team activity yet"
No pending actions	"All caught up! 🎉"
No activity	"No recent activity"
Error states
API error → toast + retry

Cache failure → fallback to DB

Permission denied → 403

Success states
Refresh complete → toast "Data refreshed"

Export → auto-download + toast

14. ACCEPTANCE CRITERIA
Dashboard Load
□ Dashboard loads < 2 sec (with cache)
□ All 5 KPI cards show correct counts + delta %
□ Lead funnel shows 6 stages + conversion % + delta
□ Commission view shows received/payable/paid (own city)
□ Top employees widget shows top 5 (own city team)
□ Top partners widget shows top 5 (own city partners)
□ Project performance shows top 5 projects
□ Pending actions shows 5 counts with badges
□ Activity feed shows last 20 events (own city)
□ Alerts widget shows 5 counts
Filters
□ Date range filter works (default: current month)
□ Date range max 2 years enforced
□ Refresh button bypasses cache
□ "Last updated" shows correctly
□ Filter state in URL
Data Scoping
□ All data filtered to own city
□ No other city's data visible
□ City name shown in top bar
□ Cannot change city
Drill-downs
□ KPI card click → correct module
□ Top employee click → employee detail
□ Top partner click → partner detail (view only)
□ Project click → project detail
□ Pending action click → filtered queue
□ Alert click → filtered list
Export
□ PDF export works (full dashboard)
□ Excel export works (multi-sheet)
□ Export logged to report_export_history
Role-based
□ Commission view = read-only (no action buttons)
□ Partner/builder views = view only
□ No financial reports visible
□ No Super Admin-only widgets visible
General
□ All writes audit logged (exports)
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/dashboard/city-admin/summary — KPI + alerts
□ GET /api/dashboard/city-admin/lead-funnel
□ GET /api/dashboard/city-admin/commission
□ GET /api/dashboard/city-admin/top-employees
□ GET /api/dashboard/city-admin/top-partners
□ GET /api/dashboard/city-admin/project-performance
□ GET /api/dashboard/city-admin/pending-actions
□ GET /api/dashboard/city-admin/activity-feed
□ GET /api/dashboard/city-admin/export/pdf
□ GET /api/dashboard/city-admin/export/excel
□ City scope middleware (city_id = currentUser.city_id)
□ Redis cache with TTL per widget
□ Cache bypass (bypass_cache=true)
□ Previous period calculation
□ Delta % calculation
□ Activity feed merge + sort + limit 20
□ PDF generator
□ Excel generator
□ Audit log for exports
Frontend
□ Dashboard page component
□ Date range filter
□ Refresh button + last updated
□ Export dropdown
□ 5 KPI cards with delta
□ Lead funnel component
□ Commission view widget (read-only)
□ Top employees widget
□ Top partners widget
□ Project performance widget
□ Pending actions widget
□ Activity feed component
□ Alerts widget
□ Drill-down links
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ URL persistence
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-01

text

---


