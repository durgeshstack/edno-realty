# RESPONSIBILITY-CCE-02 — My Leads (Call Center Executive)

**Sequence:** CCE-02 (Call Center Executive #2)  
**Role:** Call Center Executive (internal — created by City Admin under CC Manager)  
**Depends on:** #1 Auth, CA-02 Employee Management, CCM-02 Leads Management, CCE-01 Dashboard, #17 Leads Management  
**Blocks:** CC Executive core operations — calling, status updates, follow-ups, escalation

---

## 1. OVERVIEW

Call Center Executive apne **assigned leads** ko manage karta hai — **calling, call logging, outcome capture, status update, follow-up scheduling, escalation to CC Manager**. Ye unka **primary working screen** hai — daily calls, follow-ups, conversions.

**Core principle:**
- **Auto-scoped to own leads** — `leads.current_assigned_to = currentUser.id`
- **Call-first workflow** — main action is calling + logging
- **Status updates** — limited to call-center-relevant statuses (no booking_* / cancelled / site_visit_*)
- **Follow-up scheduling** — allowed (their own leads)
- **Escalation** — to CC Manager (with reason)
- **No reassign** — CC Manager only (CCM-02)
- **No team data** — individual contributor
- **No partner info** — source label only ("Partner", not name)
- **No commission** — hidden
- **No bulk actions** — Phase 1
- **No transfer to Sales** — CC Manager only (CCM-02)

**What CC Executive does:**
- View my leads list (filters + pagination)
- View lead detail (full context + call history + follow-ups + timeline)
- **Log a call** (call outcome, notes, status update, schedule follow-up)
- **Update lead status** (limited to CC-relevant statuses — with reason for terminal)
- **Schedule follow-up** (date + time, type, notes)
- **Escalate lead to CC Manager** (with reason)
- View call history (own calls on lead)
- View follow-up history
- View timeline
- Excel export (own leads)

**What CC Executive does NOT do:**
- Reassign leads (CC Manager — CCM-02)
- Bulk actions
- View other executives' leads
- View team performance (CC Manager)
- View reports (CC Manager — CCM-04)
- View Sales team data
- View partner info (name/code/commission) — source label only
- View builder commission
- Transfer to Sales (CC Manager — CCM-02)
- Assign unassigned leads (CC Manager — CCM-02)
- Delete leads
- Edit lead source / attribution
- Escalate to City Admin (CC Manager — CCM-02)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — CC Executive login
- [ ] CA-02 Employee Management complete — CC Executive created under CC Manager
- [ ] CCM-02 Leads Management complete — lead assignment to CC Executive
- [ ] CCE-01 Dashboard complete — KPI patterns
- [ ] #17 Leads Management complete — lead schema, 16 statuses, duplicate detection
- [ ] Phase 1 base tables: `leads`, `lead_assignments`, `lead_followups`, `lead_status_history`, `communications`, `customers`, `projects`, `users`, `cities`, `audit_logs`
- [ ] `leads` has: `current_assigned_to`, `status`, `assignment_queue = 'call_center'`, `city_id`, `source`, `source_partner_id` (hidden from CC Exec)
- [ ] `lead_assignments` has: `action_deadline`, `sla_breached`, `assigned_to`, `created_at`
- [ ] `lead_followups` has: `lead_id`, `user_id`, `type`, `outcome`, `notes`, `next_followup_at`
- [ ] `communications` has: `entity_type = 'lead'`, `entity_id`, `channel = 'call'`, `direction`, `content`, `duration`, `status`, `user_id`
- [ ] Settings: `lead.sla_first_call_minutes` (15), `lead.sla_followup_hours` (24), `lead.sla_manager_action_minutes` (60)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Own leads only** (`current_assigned_to = currentUser.id`) |
| D-2 | Call logging | **✅ Allowed** — creates communication record |
| D-3 | Call outcome | **Connected / No answer / Busy / Wrong number** + sub-outcome |
| D-4 | Status update | **Allowed** — limited to CC-relevant statuses |
| D-5 | Status change reason | **Required** for terminal statuses (`not_interested`, `lost`, `invalid`) |
| D-6 | Follow-up scheduling | **✅ Allowed** — date + time + type + notes |
| D-7 | Follow-up type | Call / WhatsApp / SMS / Email / Meeting |
| D-8 | Escalation | **✅ Allowed** — to CC Manager (with reason) |
| D-9 | Reassign | **❌ Not allowed** (CC Manager — CCM-02) |
| D-10 | Transfer to Sales | **❌ Not allowed** (CC Manager — CCM-02) |
| D-11 | Lead creation | **❌ Not allowed** |
| D-12 | Lead deletion | **❌ Not allowed** |
| D-13 | Partner info | **❌ Hidden** — source label only ("Partner") |
| D-14 | Commission data | **❌ Hidden** |
| D-15 | Filters | Search, status, SLA, follow-up due, source, project, date |
| D-16 | Pagination | **20/page**, newest first |
| D-17 | Export | **Excel only** (own leads) |
| D-18 | Lead detail | **Separate page** (tabbed) |
| D-19 | Call modal | **Primary action** — from list row + detail |
| D-20 | Auto-status on first call | **Auto-update** `assigned → first_call_completed` (if outcome connected) |
| D-21 | Quick actions | **Call Now** from list row |
| D-22 | Bulk actions | **❌ Phase 1** |
| D-23 | Cross-executive access | **❌ Blocked (403)** |
| D-24 | Audit log | All calls, status changes, follow-ups, escalations logged |
| D-25 | SLA visibility | **Full** — own leads' deadlines |
| D-26 | Site visit tab | **View only** (site visits created by Sales Exec) |
| D-27 | Booking info | **View only** (if lead has booking) |
| D-28 | Call recording | **❌ Not in Phase 1** (Phase 2 — cloud calling) |
| D-29 | Call duration | **Auto-captured** if cloud calling integrated; manual entry Phase 1 |

---

## 4. SCOPE

### ✅ IN SCOPE

- **My leads list** (own only) — filter + pagination
- **Lead detail** — full context + tabs (Calls, Follow-ups, Site Visits, Timeline)
- **Call logging** — outcome + notes + status + next follow-up
- **Status update** (limited CC-relevant statuses)
- **Follow-up scheduling** (own leads)
- **Escalation to CC Manager**
- **Call history** (own calls)
- **Follow-up history**
- **Site visits view** (own leads' visits — created by Sales Exec)
- **Timeline** (status history)
- **Filters** (search, status, SLA, follow-up due, source, project, date)
- **Excel export** (own leads)
- **Audit log**

### ❌ OUT OF SCOPE

- Reassign / assign leads (CC Manager)
- Transfer to Sales (CC Manager)
- Bulk actions — Phase 1
- Team data / other executives' leads (CC Manager)
- Reports (CC Manager — CCM-04)
- Partner info (name, code, commission) — hidden
- Builder commission — hidden
- Sales team data — hidden
- Lead creation — partner/portal/marketing
- Lead deletion
- Edit lead source / attribution
- Escalate to City Admin (CC Manager only)
- Call recording — Phase 2
- Call placement (dialer) — Phase 2

---

## 5. LEAD LIST

### Filters

| Filter | Type | Default | Notes |
|---|---|---|---|
| **Search** | Text | — | Lead code, customer name, mobile |
| **Status** | Dropdown | All | CC-relevant statuses |
| **SLA** | Dropdown | All | Breached / At-risk / On-track |
| **Follow-up Due** | Dropdown | All | Overdue / Today / Upcoming / None |
| **Source** | Dropdown | All | Partner / Customer Portal / Marketing / Walk-in |
| **Project** | Dropdown | All | Own leads' projects |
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
| Lead Code | `LEAD0500` |
| Customer | Name + mobile (masked: `98765****0`) |
| Project | Project name |
| Source | Partner / Portal / Marketing / Walk-in (label only) |
| Status | Badge (from 16 statuses) |
| SLA | 🟢 On-track / 🟡 At-risk / 🔴 Breached |
| Follow-up Due | Relative time or "—" |
| Created | Relative time |
| Actions | Call / View Detail |

### Row Quick Action

**Call Now** button on each row → opens call modal directly (primary action).

**Row click** → lead detail page.

---

## 6. LEAD DETAIL VIEW (CC Executive)

**URL:** `/crm/cc-executive/leads/:id`
┌──────────────────────────────────────────────────────────────┐
│ ← Back to My Leads LEAD0500 · Interested │
├──────────────────────────────────────────────────────────────┤
│ CUSTOMER & PROJECT │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Customer │ Rahul Sharma · 9876543210 │ │
│ │ Project │ Green Valley Residency │ │
│ │ Source │ Partner │ │
│ │ Assigned To │ You (Amit Kumar) │ │
│ │ Status │ 🟡 Interested │ │
│ │ SLA │ ✅ On-track (12 min left) │ │
│ │ Follow-up Due │ Today · 2:00 PM │ │
│ │ Created │ Dec 5, 2026 │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ ACTIONS │
│ [📞 Call Now] [Change Status] [Schedule Follow-up] [Escalate]│
├──────────────────────────────────────────────────────────────┤
│ [📞 Calls (8)] [📋 Follow-ups (5)] [📅 Site Visits (0)] [📊 Timeline]│
├──────────────────────────────────────────────────────────────┤
│ │
│ TAB: CALLS │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Dec 5 · 10:10 AM · Outbound · 3m 0s │ │
│ │ Outcome: First call completed — interested │ │
│ │ Notes: Customer interested in 2 BHK, asked for │ │
│ │ brochure │ │
│ ├──────────────────────────────────────────────────────┤ │
│ │ Dec 6 · 4:30 PM · Outbound · 2m 15s │ │
│ │ Outcome: Follow-up — sent brochure on WhatsApp │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘

text

**Tabs:**
- **Calls** — own calls on this lead (with outcome, notes, duration)
- **Follow-ups** — scheduled + completed follow-ups
- **Site Visits** — view only (created by Sales team after transfer)
- **Timeline** — full status history

**NOT shown:**
- Partner name/code (source label only — "Partner")
- Commission data
- Internal admin notes (City Admin's)
- Sales team's internal notes
- Builder commission

---

## 7. CALL LOGGING FLOW (Primary Action)

### Step 1: Click "Call Now"

**Opens call modal:**
┌──────────────────────────────────────────────────┐
│ 📞 Call: Rahul Sharma · LEAD0500 ✕ │
├──────────────────────────────────────────────────┤
│ 📱 9876543210 [Copy] │
│ 🏢 Green Valley Residency · Interested │
│ │
│ CALL OUTCOME * │
│ ⦿ Connected ○ No answer ○ Busy ○ Wrong number│
│ │
│ OUTCOME DETAILS (if connected) │
│ ○ Interested ○ Not Interested ○ Follow-up needed│
│ ○ Site visit requested ○ Other │
│ │
│ NOTES * │
│ ┌────────────────────────────────────────┐ │
│ │ Customer interested in 2 BHK, asked │ │
│ │ for brochure │ │
│ └────────────────────────────────────────┘ │
│ │
│ NEXT FOLLOW-UP (optional) │
│ Date: [Date picker] Time: [Time picker] │
│ Type: [Call ▾] │
│ │
│ STATUS UPDATE │
│ Current: Interested → New: [Auto-filled ▾] │
│ │
│ [Cancel] [Save Call Log] │
└──────────────────────────────────────────────────┘

text

### Step 2: Submit

**Server-side logic:**

```sql
BEGIN;
  -- 1. Insert communication record
  INSERT INTO communications (
    entity_type, entity_id, channel, direction,
    content, duration, status, user_id, created_at
  ) VALUES (
    'lead', :leadId, 'call', 'outbound',
    :notes, :duration, 'completed', :userId, NOW()
  );

  -- 2. Update lead status (auto-transition based on outcome)
  IF outcome = 'connected' THEN
    IF sub_outcome = 'interested' THEN
      new_status = 'interested';
    ELSIF sub_outcome = 'not_interested' THEN
      new_status = 'not_interested';
    ELSIF sub_outcome = 'follow_up_needed' THEN
      new_status = 'follow_up';
    ELSIF sub_outcome = 'site_visit_requested' THEN
      new_status = 'interested';  -- CC Manager will transfer to Sales
    ELSE
      new_status = 'first_call_completed';
    END IF;
  ELSIF outcome IN ('no_answer', 'busy') THEN
    new_status = 'follow_up';
  ELSIF outcome = 'wrong_number' THEN
    new_status = 'invalid';
  END IF;

  UPDATE leads SET status = new_status WHERE id = :leadId;

  -- 3. Insert status history
  IF old_status != new_status THEN
    INSERT INTO lead_status_history (
      lead_id, from_status, to_status, changed_by, notes, created_at
    ) VALUES (
      :leadId, old_status, new_status, :userId, :notes, NOW()
    );
  END IF;

  -- 4. If first call completed — reset SLA (from 'assigned')
  IF old_status = 'assigned' AND new_status IN ('first_call_completed', 'interested', 'follow_up', 'not_interested', 'invalid') THEN
    UPDATE lead_assignments SET
      action_deadline = NULL,  -- first call done
      sla_breached = FALSE
    WHERE id = (SELECT id FROM lead_assignments WHERE lead_id = :leadId ORDER BY created_at DESC LIMIT 1);
  END IF;

  -- 5. If next follow-up scheduled — insert follow-up record
  IF :next_followup_at IS NOT NULL THEN
    INSERT INTO lead_followups (
      lead_id, user_id, type, notes, next_followup_at, created_at
    ) VALUES (
      :leadId, :userId, :followup_type, :notes, :next_followup_at, NOW()
    );
  END IF;

  -- 6. Audit log
  INSERT INTO audit_logs (user_type, user_id, entity_type, entity_id, action, new_value, created_at)
  VALUES ('user', :userId, 'lead', :leadId, 'call_logged', :callData, NOW());

COMMIT;
Success (200):

json
{
  "call_id": 1001,
  "lead_id": 500,
  "outcome": "connected",
  "sub_outcome": "interested",
  "status_updated_to": "interested",
  "follow_up_scheduled": {
    "id": 205,
    "next_followup_at": "2026-12-26T14:00:00Z",
    "type": "call"
  },
  "message": "Call logged. Lead status updated to Interested. Follow-up scheduled."
}
Errors:

400 — validation error (outcome missing, notes missing for connected)

403 — cross-executive access

409 — lead in terminal status (cannot call — already closed)

404 — lead not found

Terminal status block:

Cannot call leads in lost, not_interested, cancelled, invalid, booking_verified, partner_paid (unless reactivating — separate flow)

8. STATUS UPDATE FLOW
8.1 Direct Status Change
From lead detail → [Change Status]:

text
┌──────────────────────────────────────────────────┐
│  Change Status                               ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│  Current Status: Interested                       │
│                                                   │
│  New Status *                                     │
│  [Dropdown ▾]                                     │
│    • First Call Completed                         │
│    • Interested                                   │
│    • Follow-up                                    │
│    • Not Interested                               │
│    • Lost                                         │
│    • Invalid                                      │
│                                                   │
│  Reason * (required for terminal statuses)        │
│  [____________________________________]          │
│                                                   │
│  ⚠️ This action is audit logged.                 │
│                                                   │
│  [Cancel]  [Change Status]                       │
└──────────────────────────────────────────────────┘
Allowed statuses (CC Executive can set):

Status	Notes
first_call_completed	After first call
interested	Customer interested
follow_up	Needs follow-up
not_interested	Customer declined (reason required)
lost	Lead lost (reason required)
invalid	Invalid lead (reason required)
Cannot set:

booking_completed, booking_verified — Sales Exec / booking flow

site_visit_scheduled, site_visit_completed — Sales Exec

commission_received, partner_paid — system

cancelled — Sales / CC Manager

duplicate — City Admin / Super Admin duplicate resolution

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
8.2 Auto-Status on Call
When logging a call — status auto-updates based on outcome. (See Section 7)

Example:

Lead in assigned → call logged connected → sub-outcome "Interested" → status = interested

Lead in assigned → call logged "No answer" → status = follow_up

Lead in follow_up → call logged connected → sub-outcome "Not Interested" → status = not_interested

9. FOLLOW-UP SCHEDULING FLOW
9.1 Schedule Follow-up (Standalone)
From lead detail → [Schedule Follow-up]:

text
┌──────────────────────────────────────────────────┐
│  Schedule Follow-up                          ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│                                                   │
│  Follow-up Date *  [Date picker: Dec 26, 2026]    │
│  Follow-up Time *  [Time picker: 2:00 PM]         │
│  Follow-up Type *  [Call ▾]                       │
│                     (Call / WhatsApp / SMS / Email / Meeting)│
│                                                   │
│  Notes                                            │
│  [____________________________________]          │
│                                                   │
│  ⚠️ Reminder will be shown in your dashboard     │
│  on the scheduled date.                           │
│                                                   │
│  [Cancel]  [Schedule Follow-up]                  │
└──────────────────────────────────────────────────┘
Validation:

Date + time must be in future (from now)

Type required

Notes optional

On success:

Insert lead_followups row

Audit log

Toast: "Follow-up scheduled for Dec 26, 2:00 PM"

Success (200):

json
{
  "id": 205,
  "lead_id": 500,
  "type": "call",
  "next_followup_at": "2026-12-26T14:00:00Z",
  "message": "Follow-up scheduled"
}
9.2 Complete Follow-up
When a scheduled follow-up is done — log via call modal:

Call modal has "Next Follow-up (optional)" field

Old follow-up gets marked with outcome (via call logging)

New follow-up scheduled if date set

Follow-up record lifecycle:

Created with next_followup_at

When call happens (via call modal) → old follow-up's outcome set

New follow-up created if new date set

10. ESCALATION FLOW
To CC Manager (from lead detail → [Escalate]):

text
┌──────────────────────────────────────────────────┐
│  Escalate to CC Manager                      ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Customer has special requirements — needs     ]│
│  [manager guidance                              ]│
│                                                   │
│  [Cancel]  [Escalate]                            │
└──────────────────────────────────────────────────┘
On success:

Update lead_assignments.escalated_at = NOW(), escalated_to = CC Manager id

Notify CC Manager (in-app + email)

Audit log

Toast: "Lead escalated to CC Manager"

Success (200):

json
{
  "id": 500,
  "escalated_to": { "id": 20, "name": "Suresh Kumar", "role": "Call Center Manager" },
  "message": "Lead escalated to CC Manager"
}
11. DATABASE SCHEMA
Existing tables (no changes needed)
sql
-- leads (exists)
-- lead_assignments (exists)
-- lead_followups (exists)
-- lead_status_history (exists)
-- communications (exists)
-- customers (exists)
-- projects (exists)
-- users (exists)
-- site_visits (exists)
-- bookings (exists)
-- audit_logs (exists)
Query: lead list (CC Executive scoped)
sql
SELECT
    l.id, l.lead_code, l.status, l.source, l.created_at, l.updated_at,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile AS customer_mobile,
    p.name AS project_name,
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
LEFT JOIN lead_assignments la ON la.id = (
    SELECT id FROM lead_assignments
    WHERE lead_id = l.id
    ORDER BY created_at DESC
    LIMIT 1
)
WHERE l.current_assigned_to = :userId
  AND l.city_id = :cityId
  AND l.assignment_queue = 'call_center'
  AND l.deleted_at IS NULL
ORDER BY l.created_at DESC
LIMIT :limit OFFSET :offset;
Query: lead detail (with ownership validation)
sql
SELECT
    l.*,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile, c.email,
    p.name AS project_name, p.location, p.latitude, p.longitude,
    b.name AS builder_name,
    la.action_deadline, la.sla_breached, la.escalated_at
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = l.project_id
JOIN builders b ON b.id = p.builder_id
LEFT JOIN lead_assignments la ON la.id = (
    SELECT id FROM lead_assignments
    WHERE lead_id = l.id
    ORDER BY created_at DESC
    LIMIT 1
)
WHERE l.id = :leadId
  AND l.current_assigned_to = :userId
  AND l.city_id = :cityId;
Note: source_partner_id NOT included in response (partner name hidden).

Query: call history (own calls on lead)
sql
SELECT
    c.id, c.channel, c.direction, c.content,
    c.duration, c.status, c.created_at
FROM communications c
WHERE c.entity_type = 'lead'
  AND c.entity_id = :leadId
  AND c.channel = 'call'
  AND c.user_id = :userId
ORDER BY c.created_at DESC;
Note: Only own calls shown (CC Executive's calls). If Sales Exec called after transfer, those are hidden (separate team).

Query: follow-up history
sql
SELECT
    lf.id, lf.type, lf.outcome, lf.notes,
    lf.next_followup_at, lf.created_at
FROM lead_followups lf
WHERE lf.lead_id = :leadId
  AND lf.user_id = :userId
ORDER BY lf.created_at DESC;
Query: site visits (view only — created by Sales)
sql
SELECT
    sv.id, sv.site_visit_code, sv.scheduled_date, sv.scheduled_time,
    sv.status, sv.feedback, sv.created_at
FROM site_visits sv
WHERE sv.lead_id = :leadId
ORDER BY sv.created_at DESC;
12. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/crm/cc-executive/leads	List (own leads, filters + pagination)
2	GET	/api/crm/cc-executive/leads/:id	Lead detail
3	POST	/api/crm/cc-executive/leads/:id/call	Log call (outcome + notes + status + follow-up)
4	PATCH	/api/crm/cc-executive/leads/:id/status	Direct status update (with reason for terminal)
5	POST	/api/crm/cc-executive/leads/:id/schedule-followup	Schedule follow-up (standalone)
6	POST	/api/crm/cc-executive/leads/:id/escalate	Escalate to CC Manager
7	GET	/api/crm/cc-executive/leads/:id/calls	Call history (own)
8	GET	/api/crm/cc-executive/leads/:id/follow-ups	Follow-up history
9	GET	/api/crm/cc-executive/leads/:id/site-visits	Site visits (view only)
10	GET	/api/crm/cc-executive/leads/:id/timeline	Full timeline
11	GET	/api/crm/cc-executive/leads/export	Excel export (own leads)
12	GET	/api/crm/cc-executive/leads/filters	Filter options
13. API DETAILS
13.1 GET /api/crm/cc-executive/leads — List
Query params:

text
?search=rahul
&status=new|assigned|first_call_completed|interested|follow_up|not_interested|lost|invalid|all
&sla=breached|at_risk|on_track|all
&followup_due=overdue|today|upcoming|none|all
&source=partner|customer_portal|marketing|walk_in|all
&project_id=25
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=created_at|action_deadline|next_followup_at
&sort_order=desc
Role scoping: Auto-filtered by current_assigned_to = currentUser.id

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
      "source_display": "Partner",
      "status": "interested",
      "status_display": "Interested",
      "sla": { "status": "on_track", "deadline": "2026-12-05T10:15:00Z", "breached": false },
      "next_followup_at": "2026-12-25T14:00:00Z",
      "followup_due": "today",
      "created_at": "2026-12-05T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 25,
    "total_pages": 2
  },
  "filters": { ... }
}
Note: source_partner_id NOT returned. source_display = "Partner" (not partner name).

13.2 GET /api/crm/cc-executive/leads/:id — Detail
Role scoping: Lead's current_assigned_to = currentUser.id — else 403

Response:

json
{
  "id": 500,
  "lead_code": "LEAD0500",
  "status": "interested",
  "status_display": "Interested",
  "source": "partner",
  "source_display": "Partner",
  "notes": "Interested in 2 BHK",
  "assignment_queue": "call_center",

  "customer": { "id": 250, "name": "Rahul Sharma", "mobile": "9876543210", "email": "rahul@example.com" },
  "project": {
    "id": 25, "name": "Green Valley Residency",
    "location": "Ajmer Road, Jaipur",
    "builder": { "id": 1, "name": "ABC Developers" }
  },

  "assigned_to": { "id": 25, "employee_code": "EMP0025", "name": "Amit Kumar" },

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
    "can_call": true,
    "can_change_status": true,
    "can_schedule_followup": true,
    "can_escalate": true,
    "can_reassign": false,
    "can_transfer_to_sales": false
  },

  "created_at": "2026-12-05T10:00:00Z",
  "updated_at": "2026-12-20T15:00:00Z"
}
NOT included:

source_partner_id (partner name/code) — hidden

Commission data — hidden

Internal admin notes — hidden

13.3 POST /api/crm/cc-executive/leads/:id/call — Log Call
Request:

json
{
  "outcome": "connected",
  "sub_outcome": "interested",
  "notes": "Customer interested in 2 BHK, asked for brochure",
  "duration_seconds": 180,
  "next_followup_at": "2026-12-26T14:00:00Z",
  "followup_type": "call"
}
Validation:

Lead assigned to current executive

Lead not in terminal status

outcome — required (connected / no_answer / busy / wrong_number)

If outcome = connected → sub_outcome required (interested / not_interested / follow_up_needed / site_visit_requested / other)

notes — required (10–1000 chars)

duration_seconds — optional (integer, > 0)

next_followup_at — optional (must be future)

followup_type — required if next_followup_at set

On success:

Insert communications row (call)

Update leads.status (auto-transition based on outcome)

Insert lead_status_history row

If first call (old_status = assigned) → clear SLA deadline, mark sla_breached = FALSE

If next_followup_at set → insert lead_followups row

Mark previous pending follow-up (if any) with outcome

Audit log

Notify CC Manager (if escalated/important — optional)

Success (200):

json
{
  "call_id": 1001,
  "lead_id": 500,
  "outcome": "connected",
  "sub_outcome": "interested",
  "status_updated_to": "interested",
  "status_changed": true,
  "follow_up_scheduled": {
    "id": 205,
    "next_followup_at": "2026-12-26T14:00:00Z",
    "type": "call"
  },
  "message": "Call logged. Status updated to Interested. Follow-up scheduled."
}
Errors:

400 — validation error

403 — cross-executive access

409 — lead in terminal status:

json
{
  "error": "lead_terminal",
  "message": "Cannot log call for lead in terminal status",
  "current_status": "lost"
}
13.4 PATCH /api/crm/cc-executive/leads/:id/status — Status Update
Request:

json
{
  "status": "not_interested",
  "reason": "Customer chose another property"  // required for terminal
}
Validation:

Lead assigned to current executive

status — must be one of allowed CC statuses: first_call_completed, interested, follow_up, not_interested, lost, invalid

Cannot set booking_* / site_visit_* / cancelled / duplicate

reason — required (10–500 chars) if status IN ('not_interested', 'lost', 'invalid')

On success:

Update leads.status

Insert lead_status_history (changed_by = CC Exec)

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
Error (400) — invalid status:

json
{
  "error": "invalid_status",
  "message": "CC Executive cannot set this status",
  "allowed_statuses": ["first_call_completed", "interested", "follow_up", "not_interested", "lost", "invalid"]
}
13.5 POST /api/crm/cc-executive/leads/:id/schedule-followup — Schedule Follow-up
Request:

json
{
  "date": "2026-12-26",
  "time": "14:00",
  "type": "call",
  "notes": "Follow up on brochure request"
}
Validation:

Lead assigned to current executive

Lead not in terminal status

date + time must be future (from now)

type — required (call / whatsapp / sms / email / meeting)

On success:

Insert lead_followups row (with next_followup_at)

Audit log

Success (200):

json
{
  "id": 205,
  "lead_id": 500,
  "type": "call",
  "next_followup_at": "2026-12-26T14:00:00Z",
  "message": "Follow-up scheduled"
}
13.6 POST /api/crm/cc-executive/leads/:id/escalate — Escalate
Request:

json
{
  "reason": "Customer has special requirements — needs manager guidance"
}
Validation:

Lead assigned to current executive

reason — required (10–500 chars)

On success:

Update lead_assignments (escalated_at, escalated_to = CC Manager id)

Notify CC Manager (in-app + email)

Audit log

Success (200):

json
{
  "id": 500,
  "escalated_to": { "id": 20, "name": "Suresh Kumar", "role": "Call Center Manager" },
  "escalated_at": "2026-12-25T10:00:00Z",
  "message": "Lead escalated to CC Manager"
}
13.7 GET /api/crm/cc-executive/leads/:id/calls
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
      "status": "completed",
      "created_at": "2026-12-05T10:10:00Z"
    }
  ]
}
Note: Only own calls (CC Executive's). Sales Exec calls after transfer hidden.

13.8 GET /api/crm/cc-executive/leads/:id/follow-ups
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
      "created_at": "2026-12-05T10:10:00Z"
    }
  ]
}
13.9 GET /api/crm/cc-executive/leads/:id/site-visits
Response:

json
{
  "lead_id": 500,
  "total": 0,
  "site_visits": []
}
Note: View only. If lead was transferred to Sales and site visit was created, it appears here.

13.10 GET /api/crm/cc-executive/leads/:id/timeline
Response:

json
{
  "lead_id": 500,
  "events": [
    { "date": "2026-12-05", "event": "Lead created (Partner)" },
    { "date": "2026-12-05", "event": "Assigned to you (Amit Kumar)" },
    { "date": "2026-12-05", "event": "First call completed — interested" },
    { "date": "2026-12-10", "event": "Follow-up — customer asked for brochure" }
  ]
}
Note: Partner name hidden — "Partner" only.

13.11 GET /api/crm/cc-executive/leads/export — Excel
Query params: same as list

Response: Excel file
Filename: MyLeads_CC_Jaipur_2026-12-25.xlsx

Columns: Lead Code, Customer, Mobile, Project, Source, Status, SLA, Follow-up Due, Created At

13.12 GET /api/crm/cc-executive/leads/filters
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
    { "value": "none", "label": "No Follow-up" }
  ],
  "projects": [
    { "id": 25, "name": "Green Valley Residency" },
    { "id": 26, "name": "Skyline Towers" }
  ]
}
14. FRONTEND SCREENS
Screen 1: My Leads List
URL: /crm/cc-executive/leads

text
┌──────────────────────────────────────────────────────────────────────┐
│  My Leads · Amit Kumar                                  [Export ▾]   │
├──────────────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                                      │
│  ┌────────┬────────┬────────┬────────┬────────┬────────┐            │
│  │Total   │New     │Follow- │SLA Br. │Overdue │Inter.  │            │
│  │ 25     │  4     │up Due  │  1     │  3     │  8     │            │
│  │        │        │  5     │        │        │        │            │
│  └────────┴────────┴────────┴────────┴────────┴────────┘            │
├──────────────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [SLA ▾] [Follow-up Due ▾]               │
│  [Source ▾] [Project ▾] [Date Range ▾]                              │
├──────────────────────────────────────────────────────────────────────┤
│  ┌──────┬─────────────┬──────────┬────────┬───────┬───────┬──────┐  │
│  │Code  │Customer     │Project   │Source  │Status │SLA    │F/U   │  │
│  ├──────┼─────────────┼──────────┼────────┼───────┼───────┼──────┤  │
│  │L0500 │Rahul Sharma │GreenVal. │Partner │🟡 Int.│🟢 OT  │Today │  │
│  │      │  [📞] [→]   │          │        │       │       │      │  │
│  │L0501 │Priya Singh  │Skyline   │Portal  │🟡 F/U │🟢 OT  │Today │  │
│  │      │  [📞] [→]   │          │        │       │       │      │  │
│  │L0503 │Neha Gupta   │Skyline   │Partner │🟢 Ass.│🟡 AR  │—     │  │
│  │      │  [📞] [→]   │          │        │       │       │      │  │
│  │L0504 │Vikram Singh │GreenVal. │Partner │🟢 Ass.│🔴 Br. │—     │  │
│  │      │  [📞] [→]   │          │        │       │       │      │  │
│  └──────┴─────────────┴──────────┴────────┴───────┴───────┴──────┘  │
│                                                                      │
│  ◀ 1 2 ▶   Showing 1–20 of 25        20 per page ▾               │
└──────────────────────────────────────────────────────────────────────┘
Features:

KPI mini cards (own metrics)

Filters (search, status, SLA, follow-up due, source, project, date)

Call Now button (📞) on each row → opens call modal

Row click → lead detail

Pagination (20/page)

Export dropdown (Excel)

Partner source label only (no partner name)

Row actions:

📞 Call Now (primary)

View Detail → lead detail

No Reassign button (CC Manager only).

Screen 2: Call Modal
Opens from: Call Now button (list row or detail) OR "Call" CTA

text
┌──────────────────────────────────────────────────┐
│  📞 Call: Rahul Sharma · LEAD0500            ✕  │
├──────────────────────────────────────────────────┤
│  📱 9876543210                          [Copy]   │
│  🏢 Green Valley Residency · Interested          │
│                                                   │
│  CALL OUTCOME *                                   │
│  ⦿ Connected  ○ No answer  ○ Busy  ○ Wrong number│
│                                                   │
│  OUTCOME DETAILS (if connected) *                 │
│  ⦿ Interested  ○ Not Interested                   │
│  ○ Follow-up needed  ○ Site visit requested      │
│  ○ Other                                          │
│                                                   │
│  NOTES *                                          │
│  ┌────────────────────────────────────────┐      │
│  │ Customer interested in 2 BHK, asked   │      │
│  │ for brochure                           │      │
│  └────────────────────────────────────────┘      │
│                                                   │
│  NEXT FOLLOW-UP (optional)                        │
│  Date: [Date picker]  Time: [Time picker]         │
│  Type: [Call ▾]                                   │
│                                                   │
│  STATUS UPDATE                                    │
│  Current: Assigned → New: Interested (auto)      │
│                                                   │
│  [Cancel]  [Save Call Log]                        │
└──────────────────────────────────────────────────┘
Behavior:

Outcome selects auto-populate status update

Notes mandatory for connected calls

Next follow-up optional

Save → POST /call endpoint

Toast: "Call logged. Status updated. Follow-up scheduled."

Modal closes → list refreshes

Screen 3: Lead Detail
URL: /crm/cc-executive/leads/:id

Features:

Header: customer, project, source (label), status, SLA, follow-up due

Action buttons: Call Now, Change Status, Schedule Follow-up, Escalate

4 tabs: Calls, Follow-ups, Site Visits (view only), Timeline

Back to list

No Reassign, no Transfer to Sales buttons.

Screen 4: Change Status Modal
text
┌──────────────────────────────────────────────────┐
│  Change Status                               ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│  Current Status: Interested                       │
│                                                   │
│  New Status *                                     │
│  [Dropdown ▾]                                     │
│    • First Call Completed                         │
│    • Interested                                   │
│    • Follow-up                                    │
│    • Not Interested (reason required)             │
│    • Lost (reason required)                       │
│    • Invalid (reason required)                    │
│                                                   │
│  Reason (required for terminal statuses)          │
│  [____________________________________]          │
│                                                   │
│  ⚠️ This action is audit logged.                 │
│                                                   │
│  [Cancel]  [Change Status]                       │
└──────────────────────────────────────────────────┘
Screen 5: Schedule Follow-up Modal
text
┌──────────────────────────────────────────────────┐
│  Schedule Follow-up                          ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│                                                   │
│  Follow-up Date *  [Date picker: Dec 26, 2026]    │
│  Follow-up Time *  [Time picker: 2:00 PM]         │
│  Follow-up Type *  [Call ▾]                       │
│                                                     (Call / WhatsApp / SMS / Email / Meeting)│
│                                                   │
│  Notes                                            │
│  [____________________________________]          │
│                                                   │
│  ⚠️ Reminder will be shown in your dashboard     │
│  on the scheduled date.                           │
│                                                   │
│  [Cancel]  [Schedule Follow-up]                  │
└──────────────────────────────────────────────────┘
Screen 6: Escalate Modal
text
┌──────────────────────────────────────────────────┐
│  Escalate to CC Manager                      ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Customer has special requirements — needs     ]│
│  [manager guidance                              ]│
│                                                   │
│  [Cancel]  [Escalate]                            │
└──────────────────────────────────────────────────┘
15. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own assigned leads	Backend middleware
BR-2	Only current_assigned_to = currentUser.id leads visible	Backend scope
BR-3	Call logging — creates communication + updates status + follow-up	Backend (transaction)
BR-4	Call outcome required	Validation
BR-5	Sub-outcome required if connected	Validation
BR-6	Notes required for connected calls	Validation (10–1000 chars)
BR-7	Cannot call leads in terminal status	Backend (409)
BR-8	Auto-status on first call (assigned → first_call_completed / interested / follow_up / not_interested / invalid)	Backend
BR-9	First call completion clears SLA deadline + marks sla_breached = FALSE	Backend
BR-10	Status update — only CC-relevant statuses	Backend validation
BR-11	Cannot set booking_* / site_visit_* / cancelled / duplicate statuses	Backend (400)
BR-12	Reason required for terminal statuses (not_interested, lost, invalid)	Validation
BR-13	Follow-up scheduling — date + time must be future	Validation
BR-14	Follow-up type required	Validation
BR-15	Escalation requires reason	Validation
BR-16	Escalation notifies CC Manager	Backend (in-app + email)
BR-17	Partner info hidden — source label only ("Partner")	Backend filter
BR-18	Commission hidden	Backend filter
BR-19	Sales team data hidden	Backend filter
BR-20	No reassign / no assign / no bulk	No endpoints
BR-21	Cannot create / delete lead	No endpoints
BR-22	Edit lead source / attribution — not allowed	No endpoint
BR-23	Pagination 20/page, newest first	Backend
BR-24	Cross-executive access blocked (403)	Backend scope
BR-25	Cross-city access blocked (403)	Backend scope
BR-26	Excel export filtered (own leads)	Backend
BR-27	Audit log all writes (call, status, follow-up, escalate)	audit_logs
BR-28	Views not logged	No audit on read
BR-29	Site visits tab view-only	No create/edit endpoints
BR-30	Booking info view-only (via lead detail if booked)	Backend response
16. AUDIT LOG EVENTS
Event	entity_type	action
Call logged	lead	call_logged
Status changed (CC Exec)	lead	status_change
Follow-up scheduled	lead	followup_scheduled
Lead escalated	lead	escalate
Lead exported	report_export	export
Lead viewed	❌	Not logged
17. UI STATES
Loading states
KPI cards skeleton

Table skeleton

Detail page skeleton

Modal loading

Call logging spinner

Export spinner

Empty states
State	Display
No leads assigned	"No leads assigned to you yet. Check back soon!"
No filter results	"No leads found matching filters" + "Clear Filters"
No calls yet	"No calls logged yet. Click Call Now to log your first call."
No follow-ups	"No follow-ups scheduled yet."
No site visits	"No site visits yet."
No timeline	"No timeline events."
Error states
API error → toast + retry

Validation error → inline

409 (terminal lead) → modal with message

403 (cross-executive) → "You don't have access"

404 → not found

Call duration invalid → inline

Success states
Call logged → toast "Call logged. Status updated. Follow-up scheduled."

Status changed → toast "Status updated"

Follow-up scheduled → toast "Follow-up scheduled for [date/time]"

Escalated → toast "Lead escalated to CC Manager"

Export → auto-download + toast

18. ACCEPTANCE CRITERIA
Leads List
□ List loads with filters + pagination
□ Only own assigned leads visible
□ KPI mini cards correct
□ Search by lead code, customer name, mobile
□ Filters work (status, SLA, follow-up due, source, project, date)
□ SLA badges correct (breached / at-risk / on-track)
□ Follow-up due badges correct
□ Call Now button on each row → opens call modal
□ Row click → lead detail
□ Pagination 20/page
□ Excel export works (own leads)
□ Partner source shows label only ("Partner", not name)
Call Modal
□ Call modal opens from list row or detail
□ Customer mobile shown with Copy button
□ Outcome selection works
□ Sub-outcome shown/hidden based on outcome
□ Notes field required for connected
□ Next follow-up (optional) works
□ Status auto-update preview shown
□ Save → call logged + status updated + follow-up scheduled (if set)
□ Terminal lead → 409 block
□ Toast shown
□ Audit log created
Lead Detail
□ Detail loads with all sections
□ Customer + project info shown
□ Source label visible (no partner name)
□ SLA status shown
□ Follow-up due shown
□ Action buttons: Call Now, Change Status, Schedule Follow-up, Escalate
□ No Reassign / Transfer to Sales buttons
□ Calls tab — own calls shown (no Sales Exec calls)
□ Follow-ups tab — own follow-ups shown
□ Site Visits tab — view only
□ Timeline tab — status history
□ No partner info, no commission visible
Status Change
□ Status modal opens
□ Only CC-relevant statuses shown
□ Reason required for terminal statuses
□ Confirm → status updated
□ Status history entry created
□ Audit log created
□ Cannot set booking_* / site_visit_* / cancelled / duplicate statuses
Follow-up Scheduling
□ Modal opens
□ Date + time picker works
□ Type dropdown works
□ Notes optional
□ Date/time validation (future only)
□ Confirm → follow-up created
□ Audit log created
Escalation
□ Escalate modal opens
□ Reason required
□ Confirm → lead escalated to CC Manager
□ CC Manager notified
□ Audit log created
Security
□ Cross-executive access blocked (403)
□ Cross-city access blocked (403)
□ Cannot reassign / transfer / bulk action
□ Cannot view other executives' leads
□ Partner info hidden
□ Commission hidden
□ Sales team data hidden
□ Cannot call terminal lead (409)
General
□ Data auto-scoped to own leads
□ Audit log on all writes
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
19. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/cc-executive/leads — list (own leads, filters, pagination)
□ GET /api/crm/cc-executive/leads/:id — detail (ownership validation)
□ POST /api/crm/cc-executive/leads/:id/call — log call (transaction)
□ PATCH /api/crm/cc-executive/leads/:id/status — status update
□ POST /api/crm/cc-executive/leads/:id/schedule-followup
□ POST /api/crm/cc-executive/leads/:id/escalate
□ GET /api/crm/cc-executive/leads/:id/calls — own calls
□ GET /api/crm/cc-executive/leads/:id/follow-ups
□ GET /api/crm/cc-executive/leads/:id/site-visits
□ GET /api/crm/cc-executive/leads/:id/timeline
□ GET /api/crm/cc-executive/leads/export — Excel
□ GET /api/crm/cc-executive/leads/filters
□ CC Executive scope middleware (own leads + own city)
□ Call logging transaction (communication + status + follow-up)
□ Auto-status logic based on outcome
□ SLA deadline clearing on first call
□ Status transition validation (CC-relevant only)
□ Terminal status block on call
□ Escalation notification to CC Manager
□ Audit log integration
□ Data filtering (partner info, commission, sales team data hidden)
□ Cross-executive / cross-city block check
Frontend
□ My leads list page (KPI cards + filters + table)
□ SLA badges (breached / at-risk / on-track)
□ Follow-up due badges
□ Call Now button per row
□ Lead detail page
□ Header + actions + 4 tabs
□ Call history tab
□ Follow-up history tab
□ Site visits tab (view only)
□ Timeline tab
□ Call modal (outcome + sub-outcome + notes + follow-up + status preview)
□ Status change modal
□ Schedule follow-up modal
□ Escalate modal
□ Export dropdown
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
20. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CCE-02

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-CCE-02-CallCenterExecutive-Leads.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Own assigned leads only (`current_assigned_to = currentUser.id`) |
| **Call logging** | ✅ Allowed — primary action |
| **Call outcome** | Connected / No answer / Busy / Wrong number |
| **Sub-outcome** | Interested / Not Interested / Follow-up needed / Site visit requested / Other |
| **Status update** | Limited to CC-relevant statuses (no booking_* / site_visit_* / cancelled / duplicate) |
| **Auto-status** | Auto-update on first call based on outcome |
| **SLA clearing** | First call completion clears SLA deadline |
| **Follow-up scheduling** | ✅ Allowed (own leads) |
| **Follow-up type** | Call / WhatsApp / SMS / Email / Meeting |
| **Escalation** | ✅ To CC Manager (with reason) |
| **Reassign** | ❌ Not allowed (CC Manager — CCM-02) |
| **Transfer to Sales** | ❌ Not allowed (CC Manager — CCM-02) |
| **Bulk actions** | ❌ Phase 1 |
| **Partner info** | ❌ Hidden (source label only) |
| **Commission** | ❌ Hidden |
| **Export** | Excel only (own leads) |
| **Pagination** | 20/page |

---


