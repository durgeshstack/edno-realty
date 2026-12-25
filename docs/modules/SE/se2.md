# RESPONSIBILITY-SE-02 — My Leads (Sales Executive)

**Sequence:** SE-02 (Sales Executive #2)  
**Role:** Sales Executive (internal — created by City Admin under Sales Manager)  
**Depends on:** #1 Auth, CA-02 Employee Management, CCM-02 Leads Management (transfer to Sales), SE-01 Dashboard, CA-04 Site Visits, CA-05 Booking Verification, #17 Leads Management  
**Blocks:** Sales Executive core operations — customer handling, site visits, booking creation

---

## 1. OVERVIEW

Sales Executive apne **assigned sales-queue leads** ko manage karta hai — **calling, follow-ups, site visit scheduling, site visit completion, booking creation, escalation to Sales Manager**. Ye unka **primary working screen** hai — customer lifecycle management from first contact to booking.

**Core principle:**
- **Auto-scoped to own leads** — `leads.current_assigned_to = currentUser.id` + `assignment_queue = 'sales'`
- **Customer-first workflow** — call → follow-up → site visit → booking
- **Site visit management** — schedule, reschedule, complete
- **Booking creation** — core conversion action (from lead detail)
- **Status updates** — sales-relevant statuses (site visit + booking)
- **Escalation** — to Sales Manager (with reason)
- **No reassign** — Sales Manager only
- **No CRM verify** — City Admin / Super Admin only
- **No builder confirm** — Builder Portal only
- **No team data** — individual contributor
- **No partner info** — source label only ("Partner")
- **No commission** — hidden
- **No CC team data** — hidden

**What Sales Executive does:**
- View my leads list (filters + pagination)
- View lead detail (full context + calls + follow-ups + site visits + bookings + timeline)
- **Log a call** (outcome, notes, status, follow-up)
- **Update lead status** (sales-relevant statuses)
- **Schedule follow-up** (date + time, type, notes)
- **Schedule site visit** (project, date, time, notes)
- **Reschedule / cancel site visit** (own site visits)
- **Mark site visit complete** (with feedback)
- **Create booking** (from lead — customer + unit + amounts)
- View call history (own calls)
- View follow-up history
- View site visit history
- View booking history (own bookings)
- **Escalate lead to Sales Manager** (with reason)
- Excel export (own leads)

**What Sales Executive does NOT do:**
- Reassign leads (Sales Manager — SM-02)
- Bulk actions
- View other executives' leads
- View team performance (Sales Manager)
- View reports (Sales Manager — SM-06)
- View CC team data
- View partner info (name/code/commission) — source label only
- View builder commission
- CRM verify bookings (City Admin / Super Admin — CA-05)
- Builder confirm bookings (Builder Portal — BB-04)
- Assign unassigned leads (Sales Manager)
- Delete leads
- Edit lead source / attribution
- Escalate to City Admin (Sales Manager only)
- Enter builder commission received (Accountant)
- Process partner payout (Accountant)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Sales Executive login
- [ ] CA-02 Employee Management complete — Sales Executive created under Sales Manager
- [ ] CCM-02 Leads Management complete — lead transfer from CC to Sales queue
- [ ] SE-01 Dashboard complete — KPI patterns
- [ ] CA-04 Site Visits complete — site visit schema + workflow
- [ ] CA-05 Booking Verification complete — booking schema + dual verification
- [ ] #17 Leads Management complete — lead schema, 16 statuses, duplicate detection
- [ ] Phase 1 base tables: `leads`, `lead_assignments`, `lead_followups`, `lead_status_history`, `site_visits`, `bookings`, `units`, `communications`, `customers`, `projects`, `users`, `cities`, `audit_logs`
- [ ] `leads` has: `current_assigned_to`, `status`, `assignment_queue = 'sales'`, `city_id`, `source`, `source_partner_id` (hidden from SE)
- [ ] `site_visits` has: `lead_id`, `project_id`, `scheduled_date`, `scheduled_time`, `assigned_sales_executive`, `status`, `feedback`
- [ ] `bookings` has: `lead_id`, `customer_id`, `project_id`, `unit_id`, `sales_exec_id`, `booking_date`, `booking_amount`, `total_value`, `agreement_value`, `status`
- [ ] `units` has: `status = 'available'`, `project_id`, `price`, `unit_type`, `area_sqft`
- [ ] Settings: `booking.builder_action_days` (7), `booking.reminder_frequency_hours` (24)
- [ ] Redis cache configured

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Own leads only** (`current_assigned_to = currentUser.id` + `assignment_queue = 'sales'`) |
| D-2 | Call logging | **✅ Allowed** — creates communication record |
| D-3 | Call outcome | **Connected / No answer / Busy / Wrong number** + sub-outcome |
| D-4 | Status update | **Allowed** — sales-relevant statuses (including site_visit_* and booking_completed) |
| D-5 | Status change reason | **Required** for terminal (`not_interested`, `lost`, `invalid`) |
| D-6 | Follow-up scheduling | **✅ Allowed** — date + time + type + notes |
| D-7 | Site visit scheduling | **✅ Allowed** — from lead detail (project, date, time, notes) |
| D-8 | Site visit completion | **✅ Allowed** — with feedback + outcome |
| D-9 | Site visit reschedule | **✅ Allowed** — own site visits only (before completion) |
| D-10 | **Booking creation** | **✅ Allowed** — from lead detail (customer + unit + amounts) |
| D-11 | **Booking edit** | **✅ Allowed while `pending`** (from CA-05 rules) |
| D-12 | **Booking cancel** | **❌ Not allowed** (City Admin / Sales Manager) |
| D-13 | **CRM verify** | **❌ Not allowed** (City Admin / Super Admin — CA-05) |
| D-14 | **Builder confirm** | **❌ Not allowed** (Builder Portal — BB-04) |
| D-15 | Escalation | **✅ Allowed** — to Sales Manager (with reason) |
| D-16 | Reassign | **❌ Not allowed** (Sales Manager — SM-02) |
| D-17 | Lead creation | **❌ Not allowed** |
| D-18 | Lead deletion | **❌ Not allowed** |
| D-19 | Partner info | **❌ Hidden** — source label only ("Partner") |
| D-20 | Commission data | **❌ Hidden** |
| D-21 | Filters | Search, status, SLA, follow-up due, site visit status, booking status, source, project, date |
| D-22 | Pagination | **20/page**, newest first |
| D-23 | Export | **Excel only** (own leads) |
| D-24 | Lead detail | **Separate page** (tabbed) |
| D-25 | Call modal | **Primary action** — from list row + detail |
| D-26 | Auto-status on first call | **Auto-update** (if outcome connected) |
| D-27 | Quick actions | **Call Now** from list row |
| D-28 | Bulk actions | **❌ Phase 1** |
| D-29 | Cross-executive access | **❌ Blocked (403)** |
| D-30 | Audit log | All calls, status changes, follow-ups, site visits, bookings, escalations logged |
| D-31 | Booking list view | **Own bookings only** (detailed in SE-04) |
| D-32 | Site visit detail | **Link to SE-03** (dedicated module) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **My leads list** (own sales-queue leads only) — filter + pagination
- **Lead detail** — full context + tabs (Calls, Follow-ups, Site Visits, Bookings, Timeline)
- **Call logging** — outcome + notes + status + next follow-up
- **Status update** (sales-relevant statuses including site_visit_* and booking_completed)
- **Follow-up scheduling** (own leads)
- **Site visit scheduling** (from lead detail)
- **Site visit completion** (with feedback)
- **Site visit reschedule** (own site visits, before completion)
- **Booking creation** (from lead detail)
- **Booking edit** (while `pending` only)
- **Escalation to Sales Manager**
- **Call history** (own calls)
- **Follow-up history**
- **Site visit history**
- **Booking history** (own bookings for this lead)
- **Timeline** (status history)
- **Filters** (search, status, SLA, follow-up due, site visit, booking, source, project, date)
- **Excel export** (own leads)
- **Audit log**

### ❌ OUT OF SCOPE

- Reassign / assign leads (Sales Manager)
- Bulk actions — Phase 1
- Team data / other executives' leads (Sales Manager)
- Reports (Sales Manager — SM-06)
- Partner info (name, code, commission) — hidden
- Builder commission — hidden
- CC team data — hidden
- Lead creation — partner/portal/marketing
- Lead deletion
- Edit lead source / attribution
- CRM verify bookings (City Admin / Super Admin)
- Builder confirm bookings (Builder Portal)
- Booking cancel (City Admin / Sales Manager)
- Escalate to City Admin (Sales Manager only)
- Call recording — Phase 2

---

## 5. LEAD LIST

### Filters

| Filter | Type | Default | Notes |
|---|---|---|---|
| **Search** | Text | — | Lead code, customer name, mobile |
| **Status** | Dropdown | All | Sales-relevant statuses |
| **SLA** | Dropdown | All | Breached / At-risk / On-track |
| **Follow-up Due** | Dropdown | All | Overdue / Today / Upcoming / None |
| **Site Visit Status** | Dropdown | All | Scheduled / Completed / None |
| **Booking Status** | Dropdown | All | Pending / Builder Confirmed / CRM Verified / Confirmed / None |
| **Source** | Dropdown | All | Partner / Customer Portal / Marketing / Walk-in |
| **Project** | Dropdown | All | Own leads' projects |
| **Date Range** | Preset + custom | This Month | Lead creation date |

### Sort Options

| Option | Description |
|---|---|
| **Newest First** (default) | `created_at` DESC |
| **SLA Deadline** | Action deadline ASC |
| **Follow-up Due** | Next follow-up ASC |
| **Site Visit Date** | Upcoming site visit ASC |
| **Status** | Grouped by status |

### Columns

| Column | Details |
|---|---|
| Lead Code | `LEAD0500` |
| Customer | Name + mobile (masked: `98765****0`) |
| Project | Project name |
| Source | Partner / Portal / Marketing / Walk-in (label only) |
| Status | Badge (from 16 statuses) |
| Site Visit | 🟣 Scheduled (date) / ✅ Completed / — |
| Booking | 🟢 Confirmed / 🟡 Pending / — |
| SLA | 🟢 On-track / 🟡 At-risk / 🔴 Breached |
| Follow-up Due | Relative time or "—" |
| Actions | Call / View Detail |

### Row Quick Action

**Call Now** button on each row → opens call modal (primary action).

**Row click** → lead detail page.

---

## 6. LEAD DETAIL VIEW (Sales Executive)

**URL:** `/crm/sales-executive/leads/:id`
┌──────────────────────────────────────────────────────────────┐
│ ← Back to My Leads LEAD0500 · Site Visit Completed │
├──────────────────────────────────────────────────────────────┤
│ CUSTOMER & PROJECT │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Customer │ Rahul Sharma · 9876543210 │ │
│ │ Project │ Green Valley Residency │ │
│ │ Source │ Partner │ │
│ │ Assigned To │ You (Amit Kumar) │ │
│ │ Status │ 🟣 Site Visit Completed │ │
│ │ SLA │ ✅ On-track │ │
│ │ Follow-up Due │ Today · 2:00 PM │ │
│ │ Created │ Dec 5, 2026 │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ ACTIONS │
│ [📞 Call Now] [Change Status] [Schedule Follow-up] │
│ [Schedule Site Visit] [Create Booking] [Escalate] │
├──────────────────────────────────────────────────────────────┤
│ [📞 Calls (8)] [📋 Follow-ups (5)] [📅 Site Visits (2)] [✅ Bookings (1)] [📊 Timeline]│
├──────────────────────────────────────────────────────────────┤
│ │
│ TAB: SITE VISITS │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ SV-2026-0200 · Dec 10, 2026 · 10:00 AM · Completed │ │
│ │ Feedback: Customer liked A-101, interested in 2 BHK │ │
│ │ [View Details →] │ │
│ ├──────────────────────────────────────────────────────┤ │
│ │ SV-2026-0205 · Dec 28, 2026 · 11:00 AM · Scheduled │ │
│ │ [Mark Complete] [Reschedule] [Cancel] │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘

text

**Tabs:**
- **Calls** — own calls on this lead (outcome, notes, duration)
- **Follow-ups** — scheduled + completed follow-ups
- **Site Visits** — own site visits on this lead (schedule, complete, reschedule)
- **Bookings** — own bookings on this lead (create, edit while pending, view status)
- **Timeline** — full status history

**NOT shown:**
- Partner name/code (source label only — "Partner")
- Commission data
- Internal admin notes (City Admin's)
- CC team's internal notes
- Builder commission

---

## 7. CALL LOGGING FLOW

### Step 1: Click "Call Now"

**Opens call modal:**
┌──────────────────────────────────────────────────┐
│ 📞 Call: Rahul Sharma · LEAD0500 ✕ │
├──────────────────────────────────────────────────┤
│ 📱 9876543210 [Copy] │
│ 🏢 Green Valley Residency · Site Visit Completed│
│ │
│ CALL OUTCOME * │
│ ⦿ Connected ○ No answer ○ Busy ○ Wrong number│
│ │
│ OUTCOME DETAILS (if connected) * │
│ ○ Customer interested ○ Not Interested │
│ ○ Follow-up needed ○ Ready for booking │
│ ○ Other │
│ │
│ NOTES * │
│ ┌────────────────────────────────────────┐ │
│ │ Customer interested in 2 BHK, ready │ │
│ │ for booking — will visit builder office│ │
│ └────────────────────────────────────────┘ │
│ │
│ NEXT FOLLOW-UP (optional) │
│ Date: [Date picker] Time: [Time picker] │
│ Type: [Call ▾] │
│ │
│ STATUS UPDATE │
│ Current: Site Visit Completed → New: Interested │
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
    ELSIF sub_outcome = 'ready_for_booking' THEN
      new_status = 'interested';  -- booking creation next
    ELSIF sub_outcome = 'not_interested' THEN
      new_status = 'not_interested';
    ELSIF sub_outcome = 'follow_up_needed' THEN
      new_status = 'follow_up';
    ELSE
      -- Keep current status
      new_status = old_status;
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

  -- 4. If next follow-up scheduled — insert follow-up record
  IF :next_followup_at IS NOT NULL THEN
    INSERT INTO lead_followups (
      lead_id, user_id, type, notes, next_followup_at, created_at
    ) VALUES (
      :leadId, :userId, :followup_type, :notes, :next_followup_at, NOW()
    );
  END IF;

  -- 5. Audit log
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
  "message": "Call logged. Status updated to Interested. Follow-up scheduled."
}
Errors:

400 — validation error

403 — cross-executive access

409 — lead in terminal status (cannot call)

404 — lead not found

8. STATUS UPDATE FLOW
Allowed Statuses (Sales Executive can set)
Status	Notes
interested	Customer interested
follow_up	Needs follow-up
site_visit_scheduled	Site visit booked (auto-set when site visit scheduled)
site_visit_completed	Site visit done (auto-set when site visit completed)
booking_completed	Booking created (auto-set when booking created)
not_interested	Customer declined (reason required)
lost	Lead lost (reason required)
invalid	Invalid lead (reason required)
Cannot set:

booking_verified — City Admin CRM verify (CA-05)

commission_received, partner_paid — system (Accountant)

cancelled — Sales Manager / City Admin

duplicate — City Admin / Super Admin duplicate resolution

9. SITE VISIT SCHEDULING FLOW
9.1 Schedule Site Visit
From lead detail → [Schedule Site Visit]:

text
┌──────────────────────────────────────────────────┐
│  Schedule Site Visit                         ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma · Green Valley           │
│                                                   │
│  Project *         [Green Valley Residency ▾]    │
│                     (default: lead's project)     │
│                                                   │
│  Date *            [Date picker: Dec 28, 2026]    │
│  Time *            [Time picker: 11:00 AM]        │
│                     (9 AM – 6 PM business hours)  │
│                                                   │
│  Notes (optional)                                 │
│  [Customer prefers morning visit______________]  │
│                                                   │
│  ⚠️ Customer will be notified. Lead status        │
│  will update to Site Visit Scheduled.            │
│                                                   │
│  [Cancel]  [Schedule Site Visit]                  │
└──────────────────────────────────────────────────┘
Validation:

Lead assigned to current executive

Lead not in terminal status

Date: tomorrow to 30 days from today

Time: 9 AM to 6 PM

No duplicate site visit for same lead + date + time

Project default: lead's project (can be changed to another project in city)

On success:

Insert site_visits row:

site_visit_code auto-generated (SV-YYYY-XXXX)

lead_id, project_id, scheduled_date, scheduled_time

assigned_sales_executive = currentUser.id

status = 'scheduled'

created_by = currentUser.id

Update leads.status = 'site_visit_scheduled' (if not already)

Insert lead_status_history row

Notify customer (email/SMS via communication)

Audit log

Success (200):

json
{
  "site_visit_id": 200,
  "site_visit_code": "SV-2026-0200",
  "lead_id": 500,
  "scheduled_date": "2026-12-28",
  "scheduled_time": "11:00",
  "status": "scheduled",
  "message": "Site visit scheduled for Dec 28, 11:00 AM. Customer notified."
}
Errors:

400 — validation error (past date, invalid time)

409 — duplicate site visit for same lead + date + time

403 — cross-executive access

9.2 Mark Site Visit Complete
From lead detail → Site Visits tab → [Mark Complete]:

text
┌──────────────────────────────────────────────────┐
│  Mark Site Visit Complete                    ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0200 · Rahul Sharma · A-101             │
│                                                   │
│  Outcome *                                        │
│  ⦿ Customer liked the property                   │
│  ○ Customer interested — needs more info          │
│  ○ Customer not interested                        │
│  ○ No-show                                        │
│  ○ Other                                          │
│                                                   │
│  Feedback *                                       │
│  ┌────────────────────────────────────────┐      │
│  │ Customer liked A-101. Interested in    │      │
│  │ 2 BHK with parking.                    │      │
│  └────────────────────────────────────────┘      │
│                                                   │
│  Next Step                                        │
│  ⦿ Create booking                                 │
│  ○ Schedule follow-up                             │
│  ○ No further action                              │
│                                                   │
│  [Cancel]  [Mark Complete]                        │
└──────────────────────────────────────────────────┘
On success:

Update site_visits.status = 'completed'

Set feedback

Update leads.status = 'site_visit_completed' (if outcome = liked / interested)

Insert lead_status_history row

Audit log

If "Create booking" selected → opens booking creation modal

9.3 Reschedule Site Visit
From lead detail → Site Visits tab → [Reschedule]:

text
┌──────────────────────────────────────────────────┐
│  Reschedule Site Visit                       ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0200 · Rahul Sharma                     │
│  Current: Dec 28, 2026 · 11:00 AM                │
│                                                   │
│  New Date *  [Date picker]                        │
│  New Time *  [Time picker]                        │
│  Reason *    [Customer requested change_______]  │
│                                                   │
│  ⚠️ Customer will be notified.                   │
│                                                   │
│  [Cancel]  [Reschedule]                          │
└──────────────────────────────────────────────────┘
Validation:

Site visit assigned to current executive

Site visit status = scheduled (not completed/cancelled)

New date/time: tomorrow to 30 days

Reason required (10–500 chars)

Max reschedule count: 5 (from CA-04)

On success:

Update site_visits.scheduled_date, scheduled_time

rescheduled_at, rescheduled_by = currentUser.id, reschedule_reason = reason

reschedule_count = reschedule_count + 1

Notify customer

Audit log

10. BOOKING CREATION FLOW
10.1 Create Booking (from Lead)
From lead detail → [Create Booking]:

text
┌──────────────────────────────────────────────────┐
│  Create Booking: Rahul Sharma · LEAD0500     ✕  │
├──────────────────────────────────────────────────┤
│  CUSTOMER & PROJECT                               │
│  ┌────────────────────────────────────────┐      │
│  │ Customer: Rahul Sharma                  │      │
│  │ Project:  Green Valley Residency        │      │
│  │ Builder:  ABC Developers                │      │
│  └────────────────────────────────────────┘      │
│                                                   │
│  UNIT SELECTION *                                 │
│  [Select Unit ▾]                                  │
│    Available units in Green Valley:               │
│    • A-101 · 2 BHK · 1000 sqft · ₹45,00,000      │
│    • A-102 · 3 BHK · 1400 sqft · ₹65,00,000      │
│    • A-105 · 2 BHK · 1000 sqft · ₹46,00,000      │
│                                                   │
│  BOOKING DETAILS                                  │
│  Booking Date *     [Date picker: Dec 25, 2026]   │
│  Booking Amount *   [₹2,00,000]                   │
│  Total Value *      [₹45,00,000]  (auto from unit)│
│  Agreement Value    [₹44,50,000]                  │
│  Notes              [Customer paid token amount] │
│                                                   │
│  ⚠️ Creating booking will:                        │
│  • Lock the unit (on_hold)                        │
│  • Notify builder to confirm                      │
│  • Start 7-day auto-cancel timer                  │
│                                                   │
│  [Cancel]  [Create Booking]                       │
└──────────────────────────────────────────────────┘
10.2 Submit Booking
Server-side logic (from CA-05):

sql
BEGIN;
  -- 1. Lock unit row
  SELECT * FROM units WHERE id = :unitId FOR UPDATE;

  -- 2. Check availability
  IF unit.status NOT IN ('available', 'on_hold') THEN
    ROLLBACK;
    RETURN 409 "Unit not available for booking";
  END IF;

  -- 3. Check no active booking
  SELECT COUNT(*) FROM bookings
  WHERE unit_id = :unitId
    AND status IN ('pending', 'builder_confirmed', 'crm_verified', 'confirmed');
  IF count > 0 THEN
    ROLLBACK;
    RETURN 409 "Unit already has an active booking";
  END IF;

  -- 4. Create booking
  INSERT INTO bookings (
    booking_code, booking_sequence, lead_id, customer_id,
    project_id, unit_id, sales_exec_id,
    booking_date, booking_amount, total_value, agreement_value,
    status, builder_action_deadline, notes, created_by, created_at
  ) VALUES (
    :bookingCode, :sequence, :leadId, :customerId,
    :projectId, :unitId, :userId,
    :bookingDate, :bookingAmount, :totalValue, :agreementValue,
    'pending', NOW() + INTERVAL '7 days', :notes, :userId, NOW()
  );

  -- 5. Lock unit → on_hold
  UPDATE units SET status = 'on_hold', last_verified_at = NOW()
  WHERE id = :unitId;

  -- 6. Update lead status
  UPDATE leads SET status = 'booking_completed' WHERE id = :leadId;

  -- 7. Insert status history
  INSERT INTO lead_status_history (
    lead_id, from_status, to_status, changed_by, notes, created_at
  ) VALUES (
    :leadId, old_status, 'booking_completed', :userId,
    'Booking created: ' || :bookingCode, NOW()
  );

  -- 8. Notify builder (to confirm)
  -- 9. Audit log
COMMIT;
Success (201):

json
{
  "id": 100,
  "booking_code": "BOOK-2026-0001",
  "status": "pending",
  "unit": { "id": 1001, "unit_number": "A-101", "status": "on_hold" },
  "builder_action_deadline": "2027-01-01T10:00:00Z",
  "lead_status_updated_to": "booking_completed",
  "message": "Booking created. Builder notified to confirm."
}
Errors:

400 — validation error (missing fields)

409 — unit not available / already has active booking

403 — cross-executive access

11. BOOKING EDIT (While Pending Only)
From lead detail → Bookings tab → [Edit] (only if booking status = pending):

text
┌──────────────────────────────────────────────────┐
│  Edit Booking: BOOK-2026-0001                ✕  │
├──────────────────────────────────────────────────┤
│  BOOK-2026-0001 · Pending                         │
│                                                   │
│  Booking Amount *  [₹2,50,000]                    │
│  Agreement Value   [₹44,00,000]                   │
│  Notes             [Updated after negotiation___]│
│                                                   │
│  Locked fields: Customer, Unit, Project,          │
│  Booking Date                                     │
│                                                   │
│  ⚠️ Editing will notify builder to re-confirm.   │
│                                                   │
│  [Cancel]  [Save Changes]                         │
└──────────────────────────────────────────────────┘
Allowed while pending only:

booking_amount

agreement_value

notes

Locked: customer_id, project_id, unit_id, partner_id, booking_date, total_value

Cannot edit if status = builder_confirmed, crm_verified, confirmed, rejected, cancelled, auto_cancelled

12. ESCALATION FLOW
To Sales Manager (from lead detail → [Escalate]):

text
┌──────────────────────────────────────────────────┐
│  Escalate to Sales Manager                   ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Customer has special pricing request —        ]│
│  [needs manager approval                        ]│
│                                                   │
│  [Cancel]  [Escalate]                            │
└──────────────────────────────────────────────────┘
On success:

Update lead_assignments.escalated_at = NOW(), escalated_to = Sales Manager id

Notify Sales Manager (in-app + email)

Audit log

Toast: "Lead escalated to Sales Manager"

13. DATABASE SCHEMA
Existing tables (no changes needed)
sql
-- leads (exists)
-- lead_assignments (exists)
-- lead_followups (exists)
-- lead_status_history (exists)
-- site_visits (exists with 'requested' status from CP-03)
-- bookings (exists)
-- units (exists)
-- communications (exists)
-- customers (exists)
-- projects (exists)
-- users (exists)
-- audit_logs (exists)
Query: lead list (Sales Executive scoped)
sql
SELECT
    l.id, l.lead_code, l.status, l.source, l.created_at, l.updated_at,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile AS customer_mobile,
    p.name AS project_name,
    la.action_deadline, la.sla_breached,
    (
        SELECT scheduled_date FROM site_visits
        WHERE lead_id = l.id AND status = 'scheduled'
        ORDER BY scheduled_date ASC LIMIT 1
    ) AS next_site_visit_date,
    (
        SELECT status FROM site_visits
        WHERE lead_id = l.id
        ORDER BY created_at DESC LIMIT 1
    ) AS latest_site_visit_status,
    (
        SELECT status FROM bookings
        WHERE lead_id = l.id
        ORDER BY created_at DESC LIMIT 1
    ) AS latest_booking_status,
    (
        SELECT next_followup_at FROM lead_followups
        WHERE lead_id = l.id AND outcome IS NULL
        ORDER BY next_followup_at ASC LIMIT 1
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
  AND l.assignment_queue = 'sales'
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
  AND l.city_id = :cityId
  AND l.assignment_queue = 'sales';
Note: source_partner_id NOT included in response (partner name hidden).

14. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/crm/sales-executive/leads	List (own leads, filters + pagination)
2	GET	/api/crm/sales-executive/leads/:id	Lead detail
3	POST	/api/crm/sales-executive/leads/:id/call	Log call
4	PATCH	/api/crm/sales-executive/leads/:id/status	Status update
5	POST	/api/crm/sales-executive/leads/:id/schedule-followup	Schedule follow-up
6	POST	/api/crm/sales-executive/leads/:id/schedule-site-visit	Schedule site visit
7	POST	/api/crm/sales-executive/leads/:id/site-visits/:svId/complete	Mark site visit complete
8	POST	/api/crm/sales-executive/leads/:id/site-visits/:svId/reschedule	Reschedule site visit
9	POST	/api/crm/sales-executive/leads/:id/create-booking	Create booking
10	PATCH	/api/crm/sales-executive/leads/:id/bookings/:bookingId	Edit booking (while pending)
11	POST	/api/crm/sales-executive/leads/:id/escalate	Escalate to Sales Manager
12	GET	/api/crm/sales-executive/leads/:id/calls	Call history (own)
13	GET	/api/crm/sales-executive/leads/:id/follow-ups	Follow-up history
14	GET	/api/crm/sales-executive/leads/:id/site-visits	Site visit history
15	GET	/api/crm/sales-executive/leads/:id/bookings	Booking history
16	GET	/api/crm/sales-executive/leads/:id/timeline	Full timeline
17	GET	/api/crm/sales-executive/leads/export	Excel export (own leads)
18	GET	/api/crm/sales-executive/leads/filters	Filter options
19	GET	/api/crm/sales-executive/projects/:id/available-units	Available units for booking (dropdown)
15. API DETAILS
15.1 GET /api/crm/sales-executive/leads — List
Query params:

text
?search=rahul
&status=assigned|first_call_completed|interested|follow_up|site_visit_scheduled|site_visit_completed|booking_completed|booking_verified|not_interested|lost|invalid|all
&sla=breached|at_risk|on_track|all
&followup_due=overdue|today|upcoming|none|all
&site_visit_status=scheduled|completed|none|all
&booking_status=pending|builder_confirmed|crm_verified|confirmed|none|all
&source=partner|customer_portal|marketing|walk_in|all
&project_id=25
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=created_at|action_deadline|next_followup_at|next_site_visit_date
&sort_order=desc
Role scoping: Auto-filtered by current_assigned_to = currentUser.id + assignment_queue = 'sales'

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
      "status": "site_visit_completed",
      "status_display": "Site Visit Completed",
      "site_visit": {
        "next_scheduled_date": "2026-12-28",
        "latest_status": "completed"
      },
      "booking": {
        "latest_status": null
      },
      "sla": { "status": "on_track", "deadline": null, "breached": false },
      "next_followup_at": "2026-12-25T14:00:00Z",
      "followup_due": "today",
      "created_at": "2026-12-05T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 18,
    "total_pages": 1
  }
}
15.2 GET /api/crm/sales-executive/leads/:id — Detail
Role scoping: Lead must be current_assigned_to = currentUser.id + assignment_queue = 'sales' — else 403

Response:

json
{
  "id": 500,
  "lead_code": "LEAD0500",
  "status": "site_visit_completed",
  "status_display": "Site Visit Completed",
  "source": "partner",
  "source_display": "Partner",
  "notes": "Interested in 2 BHK",
  "assignment_queue": "sales",

  "customer": { "id": 250, "name": "Rahul Sharma", "mobile": "9876543210", "email": "rahul@example.com" },
  "project": {
    "id": 25, "name": "Green Valley Residency",
    "location": "Ajmer Road, Jaipur",
    "builder": { "id": 1, "name": "ABC Developers" }
  },

  "assigned_to": { "id": 30, "employee_code": "EMP0030", "name": "Amit Kumar" },

  "sla": {
    "status": "on_track",
    "deadline": null,
    "breached": false,
    "escalated_at": null
  },

  "next_followup": {
    "due_at": "2026-12-25T14:00:00Z",
    "due_status": "today"
  },

  "calls_count": 8,
  "followups_count": 5,
  "site_visits_count": 2,
  "bookings_count": 0,

  "actions_available": {
    "can_call": true,
    "can_change_status": true,
    "can_schedule_followup": true,
    "can_schedule_site_visit": true,
    "can_mark_site_visit_complete": true,
    "can_create_booking": true,
    "can_escalate": true,
    "can_reassign": false,
    "can_crm_verify": false
  },

  "created_at": "2026-12-05T10:00:00Z",
  "updated_at": "2026-12-20T15:00:00Z"
}
15.3 POST /api/crm/sales-executive/leads/:id/call — Log Call
Request:

json
{
  "outcome": "connected",
  "sub_outcome": "interested",
  "notes": "Customer interested in 2 BHK, ready for booking",
  "duration_seconds": 240,
  "next_followup_at": "2026-12-26T14:00:00Z",
  "followup_type": "call"
}
Validation:

Lead assigned to current executive

Lead not in terminal status

Outcome required

Sub-outcome required if connected

Notes required (10–1000 chars)

Follow-up future date if set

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
15.4 PATCH /api/crm/sales-executive/leads/:id/status — Status Update
Request:

json
{
  "status": "follow_up",
  "reason": "Customer needs to think"  // required for terminal statuses only
}
Validation:

Lead assigned to current executive

status must be one of: interested, follow_up, site_visit_scheduled, site_visit_completed, booking_completed, not_interested, lost, invalid

Cannot set: booking_verified, commission_received, partner_paid, cancelled, duplicate

reason required (10–500 chars) if status IN ('not_interested', 'lost', 'invalid')

Success (200):

json
{
  "id": 500,
  "from_status": "follow_up",
  "to_status": "not_interested",
  "reason": "Customer chose another property",
  "changed_at": "2026-12-25T10:00:00Z",
  "message": "Status updated"
}
15.5 POST /api/crm/sales-executive/leads/:id/schedule-followup
Request:

json
{
  "date": "2026-12-26",
  "time": "14:00",
  "type": "call",
  "notes": "Follow up on site visit feedback"
}
Validation:

Lead assigned to current executive

Lead not in terminal status

Date + time future

Type required

Success (200):

json
{
  "id": 205,
  "lead_id": 500,
  "type": "call",
  "next_followup_at": "2026-12-26T14:00:00Z",
  "message": "Follow-up scheduled"
}
15.6 POST /api/crm/sales-executive/leads/:id/schedule-site-visit
Request:

json
{
  "project_id": 25,
  "date": "2026-12-28",
  "time": "11:00",
  "notes": "Customer prefers morning visit"
}
Validation:

Lead assigned to current executive

Lead not in terminal status

Project exists + in same city

Date: tomorrow to 30 days

Time: 9 AM – 6 PM

No duplicate site visit (same lead + date + time)

No existing scheduled site visit for same lead + same date

On success:

Insert site_visits row (status = scheduled)

Update leads.status = 'site_visit_scheduled' (if not already)

Insert lead_status_history

Notify customer

Audit log

Success (200):

json
{
  "site_visit_id": 200,
  "site_visit_code": "SV-2026-0200",
  "lead_id": 500,
  "project": { "id": 25, "name": "Green Valley Residency" },
  "scheduled_date": "2026-12-28",
  "scheduled_time": "11:00",
  "status": "scheduled",
  "lead_status_updated_to": "site_visit_scheduled",
  "message": "Site visit scheduled for Dec 28, 11:00 AM. Customer notified."
}
15.7 POST /api/crm/sales-executive/leads/:id/site-visits/:svId/complete
Request:

json
{
  "outcome": "liked_property",
  "feedback": "Customer liked A-101. Interested in 2 BHK with parking.",
  "next_step": "create_booking"
}
Validation:

Site visit assigned to current executive

Site visit status = scheduled

Outcome required

Feedback required (10–1000 chars)

Next step required (create_booking / schedule_followup / no_action)

On success:

Update site_visits.status = 'completed', feedback set

If outcome in (liked_property, interested) → update leads.status = 'site_visit_completed'

If outcome = not_interested → update leads.status = 'not_interested' (with reason)

Insert lead_status_history

Audit log

Success (200):

json
{
  "site_visit_id": 200,
  "status": "completed",
  "lead_status_updated_to": "site_visit_completed",
  "next_step": "create_booking",
  "message": "Site visit completed. Customer liked the property."
}
15.8 POST /api/crm/sales-executive/leads/:id/site-visits/:svId/reschedule
Request:

json
{
  "date": "2026-12-30",
  "time": "15:00",
  "reason": "Customer requested change"
}
Validation:

Site visit assigned to current executive

Site visit status = scheduled

Date future

Reason required (10–500 chars)

Success (200):

json
{
  "site_visit_id": 200,
  "from_date": "2026-12-28",
  "to_date": "2026-12-30",
  "from_time": "11:00",
  "to_time": "15:00",
  "reschedule_count": 1,
  "message": "Site visit rescheduled. Customer notified."
}
15.9 POST /api/crm/sales-executive/leads/:id/create-booking
Request:

json
{
  "unit_id": 1001,
  "booking_date": "2026-12-25",
  "booking_amount": 200000,
  "total_value": 4500000,
  "agreement_value": 4450000,
  "notes": "Customer paid token amount at office"
}
Validation:

Lead assigned to current executive

Lead not in terminal status

unit_id — must be available or on_hold, same project as lead

No active booking on unit

Booking date — required, not future

Amounts — required, > 0

Agreement value ≤ total value

On success:

Lock unit (on_hold) — from CA-05 race condition logic

Create booking (status = 'pending', builder_action_deadline = NOW() + 7 days)

Update leads.status = 'booking_completed'

Insert lead_status_history

Notify builder (to confirm)

Audit log

Success (201):

json
{
  "id": 100,
  "booking_code": "BOOK-2026-0001",
  "status": "pending",
  "unit": { "id": 1001, "unit_number": "A-101", "status": "on_hold" },
  "builder_action_deadline": "2027-01-01T10:00:00Z",
  "lead_status_updated_to": "booking_completed",
  "message": "Booking created. Builder notified to confirm."
}
Errors:

400 — validation error

409 — unit not available / already has active booking

403 — cross-executive access

15.10 PATCH /api/crm/sales-executive/leads/:id/bookings/:bookingId — Edit Booking
Request:

json
{
  "booking_amount": 250000,
  "agreement_value": 4400000,
  "notes": "Updated after negotiation"
}
Validation:

Booking belongs to current executive's lead

Booking status = pending (only)

Cannot edit customer_id, project_id, unit_id, booking_date, total_value

Amounts > 0

Agreement value ≤ total value

Success (200):

json
{
  "id": 100,
  "booking_amount": 250000,
  "agreement_value": 4400000,
  "notes": "Updated after negotiation",
  "message": "Booking updated. Builder notified to re-confirm."
}
Error (409) — not pending:

json
{
  "error": "not_editable",
  "message": "Booking can only be edited while pending. Current status: builder_confirmed"
}
15.11 POST /api/crm/sales-executive/leads/:id/escalate
Request:

json
{
  "reason": "Customer has special pricing request — needs manager approval"
}
Validation:

Lead assigned to current executive

Reason required (10–500 chars)

On success:

Update lead_assignments.escalated_at, escalated_to = Sales Manager id

Notify Sales Manager

Audit log

Success (200):

json
{
  "id": 500,
  "escalated_to": { "id": 35, "name": "Suresh Kumar", "role": "Sales Manager" },
  "escalated_at": "2026-12-25T10:00:00Z",
  "message": "Lead escalated to Sales Manager"
}
15.12 GET /api/crm/sales-executive/leads/:id/calls
Response: Same format as CCE-02.

15.13 GET /api/crm/sales-executive/leads/:id/follow-ups
Response: Same format as CCE-02.

15.14 GET /api/crm/sales-executive/leads/:id/site-visits
Response:

json
{
  "lead_id": 500,
  "total": 2,
  "site_visits": [
    {
      "id": 200,
      "site_visit_code": "SV-2026-0200",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "scheduled_date": "2026-12-10",
      "scheduled_time": "10:00",
      "status": "completed",
      "status_display": "Completed",
      "feedback": "Customer liked A-101. Interested in 2 BHK.",
      "can_mark_complete": false,
      "can_reschedule": false
    },
    {
      "id": 205,
      "site_visit_code": "SV-2026-0205",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "scheduled_date": "2026-12-28",
      "scheduled_time": "11:00",
      "status": "scheduled",
      "status_display": "Scheduled",
      "feedback": null,
      "can_mark_complete": true,
      "can_reschedule": true
    }
  ]
}
15.15 GET /api/crm/sales-executive/leads/:id/bookings
Response:

json
{
  "lead_id": 500,
  "total": 0,
  "bookings": []
}
With booking:

json
{
  "lead_id": 500,
  "total": 1,
  "bookings": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "status": "pending",
      "status_display": "Pending Builder Confirmation",
      "unit": { "id": 1001, "unit_number": "A-101", "unit_type": "2 BHK" },
      "booking_date": "2026-12-25",
      "booking_amount": 200000,
      "total_value": 4500000,
      "agreement_value": 4450000,
      "builder_action_deadline": "2027-01-01T10:00:00Z",
      "can_edit": true
    }
  ]
}
15.16 GET /api/crm/sales-executive/leads/:id/timeline
Response: Same format as CCE-02.

15.17 GET /api/crm/sales-executive/leads/export — Excel
Query params: same as list

Response: Excel file
Filename: MyLeads_Sales_Jaipur_2026-12-25.xlsx

Columns: Lead Code, Customer, Mobile, Project, Source, Status, Site Visit Status, Booking Status, SLA, Follow-up Due, Created At

15.18 GET /api/crm/sales-executive/leads/filters
Response:

json
{
  "statuses": [
    { "value": "assigned", "label": "Assigned" },
    { "value": "first_call_completed", "label": "First Call Completed" },
    { "value": "interested", "label": "Interested" },
    { "value": "follow_up", "label": "Follow-up" },
    { "value": "site_visit_scheduled", "label": "Site Visit Scheduled" },
    { "value": "site_visit_completed", "label": "Site Visit Completed" },
    { "value": "booking_completed", "label": "Booking Completed" },
    { "value": "booking_verified", "label": "Booking Verified" },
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
  "site_visit_options": [
    { "value": "scheduled", "label": "Scheduled" },
    { "value": "completed", "label": "Completed" },
    { "value": "none", "label": "No Site Visit" }
  ],
  "booking_options": [
    { "value": "pending", "label": "Pending Builder Confirmation" },
    { "value": "builder_confirmed", "label": "Pending CRM Verification" },
    { "value": "crm_verified", "label": "Under Verification" },
    { "value": "confirmed", "label": "Confirmed" },
    { "value": "none", "label": "No Booking" }
  ],
  "projects": [
    { "id": 25, "name": "Green Valley Residency" },
    { "id": 26, "name": "Skyline Towers" }
  ]
}
15.19 GET /api/crm/sales-executive/projects/:id/available-units
Purpose: Dropdown for booking creation — available units in project

Response:

json
{
  "project_id": 25,
  "project_name": "Green Valley Residency",
  "units": [
    {
      "id": 1001,
      "unit_number": "A-101",
      "floor": "1",
      "unit_type": "2 BHK",
      "area_sqft": 1000,
      "price": 4500000,
      "status": "available"
    },
    {
      "id": 1002,
      "unit_number": "A-102",
      "floor": "1",
      "unit_type": "3 BHK",
      "area_sqft": 1400,
      "price": 6500000,
      "status": "available"
    }
  ],
  "total": 85
}
16. FRONTEND SCREENS
Screen 1: My Leads List
URL: /crm/sales-executive/leads

text
┌──────────────────────────────────────────────────────────────────────┐
│  My Leads · Amit Kumar                                  [Export ▾]   │
├──────────────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                                      │
│  ┌────────┬────────┬────────┬────────┬────────┬────────┐            │
│  │Total   │Site    │Site    │Bookings│Inter.  │SLA Br. │            │
│  │ 18     │Visit   │Visit   │Created │  5     │  0     │            │
│  │        │Sched.  │Done    │  4     │        │        │            │
│  │        │  3     │  6     │        │        │        │            │
│  └────────┴────────┴────────┴────────┴────────┴────────┘            │
├──────────────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [SLA ▾] [Follow-up Due ▾]               │
│  [Site Visit ▾] [Booking ▾] [Source ▾] [Project ▾] [Date Range ▾]  │
├──────────────────────────────────────────────────────────────────────┤
│  ┌──────┬─────────────┬──────────┬────────┬───────┬───────┬──────┐  │
│  │Code  │Customer     │Project   │SV      │Status │Book.  │SLA   │  │
│  ├──────┼─────────────┼──────────┼────────┼───────┼───────┼──────┤  │
│  │L0500 │Rahul Sharma │GreenVal. │✅ Done │🟣 SV C│🟢 Cnf.│🟢 OT │  │
│  │      │  [📞] [→]   │          │        │       │       │      │  │
│  │L0501 │Priya Singh  │Skyline   │🟣 Sched│🟣 SV S│—      │🟢 OT │  │
│  │      │  [📞] [→]   │          │ Dec 28 │       │       │      │  │
│  │L0503 │Neha Gupta   │Skyline   │—       │🟢 Int.│—      │🟡 AR │  │
│  │      │  [📞] [→]   │          │        │       │       │      │  │
│  └──────┴─────────────┴──────────┴────────┴───────┴───────┴──────┘  │
│                                                                      │
│  ◀ 1 ▶   Showing 1–20 of 18        20 per page ▾                 │
└──────────────────────────────────────────────────────────────────────┘
Features:

KPI mini cards

Filters (search, status, SLA, follow-up due, site visit, booking, source, project, date)

Call Now button (📞) on each row

Row click → lead detail

Pagination (20/page)

Export dropdown

Partner source label only (no partner name)

Screen 2: Call Modal
Same structure as CCE-02 with Sales Executive-appropriate sub-outcomes:

Connected → Interested / Not Interested / Follow-up needed / Ready for booking / Other

No answer / Busy → auto follow-up

Wrong number → invalid

Screen 3: Lead Detail
URL: /crm/sales-executive/leads/:id

Features:

Header: customer, project, source (label), status, SLA, follow-up due

Action buttons: Call Now, Change Status, Schedule Follow-up, Schedule Site Visit, Create Booking, Escalate

5 tabs: Calls, Follow-ups, Site Visits, Bookings, Timeline

Back to list

Screen 4: Change Status Modal
Same as CCE-02 with Sales Executive-appropriate statuses:

Interested, Follow-up, Site Visit Scheduled, Site Visit Completed, Booking Completed, Not Interested, Lost, Invalid

Screen 5: Schedule Follow-up Modal
Same as CCE-02.

Screen 6: Schedule Site Visit Modal
text
┌──────────────────────────────────────────────────┐
│  Schedule Site Visit                         ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma · Green Valley           │
│                                                   │
│  Project *         [Green Valley Residency ▾]    │
│  Date *            [Date picker]                  │
│  Time *            [Time picker]                  │
│                                                   │
│  Notes (optional)                                 │
│  [____________________________________]          │
│                                                   │
│  ⚠️ Customer will be notified. Lead status        │
│  will update to Site Visit Scheduled.            │
│                                                   │
│  [Cancel]  [Schedule Site Visit]                  │
└──────────────────────────────────────────────────┘
Screen 7: Mark Site Visit Complete Modal
text
┌──────────────────────────────────────────────────┐
│  Mark Site Visit Complete                    ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0200 · Rahul Sharma · A-101             │
│                                                   │
│  Outcome *                                        │
│  ⦿ Customer liked the property                   │
│  ○ Customer interested — needs more info          │
│  ○ Customer not interested                        │
│  ○ No-show                                        │
│  ○ Other                                          │
│                                                   │
│  Feedback *                                       │
│  ┌────────────────────────────────────────┐      │
│  │ Customer liked A-101. Interested in    │      │
│  │ 2 BHK with parking.                    │      │
│  └────────────────────────────────────────┘      │
│                                                   │
│  Next Step                                        │
│  ⦿ Create booking                                 │
│  ○ Schedule follow-up                             │
│  ○ No further action                              │
│                                                   │
│  [Cancel]  [Mark Complete]                        │
└──────────────────────────────────────────────────┘
Screen 8: Reschedule Site Visit Modal
text
┌──────────────────────────────────────────────────┐
│  Reschedule Site Visit                       ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0200 · Rahul Sharma                     │
│  Current: Dec 28, 2026 · 11:00 AM                │
│                                                   │
│  New Date *  [Date picker]                        │
│  New Time *  [Time picker]                        │
│  Reason *    [Customer requested change_______]  │
│                                                   │
│  [Cancel]  [Reschedule]                          │
└──────────────────────────────────────────────────┘
Screen 9: Create Booking Modal
text
┌──────────────────────────────────────────────────┐
│  Create Booking: Rahul Sharma · LEAD0500     ✕  │
├──────────────────────────────────────────────────┤
│  CUSTOMER & PROJECT                               │
│  ┌────────────────────────────────────────┐      │
│  │ Customer: Rahul Sharma                  │      │
│  │ Project:  Green Valley Residency        │      │
│  │ Builder:  ABC Developers                │      │
│  └────────────────────────────────────────┘      │
│                                                   │
│  Unit *  [Select Unit ▾]                          │
│    • A-101 · 2 BHK · ₹45,00,000 · Available      │
│    • A-102 · 3 BHK · ₹65,00,000 · Available      │
│                                                   │
│  Booking Date *     [Date picker]                 │
│  Booking Amount *   [____________________]        │
│  Total Value *      [auto from unit]              │
│  Agreement Value    [____________________]        │
│  Notes              [____________________]        │
│                                                   │
│  ⚠️ Creating booking will:                        │
│  • Lock the unit (on_hold)                        │
│  • Notify builder to confirm                      │
│  • Start 7-day auto-cancel timer                  │
│                                                   │
│  [Cancel]  [Create Booking]                       │
└──────────────────────────────────────────────────┘
Screen 10: Edit Booking Modal (While Pending)
text
┌──────────────────────────────────────────────────┐
│  Edit Booking: BOOK-2026-0001                ✕  │
├──────────────────────────────────────────────────┤
│  BOOK-2026-0001 · Pending                         │
│                                                   │
│  Booking Amount *  [₹2,50,000]                    │
│  Agreement Value   [₹44,00,000]                   │
│  Notes             [Updated after negotiation___]│
│                                                   │
│  Locked fields: Customer, Unit, Project,          │
│  Booking Date                                     │
│                                                   │
│  ⚠️ Editing will notify builder to re-confirm.   │
│                                                   │
│  [Cancel]  [Save Changes]                         │
└──────────────────────────────────────────────────┘
Screen 11: Escalate Modal
text
┌──────────────────────────────────────────────────┐
│  Escalate to Sales Manager                   ✕  │
├──────────────────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma                          │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Customer has special pricing request —        ]│
│  [needs manager approval                        ]│
│                                                   │
│  [Cancel]  [Escalate]                            │
└──────────────────────────────────────────────────┘
17. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own assigned leads	Backend middleware
BR-2	Only current_assigned_to = currentUser.id + assignment_queue = 'sales' leads visible	Backend scope
BR-3	Call logging — creates communication + updates status + follow-up	Backend (transaction)
BR-4	Call outcome required	Validation
BR-5	Sub-outcome required if connected	Validation
BR-6	Notes required for connected calls	Validation
BR-7	Cannot call leads in terminal status	Backend (409)
BR-8	Auto-status on call (assigned → first_call_completed / interested / follow_up / not_interested / invalid)	Backend
BR-9	Status update — only sales-relevant statuses	Backend validation
BR-10	Cannot set booking_verified / commission_received / partner_paid / cancelled / duplicate	Backend (400)
BR-11	Reason required for terminal statuses	Validation
BR-12	Follow-up scheduling — date + time future	Validation
BR-13	Site visit scheduling — date future, time 9 AM–6 PM	Validation
BR-14	Site visit date range: tomorrow to 30 days	Validation
BR-15	Duplicate site visit (same lead + date + time) → 409	Backend
BR-16	Site visit scheduling auto-updates lead status to site_visit_scheduled	Backend
BR-17	Site visit completion auto-updates lead status to site_visit_completed	Backend
BR-18	Site visit reschedule — only own scheduled site visits	Backend
BR-19	Site visit reschedule — max 5 (from CA-04)	Backend
BR-20	Booking creation — unit must be available or on_hold	Backend (race condition lock)
BR-21	Booking creation — no active booking on unit	Backend (409)
BR-22	Booking creation → unit locked on_hold	Backend (transaction)
BR-23	Booking creation → lead status = booking_completed	Backend
BR-24	Booking creation → builder notified	Backend
BR-25	Booking creation → builder_action_deadline = NOW + 7 days	Backend
BR-26	Booking edit — only while pending	Backend
BR-27	Booking edit — locked fields (customer, unit, project, booking_date, total_value)	Backend validation
BR-28	Booking edit → builder notified (re-confirm)	Backend
BR-29	Escalation requires reason	Validation
BR-30	Escalation notifies Sales Manager	Backend
BR-31	CRM verify — not allowed (City Admin / Super Admin only)	No endpoint
BR-32	Builder confirm — not allowed (Builder Portal only)	No endpoint
BR-33	Booking cancel — not allowed (Sales Manager / City Admin)	No endpoint
BR-34	Partner info hidden — source label only ("Partner")	Backend filter
BR-35	Commission hidden	Backend filter
BR-36	CC team data hidden	Backend filter
BR-37	No reassign / no assign / no bulk	No endpoints
BR-38	Cannot create / delete lead	No endpoints
BR-39	Edit lead source / attribution — not allowed	No endpoint
BR-40	Pagination 20/page, newest first	Backend
BR-41	Cross-executive access blocked (403)	Backend scope
BR-42	Cross-city access blocked (403)	Backend scope
BR-43	Excel export filtered (own leads)	Backend
BR-44	Audit log all writes	audit_logs
BR-45	Views not logged	No audit on read
18. AUDIT LOG EVENTS
Event	entity_type	action
Call logged	lead	call_logged
Status changed (SE)	lead	status_change
Follow-up scheduled	lead	followup_scheduled
Site visit scheduled	site_visit	create
Site visit completed	site_visit	complete
Site visit rescheduled	site_visit	reschedule
Booking created	booking	create
Booking edited (pending)	booking	update
Lead escalated	lead	escalate
Lead exported	report_export	export
Lead viewed	❌	Not logged
19. UI STATES
Loading states
KPI cards skeleton

Table skeleton

Detail page skeleton

Modal loading

Call logging spinner

Site visit spinner

Booking creation spinner

Export spinner

Empty states
State	Display
No leads assigned	"No leads assigned to you yet. Check back soon!"
No filter results	"No leads found matching filters" + "Clear Filters"
No calls yet	"No calls logged yet. Click Call Now to log your first call."
No follow-ups	"No follow-ups scheduled yet."
No site visits	"No site visits yet. Click Schedule Site Visit."
No bookings	"No bookings yet. Create a booking from a lead."
No timeline	"No timeline events."
Error states
API error → toast + retry

Validation error → inline

409 (terminal lead) → modal with message

409 (unit not available) → modal with message

409 (duplicate site visit) → modal with message

403 (cross-executive) → "You don't have access"

404 → not found

Success states
Call logged → toast "Call logged. Status updated. Follow-up scheduled."

Status changed → toast "Status updated"

Follow-up scheduled → toast "Follow-up scheduled"

Site visit scheduled → toast "Site visit scheduled. Customer notified."

Site visit completed → toast "Site visit completed."

Site visit rescheduled → toast "Site visit rescheduled. Customer notified."

Booking created → toast "Booking created. Builder notified."

Booking edited → toast "Booking updated. Builder notified to re-confirm."

Escalated → toast "Lead escalated to Sales Manager"

Export → auto-download + toast

20. ACCEPTANCE CRITERIA
Leads List
□ List loads with filters + pagination
□ Only own sales-queue leads visible
□ KPI mini cards correct
□ Search by lead code, customer name, mobile
□ All filters work (status, SLA, follow-up, site visit, booking, source, project, date)
□ Site visit + booking status columns shown
□ Call Now button on each row → opens call modal
□ Row click → lead detail
□ Pagination 20/page
□ Excel export works (own leads)
□ Partner source shows label only
Call Modal
□ Call modal opens from list row or detail
□ Outcome selection works
□ Sub-outcome shown/hidden based on outcome
□ Notes required for connected
□ Next follow-up optional
□ Status auto-update preview
□ Save → call logged + status updated + follow-up scheduled
□ Terminal lead → 409 block
□ Toast shown
Lead Detail
□ Detail loads with all sections
□ 5 tabs work (Calls, Follow-ups, Site Visits, Bookings, Timeline)
□ Action buttons: Call Now, Change Status, Schedule Follow-up, Schedule Site Visit, Create Booking, Escalate
□ No Reassign / CRM verify buttons
□ Site Visits tab shows schedule/complete/reschedule actions
□ Bookings tab shows create/edit actions
□ No partner info, no commission visible
Site Visit Scheduling
□ Modal opens
□ Project dropdown works
□ Date + time picker works
□ Date/time validation (future, 30 days max)
□ Duplicate check (same lead + date + time)
□ Confirm → site visit created + lead status updated + customer notified
□ Audit log created
Site Visit Completion
□ Modal opens from scheduled site visit
□ Outcome selection works
□ Feedback required
□ Next step selection (create booking / schedule follow-up / no action)
□ Confirm → status completed + lead status updated
□ If "Create booking" → opens booking creation modal
□ Audit log created
Site Visit Reschedule
□ Modal opens
□ New date + time picker
□ Reason required
□ Confirm → rescheduled + customer notified
□ Max reschedule limit enforced (5)
Booking Creation
□ Modal opens from lead detail
□ Customer + project info shown
□ Unit dropdown shows available units only
□ Booking date + amounts validated
□ Confirm → booking created + unit locked (on_hold) + builder notified
□ Lead status → booking_completed
□ Auto-cancel deadline set (7 days)
□ Audit log created
Booking Edit (While Pending)
□ Edit modal opens for pending bookings
□ Booking amount, agreement value, notes editable
□ Locked fields shown (customer, unit, project, booking_date)
□ Confirm → booking updated + builder notified to re-confirm
□ Cannot edit non-pending bookings (409)
Status Change
□ Status modal opens
□ Only sales-relevant statuses shown
□ Reason required for terminal statuses
□ Confirm → status updated
□ Status history entry created
□ Audit log created
Escalation
□ Escalate modal opens
□ Reason required
□ Confirm → lead escalated to Sales Manager
□ Sales Manager notified
□ Audit log created
Security
□ Cross-executive access blocked (403)
□ Cross-city access blocked (403)
□ Cannot reassign / bulk
□ Cannot CRM verify / builder confirm
□ Cannot cancel booking
□ Partner info hidden
□ Commission hidden
□ CC team data hidden
General
□ Data auto-scoped to own leads
□ Audit log on all writes
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
21. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/sales-executive/leads — list (own leads, filters, pagination)
□ GET /api/crm/sales-executive/leads/:id — detail
□ POST /api/crm/sales-executive/leads/:id/call — log call
□ PATCH /api/crm/sales-executive/leads/:id/status — status update
□ POST /api/crm/sales-executive/leads/:id/schedule-followup
□ POST /api/crm/sales-executive/leads/:id/schedule-site-visit
□ POST /api/crm/sales-executive/leads/:id/site-visits/:svId/complete
□ POST /api/crm/sales-executive/leads/:id/site-visits/:svId/reschedule
□ POST /api/crm/sales-executive/leads/:id/create-booking
□ PATCH /api/crm/sales-executive/leads/:id/bookings/:bookingId
□ POST /api/crm/sales-executive/leads/:id/escalate
□ GET /api/crm/sales-executive/leads/:id/calls
□ GET /api/crm/sales-executive/leads/:id/follow-ups
□ GET /api/crm/sales-executive/leads/:id/site-visits
□ GET /api/crm/sales-executive/leads/:id/bookings
□ GET /api/crm/sales-executive/leads/:id/timeline
□ GET /api/crm/sales-executive/leads/export — Excel
□ GET /api/crm/sales-executive/leads/filters
□ GET /api/crm/sales-executive/projects/:id/available-units
□ Sales Executive scope middleware (own leads + sales queue + own city)
□ Call logging transaction
□ Auto-status logic based on outcome
□ Site visit scheduling (duplicate check, date/time validation)
□ Site visit completion (status + lead status update)
□ Site visit reschedule (reason, max count)
□ Booking creation (race condition lock, lead status update, builder notification)
□ Booking edit (pending only, locked fields)
□ Status transition validation (sales-relevant statuses)
□ Terminal status block
□ Escalation notification to Sales Manager
□ Audit log integration
□ Data filtering (partner info, commission, CC team data hidden)
□ Cross-executive / cross-city block check
Frontend
□ My leads list page (KPI cards + filters + table)
□ Site visit + booking status columns
□ Call Now button per row
□ Lead detail page
□ Header + 6 action buttons + 5 tabs
□ Call history tab
□ Follow-up history tab
□ Site Visits tab (with schedule/complete/reschedule actions)
□ Bookings tab (with create/edit actions)
□ Timeline tab
□ Call modal
□ Status change modal
□ Schedule follow-up modal
□ Schedule site visit modal
□ Mark site visit complete modal
□ Reschedule site visit modal
□ Create booking modal
□ Edit booking modal
□ Escalate modal
□ Export dropdown
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
22. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-SE-02

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-SE-02-SalesExecutive-Leads.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Own sales-queue leads (`current_assigned_to = currentUser.id` + `assignment_queue = 'sales'`) |
| **Call logging** | ✅ Allowed — primary action |
| **Status update** | Sales-relevant statuses (including site_visit_* and booking_completed) |
| **Site visit scheduling** | ✅ Allowed — from lead detail |
| **Site visit completion** | ✅ Allowed — with feedback |
| **Site visit reschedule** | ✅ Allowed (own only, max 5) |
| **Booking creation** | ✅ Allowed — from lead detail (unit + amounts) |
| **Booking edit** | ✅ Allowed while `pending` only |
| **CRM verify** | ❌ Not allowed (City Admin / Super Admin) |
| **Builder confirm** | ❌ Not allowed (Builder Portal) |
| **Booking cancel** | ❌ Not allowed (Sales Manager / City Admin) |
| **Escalation** | ✅ To Sales Manager (with reason) |
| **Reassign** | ❌ Not allowed (Sales Manager — SM-02) |
| **Bulk actions** | ❌ Phase 1 |
| **Partner info** | ❌ Hidden (source label only) |
| **Commission** | ❌ Hidden |
| **CC team data** | ❌ Hidden |
| **Export** | Excel only (own leads) |
| **Pagination** | 20/page |

---
