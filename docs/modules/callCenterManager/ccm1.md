# RESPONSIBILITY-CCM-01 — Call Center Manager Dashboard

**Sequence:** CCM-01 (Call Center Manager #1)  
**Role:** Call Center Manager (internal — created by City Admin)  
**Depends on:** #1 Auth, CA-02 Employee Management (City Admin creates CC Manager), CA-03 Leads Management, CA-04 Site Visits, #17 Leads Management  
**Blocks:** Call center team operations — lead queue, follow-ups, team oversight

---

## 1. OVERVIEW

Call Center Manager ka main landing screen — **own team ka complete snapshot**. Sab data auto-filtered to:
- **Own city** (`city_id = currentUser.city_id`) — from CA-02
- **Own team** (Call Center Executives assigned under this manager — `manager_id = currentUser.id`)

**Core principle:**
- **Auto-scoped to city + team** — no city/team filter needed
- **Team performance** — CC Executive-wise metrics
- **Lead queue** — unassigned + assigned leads (call center queue)
- **Follow-up tracking** — overdue, today, upcoming
- **SLA monitoring** — breached, at-risk, on-track
- **Conversion tracking** — leads assigned → conversions
- **Real API calls** — dynamic data from DB
- **Manual refresh** — no polling
- **Redis cache** with TTL
- **Delta %** vs previous period
- **No financial data** — commission/payout hidden
- **No partner info** — hidden

**What Call Center Manager sees:**
- Team KPIs (total leads, assigned, contacted, converted)
- Team performance (CC Executive-wise)
- Lead queue status (unassigned, assigned, in progress)
- Follow-up status (overdue, today, upcoming)
- SLA breach alerts
- Today's activity
- Recent conversions
- Recent activity feed
- Team capacity (workload per executive)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — CC Manager login
- [ ] CA-02 Employee Management complete — CC Manager + CC Executives created
- [ ] CA-03 Leads Management complete — lead assignment + lifecycle
- [ ] CA-04 Site Visits complete — site visit workflow
- [ ] #17 Leads Management complete — full lead schema
- [ ] Phase 1 base tables: `users` (with `manager_id`), `leads`, `lead_assignments`, `lead_followups`, `lead_status_history`, `cities`, `projects`
- [ ] `users` table has: `manager_id` (CC Executive's manager = CC Manager), `city_id`, `role_slug = 'call_center_executive'`
- [ ] `leads` has: `current_assigned_to`, `status`, `assignment_queue`, `city_id`
- [ ] `lead_assignments` has: `action_deadline`, `sla_breached`, `escalated_at`, `escalated_to`
- [ ] `lead_followups` has: `next_followup_at`, `user_id`
- [ ] Redis cache configured
- [ ] Settings: `lead.sla_first_call_minutes` (15), `lead.sla_followup_hours` (24), `lead.sla_manager_action_minutes` (60), `lead.max_per_executive` (50)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city + own team** (`manager_id = currentUser.id`) |
| D-2 | Refresh | **Manual** — Refresh button, no polling |
| D-3 | Date range | Default: current month; max **2 years** |
| D-4 | Delta % | **Yes** — previous period comparison |
| D-5 | Activity feed | **Last 10 events** (team-scoped) |
| D-6 | Team performance | **All CC Executives** under this manager |
| D-7 | Top performers | **Top 5** by conversions |
| D-8 | Lead queue | **Call center queue** only (assigned to CC team) |
| D-9 | Follow-ups | **Overdue + Today + Upcoming** |
| D-10 | SLA monitor | **Breached + At-risk** count |
| D-11 | Export | **❌ Not available** (dashboard is view-only) |
| D-12 | Cache TTL | **60s–5min** |
| D-13 | Commission/payout data | **❌ Hidden** |
| D-14 | Partner info | **❌ Hidden** |
| D-15 | Reassignment capability | **Quick actions** on dashboard (from lead row) |
| D-16 | Team capacity widget | **Visible** — workload per executive vs max |
| D-17 | Quick actions | **Reassign lead** from dashboard (with reason) |
| D-18 | Pending actions | **Unassigned leads, SLA breaches, overdue follow-ups** |
| D-19 | KPI cards | **6 cards** |
| D-20 | Team size limit | **10 CC Executives** (configurable) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Dashboard with 8 widget sections** (team-scoped)
- **Date range filter** (only)
- **Delta %** vs previous period
- **Manual refresh**
- **6 KPI cards** — team metrics
- **Team performance** widget (executive-wise)
- **Lead queue status** widget (unassigned / assigned / contacted)
- **Follow-up tracking** widget (overdue / today / upcoming)
- **SLA monitor** widget (breached / at-risk)
- **Team capacity** widget (workload per exec)
- **Top performers** widget (top 5 by conversions)
- **Recent activity feed** (last 10 team events)
- **Pending actions widget** (actionable counts)
- **Quick reassign** from pending actions
- **Redis caching**

### ❌ OUT OF SCOPE

- City-wide lead data (only own team)
- Other CC Manager teams (hidden)
- Sales team data (separate role)
- Partner commission — hidden
- Builder commission — hidden
- Financial reports — hidden
- Sales Executive metrics — hidden (only CC Executives)
- Lead creation — Sales Exec / partner / customer portal
- Bulk actions — Phase 2
- Real-time polling — Phase 2
- Custom dashboards — Phase 2
- Export — Phase 1 no

---

## 5. DASHBOARD LAYOUT
┌──────────────────────────────────────────────────────────────────────┐
│ Call Center Manager Dashboard · Jaipur │
│ Team: 8 CC Executives [Manager Name] │
│ [Date Range: This Month ▾] [Refresh] [Last updated: 2 min ago] │
├──────────────────────────────────────────────────────────────────────┤
│ │
│ ROW 1 — KPI CARDS (6 cards) │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │Leads │ │Contacted│ │Interested│ │Converted│ │SLA │ │Overdue │ │
│ │Assigned│ │ │ │ │ │to Site │ │Breach │ │Followup│ │
│ │ 120 │ │ 95 │ │ 45 │ │ Visit │ │ 8 │ │ 5 │ │
│ │ │ │ │ │ │ │ 18 │ │ │ │ │ │
│ │ +12% │ │ +8% │ │ +15% │ │ +20% │ │ -3 │ │ +1 │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│ │
│ ROW 2 — PENDING ACTIONS + LEAD QUEUE │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ PENDING ACTIONS │ │ LEAD QUEUE │ │
│ │ • Unassigned leads: 12 │ │ • Unassigned: 12 │ │
│ │ • SLA breached: 8 │ │ • Assigned (in progress): 87 │ │
│ │ • Overdue follow-ups: 5 │ │ • First call pending: 21 │ │
│ │ • At-risk SLA: 15 │ │ • Awaiting re-contact: 18 │ │
│ │ │ │ │ │
│ │ [View All →] │ │ [Go to Leads →] │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 3 — TEAM PERFORMANCE (CC Executives) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ CC EXECUTIVE PERFORMANCE (8 executives) │ │
│ │ ┌─────────────┬───────┬────────┬────────┬────────┬───────┐│ │
│ │ │Name │Leads │Called │Convert.│SLA Br. │Cap. ││ │
│ │ ├─────────────┼───────┼────────┼────────┼────────┼───────┤│ │
│ │ │Amit Kumar │ 25 │ 22 │ 5 │ 1 │ 25/50 ││ │
│ │ │Priya Singh │ 20 │ 18 │ 4 │ 0 │ 20/50 ││ │
│ │ │Suresh Mgr │ 18 │ 15 │ 3 │ 2 │ 18/50 ││ │
│ │ │... │ ... │ ... │ ... │ ... │ ... ││ │
│ │ └─────────────┴───────┴────────┴────────┴────────┴───────┘│ │
│ │ [View Team Performance →] │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 4 — TEAM CAPACITY + SLA MONITOR │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ TEAM CAPACITY (avg 25/50)│ │ SLA MONITOR │ │
│ │ │ │ • Breached: 8 │ │
│ │ ▓▓▓▓▓▓▓▓▓▓░░░░░░░░ 50% │ │ • At-risk (< 15 min): 15 │ │
│ │ │ │ • On-track: 90 │ │
│ │ By executive: │ │ │ │
│ │ • Amit Kumar: 25/50 │ │ [View SLA Details →] │ │
│ │ • Priya Singh: 20/50 │ │ │ │
│ │ • Suresh Mgr: 18/50 │ │ │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 5 — TOP PERFORMERS + FOLLOW-UP STATUS │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ TOP PERFORMERS (Top 5) │ │ FOLLOW-UP STATUS │ │
│ │ │ │ • Overdue: 5 │ │
│ │ 1. Amit Kumar · 5 conv. │ │ • Today: 12 │ │
│ │ 2. Priya Singh · 4 conv. │ │ • Tomorrow: 8 │ │
│ │ 3. Neha Verma · 3 conv. │ │ • This week: 25 │ │
│ │ 4. Rajesh Singh · 3 conv.│ │ │ │
│ │ 5. Anil Kumar · 2 conv. │ │ [View Follow-ups →] │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 6 — ACTIVITY FEED (last 10 team events) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ • Amit Kumar called Rahul Sharma — Lead interested (2m) │ │
│ │ • Lead LEAD0501 assigned to Priya Singh (5m) │ │
│ │ • SLA breach: LEAD0499 (Suresh Mgr) — 15 min overdue (8m) │ │
│ │ • Priya Singh scheduled site visit for LEAD0498 (12m) │ │
│ │ • Lead LEAD0502 unassigned (15m) │ │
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
/crm/cc-manager/dashboard?from=2026-12-01&to=2026-12-31

text

**Note:** No city filter (auto-scoped), no team filter (own team only — no multi-select).

---

## 7. WIDGET SPECIFICATIONS

### A. KPI Cards (6 cards)

**All queries auto-filtered by `manager_id = currentUser.id` (for leads assigned to team) OR `city_id = currentUser.city_id` + `assignment_queue = 'call_center'`:**

| Card | SQL |
|---|---|
| **Leads Assigned** | `COUNT(*) FROM leads WHERE city_id = :cityId AND assignment_queue = 'call_center' AND current_assigned_to IN (SELECT id FROM users WHERE manager_id = :managerId) AND created_at BETWEEN :from AND :to` |
| **Contacted** | `COUNT(*) FROM leads WHERE ... AND status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')` |
| **Interested** | `COUNT(*) FROM leads WHERE ... AND status IN ('interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')` |
| **Converted to Site Visit** | `COUNT(*) FROM leads WHERE ... AND status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')` |
| **SLA Breach** | `COUNT(*) FROM lead_assignments WHERE lead_id IN (...team leads...) AND sla_breached = TRUE AND created_at BETWEEN :from AND :to` |
| **Overdue Follow-up** | `COUNT(*) FROM lead_followups lf JOIN leads l ON l.id = lf.lead_id WHERE l.current_assigned_to IN (team) AND lf.next_followup_at < NOW() AND lf.outcome IS NULL` |

**Delta %:** vs previous period (same length).

---

### B. Pending Actions Widget

**Actionable counts for manager:**

| Action | Query | Link |
|---|---|---|
| Unassigned leads | `COUNT(*) FROM leads WHERE city_id = :cityId AND assignment_queue = 'call_center' AND current_assigned_to IS NULL AND status = 'new'` | `/crm/cc-manager/leads?status=unassigned` |
| SLA breached | `COUNT(*) FROM lead_assignments la JOIN leads l ON l.id = la.lead_id WHERE l.current_assigned_to IN (team) AND la.sla_breached = TRUE AND l.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified')` | `/crm/cc-manager/leads?sla_breached=true` |
| Overdue follow-ups | `COUNT(*) FROM lead_followups lf JOIN leads l ON l.id = lf.lead_id WHERE l.current_assigned_to IN (team) AND lf.next_followup_at < NOW() AND lf.outcome IS NULL` | `/crm/cc-manager/leads?overdue_followups=true` |
| At-risk SLA | `COUNT(*) FROM lead_assignments la JOIN leads l ON l.id = la.lead_id WHERE l.current_assigned_to IN (team) AND la.action_deadline BETWEEN NOW() AND NOW() + INTERVAL '15 minutes' AND la.sla_breached = FALSE` | `/crm/cc-manager/leads?at_risk=true` |

**Click → filtered list**

**Quick actions:**
- Unassigned leads → "Assign Now" (opens reassign modal)
- SLA breached → "View" (filtered list)

---

### C. Lead Queue Status Widget

**Breakdown of team's lead queue:**

| Category | Query | Count |
|---|---|---|
| Unassigned | `WHERE current_assigned_to IS NULL AND status = 'new'` | 12 |
| Assigned (in progress) | `WHERE current_assigned_to IN (team) AND status IN ('assigned','first_call_completed')` | 87 |
| First call pending | `WHERE status = 'assigned'` (assigned but first call not done) | 21 |
| Awaiting re-contact | `WHERE status = 'follow_up'` | 18 |
| Interested | `WHERE status = 'interested'` | 10 |
| Site visit | `WHERE status IN ('site_visit_scheduled','site_visit_completed')` | 8 |
| Terminal | `WHERE status IN ('lost','not_interested','cancelled','invalid')` | 45 |

**Display:** Horizontal stack bar or table with counts.

---

### D. Team Performance Widget (CC Executives)

**CC Executive-wise table:**

```sql
SELECT
    u.id, u.first_name || ' ' || u.last_name AS name,
    u.employee_code,
    COUNT(l.id) AS leads_assigned,
    COUNT(l.id) FILTER (WHERE l.status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS contacted,
    COUNT(l.id) FILTER (WHERE l.status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS converted_to_site_visit,
    COUNT(la.id) FILTER (WHERE la.sla_breached = TRUE) AS sla_breached_count,
    COUNT(l.id) FILTER (WHERE l.status IN ('lost','not_interested','cancelled','invalid')) AS lost,
    ROUND(
        COUNT(l.id) FILTER (WHERE l.status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified'))
        * 100.0 / NULLIF(COUNT(l.id), 0), 2
    ) AS conversion_percent
FROM users u
LEFT JOIN leads l ON l.current_assigned_to = u.id
    AND l.created_at BETWEEN :from AND :to
LEFT JOIN lead_assignments la ON la.lead_id = l.id
WHERE u.manager_id = :managerId
  AND u.role_slug = 'call_center_executive'
  AND u.status = 'active'
GROUP BY u.id, u.first_name, u.last_name, u.employee_code
ORDER BY converted_to_site_visit DESC;
Columns:

Name

Leads Assigned

Contacted

Converted to Site Visit

Conversion %

SLA Breached

Capacity (current leads / max)

Actions (View Leads, Reassign)

Click row → /crm/cc-manager/team/:executiveId (executive detail with leads)

E. Team Capacity Widget
Workload per executive vs max (from settings lead.max_per_executive):

sql
SELECT
    u.id, u.first_name || ' ' || u.last_name AS name,
    COUNT(l.id) FILTER (WHERE l.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified')) AS active_leads,
    :max_per_executive AS max_capacity
FROM users u
LEFT JOIN leads l ON l.current_assigned_to = u.id
WHERE u.manager_id = :managerId
  AND u.role_slug = 'call_center_executive'
  AND u.status = 'active'
GROUP BY u.id, u.first_name, u.last_name
ORDER BY active_leads DESC;
Display:

Progress bar per executive (e.g., 25/50)

Color coding:

🟢 < 60% capacity

🟡 60-80%

🔴 > 80% (near limit)

Overall team capacity bar

Note: Auto-assign respects max_per_executive

F. Top Performers Widget (Top 5)
Top 5 CC Executives by conversions:

sql
SELECT
    u.id, u.first_name || ' ' || u.last_name AS name,
    COUNT(l.id) FILTER (WHERE l.status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS conversions
FROM users u
LEFT JOIN leads l ON l.current_assigned_to = u.id
    AND l.created_at BETWEEN :from AND :to
WHERE u.manager_id = :managerId
  AND u.role_slug = 'call_center_executive'
  AND u.status = 'active'
GROUP BY u.id, u.first_name, u.last_name
ORDER BY conversions DESC
LIMIT 5;
Display:

Rank + name + conversions

Top 3 with 🥇🥈🥉 badges

Delta % vs previous period

G. Follow-up Status Widget
Follow-ups across team:

Category	Query	Count
Overdue	next_followup_at < NOW() AND outcome IS NULL	5
Today	DATE(next_followup_at) = CURRENT_DATE	12
Tomorrow	DATE(next_followup_at) = CURRENT_DATE + 1	8
This week	next_followup_at BETWEEN NOW() AND NOW() + INTERVAL '7 days'	25
Click each → filtered list

Query:

sql
SELECT
    COUNT(*) FILTER (WHERE lf.next_followup_at < NOW() AND lf.outcome IS NULL) AS overdue,
    COUNT(*) FILTER (WHERE DATE(lf.next_followup_at) = CURRENT_DATE) AS today,
    COUNT(*) FILTER (WHERE DATE(lf.next_followup_at) = CURRENT_DATE + 1) AS tomorrow,
    COUNT(*) FILTER (WHERE lf.next_followup_at BETWEEN NOW() AND NOW() + INTERVAL '7 days' AND lf.outcome IS NULL) AS this_week
FROM lead_followups lf
JOIN leads l ON l.id = lf.lead_id
WHERE l.current_assigned_to IN (team)
  AND l.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified');
H. Activity Feed (Last 10 Events)
Sources (team-scoped):

Event Type	Source
Lead assigned	lead_assignments WHERE assigned_to IN (team)
Lead called	lead_followups WHERE user_id IN (team) AND type = 'call'
Lead status changed	lead_status_history WHERE changed_by IN (team)
SLA breached	lead_assignments WHERE sla_breached = TRUE AND lead_id IN (team leads)
Site visit scheduled	site_visits WHERE assigned_sales_executive IN (sales team) AND lead_id IN (team leads)
Follow-up scheduled	lead_followups WHERE next_followup_at > created_at AND user_id IN (team)
Lead unassigned (pending)	leads WHERE current_assigned_to IS NULL AND assignment_queue = 'call_center' AND city_id = :cityId
Merge + sort by timestamp DESC → LIMIT 10

Response item:

json
{
  "type": "lead_assigned",
  "title": "Lead LEAD0501 assigned to Priya Singh",
  "description": "Rahul Sharma · Green Valley Residency",
  "timestamp": "2026-12-25T10:00:00Z",
  "link": "/crm/cc-manager/leads/501",
  "icon": "user-plus"
}
Icon mapping:

Lead assigned → user-plus

Lead called → phone

Status changed → refresh

SLA breach → alert-triangle

Site visit → map-pin

Follow-up → clock

8. API ENDPOINTS
#	Method	Endpoint	Purpose	Cache TTL
1	GET	/api/crm/cc-manager/dashboard/summary	6 KPI cards + pending actions	60s
2	GET	/api/crm/cc-manager/dashboard/lead-queue	Lead queue status	60s
3	GET	/api/crm/cc-manager/dashboard/team-performance	CC Executive-wise table	5m
4	GET	/api/crm/cc-manager/dashboard/team-capacity	Team capacity	5m
5	GET	/api/crm/cc-manager/dashboard/top-performers	Top 5 by conversions	5m
6	GET	/api/crm/cc-manager/dashboard/followup-status	Follow-ups (overdue/today/upcoming)	60s
7	GET	/api/crm/cc-manager/dashboard/activity-feed	Last 10 events	30s
Common query params:

text
from=YYYY-MM-DD              (required, default current month start)
to=YYYY-MM-DD                (required, default today)
bypass_cache=true|false      (optional, default false)
Role scoping: Middleware auto-filters by:

city_id = currentUser.city_id

Team membership = manager_id = currentUser.id

9. REQUEST / RESPONSE EXAMPLES
Example 1: /summary
Request:

http
GET /api/crm/cc-manager/dashboard/summary?from=2026-12-01&to=2026-12-31
Authorization: Bearer <cc_manager_token>
Response:

json
{
  "manager": {
    "id": 20,
    "name": "Suresh Kumar",
    "employee_code": "EMP0020"
  },
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "team_size": 8,
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "previous_period": { "from": "2026-10-31", "to": "2026-11-30" }
  },
  "kpi": {
    "leads_assigned": {
      "total": 120,
      "previous_total": 107,
      "delta_percent": 12.15
    },
    "contacted": {
      "total": 95,
      "previous_total": 88,
      "delta_percent": 7.95
    },
    "interested": {
      "total": 45,
      "previous_total": 39,
      "delta_percent": 15.38
    },
    "converted_to_site_visit": {
      "total": 18,
      "previous_total": 15,
      "delta_percent": 20.00
    },
    "sla_breach": {
      "total": 8,
      "previous_total": 11,
      "delta_percent": -27.27
    },
    "overdue_followup": {
      "total": 5,
      "previous_total": 4,
      "delta_percent": 25.00
    }
  },
  "pending_actions": {
    "unassigned_leads": 12,
    "sla_breached": 8,
    "overdue_followups": 5,
    "at_risk_sla": 15
  },
  "generated_at": "2026-12-25T10:00:00Z",
  "cache_ttl_seconds": 60,
  "refreshed_manually": false
}
Example 2: /team-performance
Response:

json
{
  "date_range": { "from": "2026-12-01", "to": "2026-12-31" },
  "team_size": 8,
  "executives": [
    {
      "id": 25,
      "employee_code": "EMP0025",
      "name": "Amit Kumar",
      "leads_assigned": 25,
      "contacted": 22,
      "converted_to_site_visit": 5,
      "conversion_percent": 20.00,
      "sla_breached_count": 1,
      "lost": 3,
      "active_leads": 15,
      "max_capacity": 50,
      "capacity_percent": 30
    },
    {
      "id": 26,
      "employee_code": "EMP0026",
      "name": "Priya Singh",
      "leads_assigned": 20,
      "contacted": 18,
      "converted_to_site_visit": 4,
      "conversion_percent": 20.00,
      "sla_breached_count": 0,
      "lost": 2,
      "active_leads": 14,
      "max_capacity": 50,
      "capacity_percent": 28
    }
  ]
}
Example 3: /team-capacity
Response:

json
{
  "team_size": 8,
  "max_per_executive": 50,
  "total_capacity": 400,
  "total_active_leads": 100,
  "team_capacity_percent": 25,
  "executives": [
    { "id": 25, "name": "Amit Kumar", "active_leads": 15, "max": 50, "percent": 30 },
    { "id": 26, "name": "Priya Singh", "active_leads": 14, "max": 50, "percent": 28 },
    { "id": 27, "name": "Suresh Mgr", "active_leads": 18, "max": 50, "percent": 36 },
    { "id": 28, "name": "Anil Kumar", "active_leads": 12, "max": 50, "percent": 24 },
    { "id": 29, "name": "Neha Verma", "active_leads": 13, "max": 50, "percent": 26 },
    { "id": 30, "name": "Rajesh Singh", "active_leads": 10, "max": 50, "percent": 20 },
    { "id": 31, "name": "Kavita Sharma", "active_leads": 9, "max": 50, "percent": 18 },
    { "id": 32, "name": "Vikram Singh", "active_leads": 9, "max": 50, "percent": 18 }
  ]
}
Example 4: /top-performers
Response:

json
{
  "performers": [
    { "rank": 1, "id": 25, "name": "Amit Kumar", "conversions": 5, "previous": 4, "delta_percent": 25.00 },
    { "rank": 2, "id": 26, "name": "Priya Singh", "conversions": 4, "previous": 3, "delta_percent": 33.33 },
    { "rank": 3, "id": 29, "name": "Neha Verma", "conversions": 3, "previous": 3, "delta_percent": 0 },
    { "rank": 4, "id": 30, "name": "Rajesh Singh", "conversions": 3, "previous": 2, "delta_percent": 50.00 },
    { "rank": 5, "id": 28, "name": "Anil Kumar", "conversions": 2, "previous": 2, "delta_percent": 0 }
  ]
}
Example 5: /followup-status
Response:

json
{
  "overdue": 5,
  "today": 12,
  "tomorrow": 8,
  "this_week": 25,
  "overdue_list": [
    {
      "lead_id": 500,
      "lead_code": "LEAD0500",
      "customer_name": "Rahul Sharma",
      "assigned_to": "Amit Kumar",
      "next_followup_at": "2026-12-24T14:00:00Z",
      "overdue_hours": 20
    }
  ]
}
Example 6: /activity-feed
Response:

json
{
  "events": [
    {
      "type": "lead_called",
      "title": "Amit Kumar called Rahul Sharma",
      "description": "Lead interested · LEAD0500 · Green Valley Residency",
      "timestamp": "2026-12-25T09:58:00Z",
      "link": "/crm/cc-manager/leads/500",
      "icon": "phone"
    },
    {
      "type": "lead_assigned",
      "title": "Lead LEAD0501 assigned to Priya Singh",
      "description": "Rahul Sharma · Green Valley Residency",
      "timestamp": "2026-12-25T09:55:00Z",
      "link": "/crm/cc-manager/leads/501",
      "icon": "user-plus"
    },
    {
      "type": "sla_breach",
      "title": "SLA breach: LEAD0499 (Suresh Mgr)",
      "description": "First call overdue by 15 minutes",
      "timestamp": "2026-12-25T09:52:00Z",
      "link": "/crm/cc-manager/leads/499",
      "icon": "alert-triangle"
    }
  ],
  "total": 10
}
10. FRONTEND SCREENS
Screen 1: Call Center Manager Dashboard
URL: /crm/cc-manager/dashboard

Features:

Top bar: Manager name, city badge, team size, date range filter, refresh button

6 KPI cards (with delta %)

Pending actions widget (4 counts + links)

Lead queue status widget

Team performance widget (executive table)

Team capacity widget (progress bars)

Top performers widget (top 5)

Follow-up status widget (4 buckets)

Activity feed widget (last 10)

Behavior:

On load → fetch all 7 endpoints

Date change → re-fetch all 7

Refresh → re-fetch with ?bypass_cache=true

Quick actions → reassign lead modal

All links → drill-down to modules

Empty states:

No leads assigned → "No leads assigned to your team yet"

No team members → "No team members assigned. Contact City Admin."

No SLA breaches → "All caught up! No SLA breaches." 🎉

No overdue follow-ups → "No overdue follow-ups." 🎉

Screen 2: Reassign Modal (Quick Action)
Opens from: Pending actions widget → "Assign Now" / Lead row quick action

text
┌──────────────────────────────────────────────────┐
│  Assign Lead to Executive                    ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0501 · Rahul Sharma · Green Valley          │
│                                                   │
│  Current Executive: Unassigned                    │
│                                                   │
│  Assign To *                                      │
│  [Select CC Executive ▾]                          │
│  • Amit Kumar (15/50)                             │
│  • Priya Singh (14/50)                            │
│  • Suresh Mgr (18/50)                             │
│  • Anil Kumar (12/50)                             │
│  • ...                                            │
│                                                   │
│  Reason (optional)                                │
│  [____________________________________]          │
│                                                   │
│  [Cancel]  [Assign]                              │
└──────────────────────────────────────────────────┘
Features:

Only own team CC Executives shown (with current capacity)

Assign button → POST to lead assign endpoint (from CA-03 / internal CRM)

Toast: "Lead assigned to Priya Singh"

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city + own team	Backend middleware
BR-2	Only CC Executives under this manager visible	Backend scope (manager_id)
BR-3	No city filter shown	Frontend
BR-4	No team filter shown	Frontend
BR-5	Date range max 2 years	Validation
BR-6	Delta % vs previous period	Backend
BR-7	Manual refresh bypasses cache	bypass_cache=true
BR-8	Cache TTL — 60s to 5min	Redis
BR-9	Activity feed — last 10 events (team)	Backend
BR-10	Top performers — top 5 by conversions	Backend
BR-11	Team performance — all team CC Executives	Backend
BR-12	Team capacity — workload vs max_per_executive	Backend
BR-13	Follow-up status — 4 buckets (overdue/today/tomorrow/week)	Backend
BR-14	SLA breach count — from lead_assignments.sla_breached	Backend
BR-15	Partner info hidden	Backend filter
BR-16	Commission/payout data hidden	Backend filter
BR-17	Sales team data hidden	Backend filter
BR-18	Quick reassign — only own team executives	Backend validation
BR-19	Reassign requires reason (optional)	Validation
BR-20	Reassign → audit log + notification to executive	Backend
BR-21	Cannot reassign to non-CC roles	Backend
BR-22	Capacity check on manual assign	Backend warning
BR-23	Drill-down links correct	Frontend
BR-24	Empty state friendly message	Frontend
BR-25	No export	No export endpoint
BR-26	Views not logged	No audit on dashboard view
BR-27	Reassign action → audit log	audit_logs
12. AUDIT LOG EVENTS
Event	entity_type	action
Lead reassigned (from dashboard)	lead	reassign
Dashboard viewed	❌	Not logged
13. UI STATES
Loading states
KPI cards skeleton (6)

Pending actions skeleton

Lead queue skeleton

Team performance skeleton

Team capacity skeleton

Top performers skeleton

Follow-up status skeleton

Activity feed skeleton

Refresh spinner

Empty states
State	Display
No team members	"No team members assigned. Contact City Admin."
No leads assigned	"No leads assigned to your team yet."
No SLA breaches	"All caught up! No SLA breaches." 🎉
No overdue follow-ups	"No overdue follow-ups." 🎉
No unassigned leads	"No unassigned leads in queue."
No activity	"No recent activity."
No top performers	"No conversions yet."
Error states
API error → toast + retry

Cache failure → fallback to DB

Widget-level error boundary — one fails, others render

401 (session expired) → redirect to login

Success states
Refresh complete → toast "Data refreshed"

Quick assign → toast "Lead assigned to [Name]"

Reassign → toast "Lead reassigned"

14. ACCEPTANCE CRITERIA
Dashboard Load
□ Dashboard loads < 2 sec (with cache)
□ Manager name + city + team size in header
□ All 6 KPI cards show correct counts + delta %
□ Pending actions widget shows 4 counts with links
□ Lead queue status widget shows correct breakdown
□ Team performance widget shows all CC Executives
□ Team capacity widget shows progress bars
□ Top performers widget shows top 5
□ Follow-up status widget shows 4 buckets
□ Activity feed shows last 10 team events
Filters
□ Date range filter works (default: current month)
□ Date range max 2 years enforced
□ Refresh button bypasses cache
□ "Last updated" shows correctly
□ Filter state in URL
Data Scoping
□ All data filtered to own city + own team
□ No other city's leads visible
□ No other CC Manager's team visible
□ No Sales Executive data visible
□ No partner info visible
□ No commission data visible
Quick Actions
□ Pending actions click → filtered list
□ Unassigned leads → "Assign Now" opens modal
□ Reassign modal shows own team CC Executives only
□ Capacity displayed per executive
□ Reassign → success toast
□ Reassign → audit log
Drill-downs
□ KPI card click → correct module
□ Team performance row → executive detail
□ Top performer click → executive detail
□ Follow-up bucket click → filtered list
□ SLA breach click → filtered list
□ Activity item click → lead detail
□ Lead queue item → filtered list
General
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
□ No commission/payout widgets
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/cc-manager/dashboard/summary — KPI + pending actions
□ GET /api/crm/cc-manager/dashboard/lead-queue
□ GET /api/crm/cc-manager/dashboard/team-performance
□ GET /api/crm/cc-manager/dashboard/team-capacity
□ GET /api/crm/cc-manager/dashboard/top-performers
□ GET /api/crm/cc-manager/dashboard/followup-status
□ GET /api/crm/cc-manager/dashboard/activity-feed
□ CC Manager scope middleware (city_id + manager_id)
□ Team members query (CC Executives under this manager)
□ Redis cache with TTL per widget
□ Cache bypass (bypass_cache=true)
□ Previous period calculation
□ Delta % calculation
□ Activity feed merge + sort + limit 10
□ Team capacity computation
□ SLA breach count aggregation
□ Follow-up bucket computation (overdue/today/tomorrow/week)
□ Data filtering (hide partner, commission, sales team)
□ Quick reassign endpoint (or reuse from CA-03 / internal CRM)
□ Capacity check helper
□ Audit log on reassign
□ Notification to executive on reassign
Frontend
□ Dashboard page component
□ Top bar (manager info + date filter + refresh)
□ 6 KPI cards with delta display
□ Pending actions widget (with links)
□ Lead queue status widget
□ Team performance table widget
□ Team capacity widget (progress bars)
□ Top performers widget (top 5)
□ Follow-up status widget (4 buckets)
□ Activity feed component
□ Reassign modal (quick action)
□ Drill-down links
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ URL persistence
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CCM-01

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-CCM-01-CallCenterManager-Dashboard.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-filtered to own city + own team (`manager_id`) |
| **Team size** | 8 CC Executives (configurable) |
| **KPI cards** | 6 cards (assigned, contacted, interested, converted, SLA breach, overdue follow-up) |
| **Pending actions** | Unassigned, SLA breach, overdue follow-up, at-risk SLA |
| **Lead queue** | Call center queue breakdown |
| **Team performance** | All CC Executives table |
| **Team capacity** | Workload vs max (progress bars) |
| **Top performers** | Top 5 by conversions |
| **Follow-ups** | Overdue / Today / Tomorrow / Week |
| **Activity feed** | Last 10 team events |
| **Quick actions** | Reassign lead from dashboard |
| **Filters** | Date range only |
| **Cache** | Redis 60s–5min |
| **Hidden** | Partner, commission, sales team data |

---


