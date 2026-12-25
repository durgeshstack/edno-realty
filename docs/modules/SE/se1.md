# RESPONSIBILITY-SE-01 — Sales Executive Dashboard

**Sequence:** SE-01 (Sales Executive #1)  
**Role:** Sales Executive (internal — created by City Admin under Sales Manager)  
**Depends on:** #1 Auth, CA-02 Employee Management, CCM-02 Leads Management (transfer to Sales), CA-04 Site Visits, CA-05 Booking Verification, #17 Leads Management  
**Blocks:** Sales Executive daily operations — site visits, bookings, follow-ups

---

## 1. OVERVIEW

Sales Executive ka main landing screen — **apne assigned customers/leads ka snapshot**. Sab data auto-filtered to own assigned leads only (`leads.current_assigned_to = currentUser.id` + `assignment_queue = 'sales'`). Ye **individual contributor** role hai — no team management, no assignment control.

**Core principle:**
- **Auto-scoped to own leads** — `current_assigned_to = currentUser.id` + `assignment_queue = 'sales'`
- **Own city only** — same as Sales Manager
- **Individual contributor** — no team data
- **Site visit focused** — schedule, complete, follow-up
- **Booking focused** — create bookings, track verification
- **Quick actions** — schedule site visit, create booking
- **No team management** — no executive list, no reassign
- **No reports** — reports are Sales Manager's domain
- **No export** — dashboard only

**What Sales Executive sees:**
- KPI cards (my leads, site visits scheduled, site visits completed, bookings, conversions, SLA breaches)
- **Today's site visits** (actionable — mark complete)
- **Upcoming site visits** (next 7 days)
- **New assigned leads** (first contact pending)
- **Bookings in progress** (pending CRM verification)
- **Bookings confirmed** (recent)
- My lead status breakdown
- My performance (this month)
- Recent activity feed
- Quick action CTAs

**What Sales Executive does NOT do:**
- See other executives' leads
- Assign / reassign leads (Sales Manager only)
- View team performance (Sales Manager only)
- View reports (Sales Manager only)
- View CC team data
- View partner commission / builder commission
- Bulk actions — Phase 1
- Export — no
- CRM verify bookings (City Admin / Super Admin only)
- Builder confirm bookings (Builder Portal only)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Sales Executive login
- [ ] CA-02 Employee Management complete — Sales Executive created under Sales Manager
- [ ] CCM-02 Leads Management complete — lead transfer to Sales queue
- [ ] CA-04 Site Visits complete — site visit workflow
- [ ] CA-05 Booking Verification complete — booking schema
- [ ] #17 Leads Management complete — lead schema + statuses
- [ ] Phase 1 base tables: `users`, `leads`, `lead_assignments`, `lead_followups`, `lead_status_history`, `site_visits`, `bookings`, `customers`, `projects`, `units`, `cities`, `audit_logs`
- [ ] `users` has: `manager_id`, `role_slug = 'sales_executive'`, `city_id`
- [ ] `leads` has: `current_assigned_to`, `status`, `city_id`, `assignment_queue = 'sales'`
- [ ] `lead_assignments` has: `action_deadline`, `sla_breached`
- [ ] `site_visits` has: `lead_id`, `project_id`, `scheduled_date`, `scheduled_time`, `assigned_sales_executive`, `status`, `feedback`
- [ ] `bookings` has: `lead_id`, `unit_id`, `sales_exec_id`, `status`, `builder_confirmed_at`, `crm_verified_at`
- [ ] Settings: `lead.sla_followup_hours` (24), `lead.sla_manager_action_minutes` (60)
- [ ] Redis cache configured

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Own leads only** (`current_assigned_to = currentUser.id` + `assignment_queue = 'sales'`) |
| D-2 | Refresh | **Manual** — Refresh button, no polling |
| D-3 | Date range | Default: current month; max **2 years** |
| D-4 | Delta % | **Yes** — previous period comparison |
| D-5 | Activity feed | **Last 10 events** (own) |
| D-6 | Site visit queue | **Today + upcoming 7 days** (actionable) |
| D-7 | New leads queue | **First contact pending** |
| D-8 | Booking queue | **In-progress + pending CRM verify** |
| D-9 | SLA monitor | **Own leads SLA** |
| D-10 | Performance | **This month** summary |
| D-11 | Export | **❌ Not available** |
| D-12 | Cache TTL | **60s–5min** |
| D-13 | Quick actions | **Schedule site visit + Create booking** |
| D-14 | Team comparison | **❌ Hidden** (no leaderboard) |
| D-15 | Other executive data | **❌ Hidden** |
| D-16 | Commission | **❌ Hidden** |
| D-17 | Partner info | **❌ Hidden** (source label only — "Partner") |
| D-18 | KPI cards | **6 cards** |
| D-19 | Pending actions | **Today's site visits + bookings pending + new leads** |
| D-20 | Reassign | **❌ Not allowed** (Sales Manager only) |
| D-21 | Escalation | **✅ Allowed** (to Sales Manager — from lead detail) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Dashboard with 8 widget sections** (own-lead scoped)
- **Date range filter** (only)
- **Delta %** vs previous period
- **Manual refresh**
- **6 KPI cards** — own metrics
- **Today's site visits** — actionable
- **Upcoming site visits** — next 7 days
- **New assigned leads** — first contact pending
- **Bookings in progress** — pending CRM verify
- **My lead status breakdown** — distribution
- **My performance summary** (this month)
- **Recent activity feed** — last 10
- **Quick action CTAs** — schedule site visit, create booking
- **Redis caching**

### ❌ OUT OF SCOPE

- Team data (Sales Manager only)
- Reassign leads (Sales Manager only)
- Reports (Sales Manager)
- Assign unassigned leads (Sales Manager)
- CC team data
- Commission / partner info
- CRM verify bookings (City Admin / Super Admin only)
- Bulk actions — Phase 1
- Export
- Real-time polling — Phase 2

---

## 5. DASHBOARD LAYOUT
┌──────────────────────────────────────────────────────────────────────┐
│ Sales Executive Dashboard · Amit Kumar · Jaipur │
│ [Date Range: This Month ▾] [Refresh] [Last updated: 2 min ago] │
├──────────────────────────────────────────────────────────────────────┤
│ │
│ ROW 1 — KPI CARDS (6 cards) │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │My Leads│ │Site │ │Site │ │Bookings│ │Converted│ │Revenue │ │
│ │ │ │Visits │ │Visits │ │ │ │ │ │ │ │
│ │ │ │Sched. │ │Done │ │Created │ │ │ │ │ │
│ │ 18 │ │ 8 │ │ 6 │ │ 4 │ │ 3 │ │ ₹1.35Cr│ │
│ │ +12% │ │ +15% │ │ +20% │ │ +25% │ │ +30% │ │ +22% │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│ │
│ ROW 2 — PENDING ACTIONS │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ PENDING ACTIONS │ │
│ │ ┌──────────────────────┬──────────────────────────────┐ │ │
│ │ │ 🔴 Today's site visits: 2 │ 🔴 Bookings pending CRM: 2 │ │ │
│ │ │ 🟡 New leads (first contact): 3 │ 🟡 Site visits today: 2 │ │ │
│ │ │ 🟢 Bookings in progress: 3 │ 🟡 CRM verified: 1 │ │ │
│ │ └──────────────────────┴──────────────────────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 3 — TODAY'S SITE VISITS (actionable) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ TODAY'S SITE VISITS (2) [View All →]│ │
│ │ ┌──────────────────────────────────────────────────────┐ │ │
│ │ │ 🟡 Rahul Sharma · LEAD0500 · 10:00 AM (2h away) │ │ │
│ │ │ Green Valley · A-101 · [✓ Mark Complete] │ │ │
│ │ │ [📞 Call] [Reschedule] │ │ │
│ │ ├──────────────────────────────────────────────────────┤ │ │
│ │ │ 🟡 Priya Singh · LEAD0501 · 2:00 PM (6h away) │ │ │
│ │ │ Skyline Towers · B-205 · [✓ Mark Complete] │ │ │
│ │ └──────────────────────────────────────────────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 4 — UPCOMING SITE VISITS (next 7 days) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ UPCOMING SITE VISITS (5) [View All →] │ │
│ │ ┌──────────────────────────────────────────────────────┐ │ │
│ │ │ 📅 Dec 26 · 10:00 AM · Amit Kumar · Green Valley │ │ │
│ │ │ 📅 Dec 27 · 2:00 PM · Neha Gupta · Skyline Towers │ │ │
│ │ │ 📅 Dec 28 · 11:00 AM · Vikram Singh · Green Valley │ │ │
│ │ └──────────────────────────────────────────────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 5 — NEW ASSIGNED LEADS (first contact pending) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ NEW LEADS — FIRST CONTACT PENDING (3) [View All →] │ │
│ │ ┌──────────────────────────────────────────────────────┐ │ │
│ │ │ 🟢 Neha Gupta · LEAD0502 · New │ │ │
│ │ │ Skyline Towers · Transferred 30m ago │ │ │
│ │ │ [📞 Call Now] [Schedule Site Visit] │ │ │
│ │ └──────────────────────────────────────────────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 6 — BOOKINGS IN PROGRESS + MY LEAD STATUS │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ BOOKINGS IN PROGRESS (4) │ │ MY LEAD STATUS (18) │ │
│ │ • BOOK-2026-0001 │ │ • New: 3 │ │
│ │ Rahul Sharma · Pending │ │ • Assigned: 2 │ │
│ │ CRM verify │ │ • Interested: 5 │ │
│ │ [View Booking →] │ │ • Site visit scheduled: 3 │ │
│ │ • BOOK-2026-0002 │ │ • Site visit completed: 3 │ │
│ │ Priya Singh · Confirmed │ │ • Booking completed: 2 │ │
│ │ [View Booking →] │ │ │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 7 — MY PERFORMANCE (This Month) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ MY PERFORMANCE · Dec 1 – Dec 31 │ │
│ │ ┌────────────┬────────────┬────────────┬────────────┐ │ │
│ │ │Leads │Site Visits │Bookings │Revenue │ │ │
│ │ │ 18 │ 8 │ 4 │ ₹1.35 Cr │ │ │
│ │ │ 3 confirmed│ 6 done │ 2 confirmed│ 3 booking │ │ │
│ │ └────────────┴────────────┴────────────┴────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 8 — RECENT ACTIVITY (last 10 events) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ • Site visit scheduled for Rahul Sharma (2 min ago) │ │
│ │ • Booking created: BOOK-2026-0001 (5 min ago) │ │
│ │ • Status changed: LEAD0499 → site_visit_completed (10m) │ │
│ │ • Called Priya Singh — customer interested (20m ago) │ │
│ └────────────────────────────────────────────────────────────┘ │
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
/crm/sales-executive/dashboard?from=2026-12-01&to=2026-12-31

text

---

## 7. WIDGET SPECIFICATIONS

### A. KPI Cards (6 cards)

**All queries auto-filtered by `current_assigned_to = currentUser.id` + `assignment_queue = 'sales'`:**

| Card | SQL |
|---|---|
| **My Leads** | `COUNT(*) FROM leads WHERE current_assigned_to = :userId AND city_id = :cityId AND assignment_queue = 'sales' AND deleted_at IS NULL AND created_at BETWEEN :from AND :to` |
| **Site Visits Scheduled** | `COUNT(*) FROM site_visits sv JOIN leads l ON l.id = sv.lead_id WHERE sv.assigned_sales_executive = :userId AND sv.scheduled_date BETWEEN :from AND :to` |
| **Site Visits Done** | `COUNT(*) FROM site_visits sv JOIN leads l ON l.id = sv.lead_id WHERE sv.assigned_sales_executive = :userId AND sv.status = 'completed' AND sv.scheduled_date BETWEEN :from AND :to` |
| **Bookings Created** | `COUNT(*) FROM bookings b WHERE b.sales_exec_id = :userId AND b.created_at BETWEEN :from AND :to` |
| **Converted (Confirmed)** | `COUNT(*) FROM bookings b WHERE b.sales_exec_id = :userId AND b.status = 'confirmed' AND b.created_at BETWEEN :from AND :to` |
| **Revenue (Confirmed)** | `SUM(b.total_value) FROM bookings b WHERE b.sales_exec_id = :userId AND b.status = 'confirmed' AND b.created_at BETWEEN :from AND :to` |

**Delta %:** vs previous period.

---

### B. Pending Actions Widget

**Actionable counts — own leads only:**

| Action | Query | Link |
|---|---|---|
| Today's site visits | `COUNT(*) FROM site_visits WHERE assigned_sales_executive = :userId AND scheduled_date = CURRENT_DATE AND status = 'scheduled'` | `/crm/sales-executive/site-visits?date=today` |
| Bookings pending CRM verify | `COUNT(*) FROM bookings WHERE sales_exec_id = :userId AND status = 'builder_confirmed'` | `/crm/sales-executive/bookings?status=builder_confirmed` |
| New leads (first contact) | `COUNT(*) FROM leads WHERE current_assigned_to = :userId AND assignment_queue = 'sales' AND status = 'assigned'` | `/crm/sales-executive/leads?status=assigned` |
| Site visits today | `COUNT(*) FROM site_visits WHERE assigned_sales_executive = :userId AND scheduled_date = CURRENT_DATE` | `/crm/sales-executive/site-visits?date=today` |
| Bookings in progress | `COUNT(*) FROM bookings WHERE sales_exec_id = :userId AND status IN ('pending','builder_confirmed','crm_verified')` | `/crm/sales-executive/bookings?status=in_progress` |
| CRM verified | `COUNT(*) FROM bookings WHERE sales_exec_id = :userId AND status = 'crm_verified'` | `/crm/sales-executive/bookings?status=crm_verified` |

**Display:** 2x3 grid of action cards with counts + links.

---

### C. Today's Site Visits (Actionable)

**Own site visits for today:**

```sql
SELECT
    sv.id, sv.site_visit_code, sv.scheduled_date, sv.scheduled_time,
    sv.status, sv.feedback,
    l.id AS lead_id, l.lead_code,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile AS customer_mobile,
    p.name AS project_name,
    u.unit_number AS interested_unit
FROM site_visits sv
JOIN leads l ON l.id = sv.lead_id
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = sv.project_id
LEFT JOIN units u ON u.project_id = p.id
    AND u.status IN ('available','on_hold')
    AND u.deleted_at IS NULL
WHERE sv.assigned_sales_executive = :userId
  AND sv.scheduled_date = CURRENT_DATE
  AND sv.status = 'scheduled'
ORDER BY sv.scheduled_time ASC;
Display per row:

Customer name + lead code

Project name

Scheduled time

Time until visit

[✓ Mark Complete] button

[📞 Call] button

[Reschedule] button

D. Upcoming Site Visits (Next 7 days)
Own site visits for next 7 days:

sql
SELECT
    sv.id, sv.site_visit_code, sv.scheduled_date, sv.scheduled_time,
    l.lead_code,
    c.first_name || ' ' || c.last_name AS customer_name,
    p.name AS project_name
FROM site_visits sv
JOIN leads l ON l.id = sv.lead_id
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = sv.project_id
WHERE sv.assigned_sales_executive = :userId
  AND sv.scheduled_date BETWEEN CURRENT_DATE + 1 AND CURRENT_DATE + 7
  AND sv.status = 'scheduled'
ORDER BY sv.scheduled_date ASC, sv.scheduled_time ASC;
Display: Compact list with date, time, customer, project.

E. New Assigned Leads (First Contact Pending)
Leads transferred from CC team but no contact yet:

sql
SELECT
    l.id, l.lead_code,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile AS customer_mobile,
    p.name AS project_name,
    la.created_at AS assigned_at,
    l.notes
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = l.project_id
LEFT JOIN lead_assignments la ON la.id = (
    SELECT id FROM lead_assignments WHERE lead_id = l.id ORDER BY created_at DESC LIMIT 1
)
WHERE l.current_assigned_to = :userId
  AND l.assignment_queue = 'sales'
  AND l.status = 'assigned'
  AND l.city_id = :cityId
ORDER BY la.created_at DESC
LIMIT 5;
Display per row:

Customer name + lead code

Project name

Notes from CC team (e.g., "Customer interested in 2 BHK")

Assigned time

[📞 Call Now] button

[Schedule Site Visit] button

F. Bookings in Progress + My Lead Status
Bookings in progress:

sql
SELECT
    b.id, b.booking_code, b.status, b.booking_date,
    b.booking_amount, b.total_value, b.agreement_value,
    c.first_name || ' ' || c.last_name AS customer_name,
    p.name AS project_name,
    u.unit_number, u.unit_type
FROM bookings b
JOIN customers c ON c.id = b.customer_id
JOIN projects p ON p.id = b.project_id
JOIN units u ON u.id = b.unit_id
WHERE b.sales_exec_id = :userId
  AND b.status IN ('pending','builder_confirmed','crm_verified')
ORDER BY b.created_at DESC
LIMIT 5;
Display per row:

Booking code

Customer name

Project + unit

Status badge

[View Booking →] link

My lead status breakdown:

sql
SELECT
    COUNT(*) FILTER (WHERE status = 'new') AS new_count,
    COUNT(*) FILTER (WHERE status = 'assigned') AS assigned_count,
    COUNT(*) FILTER (WHERE status = 'first_call_completed') AS first_call_count,
    COUNT(*) FILTER (WHERE status = 'interested') AS interested_count,
    COUNT(*) FILTER (WHERE status = 'follow_up') AS follow_up_count,
    COUNT(*) FILTER (WHERE status = 'site_visit_scheduled') AS sv_scheduled_count,
    COUNT(*) FILTER (WHERE status = 'site_visit_completed') AS sv_completed_count,
    COUNT(*) FILTER (WHERE status = 'booking_completed') AS booking_completed_count,
    COUNT(*) FILTER (WHERE status = 'booking_verified') AS booking_verified_count,
    COUNT(*) FILTER (WHERE status IN ('lost','not_interested','cancelled','invalid')) AS lost_count
FROM leads
WHERE current_assigned_to = :userId
  AND assignment_queue = 'sales'
  AND city_id = :cityId
  AND deleted_at IS NULL;
G. My Performance (This Month)
Summary card:

sql
SELECT
    COUNT(DISTINCT l.id) AS leads_assigned,
    COUNT(DISTINCT sv.id) AS site_visits_scheduled,
    COUNT(DISTINCT sv.id) FILTER (WHERE sv.status = 'completed') AS site_visits_completed,
    COUNT(DISTINCT b.id) AS bookings_created,
    COUNT(DISTINCT b.id) FILTER (WHERE b.status = 'confirmed') AS bookings_confirmed,
    SUM(b.total_value) FILTER (WHERE b.status = 'confirmed') AS revenue_confirmed
FROM leads l
LEFT JOIN site_visits sv ON sv.lead_id = l.id
LEFT JOIN bookings b ON b.lead_id = l.id
WHERE l.current_assigned_to = :userId
  AND l.assignment_queue = 'sales'
  AND l.created_at BETWEEN :from AND :to;
Display: 4-5 KPIs with conversion rates.

H. Activity Feed (Last 10 Events)
Sources (own only):

Event Type	Source
Site visit scheduled	site_visits WHERE assigned_sales_executive = :userId
Site visit completed	site_visits WHERE status = 'completed' AND assigned_sales_executive = :userId
Booking created	bookings WHERE sales_exec_id = :userId
Booking confirmed	bookings WHERE status = 'confirmed' AND sales_exec_id = :userId
Status changed	lead_status_history WHERE changed_by = :userId
Lead assigned	lead_assignments WHERE assigned_to = :userId
Call logged	communications WHERE user_id = :userId AND entity_type = 'lead'
Merge + sort DESC → LIMIT 10

8. API ENDPOINTS
#	Method	Endpoint	Purpose	Cache TTL
1	GET	/api/crm/sales-executive/dashboard/summary	KPI cards + pending actions	60s
2	GET	/api/crm/sales-executive/dashboard/today-site-visits	Today's site visits	30s
3	GET	/api/crm/sales-executive/dashboard/upcoming-site-visits	Next 7 days site visits	5m
4	GET	/api/crm/sales-executive/dashboard/new-leads	First contact pending	60s
5	GET	/api/crm/sales-executive/dashboard/bookings-in-progress	Bookings in progress	5m
6	GET	/api/crm/sales-executive/dashboard/status-breakdown	My lead status	5m
7	GET	/api/crm/sales-executive/dashboard/performance	This month performance	5m
8	GET	/api/crm/sales-executive/dashboard/activity-feed	Last 10 events	30s
Common query params:

text
from=YYYY-MM-DD              (required, default current month start)
to=YYYY-MM-DD                (required, default today)
bypass_cache=true|false      (optional, default false)
Role scoping: Middleware auto-filters by current_assigned_to = currentUser.id + assignment_queue = 'sales'

9. REQUEST / RESPONSE EXAMPLES
Example 1: /summary
Response:

json
{
  "executive": {
    "id": 30,
    "name": "Amit Kumar",
    "employee_code": "EMP0030"
  },
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "previous_period": { "from": "2026-10-31", "to": "2026-11-30" }
  },
  "kpi": {
    "my_leads": { "total": 18, "previous_total": 16, "delta_percent": 12.50 },
    "site_visits_scheduled": { "total": 8, "previous_total": 7, "delta_percent": 14.29 },
    "site_visits_completed": { "total": 6, "previous_total": 5, "delta_percent": 20.00 },
    "bookings_created": { "total": 4, "previous_total": 3, "delta_percent": 33.33 },
    "bookings_confirmed": { "total": 3, "previous_total": 2, "delta_percent": 50.00 },
    "revenue_confirmed": { "total": 13500000, "previous_total": 11000000, "delta_percent": 22.73 }
  },
  "pending_actions": {
    "today_site_visits": 2,
    "bookings_pending_crm": 2,
    "new_leads_first_contact": 3,
    "site_visits_today": 2,
    "bookings_in_progress": 4,
    "crm_verified": 1
  },
  "generated_at": "2026-12-25T10:00:00Z",
  "cache_ttl_seconds": 60,
  "refreshed_manually": false
}
Example 2: /today-site-visits
Response:

json
{
  "total": 2,
  "site_visits": [
    {
      "id": 200,
      "site_visit_code": "SV-2026-0200",
      "lead_id": 500,
      "lead_code": "LEAD0500",
      "customer": { "name": "Rahul Sharma", "mobile": "98765****0" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "scheduled_time": "10:00",
      "status": "scheduled",
      "hours_until_visit": 2
    },
    {
      "id": 201,
      "site_visit_code": "SV-2026-0201",
      "lead_id": 501,
      "lead_code": "LEAD0501",
      "customer": { "name": "Priya Singh", "mobile": "98765****1" },
      "project": { "id": 26, "name": "Skyline Towers" },
      "scheduled_time": "14:00",
      "status": "scheduled",
      "hours_until_visit": 6
    }
  ]
}
Example 3: /new-leads
Response:

json
{
  "total": 3,
  "leads": [
    {
      "lead_id": 502,
      "lead_code": "LEAD0502",
      "customer": { "name": "Neha Gupta", "mobile": "98765****2" },
      "project": { "id": 26, "name": "Skyline Towers" },
      "assigned_at": "2026-12-25T09:30:00Z",
      "notes": "Customer interested in 2 BHK, available on weekends"
    }
  ]
}
Example 4: /bookings-in-progress
Response:

json
{
  "total": 4,
  "bookings": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "status": "builder_confirmed",
      "status_display": "Pending CRM Verification",
      "customer": { "name": "Rahul Sharma" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "unit": { "unit_number": "A-101", "unit_type": "2 BHK" },
      "booking_date": "2026-12-12",
      "total_value": 4500000,
      "agreement_value": 4450000
    }
  ]
}
Example 5: /performance
Response:

json
{
  "period": { "from": "2026-12-01", "to": "2026-12-31" },
  "leads_assigned": 18,
  "site_visits_scheduled": 8,
  "site_visits_completed": 6,
  "bookings_created": 4,
  "bookings_confirmed": 3,
  "revenue_confirmed": 13500000,
  "lead_to_booking_percent": 22.22,
  "site_visit_to_booking_percent": 50.00,
  "avg_booking_value": 4500000
}
10. FRONTEND SCREENS
Screen 1: Sales Executive Dashboard
URL: /crm/sales-executive/dashboard

Features:

Top bar: Executive name + city + date range filter + refresh

6 KPI cards (with delta %)

Pending actions widget (2x3 grid)

Today's site visits (actionable — Mark Complete, Call, Reschedule)

Upcoming site visits (next 7 days)

New assigned leads (first contact pending — Call Now, Schedule Site Visit)

Bookings in progress + My lead status

Performance summary

Activity feed (last 10)

Behavior:

On load → fetch all 8 endpoints

Date change → re-fetch all 8

Refresh → re-fetch with ?bypass_cache=true

Quick actions → Mark Complete (site visit), Schedule Site Visit, Create Booking

All links → drill-down to leads/site-visits/bookings

Screen 2: Quick Mark Complete Modal
Opens on: "Mark Complete" button from today's site visits

text
┌──────────────────────────────────────────────────┐
│  Mark Site Visit Complete                    ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0200 · Rahul Sharma · A-101             │
│                                                   │
│  Outcome *                                        │
│  ○ Customer liked the property                    │
│  ○ Customer interested                            │
│  ○ Customer not interested                        │
│  ○ Other                                          │
│                                                   │
│  Feedback *                                       │
│  ┌────────────────────────────────────────┐      │
│  │ Customer liked A-101. Interested in    │      │
│  │ 2 BHK with parking.                    │      │
│  └────────────────────────────────────────┘      │
│                                                   │
│  Next Step                                        │
│  ○ Create booking                                 │
│  ○ Schedule follow-up                             │
│  ○ No further action                              │
│                                                   │
│  [Cancel]  [Mark Complete]                        │
└──────────────────────────────────────────────────┘
Behavior:

Updates site visit status = completed + feedback

Updates lead status = site_visit_completed

Optional next step (booking or follow-up)

Toast: "Site visit completed."

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own assigned leads	Backend middleware
BR-2	Only current_assigned_to = currentUser.id + assignment_queue = 'sales' visible	Backend scope
BR-3	No team data visible	Backend filter
BR-4	No reassign / no assignment control	No endpoints
BR-5	No export	No export endpoint
BR-6	Partner info hidden — source label only	Backend filter
BR-7	Commission hidden	Backend filter
BR-8	CRM verify not allowed — City Admin / Super Admin only	No endpoint
BR-9	Builder confirm not allowed — Builder Portal only	No endpoint
BR-10	Date range max 2 years	Validation
BR-11	Delta % vs previous period	Backend
BR-12	Manual refresh bypasses cache	bypass_cache=true
BR-13	Cache TTL — 60s to 5min	Redis
BR-14	Activity feed — last 10 events (own)	Backend
BR-15	Today's site visits — actionable	Backend
BR-16	Upcoming site visits — next 7 days	Backend
BR-17	New leads — first contact pending (status = 'assigned')	Backend
BR-18	Bookings in progress — own bookings	Backend
BR-19	Performance — this month only	Backend
BR-20	Quick actions from dashboard	Frontend → modal
BR-21	No bulk actions	Phase 1
BR-22	Views not logged	No audit on dashboard view
BR-23	Mark complete → site visit status update + lead status update + audit log	Backend (via SE-03)
BR-24	No team comparison / leaderboard	Backend filter
12. AUDIT LOG EVENTS
Event	entity_type	action
Site visit marked complete (from dashboard)	site_visit	complete
Booking created (from dashboard quick action)	booking	create
Dashboard viewed	❌	Not logged
13. UI STATES
Loading states
KPI cards skeleton

Pending actions skeleton

Today's site visits skeleton

Upcoming site visits skeleton

New leads skeleton

Bookings in progress skeleton

Status breakdown skeleton

Performance skeleton

Activity feed skeleton

Refresh spinner

Empty states
State	Display
No leads assigned	"No leads assigned to you yet. Check back soon!"
No today's site visits	"No site visits scheduled for today. 🎉"
No upcoming site visits	"No upcoming site visits in next 7 days."
No new leads	"No new leads for first contact. 🎉"
No bookings in progress	"No bookings in progress."
No activity	"No recent activity."
No performance data	"No leads in this period."
Error states
API error → toast + retry

Cache failure → fallback to DB

Widget-level error boundary — one fails, others render

401 (session expired) → redirect to login

Success states
Refresh complete → toast "Data refreshed"

Site visit marked complete → toast "Site visit completed."

Booking created → toast "Booking created."

14. ACCEPTANCE CRITERIA
Dashboard Load
□ Dashboard loads < 2 sec (with cache)
□ Executive name + city in header
□ All 6 KPI cards show correct counts + delta %
□ Pending actions widget shows 6 counts with links
□ Today's site visits loads (actionable)
□ Upcoming site visits loads (next 7 days)
□ New leads (first contact pending) loads
□ Bookings in progress loads
□ Status breakdown loads
□ Performance summary loads
□ Activity feed shows last 10 own events
Filters
□ Date range filter works (default: current month)
□ Date range max 2 years enforced
□ Refresh button bypasses cache
□ "Last updated" shows correctly
□ Filter state in URL
Data Scoping
□ All data filtered to own assigned leads
□ No other executive's leads visible
□ No team data visible
□ No CC team data visible
□ No partner commission visible
□ Partner info hidden (source label only)
Quick Actions
□ Mark Complete button from today's site visits opens modal
□ Modal updates site visit + lead status
□ Call Now button works
□ Reschedule button works
□ Schedule Site Visit button works
□ Toast on success
□ Audit log created
Drill-downs
□ KPI card click → filtered leads list
□ Pending action click → filtered list
□ Site visit row → site visit detail
□ New lead row → lead detail
□ Booking row → booking detail
□ Status breakdown item → filtered list
□ Activity item → relevant entity
General
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
□ No team management buttons
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/sales-executive/dashboard/summary
□ GET /api/crm/sales-executive/dashboard/today-site-visits
□ GET /api/crm/sales-executive/dashboard/upcoming-site-visits
□ GET /api/crm/sales-executive/dashboard/new-leads
□ GET /api/crm/sales-executive/dashboard/bookings-in-progress
□ GET /api/crm/sales-executive/dashboard/status-breakdown
□ GET /api/crm/sales-executive/dashboard/performance
□ GET /api/crm/sales-executive/dashboard/activity-feed
□ Sales Executive scope middleware (current_assigned_to = currentUser.id + assignment_queue = 'sales')
□ Redis cache with TTL per widget
□ Cache bypass (bypass_cache=true)
□ Previous period calculation
□ Delta % calculation
□ Activity feed merge + sort + limit 10
□ Today's site visits computation
□ Upcoming site visits computation (next 7 days)
□ New leads (first contact pending) computation
□ Bookings in progress computation
□ Performance aggregation
□ Data filtering (partner info, commission, CC team data hidden)
□ Date range validation (2 years max)
Frontend
□ Dashboard page component
□ Top bar (executive info + date filter + refresh)
□ 6 KPI cards with delta display
□ Pending actions widget (2x3 grid)
□ Today's site visits component (with Mark Complete, Call, Reschedule)
□ Upcoming site visits component
□ New leads component (with Call Now, Schedule Site Visit)
□ Bookings in progress component
□ Status breakdown widget
□ Performance summary widget
□ Activity feed component
□ Quick mark complete modal
□ Drill-down links
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ URL persistence
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-SE-01

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-SE-01-SalesExecutive-Dashboard.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Own assigned leads (`current_assigned_to = currentUser.id` + `assignment_queue = 'sales'`) |
| **KPI cards** | 6 cards (my leads, site visits scheduled, site visits done, bookings created, converted, revenue) |
| **Pending actions** | Today's site visits, bookings pending CRM, new leads, bookings in progress, CRM verified |
| **Today's site visits** | Actionable (Mark Complete, Call, Reschedule) |
| **Upcoming site visits** | Next 7 days |
| **New leads** | First contact pending (with Call Now, Schedule Site Visit) |
| **Bookings in progress** | Own bookings (pending / builder_confirmed / crm_verified) |
| **Status breakdown** | Own lead status distribution |
| **Performance** | This month summary (leads, site visits, bookings, revenue) |
| **Activity feed** | Last 10 own events |
| **Quick actions** | Mark complete site visit, schedule site visit, create booking |
| **No team data** | ❌ Hidden (Sales Manager only) |
| **No reassign** | ❌ Sales Manager only |
| **No reports** | ❌ Sales Manager only |
| **No export** | ❌ Not available |
| **No CRM verify** | ❌ City Admin / Super Admin only |
| **Filters** | Date range only |
| **Cache** | Redis 60s–5min |

---


