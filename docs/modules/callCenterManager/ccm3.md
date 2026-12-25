# RESPONSIBILITY-CCM-03 — Team Management (Call Center Manager)

**Sequence:** CCM-03 (Call Center Manager #3)  
**Role:** Call Center Manager (internal — created by City Admin)  
**Depends on:** #1 Auth, CA-02 Employee Management (City Admin creates CC Executives), CCM-01 Dashboard, CCM-02 Leads Management  
**Blocks:** Team oversight, performance tracking, workload balancing

---

## 1. OVERVIEW

Call Center Manager apni **team** ko dekh sakta hai — **CC Executives ki list, individual detail, performance metrics, workload, activity log**. Ye **view-only** module hai — executives create/edit/delete City Admin karta hai (CA-02). Manager sirf **oversight + workload rebalancing** kar sakta hai.

**Core principle:**
- **Auto-scoped to own team** — only CC Executives under this manager (`manager_id = currentUser.id`)
- **Own city only** — same as CCM-01/CCM-02
- **View-only** for executive profiles — City Admin creates/edits (CA-02)
- **Workload rebalancing** — reassign all leads from one executive to another (bulk)
- **Performance metrics** — per executive, per period
- **Activity log** — per executive (calls, follow-ups, status changes)
- **No creation / edit / deletion** — City Admin's domain
- **No financial data** — commission hidden
- **No Sales team data** — only CC Executives

**What CC Manager does:**
- View team list (all CC Executives under this manager)
- View team capacity summary (aggregate workload)
- View executive detail (profile + performance + workload)
- View executive's leads (drill-down — same as CCM-02 filtered by executive)
- View executive's call history
- View executive's follow-up history
- View executive's activity log
- View executive's SLA performance
- **Reassign all leads** from one executive to another (bulk — workload rebalance)
- Export Excel (team performance)
- Audit log (reassign)

**What CC Manager does NOT do:**
- Create CC Executive (City Admin — CA-02)
- Edit CC Executive profile (City Admin — CA-02)
- Deactivate / delete CC Executive (City Admin — CA-02)
- Reset CC Executive password (City Admin — CA-02)
- Impersonate CC Executive (not allowed for CC Manager)
- View executive's personal details beyond first name + code
- View commission / payout data
- View Sales team data
- View other CC Manager's team
- Cross-city access

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — CC Manager login
- [ ] CA-02 Employee Management complete — CC Executives created under this manager
- [ ] CCM-01 Dashboard complete — KPI queries
- [ ] CCM-02 Leads Management complete — lead assignment/detail
- [ ] Phase 1 base tables: `users` (with `manager_id`), `leads`, `lead_assignments`, `lead_followups`, `lead_status_history`, `communications`, `audit_logs`
- [ ] `users` has: `manager_id`, `role_slug = 'call_center_executive'`, `city_id`, `first_name`, `last_name`, `employee_code`, `status`, `last_login_at`
- [ ] Settings: `lead.max_per_executive` (50)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Own team only** (`manager_id = currentUser.id`) |
| D-2 | Executive list | **All CC Executives** under this manager |
| D-3 | Executive detail | **Profile + performance + workload** (view only) |
| D-4 | Executive profile edit | **❌ Not allowed** (City Admin — CA-02) |
| D-5 | Create / delete executive | **❌ Not allowed** (City Admin — CA-02) |
| D-6 | Executive leads view | **✅ Drill-down** (same as CCM-02 filtered) |
| D-7 | Call history view | **✅ Per executive** |
| D-8 | Follow-up history view | **✅ Per executive** |
| D-9 | Activity log | **✅ Per executive** (last N actions) |
| D-10 | SLA performance | **✅ Per executive** |
| D-11 | Bulk reassign all leads | **✅ Allowed** (workload rebalance) |
| D-12 | Reassign all leads — requires reason | **✅ Yes** |
| D-13 | Bulk reassign — max leads | **All active leads** (unlimited) |
| D-14 | Executive deactivation request | **❌ Phase 2** |
| D-15 | Executive password reset | **❌ Not allowed** (City Admin — CA-02) |
| D-16 | Impersonation | **❌ Not allowed** for CC Manager |
| D-17 | Filters | Status (active/inactive), search |
| D-18 | Pagination | **20/page**, name ascending |
| D-19 | Export | **Excel only** (team performance) |
| D-20 | Executive detail | **Separate page** (drill-down) |
| D-21 | Commission data | **❌ Hidden** |
| D-22 | Personal details | **First name + last name + code + email** (minimal) |
| D-23 | Last login | **✅ Visible** |
| D-24 | Cross-team access | **❌ Blocked (403)** |
| D-25 | Active leads count | **✅ Visible** (workload) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Team list** — all CC Executives under this manager
- **Team capacity summary** — aggregate workload (top widget)
- **Executive detail** — profile + performance + workload
- **Executive leads** — drill-down (filtered from CCM-02)
- **Executive call history** — all calls made by executive
- **Executive follow-up history** — all follow-ups
- **Executive activity log** — last N actions
- **Executive SLA performance** — breaches, at-risk, on-track
- **Bulk reassign all leads** — from one executive to another
- **Filters** — status, search
- **Pagination** — 20/page
- **Excel export** — team performance
- **Audit log** — bulk reassign

### ❌ OUT OF SCOPE

- Create CC Executive — City Admin (CA-02)
- Edit CC Executive profile — City Admin
- Deactivate / delete CC Executive — City Admin
- Reset password — City Admin
- Impersonate CC Executive — not allowed
- Commission / payout data — hidden
- Sales team data — hidden
- Other CC Manager teams — blocked
- Executive deactivation request — Phase 2
- Executive leave / attendance — HRMS Phase 2
- Executive personal contact details (mobile, address) — hidden (only email + name + code)

---

## 5. TEAM LIST

### Header / Top Summary
┌──────────────────────────────────────────────────────────────────────┐
│ Team Management · Jaipur │
│ Manager: Suresh Kumar · 8 CC Executives │
├──────────────────────────────────────────────────────────────────────┤
│ KPI CARDS │
│ ┌────────────┬────────────┬────────────┬────────────┐ │
│ │Total Team │Active │Total Leads │Avg Capacity│ │
│ │ 8 │ 8 │ 120 │ 25/50 (50%)│ │
│ └────────────┴────────────┴────────────┴────────────┘ │
└──────────────────────────────────────────────────────────────────────┘

text

### Team List Table

| Column | Details |
|---|---|
| Employee Code | `EMP0025` |
| Name | Amit Kumar |
| Email | amit@company.com |
| Status | Active / Inactive / Suspended |
| Active Leads | 15 / 50 (30%) |
| Leads Assigned (period) | 25 |
| Contacted | 22 |
| Converted | 5 |
| SLA Breached | 1 |
| Last Login | 2 hours ago |
| Actions | View Detail |

### Filters

| Filter | Type | Default |
|---|---|---|
| Search | Text | — |
| Status | Dropdown | Active / Inactive / Suspended / All |
| Sort | Dropdown | Name / Active Leads / Conversions / SLA Breaches |

### Sort Options

| Sort | Description |
|---|---|
| **Name (A-Z)** (default) | Alphabetical |
| Active Leads (High-Low) | Workload |
| Conversions (High-Low) | Performance |
| SLA Breaches (Low-High) | Compliance |

### Pagination

20/page (team size usually small — 5-15 executives)

### Row Actions

- View Detail → executive detail page

**No edit / deactivate / delete buttons** — City Admin handles those.

---

## 6. EXECUTIVE DETAIL VIEW

**URL:** `/crm/cc-manager/team/:executiveId`
┌──────────────────────────────────────────────────────────────┐
│ ← Back to Team Amit Kumar · EMP0025 │
├──────────────────────────────────────────────────────────────┤
│ PROFILE │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Employee Code │ EMP0025 │ │
│ │ Name │ Amit Kumar │ │
│ │ Email │ amit@company.com │ │
│ │ Role │ Call Center Executive │ │
│ │ Manager │ Suresh Kumar (You) │ │
│ │ City │ Jaipur │ │
│ │ Status │ 🟢 Active │ │
│ │ Last Login │ 2 hours ago · 1.2.3.4 │ │
│ │ Joined │ Dec 1, 2026 │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ ACTIONS │
│ [Reassign All Leads] [View Leads] [View Calls] [View Follow-ups]│
├──────────────────────────────────────────────────────────────┤
│ PERFORMANCE (This Month: Dec 1 – Dec 31) │
│ ┌────────────┬────────────┬────────────┬────────────┐ │
│ │Leads │Contacted │Converted │Conversion %│ │
│ │Assigned │ │to Site │ │ │
│ │ 25 │ 22 │ 5 │ 20.00% │ │
│ └────────────┴────────────┴────────────┴────────────┘ │
│ │
│ WORKLOAD & CAPACITY │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Active Leads: 15 / 50 (30%) │ │
│ │ ▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░ │ │
│ └──────────────────────────────────────────────────────┘ │
│ │
│ SLA PERFORMANCE │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Breached: 1 · At-risk: 2 · On-track: 22 │ │
│ │ SLA Compliance: 95.6% │ │
│ └──────────────────────────────────────────────────────┘ │
│ │
│ RECENT ACTIVITY (last 10) │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ • Dec 25 · 10:10 · Called Rahul Sharma — Interested │ │
│ │ • Dec 25 · 09:30 · Follow-up scheduled for LEAD0500 │ │
│ │ • Dec 24 · 15:00 · Called Priya Singh — No answer │ │
│ │ • Dec 24 · 11:00 · Status changed: First call done │ │
│ └──────────────────────────────────────────────────────┘ │
│ │
│ LEADS ASSIGNED (15 active) │
│ ┌──────┬──────────────┬──────────┬──────────┬──────────┐ │
│ │Code │Customer │Project │Status │SLA │ │
│ ├──────┼──────────────┼──────────┼──────────┼──────────┤ │
│ │L0500 │Rahul Sharma │GreenVal. │🟡 Int. │🟢 On-track│ │
│ │L0503 │Neha Gupta │Skyline │🟡 Follow.│🟢 On-track│ │
│ └──────┴──────────────┴──────────┴──────────┴──────────┘ │
│ [View All Leads →] (goes to CCM-02 with assigned_to filter)│
└──────────────────────────────────────────────────────────────┘

text

**Sections:**
- **Profile** — basic info (read-only)
- **Actions** — reassign all leads, drill-down to leads/calls/follow-ups
- **Performance** — period KPIs
- **Workload & Capacity** — active leads vs max
- **SLA Performance** — breaches / at-risk / on-track
- **Recent Activity** — last 10 actions
- **Leads Assigned** — active leads preview (link to full list)

**NOT shown:**
- Mobile number, address (personal — hidden)
- Commission / payout
- Password reset / deactivate buttons
- Sales team data

---

## 7. EXECUTIVE LEADS (DRILL-DOWN)

**From executive detail → "View Leads"** → navigates to CCM-02 leads list with `assigned_to = executiveId` filter pre-applied.

**URL:** `/crm/cc-manager/leads?assigned_to=25`

Same as CCM-02 list — just auto-filtered. No separate page.

---

## 8. EXECUTIVE CALL HISTORY

**From executive detail → "View Calls"** → navigates to a call log view:

**URL:** `/crm/cc-manager/team/:executiveId/calls`
┌──────────────────────────────────────────────────────────────┐
│ ← Back Amit Kumar · Calls │
├──────────────────────────────────────────────────────────────┤
│ [Date Range ▾] [Lead Search] [Outcome ▾] │
├──────────────────────────────────────────────────────────────┤
│ ┌──────────────┬──────────────┬──────────┬───────┬────────┐ │
│ │Date/Time │Lead │Customer │Dur. │Outcome │ │
│ ├──────────────┼──────────────┼──────────┼───────┼────────┤ │
│ │Dec 25 10:10 │LEAD0500 │Rahul │3m 0s │Int. │ │
│ │Dec 24 15:00 │LEAD0501 │Priya │1m 15s │No ans. │ │
│ └──────────────┴──────────────┴──────────┴───────┴────────┘ │
│ ◀ 1 2 ▶ Showing 1–20 of 45 20/page ▾ │
└──────────────────────────────────────────────────────────────┘

text

**Columns:** Date/time, lead code, customer name, duration, outcome, recording playback

**Filters:** Date range, lead search, outcome

**Pagination:** 20/page

---

## 9. EXECUTIVE FOLLOW-UP HISTORY

**From executive detail → "View Follow-ups"** → navigates to:

**URL:** `/crm/cc-manager/team/:executiveId/follow-ups`
┌──────────────────────────────────────────────────────────────┐
│ ← Back Amit Kumar · Follow-ups │
├──────────────────────────────────────────────────────────────┤
│ [Date Range ▾] [Status ▾] [Lead Search] │
├──────────────────────────────────────────────────────────────┤
│ ┌──────────────┬──────────────┬──────────┬─────────────────┐│
│ │Created │Lead │Type │Next Follow-up ││
│ ├──────────────┼──────────────┼──────────┼─────────────────┤│
│ │Dec 25 10:10 │LEAD0500 │Call │Dec 26 · 2 PM ││
│ │Dec 24 15:00 │LEAD0501 │Call │Dec 25 · 4 PM ││
│ └──────────────┴──────────────┴──────────┴─────────────────┘│
└──────────────────────────────────────────────────────────────┘

text

**Columns:** Created date, lead code, follow-up type, outcome, next follow-up

**Filters:** Date range, follow-up status (completed / pending / overdue)

---

## 10. REASSIGN ALL LEADS (Bulk Workload Rebalance)

**Use case:** Executive on leave / resigning / workload rebalancing — move all active leads to another executive.

### Flow
Executive detail → [Reassign All Leads]

Modal opens:

Executive: Amit Kumar

Active leads: 15

Target executive: [Select team CC Executive ▾]

Reason (REQUIRED — 10–500 chars)

Submit → POST /api/crm/cc-manager/team/:executiveId/reassign-all-leads

Server:

Validate target executive is own team + active

Validate target capacity (warn if adding 15 exceeds max)

Validate source executive has active leads

Move all active leads (status not in terminal statuses) to target

Insert lead_assignments rows (one per lead)

Notify target executive + source executive

Audit log

Success → toast "15 leads reassigned to Priya Singh"

text

### Modal
┌──────────────────────────────────────────────────┐
│ Reassign All Leads ✕ │
├──────────────────────────────────────────────────┤
│ From: Amit Kumar (15 active leads) │
│ │
│ Reassign all active leads to: * │
│ [Select CC Executive ▾] │
│ • Priya Singh (14/50 · 28%) │
│ • Suresh Mgr (18/50 · 36%) │
│ • Anil Kumar (12/50 · 24%) │
│ │
│ Reason * (10–500 chars) │
│ [Amit on leave for 2 weeks___________________] │
│ │
│ ⚠️ 15 leads will be reassigned. │
│ After reassignment: Priya Singh will have 29/50. │
│ │
│ [Cancel] [Reassign 15 Leads] │
└──────────────────────────────────────────────────┘

text

**Note:** Only **active** leads (status not in terminal: `lost`, `not_interested`, `cancelled`, `invalid`, `booking_verified`, `partner_paid`) are reassigned. Terminal leads stay with source executive for historical reference.

---

## 11. DATABASE SCHEMA

### Existing tables (no changes needed)

```sql
-- users (exists with manager_id)
-- leads (exists)
-- lead_assignments (exists)
-- lead_followups (exists)
-- lead_status_history (exists)
-- communications (exists)
-- audit_logs (exists)
Query: team list
sql
SELECT
    u.id, u.employee_code, u.first_name || ' ' || u.last_name AS name,
    u.email, u.status, u.last_login_at, u.created_at AS joined_at,
    COUNT(l.id) FILTER (WHERE l.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified','partner_paid')) AS active_leads,
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to) AS leads_assigned_period,
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to AND l.status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS contacted_period,
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to AND l.status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS converted_period,
    COUNT(DISTINCT la.id) FILTER (WHERE la.sla_breached = TRUE AND la.created_at BETWEEN :from AND :to) AS sla_breached_period
FROM users u
LEFT JOIN leads l ON l.current_assigned_to = u.id
LEFT JOIN lead_assignments la ON la.lead_id = l.id
WHERE u.manager_id = :managerId
  AND u.role_slug = 'call_center_executive'
  AND u.city_id = :cityId
GROUP BY u.id, u.employee_code, u.first_name, u.last_name, u.email, u.status, u.last_login_at, u.created_at
ORDER BY u.first_name ASC;
Query: executive detail (validation)
sql
SELECT u.*
FROM users u
WHERE u.id = :executiveId
  AND u.manager_id = :managerId
  AND u.role_slug = 'call_center_executive'
  AND u.city_id = :cityId;
Query: executive performance
sql
SELECT
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to) AS leads_assigned,
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to AND l.status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS contacted,
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to AND l.status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS converted,
    COUNT(DISTINCT la.id) FILTER (WHERE la.sla_breached = TRUE AND la.created_at BETWEEN :from AND :to) AS sla_breached,
    COUNT(DISTINCT la.id) FILTER (WHERE la.action_deadline BETWEEN NOW() AND NOW() + INTERVAL '15 minutes' AND la.sla_breached = FALSE) AS at_risk,
    COUNT(l.id) FILTER (WHERE l.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified','partner_paid')) AS active_leads
FROM users u
LEFT JOIN leads l ON l.current_assigned_to = u.id
LEFT JOIN lead_assignments la ON la.lead_id = l.id
WHERE u.id = :executiveId;
Query: executive activity log
sql
-- Union of recent calls, follow-ups, status changes
(SELECT 'call' AS type, c.id, c.created_at AS timestamp,
        c.content AS description, c.entity_id AS lead_id
 FROM communications c
 WHERE c.user_id = :executiveId
   AND c.entity_type = 'lead'
   AND c.channel = 'call'
   AND c.created_at > NOW() - INTERVAL '30 days'
 ORDER BY c.created_at DESC LIMIT 5)
UNION ALL
(SELECT 'follow_up', lf.id, lf.created_at,
        lf.type || ' follow-up: ' || COALESCE(lf.outcome, 'pending'), lf.lead_id
 FROM lead_followups lf
 WHERE lf.user_id = :executiveId
   AND lf.created_at > NOW() - INTERVAL '30 days'
 ORDER BY lf.created_at DESC LIMIT 5)
UNION ALL
(SELECT 'status_change', lsh.id, lsh.created_at,
        'Status: ' || COALESCE(lsh.from_status, '') || ' → ' || lsh.to_status, lsh.lead_id
 FROM lead_status_history lsh
 WHERE lsh.changed_by = :executiveId
   AND lsh.created_at > NOW() - INTERVAL '30 days'
 ORDER BY lsh.created_at DESC LIMIT 5)
ORDER BY timestamp DESC
LIMIT 10;
Query: bulk reassign all leads
sql
-- Get all active leads for source executive
SELECT id FROM leads
WHERE current_assigned_to = :sourceExecutiveId
  AND city_id = :cityId
  AND status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified','partner_paid')
  AND deleted_at IS NULL;

-- Reassign each (transaction)
BEGIN;
  -- Update leads
  UPDATE leads SET current_assigned_to = :targetExecutiveId
  WHERE id = ANY(:leadIds);

  -- Insert assignment history
  INSERT INTO lead_assignments (lead_id, assigned_to, assigned_by, assignment_type, notes)
  SELECT unnest(:leadIds), :targetExecutiveId, :managerId, 'bulk_reassignment', :reason;

  -- Audit log
COMMIT;
12. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/crm/cc-manager/team	Team list (filters + pagination)
2	GET	/api/crm/cc-manager/team/summary	Top summary KPIs
3	GET	/api/crm/cc-manager/team/:executiveId	Executive detail
4	GET	/api/crm/cc-manager/team/:executiveId/performance	Performance metrics (period)
5	GET	/api/crm/cc-manager/team/:executiveId/activity	Activity log (last 10)
6	GET	/api/crm/cc-manager/team/:executiveId/calls	Call history
7	GET	/api/crm/cc-manager/team/:executiveId/follow-ups	Follow-up history
8	POST	/api/crm/cc-manager/team/:executiveId/reassign-all-leads	Bulk reassign all active leads
9	GET	/api/crm/cc-manager/team/export	Excel export (team performance)
10	GET	/api/crm/cc-manager/team/filters	Filter options
11	GET	/api/crm/cc-manager/team/executives-dropdown	Executive dropdown (for reassign target)
13. API DETAILS
13.1 GET /api/crm/cc-manager/team — Team List
Query params:

text
?search=amit                      (name, employee_code, email)
&status=active|inactive|suspended|all
&date_from=2026-12-01
&date_to=2026-12-31
&sort_by=name|active_leads|conversions|sla_breaches
&sort_order=asc|desc
&page=1&limit=20
Role scoping: Auto-filtered by manager_id = currentUser.id AND role_slug = 'call_center_executive'

Response:

json
{
  "data": [
    {
      "id": 25,
      "employee_code": "EMP0025",
      "name": "Amit Kumar",
      "email": "amit@company.com",
      "status": "active",
      "active_leads": 15,
      "max_capacity": 50,
      "capacity_percent": 30,
      "leads_assigned_period": 25,
      "contacted_period": 22,
      "converted_period": 5,
      "conversion_percent": 20.00,
      "sla_breached_period": 1,
      "last_login_at": "2026-12-25T08:00:00Z",
      "joined_at": "2026-12-01T10:00:00Z"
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
    "status": "all"
  }
}
13.2 GET /api/crm/cc-manager/team/summary
Response:

json
{
  "team_size": 8,
  "active_executives": 8,
  "total_active_leads": 100,
  "total_capacity": 400,
  "team_capacity_percent": 25,
  "period": { "from": "2026-12-01", "to": "2026-12-31" },
  "total_leads_assigned": 120,
  "total_contacted": 95,
  "total_converted": 18,
  "team_conversion_percent": 15.00,
  "total_sla_breached": 8
}
13.3 GET /api/crm/cc-manager/team/:executiveId — Detail
Role scoping: Executive must be own team + call center executive + same city — else 403

Response:

json
{
  "id": 25,
  "employee_code": "EMP0025",
  "first_name": "Amit",
  "last_name": "Kumar",
  "email": "amit@company.com",
  "role": "Call Center Executive",
  "manager": { "id": 20, "name": "Suresh Kumar" },
  "city": { "id": 1, "name": "Jaipur" },
  "status": "active",
  "last_login_at": "2026-12-25T08:00:00Z",
  "last_login_ip": "1.2.3.4",
  "joined_at": "2026-12-01T10:00:00Z",
  "active_leads": 15,
  "max_capacity": 50,
  "capacity_percent": 30,
  "actions_available": {
    "can_reassign_all_leads": true,
    "can_view_leads": true,
    "can_view_calls": true,
    "can_view_followups": true,
    "can_edit_profile": false,
    "can_deactivate": false,
    "can_reset_password": false
  }
}
Note: can_edit_profile, can_deactivate, can_reset_password = false (City Admin — CA-02).

13.4 GET /api/crm/cc-manager/team/:executiveId/performance
Query params: ?from=2026-12-01&to=2026-12-31

Response:

json
{
  "executive_id": 25,
  "period": { "from": "2026-12-01", "to": "2026-12-31" },
  "kpi": {
    "leads_assigned": 25,
    "contacted": 22,
    "converted_to_site_visit": 5,
    "conversion_percent": 20.00,
    "sla_breached": 1,
    "at_risk": 2,
    "on_track": 22,
    "sla_compliance_percent": 95.65,
    "lost": 3
  },
  "workload": {
    "active_leads": 15,
    "max_capacity": 50,
    "capacity_percent": 30
  }
}
13.5 GET /api/crm/cc-manager/team/:executiveId/activity
Response:

json
{
  "executive_id": 25,
  "events": [
    {
      "type": "call",
      "description": "Called Rahul Sharma — Lead interested",
      "lead_id": 500,
      "lead_code": "LEAD0500",
      "timestamp": "2026-12-25T10:10:00Z"
    },
    {
      "type": "follow_up",
      "description": "Call follow-up: Follow-up scheduled for LEAD0500",
      "lead_id": 500,
      "lead_code": "LEAD0500",
      "timestamp": "2026-12-25T09:30:00Z"
    },
    {
      "type": "status_change",
      "description": "Status: assigned → first_call_completed",
      "lead_id": 500,
      "lead_code": "LEAD0500",
      "timestamp": "2026-12-24T11:00:00Z"
    }
  ],
  "total": 10
}
13.6 GET /api/crm/cc-manager/team/:executiveId/calls
Query params: ?page=1&limit=20&date_from=...&date_to=...&lead_id=...&outcome=...

Response:

json
{
  "data": [
    {
      "id": 1000,
      "lead": { "id": 500, "lead_code": "LEAD0500" },
      "customer": { "name": "Rahul Sharma" },
      "direction": "outbound",
      "content": "First call completed — interested",
      "duration": 180,
      "duration_formatted": "3m 0s",
      "recording_url": "https://s3.../call-1000.mp3",
      "status": "completed",
      "created_at": "2026-12-25T10:10:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 45,
    "total_pages": 3
  }
}
13.7 GET /api/crm/cc-manager/team/:executiveId/follow-ups
Response:

json
{
  "data": [
    {
      "id": 200,
      "lead": { "id": 500, "lead_code": "LEAD0500" },
      "customer": { "name": "Rahul Sharma" },
      "type": "call",
      "outcome": "interested",
      "notes": "Customer interested in 2 BHK",
      "next_followup_at": "2026-12-26T14:00:00Z",
      "created_at": "2026-12-25T10:10:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 25,
    "total_pages": 2
  }
}
13.8 POST /api/crm/cc-manager/team/:executiveId/reassign-all-leads
Request:

json
{
  "target_executive_id": 26,
  "reason": "Amit on leave for 2 weeks"
}
Validation:

Source executive is own team + active

Target executive is own team + active + different from source

reason required (10–500 chars)

Source has ≥1 active lead

On success:

Get all active leads from source (status not in terminal)

Update leads.current_assigned_to = target

Insert lead_assignments rows (one per lead, assignment_type = 'bulk_reassignment')

Reset SLA timers for reassigned leads (new executive gets fresh deadline)

Notify target executive (aggregated notification)

Notify source executive (informational)

Audit log

Success (200):

json
{
  "reassigned_count": 15,
  "from_executive": { "id": 25, "name": "Amit Kumar" },
  "to_executive": { "id": 26, "name": "Priya Singh" },
  "reason": "Amit on leave for 2 weeks",
  "target_new_capacity": { "current": 29, "max": 50, "percent": 58 },
  "message": "15 leads reassigned to Priya Singh"
}
Errors:

400 — validation error / no active leads

403 — cross-team access

409 — target same as source / target inactive

409 — target capacity would be significantly exceeded (warning; may allow with confirm)

Error (409) — same executive:

json
{
  "error": "invalid_target",
  "message": "Cannot reassign to the same executive."
}
13.9 GET /api/crm/cc-manager/team/export — Excel
Query params: same as list

Response: Excel file
Filename: CC_Team_Jaipur_2026-12-25.xlsx

Columns: Employee Code, Name, Email, Status, Active Leads, Capacity %, Leads Assigned (period), Contacted, Converted, Conversion %, SLA Breached, Last Login

13.10 GET /api/crm/cc-manager/team/filters
Response:

json
{
  "statuses": [
    { "value": "active", "label": "Active" },
    { "value": "inactive", "label": "Inactive" },
    { "value": "suspended", "label": "Suspended" }
  ],
  "sort_options": [
    { "value": "name", "label": "Name (A-Z)" },
    { "value": "active_leads", "label": "Active Leads" },
    { "value": "conversions", "label": "Conversions" },
    { "value": "sla_breaches", "label": "SLA Breaches" }
  ]
}
13.11 GET /api/crm/cc-manager/team/executives-dropdown
Purpose: For reassign-target dropdown (with capacity)

Response:

json
{
  "executives": [
    {
      "id": 26,
      "employee_code": "EMP0026",
      "name": "Priya Singh",
      "active_leads": 14,
      "max_capacity": 50,
      "capacity_percent": 28,
      "available_capacity": 36
    },
    {
      "id": 27,
      "employee_code": "EMP0027",
      "name": "Suresh Mgr",
      "active_leads": 18,
      "max_capacity": 50,
      "capacity_percent": 36,
      "available_capacity": 32
    }
  ],
  "total_executives": 7
}
Note: Excludes source executive from dropdown (can't reassign to self).

14. FRONTEND SCREENS
Screen 1: Team List
URL: /crm/cc-manager/team

text
┌──────────────────────────────────────────────────────────────────────┐
│  Team Management · Jaipur                              [Export ▾]    │
│  Manager: Suresh Kumar · 8 CC Executives                             │
├──────────────────────────────────────────────────────────────────────┤
│  KPI CARDS                                                            │
│  ┌────────────┬────────────┬────────────┬────────────┐               │
│  │Total Team  │Active      │Total Leads │Avg Capacity│               │
│  │  8         │  8         │  120       │ 25/50 (50%)│               │
│  └────────────┴────────────┴────────────┴────────────┘               │
├──────────────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Sort: Name (A-Z) ▾]                     │
├──────────────────────────────────────────────────────────────────────┤
│  ┌───────────┬──────────────┬──────────┬───────┬────────┬───────┐   │
│  │Code       │Name          │Active    │Conv.  │SLA Br. │Last   │   │
│  ├───────────┼──────────────┼──────────┼───────┼────────┼───────┤   │
│  │EMP0025    │Amit Kumar    │ 15/50 30%│  5    │   1    │2h ago │   │
│  │EMP0026    │Priya Singh   │ 14/50 28%│  4    │   0    │1d ago │   │
│  │EMP0027    │Suresh Mgr    │ 18/50 36%│  3    │   2    │3h ago │   │
│  └───────────┴──────────────┴──────────┴───────┴────────┴───────┘   │
│                                                                      │
│  ◀ 1 ▶   Showing 1–20 of 8         20 per page ▾                 │
└──────────────────────────────────────────────────────────────────────┘
Features:

KPI cards (team summary)

Search + filters (status, sort)

Table with pagination

Capacity progress bar per executive

Row click → detail page

Export dropdown

No Add/Edit/Delete buttons (City Admin — CA-02)

Screen 2: Executive Detail
URL: /crm/cc-manager/team/:executiveId

Features:

Profile section (read-only — no edit button)

Action buttons: Reassign All Leads, View Leads, View Calls, View Follow-ups

Performance KPIs (period)

Workload & capacity progress bar

SLA performance (breaches / at-risk / on-track)

Recent activity (last 10)

Leads assigned preview table

Back to team link

No edit/deactivate/reset password buttons — City Admin handles those.

Screen 3: Reassign All Leads Modal
text
┌──────────────────────────────────────────────────┐
│  Reassign All Leads                          ✕  │
├──────────────────────────────────────────────────┤
│  From: Amit Kumar (15 active leads)               │
│                                                   │
│  Reassign all active leads to: *                  │
│  [Select CC Executive ▾]                          │
│    • Priya Singh (14/50 · 28%)                    │
│    • Suresh Mgr (18/50 · 36%)                     │
│    • Anil Kumar (12/50 · 24%)                     │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Amit on leave for 2 weeks___________________]  │
│                                                   │
│  ⚠️ 15 leads will be reassigned.                  │
│  After reassignment: Priya Singh will have 29/50. │
│                                                   │
│  [Cancel]  [Reassign 15 Leads]                    │
└──────────────────────────────────────────────────┘
Screen 4: Executive Calls Page
URL: /crm/cc-manager/team/:executiveId/calls

Features:

Filters (date range, lead search, outcome)

Table with pagination (20/page)

Call duration + outcome + recording playback

Back to executive detail

Screen 5: Executive Follow-ups Page
URL: /crm/cc-manager/team/:executiveId/follow-ups

Features:

Filters (date range, follow-up status)

Table with pagination

Back to executive detail

15. BUSINESS RULES
#	Rule	Enforcement
BR-1	Data scope — own team only	Backend middleware
BR-2	Only CC Executives under this manager visible	Backend filter (manager_id)
BR-3	No create/edit/delete executive	No endpoints (City Admin only)
BR-4	No password reset	No endpoint
BR-5	No impersonation	No endpoint
BR-6	Personal details limited — first name + last name + code + email	Backend response
BR-7	Mobile number hidden	Backend filter
BR-8	Commission hidden	Backend filter
BR-9	Sales team data hidden	Backend filter
BR-10	Bulk reassign — active leads only (terminal excluded)	Backend filter
BR-11	Bulk reassign — reason mandatory	Validation
BR-12	Bulk reassign — target must be own team + active	Backend validation
BR-13	Bulk reassign — target cannot be source	Backend validation
BR-14	Bulk reassign — capacity warning (not block)	Backend (warn if > 80%)
BR-15	Bulk reassign — SLA timer reset	Backend
BR-16	Bulk reassign — notifications to both executives	Backend
BR-17	Bulk reassign — audit log	audit_logs
BR-18	Pagination 20/page, name ascending	Backend
BR-19	Cross-team access blocked (403)	Backend scope
BR-20	Cross-city access blocked (403)	Backend scope
BR-21	Excel export filtered	Backend
BR-22	Audit log on bulk reassign	audit_logs
BR-23	Views not logged	No audit on read
BR-24	Capacity = active leads / max_per_executive	Backend
BR-25	Active leads = status not in terminal	Backend
BR-26	SLA compliance % = (on-track / total) × 100	Backend
BR-27	No bulk executive actions (deactivate etc.) — Phase 2	No endpoints
BR-28	Activity log — last 30 days	Backend filter
16. AUDIT LOG EVENTS
Event	entity_type	action
All leads reassigned (bulk)	user	bulk_reassign_leads
Team list exported	report_export	export
Executive viewed	❌	Not logged
Team list viewed	❌	Not logged
17. UI STATES
Loading states
KPI cards skeleton

Team table skeleton

Detail page skeleton

Calls/follow-ups table skeleton

Modal loading

Export spinner

Empty states
State	Display
No team members	"No team members assigned. Contact City Admin."
No active leads	"No active leads to reassign" (in modal)
No calls	"No calls yet"
No follow-ups	"No follow-ups yet"
No activity	"No recent activity"
Error states
API error → toast + retry

Cross-team → 403

Validation error → inline

Capacity warning → modal confirms

Success states
Bulk reassign → toast "15 leads reassigned to Priya Singh"

Export → auto-download + toast

18. ACCEPTANCE CRITERIA
Team List
□ List loads with filters + pagination
□ Only own team CC Executives visible
□ KPI cards correct
□ Search by name / employee code / email
□ Filter by status
□ Sort by name / active leads / conversions / SLA breaches
□ Capacity shown per executive
□ Row click → detail page
□ Export Excel works
□ No Add/Edit/Delete buttons
Executive Detail
□ Detail loads with profile (read-only)
□ No edit/deactivate/reset password buttons
□ Performance KPIs shown (period)
□ Capacity progress bar shown
□ SLA performance shown
□ Recent activity (last 10) shown
□ Leads preview shown
□ Action buttons work: Reassign All Leads, View Leads, View Calls, View Follow-ups
□ Mobile number NOT shown
□ Commission NOT shown
Bulk Reassign All Leads
□ Button opens modal
□ From executive info shown
□ Target dropdown shows own team CC Executives (excludes source)
□ Capacity preview per executive
□ Reason required
□ After-reassignment capacity preview shown
□ Confirm → all active leads reassigned
□ Terminal leads stay with source
□ SLA timer reset
□ Notifications sent to both executives
□ Audit log created
□ Same-target blocked (409)
Executive Calls Page
□ Loads with filters + pagination
□ Only this executive's calls shown
□ Recording playback works
□ Date range filter works
□ Back to detail works
Executive Follow-ups Page
□ Loads with filters + pagination
□ Only this executive's follow-ups shown
□ Back to detail works
Security
□ Cross-team access blocked (403)
□ Cross-city access blocked (403)
□ No edit/deactivate/reset password endpoints
□ No impersonation
□ Personal data limited
□ Commission hidden
General
□ Data auto-scoped to own team
□ Audit log on bulk reassign
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
19. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/cc-manager/team — list (filters + pagination)
□ GET /api/crm/cc-manager/team/summary — KPI summary
□ GET /api/crm/cc-manager/team/:executiveId — detail
□ GET /api/crm/cc-manager/team/:executiveId/performance
□ GET /api/crm/cc-manager/team/:executiveId/activity
□ GET /api/crm/cc-manager/team/:executiveId/calls
□ GET /api/crm/cc-manager/team/:executiveId/follow-ups
□ POST /api/crm/cc-manager/team/:executiveId/reassign-all-leads
□ GET /api/crm/cc-manager/team/export — Excel
□ GET /api/crm/cc-manager/team/filters
□ GET /api/crm/cc-manager/team/executives-dropdown
□ Team scope middleware (manager_id + role_slug + city_id)
□ Active lead filter (exclude terminal statuses)
□ Capacity calculation
□ SLA performance aggregation
□ Bulk reassign transaction
□ SLA timer reset on reassign
□ Notification triggers (target + source executives)
□ Audit log integration
□ Data filtering (mobile hidden, commission hidden)
□ Cross-team / cross-city block check
Frontend
□ Team list page (KPI cards + filters + table + export)
□ Capacity progress bar per row
□ Row click → detail
□ Executive detail page
□ Profile section (read-only)
□ Action buttons (Reassign All Leads, View Leads, View Calls, View Follow-ups)
□ Performance KPI section
□ Capacity progress bar
□ SLA performance section
□ Recent activity list
□ Leads preview table
□ Bulk reassign modal (target dropdown with capacity + reason + after preview)
□ Executive calls page
□ Executive follow-ups page
□ Export dropdown
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
20. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CCM-03

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-CCM-03-CallCenterManager-Team.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Own team only (`manager_id = currentUser.id`) |
| **Executive list** | All CC Executives under this manager |
| **Executive detail** | Profile + performance + workload (read-only) |
| **Create/edit/delete executive** | ❌ Not allowed (City Admin — CA-02) |
| **Password reset** | ❌ Not allowed (City Admin) |
| **Impersonation** | ❌ Not allowed |
| **Personal details** | First name + last name + code + email only |
| **Mobile number** | ❌ Hidden |
| **Commission** | ❌ Hidden |
| **Bulk reassign all leads** | ✅ Allowed (active leads only) |
| **Bulk reassign target** | Own team CC Executive only |
| **Bulk reassign reason** | Required |
| **Bulk reassign SLA reset** | ✅ Yes |
| **Bulk reassign capacity warning** | Warn if > 80% |
| **Executive leads view** | ✅ Drill-down to CCM-02 filtered |
| **Call history view** | ✅ Per executive |
| **Follow-up history view** | ✅ Per executive |
| **Activity log** | ✅ Last 10 per executive |
| **SLA performance** | ✅ Per executive |
| **Filters** | Search, status |
| **Pagination** | 20/page, name ascending |
| **Export** | Excel only |

---

## 🎯 Next: CCM-04 or Skip?

Call Center Manager ke 3 modules complete:

| # | Module | Status |
|---|---|---|
| CCM-01 | Dashboard | ✅ |
| CCM-02 | Leads Management | ✅ |
| CCM-03 | Team Management | ✅ |

