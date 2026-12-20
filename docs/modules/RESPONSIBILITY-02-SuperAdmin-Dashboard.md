# RESPONSIBILITY #2 — Super Admin Dashboard

**Sequence:** #2  
**Role:** Super Admin  
**Depends on:** #1 Auth (login + session), base tables (builders, projects, partners, users, customers, leads, site_visits, bookings, commissions, finance), #13 Accounting, #17 Leads, #18 Site Visits, #19 Communication Log, #20 Finance ERP  
**Blocks:** Nothing directly — dashboard is a dynamic read/analytics layer

---

## 1. OVERVIEW

Super Admin ka main landing screen. Ek single view jisme entire platform ka snapshot mile — KPI counts, lead funnel, commission, finance, city performance, top partners, employee performance, recent activity, alerts — sab kuch global filters ke saath drill-down possible.

**Core principle:** Dashboard = **dynamic, real-API-driven derived/read-only data** (no hardcoded mock data in production). All 12 widget endpoints query PostgreSQL (with Redis caching + `?bypass_cache=true` manual refresh). No write operations on this screen (except filter state). All writes happen in respective modules.

---

## 2. PREREQUISITES

Before starting this responsibility:

- [ ] #1 Auth complete — Super Admin login kar sakta hai
- [ ] `GET /api/auth/me` returns Super Admin with permissions
- [ ] Base tables exist (Phase 1 migration run):
  - `builders`, `projects`, `units`
  - `partners`, `partner_city_mappings`
  - `customers`, `leads`, `site_visits`, `bookings`
  - `builder_commissions`, `partner_commissions`, `partner_payouts`
  - `chart_of_accounts`, `transactions`, `ledger_entries`, `journal_entries`, `journal_entry_lines`, `invoices`, `expenses`, `bank_transactions`
  - `lead_assignments` (SLA breach), `users`, `cities`
- [ ] #17 Leads, #18 Site Visits, #20 Finance ERP schemas aligned (for new widgets & alerts)
- [ ] Redis cache configured (optional but recommended)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| 1 | Date range max | **2 years (730 days)** |
| 2 | Delta % vs previous period | **Yes — needed** |
| 3 | Activity feed | **Last 20 events** |
| 4 | Top partners | **Top 10** |
| 5 | City performance | **Top 5** default, "Show all" link → top 50 paginated |
| 6 | Filters | **Multi-select** (city, builder, project, source) |
| 7 | Refresh | **Manual** — "Refresh" button, no polling |
| 8 | Export | **PDF + Excel** (full dashboard + per-widget) |
| 9 | Alerts | **8 types** (projects pending, partners pending, builder commission pending, payouts pending, SLA breached leads, duplicate leads pending, invoices overdue, expense approvals pending) |
| 10 | Data source mode | **Dynamic real API calls** on load, filter change, and manual refresh (mock data removed when wired to live APIs) |
| 11 | Widgets count | **12 widget sections** (original 9 + Leads Summary #17, Site Visits #18, Finance Snapshot #20) |

---

## 4. SCOPE

### ✅ IN SCOPE

- Dashboard page with **12 widget sections** (all driven by live APIs — no hardcoded mock data)
- Global filters (date range + 4 multi-selects) passed as query params to all APIs
- Delta % vs previous period (auto-calculated)
- Manual refresh button (`?bypass_cache=true` across all 12 endpoints + "Last updated: X min ago")
- Export PDF + Excel (full + per-widget)
- Complete Super Admin sidebar navigation (Section 5B)
- Drill-down links to every module (using hex-encoded IDs in browser URLs)
- Empty / loading / error states
- Redis caching with TTL + cache headers
- **12 read APIs + 4 export APIs**

### ❌ OUT OF SCOPE

- Real-time polling / WebSocket — Phase 2
- Write operations on dashboard
- Custom dashboard builder / drag-drop widgets
- Scheduled email reports — Phase 2
- Chart customization (colors, types)
- Historical comparison > 1 period back

---

## 5. DASHBOARD LAYOUT
┌──────────────────────────────────────────────────────────────────────┐
│ TOP BAR: Filters (Date Range, City, Builder, Project, Source) │
│ [Refresh] [Last updated: X min ago] [Export ▾] │
├──────────────────────────────────────────────────────────────────────┤
│ │
│ ROW 1 — KPI CARDS (5 cards) │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │Builders│ │Projects│ │Partners│ │Employees│ │Customers│ │
│ │ 12 │ │ 45 │ │ 30 │ │ 85 │ │ 1,250 │ │
│ │ +9.1% │ │ +13.5% │ │ -3.5% │ │ +2.5% │ │ +13.6% │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│ │
│ ROW 2 — LEAD FUNNEL + COMMISSION + FINANCE │
│ ┌──────────────────────────┐ ┌──────────────┐ ┌──────────────┐ │
│ │ LEAD FUNNEL │ │ COMMISSION │ │ FINANCE │ │
│ │ 5,400 → 4,800 → 2,100 │ │ Received ₹45L│ │ Income ₹45L │ │
│ │ → 800 → 320 → 280 │ │ Pending ₹8.5L│ │ Expense ₹33L │ │
│ │ Conversion: 5.9% │ │ Payable ₹18L │ │ Profit ₹12L │ │
│ └──────────────────────────┘ │ Paid ₹22L │ │ (26.7%) │ │
│ └──────────────┘ └──────────────┘ │
│ │
│ ROW 3 — CITY PERFORMANCE (Top 5) + TOP PARTNERS (Top 10) │
│ ┌────────────────────────────┐ ┌────────────────────────────┐ │
│ │ City table (sortable) │ │ Horizontal bar chart │ │
│ │ + "Show all" link │ │ Top 10 partners │ │
│ └────────────────────────────┘ └────────────────────────────┘ │
│ │
│ ROW 4 — OPERATIONAL SNAPSHOTS (#17 LEADS + #18 SITE VISITS + #20 FINANCE) │
│ ┌────────────────────┐ ┌────────────────────┐ ┌────────────────────────┐ │
│ │ LEADS SUMMARY (#17)│ │ SITE VISITS (#18)  │ │ FINANCE SNAPSHOT (#20) │ │
│ │ Total: 5,400       │ │ Today: 12          │ │ Inv Pending: 15        │ │
│ │ Hot: 800           │ │ Completed (Wk): 45 │ │ Inv Overdue: 2 🔴      │ │
│ │ SLA Breach: 8 🔴   │ │ No-Show: 8.5%      │ │ Expenses (Mo): ₹33L    │ │
│ │ Duplicates: 3 🟠   │ │ [View All →]       │ │ [Invoices] [Expenses]  │ │
│ └────────────────────┘ └────────────────────┘ └────────────────────────┘ │
│ │
│ ROW 5 — EMPLOYEE PERFORMANCE + ALERTS (8 types) │
│ ┌────────────────────────────┐ ┌────────────────────────────┐ │
│ │ Top employees by role │ │ 8 alert types with counts │ │
│ └────────────────────────────┘ └────────────────────────────┘ │
│ │
│ ROW 6 — ACTIVITY FEED (last 20 events) │
│ ┌─────────────────────────────────────────────────────────────┐ │
│ │ • New partner approved: Sharma Properties (2 min ago) │ │
│ │ • Booking verified: A-101, Green Valley (5 min ago) │ │
│ └─────────────────────────────────────────────────────────────┘ │
│ │
└──────────────────────────────────────────────────────────────────────┘

### 5B. SUPER ADMIN SIDEBAR NAVIGATION (Complete)

Complete left-sidebar menu structure (badge counts synced from `/alerts` endpoint):

```text
OVERVIEW
├── Dashboard (/super-admin/dashboard)

PLATFORM SETUP
├── States & Cities (/admin/cities)               [#3]
└── Roles & Permissions (/admin/roles)            [#4]

EXTERNAL ENTITIES
├── Builders (/admin/builders)                    [#7]
├── Partners (/admin/partners)                    [#8]
├── Projects (/admin/projects)                    [#9]
└── Inventory (/admin/inventory)                  [#10]

LEADS & SALES
├── Leads (/admin/leads)                          [#17]  ← ADDED
├── Duplicate Queue (/admin/leads/duplicate-queue)[#17]  ← ADDED (badge: duplicate_leads_pending)
├── Site Visits (/admin/site-visits)              [#18]  ← ADDED
└── Bookings (/admin/bookings)                    [#11]  (existing)

COMMISSION
├── Commission Rules (/admin/commission-rules)    [#12]
└── Commission & Payouts (/admin/commissions)     [#13]  (badge: payouts_pending)

COMMUNICATION
├── Communication Log (/admin/communications)     [#19]  ← ADDED
└── Channel Settings (/admin/settings/integrations)[#16] (existing)

FINANCE
├── Chart of Accounts (/admin/finance/coa)        [#13]  (existing)
├── Journal Entries (/admin/journal-entries)      [#20]  ← ADDED
├── Invoices (/admin/invoices)                    [#20]  ← ADDED (badge: invoices_overdue)
├── Expenses (/admin/expenses)                    [#20]  ← ADDED (badge: expense_approvals_pending)
├── Bank Transactions (/admin/finance/bank-txns)  [#13]  (existing)
├── Bank Reconciliation (/admin/bank-reconciliation)[#20] ← ADDED
├── GST Reports (/admin/finance/gst)              [#20]  ← ADDED
├── TDS Reports (/admin/finance/tds)              [#20]  ← ADDED
└── Profit & Loss (/admin/finance/pnl)            [#13]  (existing)

ANALYTICS & GOVERNANCE
├── Reports Center (/reports)                     [#14]
├── Audit Logs (/admin/audit-logs)                [#15]
└── Settings (/admin/settings)                    [#16]
```

> **Note:** Removed legacy admin/user & city-admin-view shortcuts remain excluded from the Super Admin sidebar. Every menu item checks the corresponding RBAC permission from [Responsibility #4 — Roles & Permissions.md](./Responsibility%20%234%20%E2%80%94%20Roles%20%26%20Permissions.md).


---

## 6. GLOBAL FILTERS

### Filter Bar (top of dashboard)

| Filter | Type | Default | Max | Notes |
|---|---|---|---|---|
| Date Range | Preset + custom | This Month | **2 years** | Presets: Today, This Week, This Month, This Quarter, This Year, Custom |
| City | Multi-select dropdown | All | — | Comma-separated IDs in URL |
| Builder | Multi-select dropdown | All | — | Filtered by selected cities |
| Project | Multi-select dropdown | All | — | Filtered by selected builders + cities |
| Lead Source | Multi-select dropdown | All | — | Values: partner, customer_portal, marketing, walk_in, company_customer |

### URL persistence
dashboard?from=2025-01-01&to=2026-12-20&city_id=1,2,3&builder_id=5,8&project_id=10,11&source=partner,customer_portal


- Filters stored in URL query params
- Shareable link
- Persisted in localStorage (restore on next login)
- Change filter → re-fetch all widgets (no page reload)

### Filter validation

| Rule | Error |
|---|---|
| `from` > `to` | 400 "Invalid date range" |
| `to - from` > 730 days | 400 "Date range cannot exceed 2 years" |
| Invalid city_id | Ignore invalid IDs, warn in response |
| Invalid source | 400 "Invalid source value" |
| Project not in selected builder/city | Ignore mismatched project IDs |

---

## 7. PREVIOUS PERIOD & DELTA LOGIC

### Previous period calculation

```javascript
function getPreviousPeriod(from, to) {
  const currentRangeDays = daysBetween(from, to) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(currentRangeDays - 1));
  return { prevFrom, prevTo };
}

// Example:
// Current: 2026-12-01 to 2026-12-31 (31 days)
// Previous: 2026-10-31 to 2026-11-30 (31 days)
function calcDelta(current, previous) {
  if (previous === 0 && current === 0) return 0;
  if (previous === 0) return null;  // UI shows "New"
  return ((current - previous) / previous) * 100;
}
```
UI display
Delta value	Display
> 0	+12.5% green ↑
< 0	-8.2% red ↓
= 0	0% gray
null (previous = 0)	New badge
Which widgets get delta?
Widget	Delta
KPI cards (5)	✅
Lead funnel (each stage)	✅
Commission (received, payable)	✅
Finance (profit)	✅
City performance table	❌
Top partners	❌
Employee performance	❌
Activity feed	❌
Alerts	❌
8. WIDGET SPECIFICATIONS
A. KPI Cards (Row 1 — 5 cards)
Fields per card:

Card	Main Value	Previous	Delta
Builders	COUNT(*) FROM builders WHERE status='active' AND deleted_at IS NULL	Same for prev period	calcDelta
Projects	COUNT(*) FROM projects WHERE status='published' AND deleted_at IS NULL	Same for prev period	calcDelta
Partners	COUNT(*) FROM partners WHERE status='approved' AND deleted_at IS NULL	Same for prev period	calcDelta
Employees	COUNT(*) FROM users WHERE role_category='internal' AND status='active' AND deleted_at IS NULL	Same for prev period	calcDelta
Customers	COUNT(*) FROM customers WHERE deleted_at IS NULL	Same for prev period	calcDelta
Note: For "total" counts (builders, projects, partners, employees, customers), current value = as-of-now count; previous = count at end of previous period (based on created_at <= prevTo). For "new this period" delta, use created_at BETWEEN from AND to vs created_at BETWEEN prevFrom AND prevTo.

Dashboard shows: current total + delta of "new in period" vs "new in previous period".

Click behavior: click card → navigate to module list (e.g., Builders → /builders)

B. Lead Funnel Widget
6 stages:

Stage	Status values included
Total Leads	All leads WHERE deleted_at IS NULL
Assigned	assigned, first_call_completed, interested, follow_up, site_visit_scheduled, site_visit_completed, booking_completed, booking_verified, commission_received, partner_paid
Interested	interested, follow_up, site_visit_scheduled, site_visit_completed, booking_completed, booking_verified, commission_received, partner_paid
Site Visit	site_visit_scheduled, site_visit_completed, booking_completed, booking_verified, commission_received, partner_paid
Booking	booking_completed, booking_verified, commission_received, partner_paid
Verified	booking_verified, commission_received, partner_paid
Conversion:

text
lead_to_booking_percent = booking / total_leads * 100
lead_to_verified_percent = verified / total_leads * 100
assigned_to_booking_percent = booking / assigned * 100
Delta per stage (vs previous period, same date range length)

Visual: Horizontal funnel chart (or 6 stacked bars) + conversion % badges

C. Commission Widgets (4 values)
Value	SQL
Builder Received	SUM(received_amount) FROM builder_commissions WHERE status='received' AND received_date BETWEEN from AND to
Builder Pending	SUM(expected_amount - received_amount) FROM builder_commissions WHERE status IN ('pending','partial')
Partner Payable	SUM(total_amount) FROM partner_commissions WHERE status='payable'
Partner Paid	SUM(total_amount) FROM partner_commissions WHERE status='paid'
Delta: Received and Payable get delta % vs previous period.

Currency formatting: ₹ with Indian numbering (lakhs/crores) — e.g., ₹45,00,000

D. Finance Widgets (3 values + profit %)
Value	SQL
Income	Sum of builder commission received + other income entries from journal_entry_lines
Expenses	SUM(amount) FROM expenses WHERE expense_date BETWEEN from AND to + salary entries
Profit	income - expenses
Profit %	profit / income * 100
Delta: Profit gets delta % vs previous period.

Phase 1 note: Simple finance aggregation — full P&L, Invoices, Expenses, GST/TDS, BRS, and Manual JE live in [Responsibility #13](./%20RESPONSIBILITY%20%2313%20%E2%80%94%20Commission%20Calculation%20%26%20Payout.md) and [Responsibility #20](./RESPONSIBILITY-20-Finance-ERP-Complete.md).

E. City-Wise Performance Table (Top 5 default)
Columns:

Column	SQL
City	cities.name
Leads	COUNT(leads) WHERE city_id=:id AND deleted_at IS NULL
Site Visits	COUNT(site_visits) WHERE city_id=:id
Bookings	COUNT(bookings) WHERE project_id IN (SELECT id FROM projects WHERE city_id=:id)
Conversion %	bookings / leads * 100
Commission Received	SUM(builder_commissions.received_amount) for city bookings
Partner Payable	SUM(partner_commissions.total_amount WHERE status='payable') for city bookings
Behavior:

Default: Top 5 cities by leads DESC

"Show all" link → modal or new page with top 50 cities, paginated

Sortable: all columns clickable

Export: PDF + Excel button on table

Data source: Materialized view mv_city_daily_stats (refreshed every 15 min) or regular query for small data

F. Top Partners (Top 10)
Query:

sql
SELECT
    p.id,
    p.name AS partner_name,
    COUNT(b.id) AS bookings,
    COALESCE(SUM(pc.total_amount), 0) AS commission
FROM partners p
LEFT JOIN bookings b ON b.partner_id = p.id
LEFT JOIN partner_commissions pc ON pc.partner_id = p.id
WHERE p.status = 'approved'
  AND p.deleted_at IS NULL
  AND <date filters>
GROUP BY p.id, p.name
ORDER BY bookings DESC
LIMIT 10;
Visual: Horizontal bar chart with partner name + bookings count

Click: row → /partners/:id

Export: PDF + Excel

G. Employee Performance Widget
Top performers by role:

sql
-- Sales Executive: bookings + site visits
SELECT u.id, u.first_name || ' ' || u.last_name AS name,
       u.role_slug,
       COUNT(b.id) AS bookings,
       COUNT(sv.id) AS site_visits
FROM users u
LEFT JOIN bookings b ON b.sales_exec_id = u.id
LEFT JOIN site_visits sv ON sv.assigned_sales_executive = u.id
WHERE u.role_category = 'internal'
  AND u.status = 'active'
  AND <date filters>
GROUP BY u.id, u.first_name, u.last_name, u.role_slug
ORDER BY bookings DESC
LIMIT 5;
Metric per role:

Call Center Executive → leads handled, conversions

Sales Executive → site visits, bookings

Sales Manager → team bookings

Call Center Manager → team conversions

Data source: mv_employee_performance (materialized view, refreshed 15 min)

H. Activity Feed (Last 20 events)
Merge + sort by timestamp DESC, LIMIT 20:

Event Type	Source Query
partner_registered	partners WHERE status='approved' ORDER BY approved_at DESC LIMIT 5
builder_onboarded	builders WHERE status='active' ORDER BY created_at DESC LIMIT 5
project_approved	projects WHERE status='published' ORDER BY approved_at DESC LIMIT 5
booking_verified	bookings WHERE status IN ('builder_confirmed','crm_verified','confirmed') ORDER BY updated_at DESC LIMIT 5
builder_commission_received	builder_commissions WHERE status='received' ORDER BY received_date DESC LIMIT 5
partner_payout_paid	partner_payouts WHERE status='paid' ORDER BY payout_date DESC LIMIT 5
Combine all → sort by timestamp DESC → take top 20

Response item:

json
{
  "type": "partner_registered",
  "title": "New partner approved: Sharma Properties",
  "timestamp": "2026-12-20T10:30:00Z",
  "link": "/partners/123"
}
Refresh: Manual — "Refresh" button re-fetches.

Relative time display: "2 min ago", "1 hour ago", "Yesterday"

I. Alerts Widget (8 types)
Alert	Query	Link
Projects pending approval	COUNT(*) FROM projects WHERE status='pending_approval' AND deleted_at IS NULL	/admin/projects?status=pending_approval
Partners pending approval	COUNT(*) FROM partners WHERE status='pending' AND deleted_at IS NULL	/admin/partners?status=pending
Builder commission pending	COUNT(*) FROM builder_commissions WHERE status='pending'	/admin/commissions?tab=builder&status=pending
Partner payouts pending	COUNT(*) FROM partner_payouts WHERE status='pending'	/admin/commissions?tab=payouts&status=pending
SLA breached leads	COUNT(*) FROM lead_assignments WHERE sla_breached=true AND reassigned_at IS NULL AND lead_id IN (SELECT id FROM leads WHERE deleted_at IS NULL AND status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified','commission_received','partner_paid'))	/admin/leads?sla_breached=true
Duplicate leads pending (#17)	COUNT(*) FROM leads WHERE duplicate_status='pending' AND deleted_at IS NULL	/admin/leads/duplicate-queue
Invoices overdue (#20)	COUNT(*) FROM invoices WHERE status='overdue' AND deleted_at IS NULL	/admin/invoices?status=overdue
Expense approvals pending (#20)	COUNT(*) FROM expenses WHERE status='pending_approval' AND deleted_at IS NULL	/admin/expenses?status=pending_approval
Visual: Badge count + link. If count = 0 → gray "All caught up 🎉"

Sidebar badges: Same counts appear on sidebar menu items (synced from `/alerts` response).

J. Leads Summary Widget (from #17)
Displays 4 clickable metrics for selected filters:
- `total_leads` — COUNT(*) FROM leads WHERE deleted_at IS NULL (+ date/city/project/source filters) → `/admin/leads`
- `hot_leads` — COUNT(*) WHERE is_hot = true AND status NOT IN ('lost','cancelled','invalid','duplicate') → `/admin/leads?is_hot=true`
- `sla_breach` — active SLA-breached assignments → `/admin/leads?sla_breached=true`
- `duplicate_pending` — COUNT(*) WHERE duplicate_status = 'pending' → `/admin/leads/duplicate-queue`

K. Site Visits Widget (from #18)
Displays 3 operational pipeline metrics:
- `today` — COUNT(*) FROM site_visits WHERE scheduled_date = CURRENT_DATE AND deleted_at IS NULL → `/admin/site-visits?from=today&to=today`
- `this_week_completed` — COUNT(*) WHERE status = 'completed' AND scheduled_date >= date_trunc('week', CURRENT_DATE) → `/admin/site-visits?status=completed`
- `no_show_rate` — `no_show / NULLIF(completed + no_show, 0) * 100` (2 decimals) → `/admin/site-visits?status=no_show`

L. Finance Snapshot Widget (from #20)
Displays 3 operational finance metrics:
- `invoices_pending` — COUNT(*) FROM invoices WHERE status IN ('sent','partially_paid') AND deleted_at IS NULL → `/admin/invoices?status=sent`
- `invoices_overdue` — COUNT(*) FROM invoices WHERE status = 'overdue' AND deleted_at IS NULL → `/admin/invoices?status=overdue`
- `expenses_this_month` — COALESCE(SUM(total_amount), 0) FROM expenses WHERE status IN ('approved','paid') AND deleted_at IS NULL AND expense_date BETWEEN date_trunc('month', CURRENT_DATE) AND CURRENT_DATE → `/admin/expenses`

9. REFRESH STRATEGY
Manual refresh only — no polling, no WebSocket.

Refresh button behavior:

text
Click "Refresh" →
  1. Spinner shown on button & stale badge indicator
  2. Re-fetch all 12 widget APIs in parallel with `?bypass_cache=true`
  3. Update "Last updated: just now"
  4. Redis cache TTL resets for each widget

Auto display: "Last updated: 3 min ago" — updates every 30s (client-side timer only — no API call)
Cache bypass:

Normal request → Redis cache check (if < TTL → return cached)

?bypass_cache=true → skip Redis, hit DB fresh, update Redis

Cache TTL per widget:

Widget	TTL
KPI cards	60 sec
Lead funnel	60 sec
Commission	60 sec
Finance	5 min
City performance	5 min
Top partners	5 min
Employee performance	5 min
Activity feed	30 sec
Alerts	60 sec
Leads summary (#17)	60 sec
Site visits (#18)	60 sec
Finance snapshot (#20)	60 sec
Cache key format:

text
dashboard:super_admin:{widget}:{from}:{to}:{city_ids}:{builder_ids}:{project_ids}:{source}
10. EXPORT (PDF + Excel)
Export menu (top bar)
text
[Export ▾]
  ├── Full Dashboard (PDF)
  ├── Full Dashboard (Excel)
  ├── City Performance (PDF)
  ├── City Performance (Excel)
  ├── Top Partners (PDF)
  └── Top Partners (Excel)
Per-widget export icon
Each table/chart widget has small export icon → same format options.

PDF format
Company header + logo

Title: "Super Admin Dashboard"

Generated timestamp + applied filters

All sections: KPI cards, funnel, commission, finance, city table, top partners, employee perf, alerts

Page numbers

Multi-page if long

Filename: SuperAdmin-Dashboard_{from}_{to}.pdf

Excel format
Multi-sheet workbook:

Sheet	Contents
Summary	KPI + funnel + commission + finance
City Performance	Full city table (top 50)
Top Partners	Top 10 partners
Employee Performance	Full employee list
Alerts	Pending items with details
Activity Feed	20 events
Filters applied info in header row of each sheet

Filename: SuperAdmin-Dashboard_{from}_{to}.xlsx

Export parameters
Same filters as dashboard:

text
?format=pdf|excel
&from=...&to=...
&city_id=...&builder_id=...&project_id=...&source=...
11. API ENDPOINTS
12 Read APIs
#	Method	Endpoint	Cache TTL	Purpose
1	GET	/api/dashboard/super-admin/summary	60s	KPI cards + snapshots + 8 alerts + filters + previous period
2	GET	/api/dashboard/super-admin/lead-funnel	60s	Funnel stages + conversion + delta
3	GET	/api/dashboard/super-admin/commission	60s	4 commission values + delta
4	GET	/api/dashboard/super-admin/finance	5m	Income, expenses, profit + delta
5	GET	/api/dashboard/super-admin/city-performance	5m	Top 5 cities (default)
6	GET	/api/dashboard/super-admin/top-partners	5m	Top 10 partners
7	GET	/api/dashboard/super-admin/employee-performance	5m	Top employees by role
8	GET	/api/dashboard/super-admin/activity-feed	30s	Last 20 events
9	GET	/api/dashboard/super-admin/alerts	60s	8 alert counts (incl. #17 & #20)
10	GET	/api/dashboard/super-admin/leads-summary	60s	Total leads, hot leads, SLA breach, duplicates (#17)
11	GET	/api/dashboard/super-admin/site-visits	60s	Today visits, completed this week, no-show rate (#18)
12	GET	/api/dashboard/super-admin/finance-snapshot	60s	Invoices pending, overdue, expenses this month (#20)
4 Export APIs
#	Method	Endpoint	Purpose
13	GET	/api/dashboard/super-admin/export/pdf	Full dashboard PDF
14	GET	/api/dashboard/super-admin/export/excel	Full dashboard Excel
15	GET	/api/dashboard/super-admin/city-performance/export	City table PDF/Excel
16	GET	/api/dashboard/super-admin/top-partners/export	Top partners PDF/Excel
Common query params
text
from=YYYY-MM-DD              (required, default current month start)
to=YYYY-MM-DD                (required, default today)
city_id=1,2,3                (optional, comma-separated)
builder_id=5,8               (optional)
project_id=10,11             (optional)
source=partner,marketing     (optional)
bypass_cache=true|false      (optional, default false)
12. REQUEST / RESPONSE EXAMPLES
Example 1: /summary
Request:

http
GET /api/dashboard/super-admin/summary?from=2026-12-01&to=2026-12-31
Authorization: Bearer <token>
Response:

json
{
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "city_id": null,
    "builder_id": null,
    "project_id": null,
    "source": null,
    "previous_period": { "from": "2026-10-31", "to": "2026-11-30" }
  },
  "kpi": {
    "builders": {
      "total": 12,
      "previous_total": 11,
      "delta_percent": 9.09
    },
    "projects": {
      "total": 45,
      "published": 42,
      "draft": 3,
      "previous_total": 37,
      "delta_percent": 13.51
    },
    "partners": {
      "total": 30,
      "approved": 28,
      "pending": 2,
      "previous_total": 29,
      "delta_percent": -3.45
    },
    "employees": {
      "total": 85,
      "active": 82,
      "previous_total": 80,
      "delta_percent": 2.50
    },
    "customers": {
      "total": 1250,
      "previous_total": 1100,
      "delta_percent": 13.64
    }
  },
  "lead_funnel": {
    "stages": {
      "total_leads": 5400,
      "assigned": 4800,
      "interested": 2100,
      "site_visit": 800,
      "booking": 320,
      "verified": 280
    },
    "conversion": {
      "lead_to_booking_percent": 5.93,
      "lead_to_verified_percent": 5.19
    }
  },
  "commission": {
    "builder_received": 4500000,
    "builder_pending": 850000,
    "partner_payable": 1800000,
    "partner_paid": 2200000
  },
  "finance": {
    "income": 4500000,
    "expenses": 3300000,
    "profit": 1200000,
    "profit_percent": 26.67
  },
  "leads_summary": {
    "total_leads": 5400,
    "hot_leads": 800,
    "sla_breach": 8,
    "duplicate_pending": 3
  },
  "site_visits": {
    "today": 12,
    "this_week_completed": 45,
    "no_show_rate": 8.5
  },
  "finance_snapshot": {
    "invoices_pending": 15,
    "invoices_overdue": 2,
    "expenses_this_month": 3300000
  },
  "alerts": {
    "projects_pending_approval": 3,
    "partners_pending_approval": 5,
    "builder_commission_pending": 2,
    "payouts_pending": 2,
    "sla_breached_leads": 8,
    "duplicate_leads_pending": 3,
    "invoices_overdue": 2,
    "expense_approvals_pending": 4
  },
  "generated_at": "2026-12-20T10:30:00Z",
  "cache_ttl_seconds": 60,
  "refreshed_manually": false
}
Example 2: /lead-funnel
Response:

json
{
  "stages": {
    "total_leads": 5400,
    "assigned": 4800,
    "interested": 2100,
    "site_visit": 800,
    "booking": 320,
    "verified": 280
  },
  "previous_period": {
    "total_leads": 4900,
    "assigned": 4300,
    "interested": 1850,
    "site_visit": 700,
    "booking": 290,
    "verified": 250
  },
  "delta_percent": {
    "total_leads": 10.20,
    "assigned": 11.63,
    "interested": 13.51,
    "site_visit": 14.29,
    "booking": 10.34,
    "verified": 12.00
  },
  "conversion": {
    "lead_to_booking_percent": 5.93,
    "lead_to_verified_percent": 5.19,
    "assigned_to_booking_percent": 6.67
  }
}
Example 3: /city-performance
Response:

json
{
  "cities": [
    {
      "city_id": 1,
      "city_name": "Jaipur",
      "leads": 2400,
      "site_visits": 320,
      "bookings": 140,
      "conversion_percent": 5.83,
      "commission_received": 2200000,
      "partner_payable": 880000
    },
    {
      "city_id": 2,
      "city_name": "Delhi",
      "leads": 1800,
      "site_visits": 260,
      "bookings": 110,
      "conversion_percent": 6.11,
      "commission_received": 1800000,
      "partner_payable": 720000
    }
    // ... top 5 total
  ],
  "total_cities": 8,
  "show_all_link": "/api/dashboard/super-admin/city-performance?limit=50"
}
Example 4: /top-partners
Response:

json
{
  "partners": [
    {
      "rank": 1,
      "partner_id": 10,
      "partner_name": "Sharma Properties",
      "bookings": 45,
      "commission": 540000
    },
    {
      "rank": 2,
      "partner_id": 14,
      "partner_name": "Royal Realty",
      "bookings": 38,
      "commission": 456000
    }
    // ... up to 10
  ]
}
Example 5: /activity-feed
Response:

json
{
  "events": [
    {
      "type": "partner_registered",
      "title": "New partner approved: Sharma Properties",
      "timestamp": "2026-12-20T10:30:00Z",
      "link": "/partners/123"
    },
    {
      "type": "booking_verified",
      "title": "Booking verified: A-101, Green Valley",
      "timestamp": "2026-12-20T10:25:00Z",
      "link": "/bookings/456"
    }
    // ... 20 events total
  ]
}
Example 6: /alerts
Response:

json
{
  "alerts": {
    "projects_pending_approval": { "count": 3, "link": "/admin/projects?status=pending_approval" },
    "partners_pending_approval": { "count": 5, "link": "/admin/partners?status=pending" },
    "builder_commission_pending": { "count": 2, "link": "/admin/commissions?tab=builder&status=pending" },
    "payouts_pending": { "count": 2, "link": "/admin/commissions?tab=payouts&status=pending" },
    "sla_breached_leads": { "count": 8, "link": "/admin/leads?sla_breached=true" },
    "duplicate_leads_pending": { "count": 3, "link": "/admin/leads/duplicate-queue" },
    "invoices_overdue": { "count": 2, "link": "/admin/invoices?status=overdue" },
    "expense_approvals_pending": { "count": 4, "link": "/admin/expenses?status=pending_approval" }
  }
}

Example 7: /leads-summary (#17)
json
{
  "total_leads": 5400,
  "hot_leads": 800,
  "sla_breach": 8,
  "duplicate_pending": 3
}

Example 8: /site-visits (#18)
json
{
  "today": 12,
  "this_week_completed": 45,
  "no_show_rate": 8.5
}

Example 9: /finance-snapshot (#20)
json
{
  "invoices_pending": 15,
  "invoices_overdue": 2,
  "expenses_this_month": 3300000
}
13. BUSINESS RULES
#	Rule	Enforcement
BR-1	Super Admin sees all cities (no implicit city filter)	Backend — no city_id filter unless user selects
BR-2	Date range default = current month	If from/to not provided
BR-3	Date range max = 2 years	Validation — reject if > 730 days
BR-4	Previous period = same length, immediately before current	Auto-calculated
BR-5	Delta % = null when previous = 0	UI shows "New" badge
BR-6	Conversion % = 2 decimal places	Rounding
BR-7	Currency = INR (₹), Indian numbering	Format on UI
BR-8	Timezone = IST (Asia/Kolkata)	Display
BR-9	City multi-select = comma-separated IDs	Parse + validate
BR-10	Project filter must be subset of selected builder/city	Backend ignores invalid project IDs
BR-11	Manual refresh bypasses cache	bypass_cache=true param
BR-12	Cache TTL per widget (60s–5m)	Redis with TTL
BR-13	Activity feed = last 20 merged events	LIMIT 20
BR-14	City performance = top 5 default, top 50 on "show all"	Default limit 5
BR-15	Top partners = top 10	LIMIT 10
BR-16	Export sync for now	Phase 2 → async if > 5000 rows
BR-17	Empty state = friendly message + CTA	UI
BR-18	Error state = retry button	UI
BR-19	Read-only dashboard — no writes	API only GET
BR-20	Audit log for exports	audit_logs (entity_type = 'export')
14. ACCEPTANCE CRITERIA
□ Dashboard loads < 2 sec (with cache)
□ All 5 KPI cards show correct counts + delta %
□ Lead funnel shows 6 stages + conversion % + delta per stage
□ Commission widgets show 4 values (received/pending/payable/paid) + delta
□ Finance widgets show income/expenses/profit + profit % + delta
□ City performance table loads top 5 cities, sortable, "Show all" works (top 50)
□ Top partners chart renders top 10 with name + bookings + commission
□ Employee performance widget loads top 5 by role
□ Activity feed shows last 20 events, relative time ("2 min ago")
□ Alerts widget shows 8 counts with badge + click navigation (incl. duplicate leads, overdue invoices, expense approvals)
□ Leads Summary widget (#17), Site Visits widget (#18), and Finance Snapshot widget (#20) render real DB metrics with working drill-down links
□ All widgets fetch from real APIs (no hardcoded mock data in production mode)
□ Complete Super Admin sidebar includes Leads, Duplicate Queue, Site Visits, Communication Log, Journal Entries, Invoices, Expenses, Bank Reconciliation, GST Reports, TDS Reports
□ All 5 filters work (date, city, builder, project, source)
□ Multi-select filters work (city, builder, project, source)
□ Date range validation — rejects > 2 years
□ Filter state persists in URL
□ Filter state restores from localStorage on next login
□ "Refresh" button bypasses cache and re-fetches all
□ "Last updated: X min ago" updates every 30s (client-side)
□ Export PDF works (full dashboard)
□ Export Excel works (multi-sheet)
□ Export city performance table (PDF + Excel)
□ Export top partners (PDF + Excel)
□ Drill-down links navigate correctly from every widget
□ Empty state handled for all widgets (zero data)
□ Error state + retry button
□ Loading skeleton shown while fetching
□ Delta display correct (green/red/gray/New)
□ Previous period auto-calculated correctly
□ Currency formatted as ₹ with Indian numbering
□ Cache TTL working (verify via X-Cache header)
□ bypass_cache=true works
□ Page responsive (desktop-first, tablet supported)
15. SQL QUERIES (Reference)
KPI: Builders count
sql
-- Current active builders
SELECT COUNT(*) AS total
FROM builders
WHERE status = 'active' AND deleted_at IS NULL;

-- New builders in period (for delta)
SELECT COUNT(*) AS new_in_period
FROM builders
WHERE created_at BETWEEN :from AND :to
  AND deleted_at IS NULL;
KPI: Customers count
sql
SELECT COUNT(*) AS total FROM customers WHERE deleted_at IS NULL;

SELECT COUNT(*) AS new_in_period
FROM customers
WHERE created_at BETWEEN :from AND :to AND deleted_at IS NULL;
Lead funnel
sql
SELECT
  COUNT(*) FILTER (WHERE TRUE) AS total_leads,
  COUNT(*) FILTER (WHERE status IN ('assigned','first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified','commission_received','partner_paid')) AS assigned,
  COUNT(*) FILTER (WHERE status IN ('interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified','commission_received','partner_paid')) AS interested,
  COUNT(*) FILTER (WHERE status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified','commission_received','partner_paid')) AS site_visit,
  COUNT(*) FILTER (WHERE status IN ('booking_completed','booking_verified','commission_received','partner_paid')) AS booking,
  COUNT(*) FILTER (WHERE status IN ('booking_verified','commission_received','partner_paid')) AS verified
FROM leads
WHERE deleted_at IS NULL
  AND created_at BETWEEN :from AND :to;
Commission widgets
sql
-- Builder received
SELECT COALESCE(SUM(received_amount), 0)
FROM builder_commissions
WHERE status = 'received'
  AND received_date BETWEEN :from AND :to;

-- Builder pending
SELECT COALESCE(SUM(expected_amount - received_amount), 0)
FROM builder_commissions
WHERE status IN ('pending','partial');

-- Partner payable
SELECT COALESCE(SUM(total_amount), 0)
FROM partner_commissions
WHERE status = 'payable';

-- Partner paid
SELECT COALESCE(SUM(total_amount), 0)
FROM partner_commissions
WHERE status = 'paid';
City performance (top 5)
sql
WITH city_stats AS (
  SELECT
    c.id AS city_id,
    c.name AS city_name,
    COUNT(DISTINCT l.id) AS leads,
    COUNT(DISTINCT sv.id) AS site_visits,
    COUNT(DISTINCT b.id) AS bookings,
    COALESCE(SUM(bc.received_amount), 0) AS commission_received,
    COALESCE(SUM(pc.total_amount) FILTER (WHERE pc.status = 'payable'), 0) AS partner_payable
  FROM cities c
  LEFT JOIN leads l ON l.city_id = c.id AND l.deleted_at IS NULL
  LEFT JOIN site_visits sv ON sv.lead_id = l.id
  LEFT JOIN bookings b ON b.lead_id = l.id
  LEFT JOIN builder_commissions bc ON bc.booking_id = b.id AND bc.status = 'received'
  LEFT JOIN partner_commissions pc ON pc.booking_id = b.id
  WHERE c.status = 'active'
  GROUP BY c.id, c.name
)
SELECT *,
  CASE WHEN leads > 0 THEN ROUND((bookings::DECIMAL / leads) * 100, 2) ELSE 0 END AS conversion_percent
FROM city_stats
ORDER BY leads DESC
LIMIT 5;
Top partners
sql
SELECT
  p.id AS partner_id,
  p.name AS partner_name,
  COUNT(DISTINCT b.id) AS bookings,
  COALESCE(SUM(pc.total_amount), 0) AS commission
FROM partners p
LEFT JOIN bookings b ON b.partner_id = p.id
LEFT JOIN partner_commissions pc ON pc.partner_id = p.id
WHERE p.status = 'approved' AND p.deleted_at IS NULL
GROUP BY p.id, p.name
ORDER BY bookings DESC
LIMIT 10;
Activity feed (union + limit)
sql
(SELECT 'partner_registered' AS type,
        'New partner approved: ' || name AS title,
        approved_at AS timestamp,
        '/partners/' || id AS link
 FROM partners
 WHERE status='approved' AND approved_at BETWEEN :from AND :to
 ORDER BY approved_at DESC LIMIT 5)
UNION ALL
(SELECT 'builder_onboarded', 'Builder onboarded: ' || name,
        created_at, '/builders/' || id
 FROM builders
 WHERE status='active' AND created_at BETWEEN :from AND :to
 ORDER BY created_at DESC LIMIT 5)
UNION ALL
(SELECT 'project_approved', 'Project approved: ' || name,
        approved_at, '/projects/' || id
 FROM projects
 WHERE status='published' AND approved_at BETWEEN :from AND :to
 ORDER BY approved_at DESC LIMIT 5)
UNION ALL
(SELECT 'booking_verified', 'Booking verified: ' || booking_code,
        crm_verified_at, '/bookings/' || id
 FROM bookings
 WHERE status IN ('builder_confirmed','crm_verified','confirmed')
   AND crm_verified_at BETWEEN :from AND :to
 ORDER BY crm_verified_at DESC LIMIT 5)
UNION ALL
(SELECT 'builder_commission_received', 'Builder commission received: ' || builder_code,
        received_date, '/builder-commissions/' || id
 FROM builder_commissions bc
 JOIN builders b ON b.id = bc.builder_id
 WHERE bc.status='received' AND bc.received_date BETWEEN :from AND :to
 ORDER BY bc.received_date DESC LIMIT 5)
UNION ALL
(SELECT 'partner_payout_paid', 'Partner payout paid: ' || partner_code,
        payout_date, '/payouts/' || id
 FROM partner_payouts pp
 JOIN partners p ON p.id = pp.partner_id
 WHERE pp.status='paid' AND pp.payout_date BETWEEN :from AND :to
 ORDER BY pp.payout_date DESC LIMIT 5)
ORDER BY timestamp DESC
LIMIT 20;
16. CACHING
Redis key format:

text
dashboard:super_admin:{widget}:{from}:{to}:{city_ids}:{builder_ids}:{project_ids}:{source}
TTL per widget:

Widget	TTL (seconds)
summary	60
lead-funnel	60
commission	60
finance	300
city-performance	300
top-partners	300
employee-performance	300
activity-feed	30
alerts	60
leads-summary	60
site-visits	60
finance-snapshot	60
Cache bypass:

?bypass_cache=true → skip Redis, hit DB fresh, update Redis

Cache invalidation:

TTL automatic

Optional: publish Redis invalidation event on critical actions (new booking verified, partner approved, etc.) — Phase 2 enhancement

Response header:

text
X-Cache: HIT | MISS
X-Cache-TTL: 45  (remaining seconds)
Cache-Control: private, max-age=60
17. UI STATES
Loading state
Each widget shows skeleton loader

Skeleton should match final layout (no layout shift)

Top bar filter skeleton

Empty state
Widget	Empty message	CTA
KPI cards	0	"Onboard builders/partners"
Lead funnel	"No leads yet"	"Add cities + builders to start"
Commission	₹0	—
Finance	₹0	—
City performance	"No cities configured"	"Add cities →" link to /admin/cities
Top partners	"No partner activity yet"	"Approve partners →" link
Employee performance	"No employee data"	—
Activity feed	"No activity yet"	—
Alerts	"All caught up 🎉"	—
Error state
Widget-level error boundary

Error message + "Retry" button

Other widgets still render if one fails

No-results state (filters applied)
"No data for selected filters"

"Clear filters" button

18. IMPLEMENTATION CHECKLIST
Backend
□ 12 read API endpoints (incl. `/leads-summary`, `/site-visits`, `/finance-snapshot`)
□ 4 export API endpoints
□ Redis cache layer with TTL
□ Cache bypass (bypass_cache=true)
□ Date range validation (max 2 years)
□ Previous period calculation
□ Delta % calculation
□ Multi-select filter parsing
□ Filter validation + error responses
□ PDF generator service
□ Excel generator service (multi-sheet)
□ Audit log for exports
□ Materialized views (if using): mv_city_daily_stats, mv_partner_performance, mv_employee_performance
Frontend
□ Dashboard page component
□ Filter bar component (date + 4 multi-selects)
□ Refresh bar component (button + last-updated timer)
□ Export menu component
□ 5 KPI cards with delta display
□ Lead funnel component (chart + conversion)
□ Commission widgets (4 values + delta)
□ Finance widgets (3 values + profit %)
□ City performance table (sortable, top 5, show all modal)
□ Top partners chart (horizontal bars, top 10)
□ Employee performance widget
□ Activity feed component (last 20, relative time)
□ Alerts widget (8 types + click navigation + sidebar badges)
□ Leads Summary widget (#17), Site Visits widget (#18), Finance Snapshot widget (#20)
□ Wire frontend dashboard to live APIs (replace mock dataset)
□ Update Super Admin sidebar (`apps/web/src/config/navigation.ts`) with #17–#20 links
□ URL persistence (filters in query params)
□ localStorage persistence (restore filters on next login)
□ Loading skeleton for each widget
□ Empty state for each widget
□ Error state + retry for each widget
□ Drill-down links
□ Currency formatter (₹ Indian numbering)
□ Delta formatter (green/red/gray/New)
□ Relative time formatter
□ Responsive layout (desktop + tablet)
19. OPEN QUESTIONS (Confirm Before Build)
#	Question	Default Assumption
1	"Refresh" button — single combined endpoint or parallel calls?	Parallel calls to 9 endpoints (simpler, faster)
2	Export sync or async?	Sync for Phase 1 (small data)
3	Materialized views — needed in Phase 1?	Optional — use regular queries initially; add MV when data > 10k rows
4	Audit log for every dashboard view?	No — only for exports
5	"Last updated" persistence across sessions?	No — resets on page load
END OF RESPONSIBILITY #2

text

---

## 📥 Save Instructions

1. Upar wale code block ko copy karo
2. `RESPONSIBILITY-02-SuperAdmin-Dashboard.md` naam se save karo
3. Coding agent ko de do

---

## ✅ Is File Mein Kya-Kya Covered Hai

| Section | Contents |
|---|---|
| Overview | Purpose + core principle |
| Prerequisites | Tables + auth needed |
| Confirmed Decisions | All 9 finalized decisions |
| Scope | IN + OUT |
| Dashboard Layout | ASCII wireframe |
| Global Filters | 5 filters + validation |
| Previous Period & Delta | Calculation logic |
| Widget Specs | 12 widgets with SQL + behavior (incl. #17, #18, #20 snapshots & 8 alerts) |
| Sidebar Navigation | Complete Super Admin menu map (Section 5B) |
| Refresh Strategy | Manual, cache TTL, dynamic API calls |
| Export | PDF + Excel, full + per-widget |
| API Endpoints | 16 endpoints (12 read + 4 export) |
| Request/Response Examples | 6 detailed examples |
| Business Rules | 20 rules |
| Acceptance Criteria | 34 checklist items |
| SQL Queries | Reference queries |
| Caching | Redis keys + TTL |
| UI States | Loading, empty, error, no-results |
| Implementation Checklist | Backend + frontend tasks |
| Open Questions | 5 confirmations |

---

Agar koi section expand karna hai ya koi detail add/change karni hai — batao, file update kar dunga. Warna ye ready hai coding agent ko dene ke liye.
