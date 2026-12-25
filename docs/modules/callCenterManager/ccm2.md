# RESPONSIBILITY-CCM-02 — Leads Management (Call Center Manager)

**Sequence:** CCM-02 (Call Center Manager #2)  
**Role:** Call Center Manager (internal — created by City Admin)  
**Depends on:** #1 Auth, CA-02 Employee Management, CA-03 Leads Management, #17 Leads Management, CCM-01 Dashboard  
**Blocks:** CC Executive lead operations, Sales team handoff

---

## 1. OVERVIEW

Call Center Manager apne **call center queue ke leads** manage karta hai — **unassigned leads ko CC Executives ko assign** karna, **reassign** karna, **follow-up oversight**, **SLA monitoring**, **call history** dekhna, aur **Sales team ko handoff** karna.

**Core principle:**
- **Auto-scoped to own city** (`leads.city_id = currentUser.city_id`)
- **Own team focus** — CC Executives under this manager
- **Call center queue** — unassigned + team-assigned leads
- **Assignment control** — assign/reassign/bulk-assign within team
- **Follow-up oversight** — view (not create/edit — executives do that)
- **SLA monitoring** — breached, at-risk, on-track
- **Call history** — view all calls made on lead by team
- **Sales handoff** — transfer lead to Sales queue (when interested)
- **Partner attribution visible** (read-only)
- **No financial data** — commission hidden
- **No lead creation** — partner / portal / marketing create
- **No lead deletion** — immutable

**What CC Manager does:**
- View call center queue leads (unassigned + team-assigned)
- Assign unassigned leads to own team CC Executives
- **Bulk assign** multiple unassigned leads
- Reassign leads between team members
- View lead detail (full context + call history + follow-ups)
- View call history (all calls on lead by team)
- View follow-up history + upcoming follow-ups
- Filter by SLA status (breached, at-risk, on-track)
- Override lead status (with reason, audit logged)
- **Transfer lead to Sales** (when interested — handoff)
- Escalate leads to City Admin (rare)
- Export Excel
- Audit log

**What CC Manager does NOT do:**
- Create leads (partner/portal/marketing)
- Delete leads
- Edit lead source / attribution
- Assign to non-CC team members (Sales team — separate role)
- View Sales team data (except own team's transferred leads' outcomes)
- View partner commission / builder commission
- View employee-level internal notes from other teams
- Change SLA timings (Super Admin settings)
- Configure auto-assignment rules (Super Admin)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — CC Manager login
- [ ] CA-02 Employee Management complete — CC Manager + CC Executives created (with `manager_id`)
- [ ] CA-03 Leads Management complete — lead schema, assignment workflow
- [ ] #17 Leads Management complete — duplicate detection, attribution, 16 statuses
- [ ] CCM-01 Dashboard complete — KPI queries reused
- [ ] Phase 1 base tables: `leads`, `lead_assignments`, `lead_followups`, `lead_status_history`, `customers`, `projects`, `users`, `communications`, `site_visits`
- [ ] `leads` has: `current_assigned_to`, `status`, `assignment_queue`, `city_id`, `source`, `source_partner_id`, `attribution_type`
- [ ] `lead_assignments` has: `assigned_to`, `assigned_by`, `assignment_type`, `action_deadline`, `sla_breached`, `escalated_at`
- [ ] `lead_followups` has: `lead_id`, `user_id`, `type`, `outcome`, `next_followup_at`
- [ ] `users` has: `manager_id` (CC Executive's manager = CC Manager), `role_slug = 'call_center_executive'`
- [ ] Settings: `lead.sla_first_call_minutes` (15), `lead.sla_followup_hours` (24), `lead.max_per_executive` (50)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Own city + call center queue** (`assignment_queue = 'call_center'` or team-assigned) |
| D-2 | Team visibility | **Only CC Executives** under this manager |
| D-3 | Unassigned leads | **Visible + assignable** |
| D-4 | Bulk assign | **✅ Allowed** — multiple unassigned → single executive (max 50) |
| D-5 | Reassignment | **✅ Allowed** — within team, with reason |
| D-6 | Auto-assignment | **System auto-assigns** (from #17) — CC Manager can override |
| D-7 | Partner info | **✅ Visible** (read-only) — for attribution context |
| D-8 | Call history | **✅ Visible** — all calls by team on lead |
| D-9 | Follow-up oversight | **✅ View only** — create/edit by executives |
| D-10 | SLA monitoring | **✅ Filters + drill-down** |
| D-11 | Status change | **✅ Override with reason** (audit logged) |
| D-12 | Sales transfer | **✅ Allowed** — handoff to Sales queue (`assignment_queue = 'sales'`) |
| D-13 | Escalation to City Admin | **✅ Allowed** — with reason |
| D-14 | Lead creation | **❌ Not allowed** |
| D-15 | Lead deletion | **❌ Not allowed** |
| D-16 | Filters | Search, status, source, project, assigned, SLA, follow-up due, date |
| D-17 | Pagination | **20/page**, newest first |
| D-18 | Export | **Excel only** |
| D-19 | Lead detail | **Separate page** (drill-down) |
| D-20 | Attribution lock visibility | **✅ Visible** |
| D-21 | Sales team visibility | **❌ Hidden** — except own team's transferred leads' outcomes |
| D-22 | Commission | **❌ Hidden** |
| D-23 | Cross-city access | **❌ Blocked (403)** |
| D-24 | Assignment to Sales Executives | **❌ Not allowed** — only CC Executives |
| D-25 | Bulk status change | **❌ Phase 1** |
| D-26 | Duplicate resolution | **❌ City Admin / Super Admin only** |
| D-27 | Attribution change | **❌ Not allowed** |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Lead list** — call center queue (unassigned + team-assigned)
- **Lead detail** — full context + call history + follow-ups
- **Assign** — unassigned leads → CC Executives
- **Bulk assign** — multiple → single executive
- **Reassign** — between team members with reason
- **Status change** — override with reason
- **Sales transfer** — handoff to Sales queue
- **Escalation** — to City Admin (rare)
- **Call history** — view all calls
- **Follow-up history + upcoming** — oversight
- **SLA filters** — breached, at-risk, on-track
- **Follow-up due filters** — overdue, today, upcoming
- **Filters + pagination**
- **Excel export**
- **Audit log**

### ❌ OUT OF SCOPE

- Create lead — partner/portal/marketing only
- Delete lead
- Edit lead source/attribution
- Assign to Sales Executive
- View Sales team's other leads
- View partner commission
- View builder commission
- Change SLA timings
- Configure auto-assign rules
- Duplicate resolution — City Admin only
- Bulk status change — Phase 1 no
- Follow-up creation — executives only
- Call placement — executives only
- Site visit scheduling — executives only
- Booking creation — Sales Executive only
- Cross-city access

---

## 5. LEAD LIST

### Filters

| Filter | Type | Default | Notes |
|---|---|---|---|
| **Search** | Text | — | Lead code, customer name/mobile |
| **Status** | Dropdown | All | 16 statuses |
| **Assignment** | Dropdown | All | Unassigned / Assigned to team |
| **Assigned To** | Dropdown | All | CC Executives under this manager |
| **SLA** | Dropdown | All | Breached / At-risk / On-track |
| **Follow-up Due** | Dropdown | All | Overdue / Today / Upcoming / None |
| **Source** | Dropdown | All | Partner / Portal / Marketing / Walk-in |
| **Project** | Dropdown | All | Published projects in city |
| **Date Range** | Preset + custom | This Month | Lead creation date |

### Sort Options

| Option | Description |
|---|---|
| **Newest First** (default) | `created_at` DESC |
| **SLA Deadline** | Action deadline ASC (urgent first) |
| **Follow-up Due** | Next follow-up ASC |
| **Status** | Grouped by status |

### Columns

| Column | Details |
|---|---|
| ☐ | Bulk select (for bulk assign) |
| Lead Code | `LEAD0500` |
| Customer | Name + mobile (masked: `98765****0`) |
| Project | Project name |
| Source | Partner / Portal / Marketing / Walk-in |
| Status | Badge (from 16 statuses) |
| Assigned To | Executive name or "Unassigned" |
| SLA | 🟢 On-track / 🟡 At-risk / 🔴 Breached |
| Follow-up Due | Relative time or "—" |
| Created | Relative time |
| Actions | View / Assign / Reassign |

### Bulk Actions

**Checkbox selection → bulk assign:**
┌──┬──────┬─────────────┬──────────┬──────────┬────────┬──────┐
│☐ │L0500 │Rahul Sharma │GreenVal. │🟢 Int. │Amit │🟢 │
│☑ │L0501 │Priya Singh │Skyline │🟡 New │Unassign│🟢 │
│☑ │L0502 │Amit Kumar │GreenVal. │🟡 New │Unassign│🟢 │
└──┴──────┴─────────────┴──────────┴──────────┴────────┴──────┘

[☑ 2 selected] [Bulk Assign]

text

**Bulk assign:**
- Select multiple unassigned leads (max 50)
- Click "Bulk Assign"
- Modal → select CC Executive (dropdown with capacity info)
- Confirm → assigns all selected leads to that executive

---

## 6. LEAD DETAIL VIEW (CC Manager)

**URL:** `/crm/cc-manager/leads/:id`
┌──────────────────────────────────────────────────────────────┐
│ ← Back to Leads LEAD0500 · Interested │
├──────────────────────────────────────────────────────────────┤
│ CUSTOMER & PROJECT │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Customer │ Rahul Sharma · 9876543210 │ │
│ │ Project │ Green Valley Residency │ │
│ │ Source │ Partner: Sharma Properties │ │
│ │ Attribution Lock │ 🔒 Locked until Mar 5, 2027 │ │
│ │ Assigned To │ Amit Kumar (CC Executive) │ │
│ │ Status │ 🟡 Interested │ │
│ │ SLA │ ✅ On-track │ │
│ │ Follow-up Due │ Today · 2:00 PM │ │
│ │ Created │ Dec 5, 2026 │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ ACTIONS │
│ [Reassign] [Change Status] [Transfer to Sales] [Escalate] │
├──────────────────────────────────────────────────────────────┤
│ [📞 Calls (8)] [📋 Follow-ups (5)] [📅 Site Visits (2)] [📊 Timeline]│
├──────────────────────────────────────────────────────────────┤
│ │
│ TAB: CALLS │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Dec 5 · 10:10 AM · Outbound · Amit Kumar · 3m 0s │ │
│ │ Outcome: First call completed — interested │ │
│ │ [🎵 Play Recording] │ │
│ ├──────────────────────────────────────────────────────┤ │
│ │ Dec 6 · 4:30 PM · Outbound · Amit Kumar · 2m 15s │ │
│ │ Outcome: Follow-up — customer asked for brochure │ │
│ │ [🎵 Play Recording] │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘

text

**Tabs:**
- **Calls** — all calls on lead (with recordings, outcomes)
- **Follow-ups** — scheduled + completed follow-ups
- **Site Visits** — site visits on lead (view)
- **Timeline** — status history (all changes)

**NOT shown:**
- Commission info
- Partner commission
- Internal admin notes (from City Admin)
- Other CC Manager's team data

---

## 7. ASSIGN / REASSIGN FLOW

### 7.1 Assign Unassigned Lead
Lead row → [Assign] button OR detail page → [Assign]

Modal opens:

Lead info (name, project, source)

Select CC Executive (dropdown with capacity: "Amit Kumar (15/50)")

Reason (optional for new assignment)

Submit → PATCH /api/crm/cc-manager/leads/:id/assign

Server:

Validate executive belongs to own team

Check capacity (warn if near max, block if at max)

Update leads.current_assigned_to

Insert lead_assignments row

Reset SLA timer

Notify executive (in-app + email)

Audit log

Success → toast "Lead assigned to Amit Kumar"

text

### 7.2 Reassign Lead
Lead row → [Reassign] OR detail page → [Reassign]

Modal opens:

Current executive: Amit Kumar

New executive: Priya Singh (dropdown — team only)

Reason (REQUIRED — 10–500 chars)

Submit → PATCH /api/crm/cc-manager/leads/:id/reassign

Server:

Validate new executive is own team

Validate reason

Update leads.current_assigned_to

Insert lead_assignments row (assignment_type = 'reassignment')

Notify both executives

Audit log

Success → toast "Lead reassigned to Priya Singh"

text

### 7.3 Bulk Assign
Select multiple unassigned leads (checkbox, max 50)

Click "Bulk Assign"

Modal opens:

"Assign 5 leads to:"

Select CC Executive (with capacity info)

Submit → POST /api/crm/cc-manager/leads/bulk-assign

Server:

Validate all leads are unassigned

Validate executive capacity (block if adding 5 exceeds max?)

Assign all in transaction

Notify executive (one aggregated notification)

Audit log

Success → toast "5 leads assigned to Amit Kumar"

text

**Partial failure:** If some leads already assigned by system (race), skip those with message.

---

## 8. STATUS CHANGE (Override)

**With reason — audit logged:**
Detail page → [Change Status]

Modal opens:

Current status: Interested

New status: Dropdown (allowed transitions)

Reason (REQUIRED — 10–500 chars)

Submit → PATCH /api/crm/cc-manager/leads/:id/status

Server:

Validate transition

Update leads.status

Insert lead_status_history (changed_by = CC Manager)

Audit log

Success → toast "Status updated"

text

**Allowed transitions (CC Manager override):**
- Most transitions allowed (for manual override cases)
- **Cannot set:** `booking_completed`, `booking_verified`, `commission_received`, `partner_paid`, `cancelled` (booking flow / Sales team / City Admin)
- **Can set:** `not_interested`, `lost`, `invalid`, `follow_up`, `interested` (corrections)

---

## 9. SALES TRANSFER (Handoff)

**When lead is interested → transfer to Sales queue:**
Detail page → [Transfer to Sales]

Modal opens:

Lead info

Notes (optional — context for sales team)

Reason (REQUIRED — 10–500 chars)

Submit → POST /api/crm/cc-manager/leads/:id/transfer-to-sales

Server:

Validate lead is in appropriate status (interested / first_call_completed / follow_up)

Update leads.assignment_queue = 'sales'

Update leads.current_assigned_to = NULL (Sales Manager assigns to Sales Executive)

Insert lead_assignments row (assignment_type = 'transfer_to_sales')

Insert lead_status_history (optional)

Notify Sales Manager + City Admin

Audit log

Success → toast "Lead transferred to Sales team"

text

**After transfer:**
- Lead moves from CC queue to Sales queue
- CC Manager no longer sees it in primary list (but can see in "Transferred" filter)
- Sales Manager assigns to Sales Executive
- CC Manager still sees status updates (read-only) — for context on conversion

---

## 10. ESCALATION TO CITY ADMIN

**Rare escalation — for special cases:**
Detail page → [Escalate]

Modal opens:

Reason (REQUIRED — 10–500 chars)

Submit → POST /api/crm/cc-manager/leads/:id/escalate

Server:

Update lead_assignments (escalated_at, escalated_to = city admin)

Notify City Admin

Audit log

Success → toast "Lead escalated to City Admin"

text

---

## 11. CALL HISTORY

**Tab in lead detail (view all calls):**

```sql
SELECT
    c.id, c.channel, c.direction, c.content,
    c.duration, c.recording_url, c.status, c.created_at,
    u.id AS user_id, u.first_name || ' ' || u.last_name AS user_name
FROM communications c
LEFT JOIN users u ON u.id = c.user_id
WHERE c.entity_type = 'lead'
  AND c.entity_id = :leadId
  AND c.channel = 'call'
ORDER BY c.created_at DESC;
Display per call:

Date/time

Direction (outbound/inbound)

Executive name

Duration (formatted: "3m 0s")

Outcome / notes

Recording playback (signed URL, 5 min expiry)

Status (completed / no_answer / busy)

12. FOLLOW-UP OVERSIGHT
Tab in lead detail (view all follow-ups):

sql
SELECT
    lf.id, lf.type, lf.outcome, lf.notes,
    lf.next_followup_at, lf.created_at,
    u.id AS user_id, u.first_name || ' ' || u.last_name AS user_name
FROM lead_followups lf
JOIN users u ON u.id = lf.user_id
WHERE lf.lead_id = :leadId
ORDER BY lf.created_at DESC;
Display:

Date/time of follow-up

Executive name

Type (call / whatsapp / sms / email / meeting)

Outcome

Notes

Next follow-up scheduled (if any)

Overdue indicator: if next_followup_at < NOW() and outcome IS NULL → highlighted red.

13. DATABASE SCHEMA
Existing tables (no changes needed)
sql
-- leads (exists)
-- lead_assignments (exists)
-- lead_followups (exists)
-- lead_status_history (exists)
-- customers (exists)
-- projects (exists)
-- users (exists)
-- communications (exists)
-- site_visits (exists)
-- audit_logs (exists)
Query: lead list (CC Manager scoped)
sql
SELECT
    l.id, l.lead_code, l.status, l.source, l.created_at, l.updated_at,
    l.assignment_queue, l.current_assigned_to,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile AS customer_mobile,
    p.name AS project_name,
    u.first_name || ' ' || u.last_name AS assigned_to_name,
    la.action_deadline, la.sla_breached,
    (
        SELECT next_followup_at FROM lead_followups
        WHERE lead_id = l.id AND outcome IS NULL
        ORDER BY next_followup_at ASC
        LIMIT 1
    ) AS next_followup_at,
    CASE
        WHEN la.sla_breached = TRUE THEN 'breached'
        WHEN la.action_deadline < NOW() + INTERVAL '15 minutes' THEN 'at_risk'
        ELSE 'on_track'
    END AS sla_status
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = l.project_id
LEFT JOIN users u ON u.id = l.current_assigned_to
LEFT JOIN lead_assignments la ON la.id = (
    SELECT id FROM lead_assignments
    WHERE lead_id = l.id
    ORDER BY created_at DESC
    LIMIT 1
)
WHERE l.city_id = :cityId
  AND l.deleted_at IS NULL
  AND l.assignment_queue = 'call_center'
  AND (
      l.current_assigned_to IS NULL
      OR l.current_assigned_to IN (
          SELECT id FROM users WHERE manager_id = :managerId AND role_slug = 'call_center_executive'
      )
  )
ORDER BY l.created_at DESC
LIMIT :limit OFFSET :offset;
Query: lead detail (with team validation)
sql
SELECT
    l.*,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile, c.email,
    p.name AS project_name, p.location, p.latitude, p.longitude,
    b.name AS builder_name,
    u.first_name || ' ' || u.last_name AS assigned_to_name,
    pa.name AS partner_name, l.source_referral_code
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = l.project_id
JOIN builders b ON b.id = p.builder_id
LEFT JOIN users u ON u.id = l.current_assigned_to
LEFT JOIN partners pa ON pa.id = l.source_partner_id
WHERE l.id = :leadId
  AND l.city_id = :cityId
  AND (
      l.current_assigned_to IS NULL
      OR l.current_assigned_to IN (
          SELECT id FROM users WHERE manager_id = :managerId AND role_slug = 'call_center_executive'
      )
  );
14. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/crm/cc-manager/leads	List (filters + pagination)
2	GET	/api/crm/cc-manager/leads/:id	Lead detail (full context)
3	PATCH	/api/crm/cc-manager/leads/:id/assign	Assign unassigned lead
4	PATCH	/api/crm/cc-manager/leads/:id/reassign	Reassign to another executive
5	POST	/api/crm/cc-manager/leads/bulk-assign	Bulk assign unassigned
6	PATCH	/api/crm/cc-manager/leads/:id/status	Status override with reason
7	POST	/api/crm/cc-manager/leads/:id/transfer-to-sales	Handoff to Sales queue
8	POST	/api/crm/cc-manager/leads/:id/escalate	Escalate to City Admin
9	GET	/api/crm/cc-manager/leads/:id/calls	Call history
10	GET	/api/crm/cc-manager/leads/:id/follow-ups	Follow-up history
11	GET	/api/crm/cc-manager/leads/:id/timeline	Full timeline
12	GET	/api/crm/cc-manager/leads/export	Excel export
13	GET	/api/crm/cc-manager/leads/filters	Filter options
14	GET	/api/crm/cc-manager/leads/team-executives	Team CC Executives (for assignment)
15. API DETAILS
15.1 GET /api/crm/cc-manager/leads — List
Query params:

text
?search=rahul                     (lead_code, customer name/mobile)
&status=new|assigned|interested|...|all
&assignment=unassigned|assigned_to_team|all
&assigned_to=15
&sla=breached|at_risk|on_track|all
&followup_due=overdue|today|upcoming|none|all
&source=partner|customer_portal|marketing|walk_in|all
&project_id=25
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=created_at|action_deadline|next_followup_at
&sort_order=desc
Role scoping: Auto-filtered by:

city_id = currentUser.city_id

assignment_queue = 'call_center'

current_assigned_to IS NULL OR current_assigned_to IN (team)

Response:

json
{
  "data": [
    {
      "id": 500,
      "lead_code": "LEAD0500",
      "customer": { "name": "Rahul Sharma", "mobile": "98765****0" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "source": "partner",
      "status": "interested",
      "status_display": "Interested",
      "assigned_to": { "id": 25, "name": "Amit Kumar", "employee_code": "EMP0025" },
      "sla": { "status": "on_track", "deadline": "2026-12-05T10:15:00Z", "breached": false },
      "next_followup_at": "2026-12-25T14:00:00Z",
      "followup_due": "today",
      "created_at": "2026-12-05T10:00:00Z"
    },
    {
      "id": 501,
      "lead_code": "LEAD0501",
      "customer": { "name": "Priya Singh", "mobile": "98765****1" },
      "project": { "id": 26, "name": "Skyline Towers" },
      "source": "customer_portal",
      "status": "new",
      "status_display": "New",
      "assigned_to": null,
      "sla": { "status": "on_track", "deadline": null, "breached": false },
      "next_followup_at": null,
      "followup_due": "none",
      "created_at": "2026-12-25T09:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 132,
    "total_pages": 7
  },
  "filters": { ... }
}
15.2 GET /api/crm/cc-manager/leads/:id — Detail
Role scoping: Lead must be in own city + call center queue OR assigned to own team. Else 403.

Response:

json
{
  "id": 500,
  "lead_code": "LEAD0500",
  "status": "interested",
  "status_display": "Interested",
  "source": "partner",
  "source_partner": {
    "id": 10,
    "partner_code": "PART0001",
    "name": "Sharma Properties",
    "referral_code": "RAJESH10"
  },
  "attribution_type": "partner",
  "attribution_locked_until": "2027-03-05T10:00:00Z",
  "notes": "Interested in 2 BHK",
  "assignment_queue": "call_center",

  "customer": { "id": 250, "name": "Rahul Sharma", "mobile": "9876543210", "email": "rahul@example.com" },
  "project": {
    "id": 25, "name": "Green Valley Residency",
    "location": "Ajmer Road, Jaipur",
    "builder": { "id": 1, "name": "ABC Developers" }
  },

  "assigned_to": {
    "id": 25, "employee_code": "EMP0025", "name": "Amit Kumar", "role": "Call Center Executive"
  },

  "sla": {
    "status": "on_track",
    "deadline": "2026-12-05T10:15:00Z",
    "breached": false,
    "escalated_at": null
  },

  "next_followup": {
    "due_at": "2026-12-25T14:00:00Z",
    "due_status": "today"
  },

  "calls_count": 8,
  "followups_count": 5,
  "site_visits_count": 0,

  "actions_available": {
    "can_assign": false,
    "can_reassign": true,
    "can_change_status": true,
    "can_transfer_to_sales": true,
    "can_escalate": true
  },

  "created_at": "2026-12-05T10:00:00Z",
  "updated_at": "2026-12-20T15:00:00Z"
}
15.3 PATCH /api/crm/cc-manager/leads/:id/assign — Assign
Request:

json
{
  "assigned_to": 25,
  "reason": "New lead — assigning to Amit"  // optional
}
Validation:

Lead is unassigned (current_assigned_to IS NULL)

Lead in own city + call center queue

assigned_to is own team CC Executive

Capacity check (warn if near max — block if at max)

On success:

Update leads.current_assigned_to

Insert lead_assignments row

Reset SLA timer (action_deadline = NOW() + sla_first_call_minutes)

Notify executive

Audit log

Success (200):

json
{
  "id": 500,
  "assigned_to": { "id": 25, "name": "Amit Kumar" },
  "action_deadline": "2026-12-25T10:15:00Z",
  "message": "Lead assigned to Amit Kumar"
}
Error (409) — capacity exceeded:

json
{
  "error": "capacity_exceeded",
  "message": "Amit Kumar is at max capacity (50/50). Reassign or free up capacity.",
  "details": { "current": 50, "max": 50 }
}
15.4 PATCH /api/crm/cc-manager/leads/:id/reassign — Reassign
Request:

json
{
  "assigned_to": 26,
  "reason": "Amit on leave"  // REQUIRED
}
Validation:

assigned_to is own team CC Executive

reason required (10–500 chars)

Different from current assignee

On success:

Update leads.current_assigned_to

Insert lead_assignments row (assignment_type = 'reassignment')

Notify old + new executive

Audit log

Success (200):

json
{
  "id": 500,
  "from_executive": { "id": 25, "name": "Amit Kumar" },
  "to_executive": { "id": 26, "name": "Priya Singh" },
  "reason": "Amit on leave",
  "reassigned_at": "2026-12-25T10:00:00Z",
  "message": "Lead reassigned to Priya Singh"
}
15.5 POST /api/crm/cc-manager/leads/bulk-assign — Bulk Assign
Request:

json
{
  "lead_ids": [501, 502, 503],
  "assigned_to": 25,
  "reason": "New batch — assigning to Amit"
}
Validation:

lead_ids — max 50 per request

All leads must be unassigned

All in own city + call center queue

assigned_to is own team CC Executive

Capacity check (can block if adding 3+ exceeds max)

On success:

Assign all in transaction

Insert lead_assignments rows

Notify executive (one aggregated notification)

Audit log

Success (200):

json
{
  "assigned_count": 3,
  "skipped": [],
  "lead_ids": [501, 502, 503],
  "assigned_to": { "id": 25, "name": "Amit Kumar" },
  "message": "3 leads assigned to Amit Kumar"
}
Partial failure (some already assigned):

json
{
  "assigned_count": 2,
  "skipped": [
    { "lead_id": 503, "reason": "already_assigned" }
  ],
  "assigned_to": { "id": 25, "name": "Amit Kumar" },
  "message": "2 leads assigned. 1 skipped."
}
15.6 PATCH /api/crm/cc-manager/leads/:id/status — Status Override
Request:

json
{
  "status": "not_interested",
  "reason": "Customer chose another property"
}
Validation:

status — valid transition (cannot set booking_* statuses)

reason — required (10–500 chars)

On success:

Update leads.status

Insert lead_status_history (changed_by = CC Manager)

Audit log

Success (200):

json
{
  "id": 500,
  "from_status": "interested",
  "to_status": "not_interested",
  "reason": "Customer chose another property",
  "changed_at": "2026-12-25T10:00:00Z",
  "message": "Status updated"
}
15.7 POST /api/crm/cc-manager/leads/:id/transfer-to-sales — Sales Handoff
Request:

json
{
  "reason": "Customer is interested in 2 BHK",
  "notes": "Customer available for site visit on weekends"
}
Validation:

Lead status in (first_call_completed, interested, follow_up)

reason required (10–500 chars)

On success:

assignment_queue = 'sales'

current_assigned_to = NULL (Sales Manager assigns)

Insert lead_assignments (assignment_type = 'transfer_to_sales')

Notify Sales Manager + City Admin

Audit log

Success (200):

json
{
  "id": 500,
  "assignment_queue": "sales",
  "message": "Lead transferred to Sales team"
}
15.8 POST /api/crm/cc-manager/leads/:id/escalate — Escalate
Request:

json
{
  "reason": "Customer has special requirements — needs manager review"
}
On success:

Update lead_assignments.escalated_at, escalated_to = city admin

Notify City Admin

Audit log

Success (200):

json
{
  "id": 500,
  "escalated_to": "City Admin",
  "message": "Lead escalated to City Admin"
}
15.9 GET /api/crm/cc-manager/leads/:id/calls
Response:

json
{
  "lead_id": 500,
  "total": 8,
  "calls": [
    {
      "id": 1000,
      "channel": "call",
      "direction": "outbound",
      "content": "First call completed — interested",
      "duration": 180,
      "duration_formatted": "3m 0s",
      "recording_url": "https://s3.../call-1000.mp3",
      "status": "completed",
      "user": { "id": 25, "name": "Amit Kumar" },
      "created_at": "2026-12-05T10:10:00Z"
    }
  ]
}
15.10 GET /api/crm/cc-manager/leads/:id/follow-ups
Response:

json
{
  "lead_id": 500,
  "total": 5,
  "followups": [
    {
      "id": 200,
      "type": "call",
      "outcome": "interested",
      "notes": "Customer interested in 2 BHK",
      "next_followup_at": "2026-12-25T14:00:00Z",
      "user": { "id": 25, "name": "Amit Kumar" },
      "created_at": "2026-12-05T10:10:00Z"
    }
  ]
}
15.11 GET /api/crm/cc-manager/leads/:id/timeline
Response:

json
{
  "lead_id": 500,
  "events": [
    { "date": "2026-12-05", "event": "Lead created (Partner: Sharma Properties)" },
    { "date": "2026-12-05", "event": "Assigned to Amit Kumar (CC Executive)" },
    { "date": "2026-12-05", "event": "First call completed — interested" },
    { "date": "2026-12-10", "event": "Follow-up — customer asked for brochure" }
  ]
}
15.12 GET /api/crm/cc-manager/leads/export — Excel
Query params: same as list

Response: Excel file
Filename: Leads_CC_Jaipur_2026-12-25.xlsx

Columns: Lead Code, Customer, Mobile, Project, Source, Status, Assigned To, SLA, Follow-up Due, Created At

15.13 GET /api/crm/cc-manager/leads/filters
Response:

json
{
  "statuses": [
    { "value": "new", "label": "New" },
    { "value": "assigned", "label": "Assigned" },
    { "value": "first_call_completed", "label": "First Call Completed" },
    { "value": "interested", "label": "Interested" },
    { "value": "follow_up", "label": "Follow-up" },
    { "value": "not_interested", "label": "Not Interested" },
    { "value": "site_visit_scheduled", "label": "Site Visit Scheduled" },
    { "value": "site_visit_completed", "label": "Site Visit Completed" },
    { "value": "lost", "label": "Lost" },
    { "value": "invalid", "label": "Invalid" }
  ],
  "sources": [
    { "value": "partner", "label": "Partner" },
    { "value": "customer_portal", "label": "Customer Portal" },
    { "value": "marketing", "label": "Marketing" },
    { "value": "walk_in", "label": "Walk-in" }
  ],
  "sla_options": [
    { "value": "breached", "label": "SLA Breached" },
    { "value": "at_risk", "label": "At Risk" },
    { "value": "on_track", "label": "On Track" }
  ],
  "followup_options": [
    { "value": "overdue", "label": "Overdue" },
    { "value": "today", "label": "Today" },
    { "value": "upcoming", "label": "Upcoming" },
    { "value": "none", "label": "No follow-up" }
  ],
  "projects": [
    { "id": 25, "name": "Green Valley Residency" },
    { "id": 26, "name": "Skyline Towers" }
  ]
}
15.14 GET /api/crm/cc-manager/leads/team-executives
Purpose: For assignment dropdown (with capacity info)

Response:

json
{
  "executives": [
    {
      "id": 25,
      "employee_code": "EMP0025",
      "name": "Amit Kumar",
      "active_leads": 15,
      "max_capacity": 50,
      "capacity_percent": 30,
      "available_capacity": 35
    },
    {
      "id": 26,
      "employee_code": "EMP0026",
      "name": "Priya Singh",
      "active_leads": 14,
      "max_capacity": 50,
      "capacity_percent": 28,
      "available_capacity": 36
    }
  ],
  "total_executives": 8
}
16. FRONTEND SCREENS
Screen 1: Leads List
URL: /crm/cc-manager/leads

text
┌──────────────────────────────────────────────────────────────────────┐
│  Leads · Call Center Queue                           [Export ▾]      │
├──────────────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                                      │
│  ┌────────┬────────┬────────┬────────┬────────┬────────┐            │
│  │Total   │Unassign│Assigned│SLA Br. │Overdue │Follow. │            │
│  │ 132    │  12    │  120   │   8    │   5    │   25   │            │
│  └────────┴────────┴────────┴────────┴────────┴────────┘            │
├──────────────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Assignment ▾] [Assigned To ▾]           │
│  [SLA ▾] [Follow-up Due ▾] [Source ▾] [Project ▾] [Date Range ▾]   │
├──────────────────────────────────────────────────────────────────────┤
│  ┌──┬──────┬─────────────┬──────────┬────────┬───────┬───────┬────┐ │
│  │☐ │Code  │Customer     │Project   │Status  │Assigned│SLA   │F/U │ │
│  ├──┼──────┼─────────────┼──────────┼────────┼───────┼───────┼────┤ │
│  │☐ │L0500 │Rahul Sharma │GreenVal. │🟡 Int. │Amit   │🟢 OT │Tod.│ │
│  │☑ │L0501 │Priya Singh  │Skyline   │🟡 New  │Unassig│🟢 OT │—   │ │
│  │☑ │L0502 │Amit Kumar   │GreenVal. │🟡 New  │Unassig│🟢 OT │—   │ │
│  │☐ │L0503 │Neha Gupta   │Skyline   │🔴 Lost │Priya  │🔴 Br. │—   │ │
│  └──┴──────┴─────────────┴──────────┴────────┴───────┴───────┴────┘ │
│                                                                      │
│  [☑ 2 selected]  [Bulk Assign]                                      │
│                                                                      │
│  ◀ 1 2 3 ... 7 ▶   Showing 1–20 of 132     20 per page ▾         │
└──────────────────────────────────────────────────────────────────────┘
Features:

KPI mini cards

Search + filters (status, assignment, assigned_to, SLA, follow-up due, source, project, date)

Checkbox for bulk assign

Bulk assign button (enabled when ≥1 unassigned selected)

Row actions: View, Assign / Reassign

Pagination (20/page)

Screen 2: Lead Detail
URL: /crm/cc-manager/leads/:id

Features:

Header: customer, project, source, attribution lock

Current assigned executive + SLA status + follow-up due

Action buttons: Reassign, Change Status, Transfer to Sales, Escalate

4 tabs: Calls, Follow-ups, Site Visits, Timeline

Back to list

Screen 3: Assign / Reassign Modal
text
┌──────────────────────────────────────────────────┐
│  Assign Lead                                 ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0501 · Priya Singh · Skyline Towers          │
│                                                   │
│  Assign To *                                      │
│  [Select CC Executive ▾]                          │
│    • Amit Kumar (15/50 · 30%)                     │
│    • Priya Singh (14/50 · 28%)                    │
│    • Suresh Mgr (18/50 · 36%)                     │
│                                                   │
│  Reason (required for reassignment)               │
│  [____________________________________]          │
│                                                   │
│  [Cancel]  [Assign]                              │
└──────────────────────────────────────────────────┘
Screen 4: Bulk Assign Modal
text
┌──────────────────────────────────────────────────┐
│  Bulk Assign (3 leads)                       ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0501 · Priya Singh · Skyline Towers          │
│  LEAD0502 · Amit Kumar · Green Valley             │
│  LEAD0504 · Vikram Singh · Green Valley           │
│                                                   │
│  Assign all to *                                  │
│  [Select CC Executive ▾]                          │
│    • Amit Kumar (15/50 · 30%)                     │
│    • Priya Singh (14/50 · 28%)                    │
│                                                   │
│  After assignment: Amit Kumar will have 18/50     │
│                                                   │
│  [Cancel]  [Assign 3 Leads]                      │
└──────────────────────────────────────────────────┘
Screen 5: Status Change Modal
text
┌──────────────────────────────────────────────────┐
│  Change Status                               ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│  Current: Interested                              │
│                                                   │
│  New Status *                                     │
│  [Dropdown ▾]                                     │
│    • Not Interested                               │
│    • Lost                                         │
│    • Follow-up                                    │
│    • Invalid                                      │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [____________________________________]          │
│                                                   │
│  ⚠️ This action is audit logged.                 │
│                                                   │
│  [Cancel]  [Change Status]                       │
└──────────────────────────────────────────────────┘
Screen 6: Transfer to Sales Modal
text
┌──────────────────────────────────────────────────┐
│  Transfer to Sales Team                      ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma · Green Valley           │
│  Current status: Interested                       │
│  Current executive: Amit Kumar                    │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Customer is interested in 2 BHK, available    ]│
│  [for site visit on weekends                    ]│
│                                                   │
│  Notes for Sales Team (optional)                  │
│  [____________________________________]          │
│                                                   │
│  ⚠️ Lead will be moved to Sales queue.           │
│  Sales Manager will assign to a Sales Executive. │
│                                                   │
│  [Cancel]  [Transfer to Sales]                   │
└──────────────────────────────────────────────────┘
Screen 7: Escalate Modal
text
┌──────────────────────────────────────────────────┐
│  Escalate to City Admin                      ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Customer has special requirements — needs     ]│
│  [manager review                                 ]│
│                                                   │
│  [Cancel]  [Escalate]                            │
└──────────────────────────────────────────────────┘
17. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city + call center queue	Backend middleware
BR-2	Only team CC Executives visible as assignees	Backend scope
BR-3	Cannot assign to Sales Executives / other roles	Backend validation
BR-4	Cannot assign to other team's executives	Backend validation
BR-5	Capacity check on assign (warn/block)	Backend
BR-6	Bulk assign max 50 leads per request	Backend validation
BR-7	Bulk assign — partial success allowed	Backend
BR-8	Reassign requires reason	Backend validation
BR-9	Status change requires reason	Backend validation
BR-10	Cannot set booking_* / cancelled statuses	Backend validation
BR-11	Transfer to Sales — only from certain statuses	Backend validation
BR-12	Transfer requires reason	Backend validation
BR-13	Escalation requires reason	Backend validation
BR-14	Partner info visible (read-only)	Backend response
BR-15	Commission data hidden	Backend filter
BR-16	Sales team data hidden (except own team's transferred leads' outcomes)	Backend filter
BR-17	Pagination 20/page, newest first	Backend
BR-18	Cross-city access blocked (403)	Backend scope
BR-19	Cross-team access blocked (403)	Backend scope
BR-20	Excel export filtered	Backend
BR-21	Audit log all writes	audit_logs
BR-22	Assignment notifications to executive	Backend
BR-23	Reassignment notifications to both executives	Backend
BR-24	Transfer notifications to Sales Manager + City Admin	Backend
BR-25	Escalation notifications to City Admin	Backend
BR-26	SLA timer reset on assign	Backend
BR-27	Cannot create / delete lead	No endpoints
BR-28	Duplicate resolution — City Admin only	No endpoint here
BR-29	Views not logged	No audit on read
BR-30	No bulk status change	Phase 1
18. AUDIT LOG EVENTS
Event	entity_type	action
Lead assigned (CC Manager)	lead	assign
Lead reassigned (CC Manager)	lead	reassign
Lead bulk assigned	lead	bulk_assign
Lead status changed (CC Manager override)	lead	status_change
Lead transferred to Sales	lead	transfer_to_sales
Lead escalated	lead	escalate
Lead exported	report_export	export
Lead viewed	❌	Not logged
19. UI STATES
Loading states
KPI cards skeleton

Table skeleton

Detail page skeleton

Modal loading

Export spinner

Empty states
State	Display
No leads in queue	"No leads in your call center queue yet."
No unassigned leads	"All leads assigned! 🎉"
No filter results	"No leads found matching filters" + "Clear Filters"
No calls yet	"No calls yet"
No follow-ups yet	"No follow-ups yet"
Error states
API error → toast + retry

Capacity exceeded → modal with message

Validation error → inline

403 (cross-city / cross-team) → "You don't have access"

404 → not found

Success states
Assign → toast "Lead assigned to [Name]"

Reassign → toast "Lead reassigned to [Name]"

Bulk assign → toast "X leads assigned to [Name]"

Status change → toast "Status updated"

Transfer → toast "Lead transferred to Sales team"

Escalate → toast "Lead escalated to City Admin"

Export → auto-download + toast

20. ACCEPTANCE CRITERIA
Leads List
□ List loads with filters + pagination
□ Only own city's call center queue visible
□ Unassigned + team-assigned leads visible
□ KPI cards correct
□ Filters work (search, status, assignment, assigned_to, SLA, follow-up due, source, project, date)
□ SLA badges correct (breached / at-risk / on-track)
□ Follow-up due badges correct
□ Checkbox for bulk select
□ Bulk assign button enabled when ≥1 unassigned selected
□ Pagination 20/page
□ Row click → detail
□ Excel export works
Lead Detail
□ Detail loads with all sections
□ Customer + project info shown
□ Partner attribution visible (read-only)
□ Attribution lock visible
□ Current executive + SLA + follow-up due shown
□ Tabs work (Calls, Follow-ups, Site Visits, Timeline)
□ Call history loads with recordings
□ Follow-up history loads
□ Timeline loads
□ No commission visible
Assign
□ Assign modal opens for unassigned
□ Dropdown shows own team CC Executives only (with capacity)
□ Capacity check (warn/block)
□ Confirm → assigned + SLA reset
□ Notification sent to executive
□ Audit log created
Reassign
□ Reassign modal opens
□ Reason required
□ Dropdown shows own team CC Executives only
□ Confirm → reassigned
□ Both executives notified
□ Audit log created
Bulk Assign
□ Checkbox selection works
□ Bulk assign modal shows selected leads
□ Dropdown shows own team CC Executives only
□ After-assignment capacity preview shown
□ Confirm → all assigned
□ Partial failure handled (skipped list)
□ Notification sent
□ Audit log created
Status Change
□ Status modal opens
□ Allowed statuses shown (no booking_* / cancelled)
□ Reason required
□ Confirm → status updated
□ Status history entry created
□ Audit log created
Transfer to Sales
□ Transfer modal opens
□ Reason required
□ Confirm → assignment_queue = 'sales'
□ Assigned to cleared
□ Sales Manager + City Admin notified
□ Audit log created
Escalate
□ Escalate modal opens
□ Reason required
□ Confirm → escalated
□ City Admin notified
□ Audit log created
Security
□ Cross-city access blocked (403)
□ Cross-team access blocked (403)
□ Cannot assign to Sales Executives
□ Cannot assign to other team's executives
□ Cannot create / delete leads
□ Cannot change attribution / source
□ Commission data hidden
General
□ Data auto-scoped to own city + call center queue
□ Audit log on all writes
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
21. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/cc-manager/leads — list (city + queue + team scope, filters, pagination)
□ GET /api/crm/cc-manager/leads/:id — detail (validation: own city + queue or team)
□ PATCH /api/crm/cc-manager/leads/:id/assign — assign
□ PATCH /api/crm/cc-manager/leads/:id/reassign — reassign
□ POST /api/crm/cc-manager/leads/bulk-assign — bulk assign
□ PATCH /api/crm/cc-manager/leads/:id/status — status override
□ POST /api/crm/cc-manager/leads/:id/transfer-to-sales
□ POST /api/crm/cc-manager/leads/:id/escalate
□ GET /api/crm/cc-manager/leads/:id/calls
□ GET /api/crm/cc-manager/leads/:id/follow-ups
□ GET /api/crm/cc-manager/leads/:id/timeline
□ GET /api/crm/cc-manager/leads/export — Excel
□ GET /api/crm/cc-manager/leads/filters
□ GET /api/crm/cc-manager/leads/team-executives
□ CC Manager scope middleware (city + queue + team)
□ Team CC Executives query (manager_id + role_slug = 'call_center_executive')
□ Capacity check helper (warn/block)
□ SLA computation (breached / at-risk / on-track)
□ Follow-up due computation (overdue / today / upcoming / none)
□ Bulk assign transaction + partial failure handling
□ Status transition validation (no booking_* / cancelled)
□ Transfer validation (status check)
□ Notification triggers (assign, reassign, bulk, transfer, escalate)
□ Audit log integration
□ Data filtering (commission hidden, sales team data hidden)
□ Cross-city / cross-team block check
Frontend
□ Leads list page (KPI cards + filters + table + bulk actions)
□ SLA badges (breached / at-risk / on-track)
□ Follow-up due badges
□ Checkbox selection + bulk assign button
□ Row actions (View, Assign / Reassign)
□ Lead detail page
□ Header + actions + 4 tabs
□ Call history tab (with recordings)
□ Follow-up history tab
□ Site visits tab
□ Timeline tab
□ Assign / Reassign modal
□ Bulk assign modal
□ Status change modal
□ Transfer to Sales modal
□ Escalate modal
□ Export dropdown
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
22. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CCM-02

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-CCM-02-CallCenterManager-Leads.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Own city + call center queue + own team |
| **Unassigned leads** | Visible + assignable |
| **Assign** | Own team CC Executives only |
| **Bulk assign** | Max 50 leads, partial success |
| **Reassign** | Within team, reason required |
| **Capacity check** | Warn/block on assign |
| **Status override** | With reason (no booking_* statuses) |
| **Sales transfer** | Handoff to Sales queue |
| **Escalation** | To City Admin |
| **Call history** | Visible with recordings |
| **Follow-up oversight** | View only |
| **Partner attribution** | Visible (read-only) |
| **Commission** | ❌ Hidden |
| **Sales team data** | ❌ Hidden |
| **Pagination** | 20/page |
| **Export** | Excel only |

---


**Batao — kaunsa next pick karein?**
