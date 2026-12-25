 RESPONSIBILITY-CCE-01 — Call Center Executive Dashboard

**Sequence:** CCE-01 (Call Center Executive #1)  
**Role:** Call Center Executive (internal — created by City Admin under CC Manager)  
**Depends on:** #1 Auth, CA-02 Employee Management (City Admin creates CC Executive), CCM-02 Leads Management, CCM-04 Reports, #17 Leads Management  
**Blocks:** CC Executive daily operations — calling, follow-ups

---

## 1. OVERVIEW

Call Center Executive ka main landing screen — **apne assigned leads ka snapshot**. Sab data auto-filtered to own assigned leads only (`leads.current_assigned_to = currentUser.id`). Ye **individual contributor** role hai — no team management, no assignment control.

**Core principle:**
- **Auto-scoped to own leads** — `current_assigned_to = currentUser.id`
- **Own city only** — same as CC Manager
- **Individual contributor** — no team data
- **Call-focused** — daily calling queue + follow-ups
- **SLA awareness** — own SLA breaches + at-risk
- **Quick actions** — call, update status, schedule follow-up
- **No team management** — no executive list, no reassign
- **No reports** — reports are CC Manager's domain
- **No export** — dashboard only

**What CC Executive sees:**
- KPI cards (my leads, contacted, interested, conversions, SLA breaches, follow-ups due)
- **Today's follow-up queue** (actionable — call now)
- **Overdue follow-ups** (urgent)
- **New assigned leads** (first call pending)
- **SLA at-risk leads** (approaching deadline)
- My lead status breakdown
- My recent activity
- My performance (this month)
- Quick call CTA

**What CC Executive does NOT do:**
- See other executives' leads
- Assign / reassign leads (CC Manager only)
- View team performance (CC Manager only)
- View reports (CC Manager only)
- View Sales team data
- View partner commission
- Bulk actions — Phase 1
- Export — no

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — CC Executive login
- [ ] CA-02 Employee Management complete — CC Executive created under CC Manager
- [ ] CCM-02 Leads Management complete — lead assignment from CC Manager
- [ ] #17 Leads Management complete — lead schema + statuses
- [ ] Phase 1 base tables: `users`, `leads`, `lead_assignments`, `lead_followups`, `lead_status_history`, `communications`, `customers`, `projects`, `cities`, `audit_logs`
- [ ] `users` has: `manager_id`, `role_slug = 'call_center_executive'`, `city_id`
- [ ] `leads` has: `current_assigned_to`, `status`, `city_id`, `assignment_queue = 'call_center'`
- [ ] `lead_assignments` has: `action_deadline`, `sla_breached`
- [ ] `lead_followups` has: `lead_id`, `user_id`, `next_followup_at`, `outcome`
- [ ] Settings: `lead.sla_first_call_minutes` (15), `lead.sla_followup_hours` (24), `lead.sla_manager_action_minutes` (60), `lead.max_per_executive` (50)
- [ ] Redis cache configured

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Own leads only** (`current_assigned_to = currentUser.id`) |
| D-2 | Refresh | **Manual** — Refresh button, no polling |
| D-3 | Date range | Default: current month; max **2 years** |
| D-4 | Delta % | **Yes** — previous period comparison |
| D-5 | Activity feed | **Last 10 events** (own) |
| D-6 | Follow-up queue | **Today + Overdue** (actionable) |
| D-7 | New leads queue | **First call pending** |
| D-8 | SLA monitor | **Breached + At-risk** (own leads) |
| D-9 | Performance | **This month** summary |
| D-10 | Export | **❌ Not available** |
| D-11 | Cache TTL | **60s–5min** |
| D-12 | Quick call CTA | **✅ Yes** — click lead → call modal |
| D-13 | Team comparison | **❌ Hidden** (no leaderboard) |
| D-14 | Other executive data | **❌ Hidden** |
| D-15 | Commission | **❌ Hidden** |
| D-16 | Partner info | **❌ Hidden** (source only — "Partner" not name) |
| D-17 | KPI cards | **6 cards** |
| D-18 | Pending actions | **Overdue follow-ups + SLA breaches + new leads** |
| D-19 | Reassign | **❌ Not allowed** (CC Manager only) |
| D-20 | Escalation | **✅ Allowed** (to CC Manager — from lead detail) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Dashboard with 7 widget sections** (own-lead scoped)
- **Date range filter** (only)
- **Delta %** vs previous period
- **Manual refresh**
- **6 KPI cards** — own metrics
- **Today's follow-up queue** — actionable call list
- **Overdue follow-ups** — urgent
- **New assigned leads** — first call pending
- **SLA at-risk leads** — approaching deadline
- **My lead status breakdown** — distribution
- **My recent activity** — last 10
- **My performance summary** (this month)
- **Quick call CTA** — from follow-up/lead rows
- **Redis caching**

### ❌ OUT OF SCOPE

- Team data (CC Manager only)
- Reassign leads (CC Manager only)
- Reports (CC Manager — CCM-04)
- Assign unassigned leads (CC Manager only)
- Sales team data
- Commission / partner info
- Bulk actions — Phase 1
- Export
- Real-time polling — Phase 2
- Custom widgets — Phase 2

---

## 5. DASHBOARD LAYOUT
┌──────────────────────────────────────────────────────────────────────┐
│ Call Center Executive Dashboard · Amit Kumar · Jaipur │
│ [Date Range: This Month ▾] [Refresh] [Last updated: 2 min ago] │
├──────────────────────────────────────────────────────────────────────┤
│ │
│ ROW 1 — KPI CARDS (6 cards) │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │My Leads│ │Contacted│ │Interested│ │Converted│ │SLA │ │Follow- │ │
│ │ │ │ │ │ │ │to Site │ │Breach │ │up Due │ │
│ │ 25 │ │ 22 │ │ 8 │ │ Visit │ │ 1 │ │ 5 │ │
│ │ │ │ │ │ │ │ 5 │ │ │ │ │ │
│ │ +15% │ │ +10% │ │ +20% │ │ +25% │ │ -2 │ │ +1 │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│ │
│ ROW 2 — PENDING ACTIONS │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ PENDING ACTIONS │ │
│ │ ┌──────────────────────┬──────────────────────────────┐ │ │
│ │ │ 🔴 Overdue follow-ups: 3 │ 🔴 SLA breached: 1 │ │ │
│ │ │ 🟡 Today's follow-ups: 5 │ 🟡 At-risk SLA: 2 │ │ │
│ │ │ 🟢 New leads (first call): 4 │ │ │ │
│ │ └──────────────────────┴──────────────────────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 3 — TODAY'S FOLLOW-UP QUEUE (actionable) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ TODAY'S FOLLOW-UPS (5) [View All →] │ │
│ │ ┌──────────────────────────────────────────────────────┐ │ │
│ │ │ 🔴 Rahul Sharma · LEAD0500 · 2:00 PM (Overdue 30m) │ │ │
│ │ │ Green Valley · Last call: 1d ago · [📞 Call Now] │ │ │
│ │ ├──────────────────────────────────────────────────────┤ │ │
│ │ │ 🟡 Priya Singh · LEAD0501 · 3:00 PM │ │ │
│ │ │ Skyline Towers · Last call: 2h ago · [📞 Call Now]│ │ │
│ │ ├──────────────────────────────────────────────────────┤ │ │
│ │ │ 🟡 Amit Kumar · LEAD0502 · 4:30 PM │ │ │
│ │ │ Green Valley · [📞 Call Now] │ │ │
│ │ └──────────────────────────────────────────────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 4 — NEW ASSIGNED LEADS (first call pending) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ NEW LEADS — FIRST CALL PENDING (4) [View All →] │ │
│ │ ┌──────────────────────────────────────────────────────┐ │ │
│ │ │ 🟢 Neha Gupta · LEAD0503 · New │ │ │
│ │ │ Skyline Towers · Assigned 5m ago │ │ │
│ │ │ ⏰ First call deadline: 10 min · [📞 Call Now] │ │ │
│ │ ├──────────────────────────────────────────────────────┤ │ │
│ │ │ 🟢 Vikram Singh · LEAD0504 · New │ │ │
│ │ │ Green Valley · Assigned 10m ago │ │ │
│ │ │ ⏰ First call deadline: 5 min · [📞 Call Now] │ │ │
│ │ └──────────────────────────────────────────────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 5 — MY LEAD STATUS + SLA MONITOR │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ MY LEAD STATUS (25) │ │ SLA MONITOR │ │
│ │ • New: 4 │ │ • Breached: 1 │ │
│ │ • Assigned: 3 │ │ • At-risk: 2 │ │
│ │ • First call: 5 │ │ • On-track: 22 │ │
│ │ • Interested: 8 │ │ │ │
│ │ • Follow-up: 3 │ │ SLA Compliance: 95.6% │ │
│ │ • Site visit: 2 │ │ │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 6 — MY PERFORMANCE (This Month) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ MY PERFORMANCE · Dec 1 – Dec 31 │ │
│ │ ┌────────────┬────────────┬────────────┬────────────┐ │ │
│ │ │Leads │Contacted │Interested │Converted │ │ │
│ │ │ 25 │ 22 │ 8 │ 5 │ │ │
│ │ │ │ 88% │ 36% │ 20% │ │ │
│ │ └────────────┴────────────┴────────────┴────────────┘ │ │
│ └────────────────────────────────────────────────────────────┘ │
│ │
│ ROW 7 — RECENT ACTIVITY (last 10 events) │
│ ┌────────────────────────────────────────────────────────────┐ │
│ │ • Called Rahul Sharma — Lead interested (2 min ago) │ │
│ │ • Follow-up scheduled for LEAD0500 · tomorrow 2 PM (5m) │ │
│ │ • Status changed: LEAD0499 → interested (10m ago) │ │
│ │ • Called Priya Singh — No answer (20m ago) │ │
│ │ • New lead assigned: LEAD0503 (30m ago) │ │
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
/crm/cc-executive/dashboard?from=2026-12-01&to=2026-12-31

text

---

## 7. WIDGET SPECIFICATIONS

### A. KPI Cards (6 cards)

**All queries auto-filtered by `current_assigned_to = currentUser.id`:**

| Card | SQL |
|---|---|
| **My Leads** | `COUNT(*) FROM leads WHERE current_assigned_to = :userId AND city_id = :cityId AND assignment_queue = 'call_center' AND deleted_at IS NULL AND created_at BETWEEN :from AND :to` |
| **Contacted** | Same + `status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')` |
| **Interested** | Same + `status IN ('interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')` |
| **Converted to Site Visit** | Same + `status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')` |
| **SLA Breach** | `COUNT(*) FROM lead_assignments WHERE assigned_to = :userId AND sla_breached = TRUE AND created_at BETWEEN :from AND :to` |
| **Follow-up Due** | `COUNT(*) FROM lead_followups lf JOIN leads l ON l.id = lf.lead_id WHERE l.current_assigned_to = :userId AND lf.next_followup_at BETWEEN :from AND :to AND lf.outcome IS NULL` |

**Delta %:** vs previous period (same length).

---

### B. Pending Actions Widget

**Actionable counts — own leads only:**

| Action | Query | Link |
|---|---|---|
| Overdue follow-ups | `COUNT(*) FROM lead_followups lf JOIN leads l ON l.id = lf.lead_id WHERE l.current_assigned_to = :userId AND lf.next_followup_at < NOW() AND lf.outcome IS NULL` | `/crm/cc-executive/leads?followup=overdue` |
| Today's follow-ups | `COUNT(*) ... WHERE DATE(lf.next_followup_at) = CURRENT_DATE AND lf.outcome IS NULL` | `/crm/cc-executive/leads?followup=today` |
| SLA breached | `COUNT(*) FROM lead_assignments WHERE assigned_to = :userId AND sla_breached = TRUE AND lead.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified')` | `/crm/cc-executive/leads?sla=breached` |
| At-risk SLA | `COUNT(*) ... WHERE action_deadline BETWEEN NOW() AND NOW() + INTERVAL '15 minutes' AND sla_breached = FALSE` | `/crm/cc-executive/leads?sla=at_risk` |
| New leads (first call pending) | `COUNT(*) FROM leads WHERE current_assigned_to = :userId AND status = 'assigned'` | `/crm/cc-executive/leads?status=assigned` |

**Display:** 2x2 grid of action cards with counts + links.

---

### C. Today's Follow-up Queue

**Lead rows for today's follow-ups (overdue + today):**

```sql
SELECT
    l.id, l.lead_code, l.status,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile AS customer_mobile,
    p.name AS project_name,
    lf.next_followup_at,
    lf.type AS last_followup_type,
    (
        SELECT created_at FROM lead_followups
        WHERE lead_id = l.id AND outcome IS NOT NULL
        ORDER BY created_at DESC LIMIT 1
    ) AS last_call_at,
    CASE
        WHEN lf.next_followup_at < NOW() THEN 'overdue'
        WHEN DATE(lf.next_followup_at) = CURRENT_DATE THEN 'today'
        ELSE 'upcoming'
    END AS followup_status
FROM lead_followups lf
JOIN leads l ON l.id = lf.lead_id
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = l.project_id
WHERE l.current_assigned_to = :userId
  AND l.city_id = :cityId
  AND lf.outcome IS NULL
  AND (lf.next_followup_at < NOW() + INTERVAL '1 day')
  AND l.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified','partner_paid')
ORDER BY lf.next_followup_at ASC
LIMIT 10;
Display per row:

Customer name + lead code

Project name

Follow-up time (relative: "Overdue 30m" / "2:00 PM")

Last call info

[📞 Call Now] button (opens call modal)

Overdue rows: red highlight

D. New Assigned Leads (First Call Pending)
Leads assigned but no call yet:

sql
SELECT
    l.id, l.lead_code,
    c.first_name || ' ' || c.last_name AS customer_name,
    p.name AS project_name,
    la.created_at AS assigned_at,
    la.action_deadline,
    EXTRACT(EPOCH FROM (la.action_deadline - NOW()))/60 AS minutes_remaining
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = l.project_id
LEFT JOIN lead_assignments la ON la.id = (
    SELECT id FROM lead_assignments WHERE lead_id = l.id ORDER BY created_at DESC LIMIT 1
)
WHERE l.current_assigned_to = :userId
  AND l.status = 'assigned'
  AND l.city_id = :cityId
ORDER BY la.action_deadline ASC
LIMIT 5;
Display per row:

Customer name + lead code

Project name

Assigned time

First call deadline countdown (minutes remaining)

[📞 Call Now] button

Urgent rows (< 5 min remaining): red highlight

E. My Lead Status Breakdown
Status distribution:

sql
SELECT
    COUNT(*) FILTER (WHERE status = 'new') AS new_count,
    COUNT(*) FILTER (WHERE status = 'assigned') AS assigned_count,
    COUNT(*) FILTER (WHERE status = 'first_call_completed') AS first_call_count,
    COUNT(*) FILTER (WHERE status = 'interested') AS interested_count,
    COUNT(*) FILTER (WHERE status = 'follow_up') AS follow_up_count,
    COUNT(*) FILTER (WHERE status = 'site_visit_scheduled') AS sv_scheduled_count,
    COUNT(*) FILTER (WHERE status = 'site_visit_completed') AS sv_completed_count,
    COUNT(*) FILTER (WHERE status IN ('lost','not_interested','cancelled','invalid')) AS lost_count
FROM leads
WHERE current_assigned_to = :userId
  AND city_id = :cityId
  AND deleted_at IS NULL;
Display: Counts per status. Click → filtered list.

F. SLA Monitor
Own SLA performance:

Metric	Query
Breached	COUNT(*) FROM lead_assignments WHERE assigned_to = :userId AND sla_breached = TRUE AND lead.status NOT IN (terminal)
At-risk	COUNT(*) ... WHERE action_deadline BETWEEN NOW() AND NOW() + INTERVAL '15 minutes' AND sla_breached = FALSE
On-track	COUNT(*) ... WHERE action_deadline > NOW() + INTERVAL '15 minutes' AND sla_breached = FALSE
SLA Compliance %	on_track / (breached + at-risk + on-track) * 100
Display: 3 counts + compliance % + click links.

G. My Performance (This Month)
Summary card:

sql
SELECT
    COUNT(*) AS leads_assigned,
    COUNT(*) FILTER (WHERE status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS contacted,
    COUNT(*) FILTER (WHERE status IN ('interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS interested,
    COUNT(*) FILTER (WHERE status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS converted,
    ROUND(COUNT(*) FILTER (WHERE status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) * 100.0 / NULLIF(COUNT(*), 0), 2) AS contact_rate_percent,
    ROUND(COUNT(*) FILTER (WHERE status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) * 100.0 / NULLIF(COUNT(*), 0), 2) AS conversion_percent
FROM leads
WHERE current_assigned_to = :userId
  AND created_at BETWEEN :from AND :to;
Display: 4 KPIs with percentages (Leads, Contact Rate, Interested Rate, Conversion %).

H. Activity Feed (Last 10 Events)
Sources (own only):

Event Type	Source
Lead called	communications WHERE user_id = :userId AND entity_type = 'lead' AND channel = 'call'
Follow-up scheduled	lead_followups WHERE user_id = :userId AND next_followup_at > created_at
Status changed	lead_status_history WHERE changed_by = :userId
Lead assigned	lead_assignments WHERE assigned_to = :userId
SLA breach	lead_assignments WHERE assigned_to = :userId AND sla_breached = TRUE
Site visit scheduled	site_visits WHERE lead_id IN (own leads) AND created_by = :userId
Merge + sort DESC → LIMIT 10

Response item:

json
{
  "type": "lead_called",
  "title": "Called Rahul Sharma",
  "description": "LEAD0500 · Green Valley · Interested",
  "timestamp": "2026-12-25T10:10:00Z",
  "link": "/crm/cc-executive/leads/500",
  "icon": "phone"
}
8. API ENDPOINTS
#	Method	Endpoint	Purpose	Cache TTL
1	GET	/api/crm/cc-executive/dashboard/summary	KPI cards + pending actions	60s
2	GET	/api/crm/cc-executive/dashboard/today-followups	Today + overdue follow-ups	30s
3	GET	/api/crm/cc-executive/dashboard/new-leads	First call pending	30s
4	GET	/api/crm/cc-executive/dashboard/status-breakdown	My lead status	5m
5	GET	/api/crm/cc-executive/dashboard/sla-monitor	SLA metrics	60s
6	GET	/api/crm/cc-executive/dashboard/performance	This month performance	5m
7	GET	/api/crm/cc-executive/dashboard/activity-feed	Last 10 events	30s
Common query params:

text
from=YYYY-MM-DD              (required, default current month start)
to=YYYY-MM-DD                (required, default today)
bypass_cache=true|false      (optional, default false)
Role scoping: Middleware auto-filters by current_assigned_to = currentUser.id

9. REQUEST / RESPONSE EXAMPLES
Example 1: /summary
Request:

http
GET /api/crm/cc-executive/dashboard/summary?from=2026-12-01&to=2026-12-31
Authorization: Bearer <cc_exec_token>
Response:

json
{
  "executive": {
    "id": 25,
    "name": "Amit Kumar",
    "employee_code": "EMP0025"
  },
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "previous_period": { "from": "2026-10-31", "to": "2026-11-30" }
  },
  "kpi": {
    "my_leads": { "total": 25, "previous_total": 22, "delta_percent": 13.64 },
    "contacted": { "total": 22, "previous_total": 20, "delta_percent": 10.00 },
    "interested": { "total": 8, "previous_total": 7, "delta_percent": 14.29 },
    "converted_to_site_visit": { "total": 5, "previous_total": 4, "delta_percent": 25.00 },
    "sla_breach": { "total": 1, "previous_total": 3, "delta_percent": -66.67 },
    "followup_due": { "total": 5, "previous_total": 4, "delta_percent": 25.00 }
  },
  "pending_actions": {
    "overdue_followups": 3,
    "today_followups": 5,
    "sla_breached": 1,
    "at_risk_sla": 2,
    "new_leads_first_call": 4
  },
  "generated_at": "2026-12-25T10:00:00Z",
  "cache_ttl_seconds": 60,
  "refreshed_manually": false
}
Example 2: /today-followups
Response:

json
{
  "total": 8,
  "overdue_count": 3,
  "today_count": 5,
  "followups": [
    {
      "lead_id": 500,
      "lead_code": "LEAD0500",
      "customer": { "name": "Rahul Sharma", "mobile": "98765****0" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "status": "interested",
      "next_followup_at": "2026-12-25T14:00:00Z",
      "followup_status": "overdue",
      "overdue_minutes": 30,
      "last_call_at": "2026-12-24T14:00:00Z"
    },
    {
      "lead_id": 501,
      "lead_code": "LEAD0501",
      "customer": { "name": "Priya Singh", "mobile": "98765****1" },
      "project": { "id": 26, "name": "Skyline Towers" },
      "status": "follow_up",
      "next_followup_at": "2026-12-25T15:00:00Z",
      "followup_status": "today",
      "last_call_at": "2026-12-25T08:00:00Z"
    }
  ]
}
Example 3: /new-leads
Response:

json
{
  "total": 4,
  "leads": [
    {
      "lead_id": 503,
      "lead_code": "LEAD0503",
      "customer": { "name": "Neha Gupta", "mobile": "98765****3" },
      "project": { "id": 26, "name": "Skyline Towers" },
      "assigned_at": "2026-12-25T09:55:00Z",
      "action_deadline": "2026-12-25T10:10:00Z",
      "minutes_remaining": 10,
      "urgency": "normal"
    },
    {
      "lead_id": 504,
      "lead_code": "LEAD0504",
      "customer": { "name": "Vikram Singh", "mobile": "98765****4" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "assigned_at": "2026-12-25T09:50:00Z",
      "action_deadline": "2026-12-25T10:05:00Z",
      "minutes_remaining": 5,
      "urgency": "urgent"
    }
  ]
}
Example 4: /status-breakdown
Response:

json
{
  "total": 25,
  "breakdown": {
    "new": 0,
    "assigned": 4,
    "first_call_completed": 5,
    "interested": 8,
    "follow_up": 3,
    "site_visit_scheduled": 1,
    "site_visit_completed": 1,
    "lost": 3,
    "not_interested": 0,
    "invalid": 0
  }
}
Example 5: /sla-monitor
Response:

json
{
  "breached": 1,
  "at_risk": 2,
  "on_track": 22,
  "total_active": 25,
  "sla_compliance_percent": 88.00,
  "breached_leads": [
    {
      "lead_id": 500,
      "lead_code": "LEAD0500",
      "customer_name": "Rahul Sharma",
      "action_deadline": "2026-12-25T09:30:00Z",
      "overdue_minutes": 30
    }
  ],
  "at_risk_leads": [
    {
      "lead_id": 504,
      "lead_code": "LEAD0504",
      "customer_name": "Vikram Singh",
      "action_deadline": "2026-12-25T10:15:00Z",
      "minutes_remaining": 15
    }
  ]
}
Example 6: /performance
Response:

json
{
  "period": { "from": "2026-12-01", "to": "2026-12-31" },
  "leads_assigned": 25,
  "contacted": 22,
  "interested": 8,
  "converted_to_site_visit": 5,
  "contact_rate_percent": 88.00,
  "interested_rate_percent": 32.00,
  "conversion_percent": 20.00,
  "avg_calls_per_lead": 2.8,
  "avg_response_time_minutes": 12
}
Example 7: /activity-feed
Response:

json
{
  "events": [
    {
      "type": "lead_called",
      "title": "Called Rahul Sharma",
      "description": "LEAD0500 · Green Valley · Interested",
      "timestamp": "2026-12-25T10:10:00Z",
      "link": "/crm/cc-executive/leads/500",
      "icon": "phone"
    },
    {
      "type": "follow_up_scheduled",
      "title": "Follow-up scheduled for LEAD0500",
      "description": "Tomorrow, 2:00 PM",
      "timestamp": "2026-12-25T10:05:00Z",
      "link": "/crm/cc-executive/leads/500",
      "icon": "clock"
    },
    {
      "type": "status_changed",
      "title": "Status changed: LEAD0499 → interested",
      "description": "Rahul Sharma · Green Valley",
      "timestamp": "2026-12-25T09:50:00Z",
      "link": "/crm/cc-executive/leads/499",
      "icon": "refresh"
    }
  ],
  "total": 10
}
10. FRONTEND SCREENS
Screen 1: Call Center Executive Dashboard
URL: /crm/cc-executive/dashboard

Features:

Top bar: Executive name + city + date range filter + refresh button

6 KPI cards (with delta %)

Pending actions widget (2x2 grid)

Today's follow-up queue (actionable — Call Now button)

New assigned leads (first call pending — Call Now button)

My lead status breakdown

SLA monitor

My performance summary

Activity feed (last 10)

Quick call CTA from follow-up / new lead rows

Behavior:

On load → fetch all 7 endpoints

Date change → re-fetch all 7

Refresh → re-fetch with ?bypass_cache=true

Call Now button → opens call modal (from CCE-02/CCE-03)

All links → drill-down to leads/lead detail

Screen 2: Quick Call Modal
Opens on: Call Now button click (from follow-up or new lead row)

text
┌──────────────────────────────────────────────────┐
│  Call: Rahul Sharma · LEAD0500                ✕  │
├──────────────────────────────────────────────────┤
│  📞 9876543210                                    │
│  Green Valley Residency · Interested              │
│                                                   │
│  Call Outcome *                                   │
│  ⦿ Connected  ○ No answer  ○ Busy  ○ Wrong number│
│                                                   │
│  Outcome Details *                                │
│  ○ Interested  ○ Not Interested  ○ Follow-up needed│
│  ○ Site visit requested  ○ Other                 │
│                                                   │
│  Notes                                            │
│  [____________________________________]          │
│                                                   │
│  Next Follow-up (optional)                        │
│  [Date picker] [Time picker]                      │
│                                                   │
│  [Cancel]  [Save Call Log]                        │
└──────────────────────────────────────────────────┘
Behavior:

Records call in communications table

Updates lead status if changed

Schedules next follow-up if set

Navigates to lead detail on success (optional)

Toast: "Call logged. Follow-up scheduled."

Note: Full call flow in CCE-02 (My Leads) and CCE-03 (Lead Detail). Dashboard just provides quick access.

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own assigned leads	Backend middleware
BR-2	Only current_assigned_to = currentUser.id leads visible	Backend scope
BR-3	No team data visible	Backend filter
BR-4	No reassign / no assignment control	No such endpoints
BR-5	No export	No export endpoint
BR-6	Partner info hidden — source label only	Backend filter
BR-7	Commission hidden	Backend filter
BR-8	Date range max 2 years	Validation
BR-9	Delta % vs previous period	Backend
BR-10	Manual refresh bypasses cache	bypass_cache=true
BR-11	Cache TTL — 60s to 5min	Redis
BR-12	Activity feed — last 10 events (own)	Backend
BR-13	Today's follow-up queue — overdue + today	Backend
BR-14	New leads — first call pending (status = 'assigned')	Backend
BR-15	SLA monitor — own leads only	Backend
BR-16	Performance — this month only	Backend
BR-17	Quick call CTA — from follow-up / new lead rows	Frontend
BR-18	Call modal — records call + updates status	Backend (CCE-02/CCE-03)
BR-19	No team comparison / leaderboard	Backend filter
BR-20	No bulk actions	Phase 1
BR-21	Views not logged	No audit on dashboard view
BR-22	Call action logged	audit_logs (via CCE-02/CCE-03)
12. AUDIT LOG EVENTS
Event	entity_type	action
Call logged (from dashboard quick action)	lead	call_logged
Dashboard viewed	❌	Not logged
13. UI STATES
Loading states
KPI cards skeleton (6)

Pending actions skeleton

Follow-up queue skeleton

New leads skeleton

Status breakdown skeleton

SLA monitor skeleton

Performance skeleton

Activity feed skeleton

Refresh spinner

Empty states
State	Display
No leads assigned	"No leads assigned to you yet. Check back soon!"
No today's follow-ups	"No follow-ups due today. 🎉"
No overdue follow-ups	"No overdue follow-ups. 🎉"
No new leads	"No new leads for first call. 🎉"
No SLA breaches	"All SLA on track. 🎉"
No activity	"No recent activity."
No performance data	"No leads in this period."
Error states
API error → toast + retry

Cache failure → fallback to DB

Widget-level error boundary — one fails, others render

401 (session expired) → redirect to login

Success states
Refresh complete → toast "Data refreshed"

Call logged → toast "Call logged. Follow-up scheduled."

14. ACCEPTANCE CRITERIA
Dashboard Load
□ Dashboard loads < 2 sec (with cache)
□ Executive name + city in header
□ All 6 KPI cards show correct counts + delta %
□ Pending actions widget shows 5 counts with links
□ Today's follow-up queue loads (overdue + today)
□ New leads (first call pending) loads
□ Status breakdown loads
□ SLA monitor loads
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
□ No Sales team data visible
□ No partner commission visible
□ Partner info hidden (source label only)
Quick Actions
□ Call Now button from follow-up row opens call modal
□ Call Now button from new lead row opens call modal
□ Call modal records call + updates status + schedules follow-up
□ Toast on success
□ Audit log created
Drill-downs
□ KPI card click → filtered leads list
□ Pending action click → filtered list
□ Follow-up row → lead detail
□ New lead row → lead detail
□ Status breakdown item → filtered list
□ SLA monitor item → filtered list
□ Activity item → lead detail
General
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
□ No team management buttons
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/cc-executive/dashboard/summary
□ GET /api/crm/cc-executive/dashboard/today-followups
□ GET /api/crm/cc-executive/dashboard/new-leads
□ GET /api/crm/cc-executive/dashboard/status-breakdown
□ GET /api/crm/cc-executive/dashboard/sla-monitor
□ GET /api/crm/cc-executive/dashboard/performance
□ GET /api/crm/cc-executive/dashboard/activity-feed
□ CC Executive scope middleware (current_assigned_to = currentUser.id)
□ Redis cache with TTL per widget
□ Cache bypass (bypass_cache=true)
□ Previous period calculation
□ Delta % calculation
□ Activity feed merge + sort + limit 10
□ Today's follow-up queue computation
□ New leads (first call pending) computation
□ SLA monitor computation
□ Performance aggregation
□ Data filtering (partner info, commission, team data hidden)
□ Date range validation (2 years max)
Frontend
□ Dashboard page component
□ Top bar (executive info + date filter + refresh)
□ 6 KPI cards with delta display
□ Pending actions widget (2x2 grid)
□ Today's follow-up queue component (with Call Now)
□ New leads component (with Call Now)
□ Status breakdown widget
□ SLA monitor widget
□ Performance summary widget
□ Activity feed component
□ Quick call modal (reused from CCE-02/03)
□ Drill-down links
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ URL persistence
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CCE-01

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-CCE-01-CallCenterExecutive-Dashboard.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Own assigned leads only (`current_assigned_to = currentUser.id`) |
| **KPI cards** | 6 cards (my leads, contacted, interested, converted, SLA breach, follow-up due) |
| **Pending actions** | Overdue/today follow-ups, SLA breaches, at-risk SLA, new leads |
| **Today's follow-up queue** | Actionable (overdue + today) with Call Now |
| **New leads** | First call pending with deadline countdown |
| **Status breakdown** | Own lead status distribution |
| **SLA monitor** | Own SLA performance (breached/at-risk/on-track) |
| **Performance** | This month summary (leads, contact rate, conversion %) |
| **Activity feed** | Last 10 own events |
| **Quick call CTA** | From follow-up / new lead rows |
| **No team data** | ❌ Hidden (CC Manager only) |
| **No reassign** | ❌ CC Manager only |
| **No reports** | ❌ CC Manager only |
| **No export** | ❌ Not available |
| **Filters** | Date range only |
| **Cache** | Redis 60s–5min |


