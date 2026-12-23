# RESPONSIBILITY-CA-03 — Leads Management (City Admin)

**Sequence:** CA-03 (City Admin #3)  
**Role:** City Admin  
**Depends on:** #1 Auth, #3 Cities, CA-02 Employee Management, #8 Partner Approval, #17 Leads Management (Super Admin), #19 Communication Log  
**Blocks:** Sales operations, Site Visits (CA-04), Bookings (CA-05)

---

## 1. OVERVIEW

City Admin apne city ke **all leads** manage karta hai. Complete visibility + operational controls:

- **View all leads** in own city (filter + pagination)
- **Assign/reassign leads** to own city team (Call Center + Sales)
- **Duplicate queue** — review duplicate leads (approve/reject/merge)
- **Status change** — manual override with reason
- **Lead transfer** — between own city employees
- **Attribution lock** visibility
- **Timeline** — full event history per lead
- **Site visit + communication history** per lead

**Critical boundary:**
- **Only own city leads** (`city_id = currentUser.city_id`)
- **Cannot** see other cities' leads
- **Cannot** create leads directly (leads come from partner submissions, customer portal, marketing)
- **Cannot** delete leads (business data — preserved)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] CA-02 Employee Management complete — own city team exists
- [ ] #8 Partner Approval complete — partners mapped to own city
- [ ] #17 Leads Management (Super Admin) complete — lead schema + base endpoints
- [ ] Phase 1 base tables: `leads`, `lead_status_history`, `lead_followups`, `lead_assignments`, `customers`, `bookings`, `site_visits`, `communications`
- [ ] `projects` + `units` exist (for lead → project link)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city** |
| D-2 | Lead list | **Own city only** |
| D-3 | Assignment | **Own city team only** (CC + Sales) |
| D-4 | Duplicate queue | **Review + approve/reject/merge** |
| D-5 | Status change | **Manual override with reason** |
| D-6 | Lead transfer | **Allowed between own city employees** |
| D-7 | Attribution lock | **90 days default** (from #17) |
| D-8 | Site visit history | **View per lead** |
| D-9 | Communication history | **View per lead** |
| D-10 | Create lead | **❌ Not allowed** (partners/customers/marketing create) |
| D-11 | Delete lead | **❌ Not allowed** (business data preserved) |
| D-12 | Export | **Excel only** |
| D-13 | Pagination | **20/page**, newest first |
| D-14 | Bulk actions | **No** (Phase 1) |
| D-15 | SLA breach | **Visible** — with filter |
| D-16 | Lead creation source visibility | **Yes** — partner / portal / marketing / walk-in |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Lead list** (own city) — filter + pagination
- **Lead detail** — full context (customer, project, timeline, follow-ups, site visits, booking)
- **Lead assignment** — assign to own city team
- **Reassignment** — with reason, audit logged
- **Duplicate queue** — review + approve/reject/merge
- **Status change** — manual override (with reason)
- **Lead transfer** — between own city employees (audit logged)
- **Attribution lock visibility** — locked until date
- **Timeline** — event history (created → assigned → calls → site visit → booking)
- **Site visits** — history per lead
- **Communications** — history per lead
- **Filters** — date, status, source, project, employee, partner, SLA breach
- **Excel export**
- **Audit log**

### ❌ OUT OF SCOPE

- **Create lead** — not allowed (source: partner/portal/marketing)
- **Delete lead** — not allowed
- **Cross-city lead transfer** — not allowed
- **Lead bulk assign** — Phase 1 no
- **Lead merge with other city** — not allowed
- **Change lead source** — locked after creation
- **Change attribution partner** — locked (unless via duplicate resolution)
- **Bulk actions** — Phase 1 no
- **Lead scoring** — Phase 2

---

## 5. LEAD STATUSES (16 — from #11/#17)

| Status | Meaning |
|---|---|
| `new` | Created, not assigned |
| `assigned` | Assigned to Call Center Executive |
| `first_call_completed` | Initial contact done |
| `interested` | Customer interested |
| `not_interested` | Customer declined |
| `follow_up` | Follow-up scheduled |
| `site_visit_scheduled` | Visit booked |
| `site_visit_completed` | Visit done |
| `booking_completed` | Booking recorded in CRM |
| `booking_verified` | Builder + CRM verified |
| `commission_received` | Builder commission received |
| `partner_paid` | Partner payout done |
| `lost` | Lead lost |
| `cancelled` | Booking cancelled |
| `duplicate` | Duplicate lead |
| `invalid` | Invalid lead |

**Terminal statuses (no further action):**
- `booking_verified`, `partner_paid`, `lost`, `not_interested`, `cancelled`, `invalid`, `duplicate`

**Active statuses (need follow-up):**
- `new`, `assigned`, `first_call_completed`, `interested`, `follow_up`, `site_visit_scheduled`, `site_visit_completed`, `booking_completed`, `commission_received`

---

## 6. DATABASE SCHEMA

### Existing tables (from Phase 1 + #17)

```sql
-- leads (already exists)
-- lead_status_history (already exists)
-- lead_followups (already exists)
-- lead_assignments (already exists)
-- customers (already exists)
-- bookings (already exists)
-- site_visits (already exists)
-- communications (already exists)
leads table — confirm key columns
sql
-- Key columns (from #17):
--   id, lead_code, customer_id, project_id, city_id,
--   source, source_partner_id, source_referral_code,
--   status, current_assigned_to, assignment_queue,
--   duplicate_of_lead_id, duplicate_status,
--   attribution_type, attribution_locked_until,
--   notes, created_by, created_at, updated_at, deleted_at
No schema changes needed.

City scope enforcement
Every query in this module auto-filters:

sql
WHERE leads.city_id = :currentUserCityId
  AND leads.deleted_at IS NULL
7. API ENDPOINTS
7.1 Leads List (City Admin)
#	Method	Endpoint	Purpose
1	GET	/api/leads	List (own city, filters + pagination)
2	GET	/api/leads/:id	Detail (full context)
3	PATCH	/api/leads/:id/assign	Assign/reassign to own city employee
4	PATCH	/api/leads/:id/status	Manual status change (with reason)
5	POST	/api/leads/:id/transfer	Transfer between own city employees
6	GET	/api/leads/:id/timeline	Full event history
7	GET	/api/leads/export	Excel export
7.2 Duplicate Queue
#	Method	Endpoint	Purpose
8	GET	/api/leads/duplicate-queue	Pending duplicate leads (own city)
9	POST	/api/leads/duplicate/:id/resolve	Approve / reject / merge
7.3 Lead History
#	Method	Endpoint	Purpose
10	GET	/api/leads/:id/site-visits	Site visit history
11	GET	/api/leads/:id/communications	Communication history
7.4 Stats
#	Method	Endpoint	Purpose
12	GET	/api/leads/stats	Lead KPIs for dashboard
8. API DETAILS
8.1 GET /api/leads — List
Query params:

text
?search=rahul                    (lead_code, customer name/mobile)
&status=new|assigned|interested|...|all
&source=partner|customer_portal|marketing|walk_in|company_customer|all
&project_id=25
&assigned_to=15                  (employee ID — own city only)
&partner_id=10                   (partner ID — own city only)
&sla_breached=true|false
&duplicate_status=none|pending_review|approved|rejected|merged|all
&date_from=2026-12-01
&date_to=2026-12-31
&show_terminal=false             (default false — hide terminal statuses)
&page=1&limit=20
&sort_by=created_at|status|lead_code
&sort_order=asc|desc
Role scoping: Middleware auto-filters city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 500,
      "lead_code": "LEAD0500",
      "customer": {
        "id": 250,
        "name": "Rahul Sharma",
        "mobile": "9876543210",
        "email": "rahul@example.com"
      },
      "project": {
        "id": 25,
        "name": "Green Valley Residency"
      },
      "source": "partner",
      "source_partner": {
        "id": 10,
        "name": "Sharma Properties",
        "partner_code": "PART0001"
      },
      "attribution_type": "partner",
      "attribution_locked_until": "2027-03-03T10:00:00Z",
      "status": "interested",
      "current_assigned_to": {
        "id": 15,
        "name": "Amit Kumar",
        "role": "Sales Executive"
      },
      "duplicate_status": "none",
      "sla_breached": false,
      "created_at": "2026-12-05T10:00:00Z",
      "updated_at": "2026-12-15T14:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 2400,
    "total_pages": 120
  },
  "filters": {
    "status": "all",
    "source": "all",
    "show_terminal": false
  }
}
8.2 GET /api/leads/:id — Detail (Full Context)
Response:

json
{
  "id": 500,
  "lead_code": "LEAD0500",
  "status": "booking_completed",
  "source": "partner",
  "source_partner": {
    "id": 10,
    "partner_code": "PART0001",
    "name": "Sharma Properties",
    "referral_code": "RAJESH10"
  },
  "attribution_type": "partner",
  "attribution_locked_until": "2027-03-03T10:00:00Z",
  "notes": "Customer interested in 2 BHK",

  "customer": {
    "id": 250,
    "customer_code": "CUST0250",
    "name": "Rahul Sharma",
    "mobile": "9876543210",
    "email": "rahul@example.com",
    "city": { "id": 1, "name": "Jaipur" }
  },

  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "builder": { "id": 1, "name": "ABC Developers" },
    "city": { "id": 1, "name": "Jaipur" }
  },

  "current_assigned_to": {
    "id": 15,
    "employee_code": "EMP0015",
    "name": "Amit Kumar",
    "role": "Sales Executive",
    "email": "amit@company.com",
    "mobile": "9876543210"
  },

  "duplicate_info": null,

  "sla_info": {
    "sla_breached": false,
    "action_deadline": "2026-12-05T10:15:00Z",
    "first_call_completed_at": "2026-12-05T10:10:00Z",
    "reassigned_count": 0,
    "escalated_count": 0
  },

  "booking": {
    "id": 100,
    "booking_code": "BOOK-2026-0001",
    "status": "confirmed",
    "booking_date": "2026-12-12",
    "booking_amount": 200000,
    "total_value": 4500000,
    "agreement_value": 4450000
  },

  "site_visits_summary": {
    "total": 2,
    "completed": 1,
    "scheduled": 1,
    "last_visit": "2026-12-10"
  },

  "communications_summary": {
    "total": 15,
    "calls": 8,
    "sms": 4,
    "whatsapp": 2,
    "email": 1,
    "last_contact": "2026-12-20T10:00:00Z"
  },

  "timeline_preview": [
    { "date": "2026-12-05", "event": "Lead created (from Partner Sharma Properties)" },
    { "date": "2026-12-05", "event": "Assigned to Call Center Executive Priya Singh" },
    { "date": "2026-12-05", "event": "First call completed — Customer interested" },
    { "date": "2026-12-07", "event": "Assigned to Sales Executive Amit Kumar" },
    { "date": "2026-12-10", "event": "Site visit completed" },
    { "date": "2026-12-12", "event": "Booking created: BOOK-2026-0001" },
    { "date": "2026-12-13", "event": "Builder confirmed booking" },
    { "date": "2026-12-14", "event": "CRM verified → Confirmed" }
  ],

  "actions_available": {
    "can_assign": true,
    "can_change_status": true,
    "can_transfer": true,
    "can_resolve_duplicate": false,
    "can_view_booking": true
  }
}
8.3 PATCH /api/leads/:id/assign — Assign / Reassign
Request:

json
{
  "assigned_to": 16,
  "reason": "Sales Executive Amit Kumar on leave",   // required if reassigning
  "assignment_queue": "sales"                         // optional: call_center | sales
}
Validation:

assigned_to — required; must be own city employee (internal role only)

assignment_queue — optional; call_center (default) or sales

reason — required if lead already assigned (reassignment)

Employee role must match queue:

call_center → CC Manager or CC Executive

sales → Sales Manager or Sales Executive

On success:

Update leads.current_assigned_to

Insert lead_assignments row (assigned_by, assigned_to, reason)

Reset SLA timer (if applicable)

Notify employee

Audit log

Success (200):

json
{
  "id": 500,
  "current_assigned_to": {
    "id": 16,
    "name": "Priya Singh",
    "role": "Sales Executive"
  },
  "assignment_queue": "sales",
  "assigned_at": "2026-12-21T10:00:00Z",
  "message": "Lead assigned to Priya Singh"
}
Errors:

400 — invalid employee / role mismatch

403 — employee not in own city

409 — lead already in terminal status (cannot assign)

8.4 PATCH /api/leads/:id/status — Manual Status Change
Request:

json
{
  "status": "not_interested",
  "reason": "Customer chose another property"
}
Validation:

status — required, must be valid lead status

reason — required (10–500 chars) if changing to lost, not_interested, cancelled, invalid, duplicate

Cannot set status to booking_completed or booking_verified (those come from booking flow — #11)

Cannot change status of terminal leads (unless reversing to a previous state, with admin reason)

Business rules:

Manual status changes are audit logged with reason

Status change → lead_status_history entry

If status → lost / not_interested / cancelled → attribution lock released (optional)

Success (200):

json
{
  "id": 500,
  "from_status": "interested",
  "to_status": "not_interested",
  "reason": "Customer chose another property",
  "changed_by": { "id": 5, "name": "City Admin" },
  "changed_at": "2026-12-21T10:00:00Z"
}
8.5 POST /api/leads/:id/transfer — Transfer Between Own City Employees
Request:

json
{
  "to_employee_id": 16,
  "reason": "Employee workload rebalancing"
}
Validation:

to_employee_id — required; own city employee

reason — required (10–500 chars)

Cannot transfer to same employee

Cannot transfer if lead in terminal status

On success:

Update leads.current_assigned_to

Insert lead_assignments row (assignment_type = 'transfer')

Notify both employees (from + to)

Audit log

Success (200):

json
{
  "id": 500,
  "from_employee": { "id": 15, "name": "Amit Kumar" },
  "to_employee": { "id": 16, "name": "Priya Singh" },
  "reason": "Employee workload rebalancing",
  "transferred_at": "2026-12-21T10:00:00Z"
}
8.6 GET /api/leads/:id/timeline — Full Event Timeline
Response:

json
{
  "lead_id": 500,
  "lead_code": "LEAD0500",
  "total_events": 25,
  "events": [
    {
      "type": "lead_created",
      "timestamp": "2026-12-05T10:00:00Z",
      "actor": { "type": "partner", "id": 10, "name": "Sharma Properties" },
      "description": "Lead created from partner submission"
    },
    {
      "type": "lead_assigned",
      "timestamp": "2026-12-05T10:05:00Z",
      "actor": { "type": "system", "name": "Auto-assign" },
      "description": "Assigned to Call Center Executive Priya Singh"
    },
    {
      "type": "follow_up",
      "timestamp": "2026-12-05T10:10:00Z",
      "actor": { "type": "user", "id": 16, "name": "Priya Singh" },
      "description": "First call completed — customer interested"
    },
    {
      "type": "lead_assigned",
      "timestamp": "2026-12-07T10:00:00Z",
      "actor": { "type": "user", "id": 5, "name": "City Admin" },
      "description": "Assigned to Sales Executive Amit Kumar (Sales queue)"
    },
    {
      "type": "site_visit_scheduled",
      "timestamp": "2026-12-08T10:00:00Z",
      "actor": { "type": "user", "id": 15, "name": "Amit Kumar" },
      "description": "Site visit scheduled for Dec 10"
    },
    {
      "type": "site_visit_completed",
      "timestamp": "2026-12-10T10:00:00Z",
      "actor": { "type": "user", "id": 15, "name": "Amit Kumar" },
      "description": "Site visit completed — customer liked A-101"
    },
    {
      "type": "booking_created",
      "timestamp": "2026-12-12T10:00:00Z",
      "actor": { "type": "user", "id": 15, "name": "Amit Kumar" },
      "description": "Booking BOOK-2026-0001 created"
    },
    {
      "type": "booking_confirmed",
      "timestamp": "2026-12-14T16:00:00Z",
      "actor": { "type": "user", "id": 5, "name": "City Admin" },
      "description": "CRM verified → Booking confirmed"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 50,
    "total": 25,
    "total_pages": 1
  }
}
8.7 GET /api/leads/duplicate-queue — Duplicate Review Queue
Query params:

text
?page=1&limit=20
&date_from=2026-12-01
&date_to=2026-12-31
Response:

json
{
  "data": [
    {
      "id": 501,
      "lead_code": "LEAD0501",
      "customer": {
        "name": "Rahul Sharma",
        "mobile": "9876543210"
      },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "source_partner": { "id": 11, "name": "Royal Properties" },
      "duplicate_of": {
        "id": 500,
        "lead_code": "LEAD0500",
        "source_partner": { "id": 10, "name": "Sharma Properties" },
        "created_at": "2026-12-05T10:00:00Z"
      },
      "duplicate_status": "pending_review",
      "flagged_at": "2026-12-08T10:00:00Z",
      "existing_booking": {
        "booking_code": "BOOK-2026-0001",
        "status": "confirmed"
      }
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 3,
    "total_pages": 1
  }
}
Duplicate detection (from #17): Same mobile + same project

8.8 POST /api/leads/duplicate/:id/resolve — Resolve Duplicate
Request:

json
{
  "action": "reject",              // approve | reject | merge | keep_existing
  "reason": "Original partner Sharma Properties has prior attribution"
}
Actions:

Action	Effect
approve	New lead is accepted (attribution to new partner)
reject	New lead is rejected (original stands)
merge	Merge into original lead (preserve original attribution + add note)
keep_existing	Keep original lead, close new lead
Validation:

action — required, one of 4

reason — required (10–500 chars)

Duplicate must be in pending_review status

On success:

Update leads.duplicate_status on both leads

If merge → add note to original lead's notes (with details)

Notify new partner's source (if partner-referred)

Audit log

Update attribution if needed

Success (200):

json
{
  "new_lead": { "id": 501, "duplicate_status": "rejected" },
  "original_lead": { "id": 500, "duplicate_status": "approved" },
  "action": "reject",
  "reason": "Original partner Sharma Properties has prior attribution",
  "resolved_by": { "id": 5, "name": "City Admin" },
  "resolved_at": "2026-12-21T10:00:00Z"
}
8.9 GET /api/leads/:id/site-visits
Response:

json
{
  "lead_id": 500,
  "site_visits": [
    {
      "id": 200,
      "site_visit_code": "SV-2026-0200",
      "scheduled_date": "2026-12-10",
      "scheduled_time": "10:00",
      "assigned_sales_executive": { "id": 15, "name": "Amit Kumar" },
      "status": "completed",
      "feedback": "Customer liked A-101. Interested in 2 BHK.",
      "created_at": "2026-12-08T10:00:00Z"
    }
  ]
}
8.10 GET /api/leads/:id/communications
Response:

json
{
  "lead_id": 500,
  "communications": [
    {
      "id": 1000,
      "channel": "call",
      "direction": "outbound",
      "content": "First call completed — customer interested in 2 BHK",
      "duration_seconds": 180,
      "recording_url": "https://s3.../call-1000.mp3",
      "status": "completed",
      "user": { "id": 15, "name": "Amit Kumar" },
      "created_at": "2026-12-05T10:10:00Z"
    },
    {
      "id": 1001,
      "channel": "whatsapp",
      "direction": "outbound",
      "content": "Sent project brochure + floor plan",
      "status": "delivered",
      "user": { "id": 15, "name": "Amit Kumar" },
      "created_at": "2026-12-06T10:00:00Z"
    }
  ],
  "total": 15
}
8.11 GET /api/leads/export — Excel Export
Query params: same as list

Response: Excel file download
Filename: Leads_Jaipur_2026-12-21.xlsx

Columns: Lead Code, Customer Name, Mobile, Project, Source, Partner, Status, Assigned To, SLA Breached, Created At, Updated At

8.12 GET /api/leads/stats — Lead KPIs (for dashboard)
Response:

json
{
  "city_id": 1,
  "total_leads": 2400,
  "by_status": {
    "new": 50,
    "assigned": 200,
    "first_call_completed": 150,
    "interested": 300,
    "not_interested": 400,
    "follow_up": 250,
    "site_visit_scheduled": 100,
    "site_visit_completed": 200,
    "booking_completed": 80,
    "booking_verified": 60,
    "commission_received": 50,
    "partner_paid": 40,
    "lost": 400,
    "cancelled": 80,
    "duplicate": 20,
    "invalid": 20
  },
  "by_source": {
    "partner": 1200,
    "customer_portal": 600,
    "marketing": 400,
    "walk_in": 150,
    "company_customer": 50
  },
  "sla_breached_count": 8,
  "duplicate_pending_count": 3
}
9. FRONTEND SCREENS
9.1 Leads List (Main)
URL: /admin/leads

text
┌──────────────────────────────────────────────────────────────┐
│  Leads · Jaipur                            [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Source ▾] [Project ▾]           │
│  [Assigned To ▾] [Partner ▾] [SLA ☐] [Duplicate ▾]         │
│  [Date Range ▾]                                               │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬─────────────┬──────────┬────────┬───────┬────────┐ │
│  │Code  │Customer     │Project   │Source  │Status │Assigned│ │
│  ├──────┼─────────────┼──────────┼────────┼───────┼────────┤ │
│  │L0500 │Rahul Sharma │GreenVal. │Partner │🟡 Int.│Amit    │ │
│  │L0501 │Priya Singh  │Skyline   │Portal  │🟢 New │—       │ │
│  │L0502 │Amit Kumar   │GreenVal. │Partner │🔴 Lost│Priya   │ │
│  └──────┴─────────────┴──────────┴────────┴───────┴────────┘ │
│                                                              │
│  ◀ 1 2 3 4 ... 120 ▶   Showing 1–20 of 2,400  20/page ▾   │
└──────────────────────────────────────────────────────────────┘
Status badges:

🟢 New / Assigned / Active

🟡 In progress (interested, follow_up, site_visit_*)

🔵 Booking related

🟣 Commission/Paid

🔴 Terminal (lost, not_interested, cancelled, invalid, duplicate)

Row actions:

View detail

Assign / Reassign

Change status

Transfer

View booking (if exists)

9.2 Lead Detail
URL: /admin/leads/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   LEAD0500 · Interested      [Assign] [Status] [⋮]  │
├──────────────────────────────────────────────────────────────┤
│  CUSTOMER & PROJECT                                           │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Customer            │ Rahul Sharma · 9876543210      │    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Source              │ Partner: Sharma Properties     │    │
│  │ Attribution Lock    │ 🔒 Locked until Mar 3, 2027  │    │
│  │ Assigned To         │ Amit Kumar (Sales Executive)  │    │
│  │ Status              │ 🟡 Interested                  │    │
│  │ SLA                 │ ✅ Within SLA                   │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  [📅 Timeline] [📋 Follow-ups] [📍 Site Visits] [📞 Comms]   │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  TIMELINE                                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Dec 5, 10:00 · Lead created (Partner Sharma Props)   │    │
│  │ Dec 5, 10:05 · Assigned to Priya Singh (CC Exec)     │    │
│  │ Dec 5, 10:10 · First call completed — interested     │    │
│  │ Dec 7, 10:00 · Reassigned to Amit Kumar (Sales)      │    │
│  │ Dec 8, 10:00 · Site visit scheduled for Dec 10       │    │
│  │ Dec 10, 10:00 · Site visit completed — liked A-101   │    │
│  │ Dec 12, 10:00 · Booking BOOK-2026-0001 created       │    │
│  │ Dec 14, 16:00 · Booking confirmed (CRM verified)     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  BOOKING LINK                                                 │
│  • BOOK-2026-0001 · Confirmed · ₹45,00,000                  │
│  [View Booking →]                                             │
└──────────────────────────────────────────────────────────────┘
Tabs:

Timeline — full event history

Follow-ups — lead_followups list

Site Visits — site visit history

Comms — communication history

9.3 Assign / Reassign Modal
text
┌──────────────────────────────────────┐
│  Assign Lead                     ✕  │
├──────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma             │
│                                      │
│  Assignment Queue *                   │
│  ⦿ Call Center  ○ Sales              │
│                                      │
│  Assign To *                          │
│  [Select employee ▾]                  │
│  • Priya Singh (CC Exec)              │
│  • Anil Verma (CC Exec)               │
│  • Amit Kumar (Sales Exec)            │
│  • Suresh Manager (Sales Mgr)         │
│                                      │
│  Reason (required for reassignment)   │
│  [__________________________________]│
│                                      │
│  [Cancel]  [Assign]                  │
└──────────────────────────────────────┘
Dropdown filtered by queue:

Call Center → CC Manager + CC Exec

Sales → Sales Manager + Sales Exec

9.4 Status Change Modal
text
┌──────────────────────────────────────┐
│  Change Lead Status              ✕  │
├──────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma             │
│  Current: Interested                  │
│                                      │
│  New Status *                         │
│  [Dropdown ▾]                         │
│    • Not Interested                   │
│    • Lost                             │
│    • Follow-up                        │
│    • Invalid                          │
│                                      │
│  Reason * (required for terminal)    │
│  [__________________________________]│
│                                      │
│  ⚠️ This action is audit logged.     │
│  Booking statuses are auto-managed.  │
│                                      │
│  [Cancel]  [Change Status]           │
└──────────────────────────────────────┘
9.5 Transfer Modal
text
┌──────────────────────────────────────┐
│  Transfer Lead                   ✕  │
├──────────────────────────────────────┤
│  LEAD0500 · Rahul Sharma             │
│  From: Amit Kumar (Sales Executive)   │
│                                      │
│  Transfer To *                        │
│  [Select employee ▾]                  │
│                                      │
│  Reason * (10–500 chars)              │
│  [__________________________________]│
│                                      │
│  [Cancel]  [Transfer]                │
└──────────────────────────────────────┘
9.6 Duplicate Queue
URL: /admin/leads/duplicate-queue

text
┌──────────────────────────────────────────────────────────────┐
│  Duplicate Leads Queue (3 pending)                            │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐    │
│  │ LEAD0501 · Rahul Sharma · 9876543210 · Green Valley  │    │
│  │ Submitted by: Royal Properties (Partner)             │    │
│  │ Dec 8 · Duplicate of LEAD0500 (Sharma Properties)    │    │
│  │ Original: Dec 5 · Booking: BOOK-2026-0001 (Confirmed)│    │
│  │ [View Original] [Resolve]                            │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Resolve modal:

text
┌──────────────────────────────────────┐
│  Resolve Duplicate               ✕  │
├──────────────────────────────────────┤
│  LEAD0501 vs LEAD0500                │
│  Same: Rahul Sharma · 9876543210     │
│  Same project: Green Valley          │
│                                      │
│  Action *                             │
│  ⦿ Reject new lead (original wins)   │
│  ○ Approve new lead                  │
│  ○ Merge into original               │
│  ○ Keep existing (close new)         │
│                                      │
│  Reason * (10–500 chars)              │
│  [__________________________________]│
│                                      │
│  [Cancel]  [Resolve]                 │
└──────────────────────────────────────┘
10. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city	Backend middleware
BR-2	Cannot create leads (partners/portal/marketing create)	No POST endpoint
BR-3	Cannot delete leads	No DELETE endpoint
BR-4	Assignment only to own city employees	Backend validation
BR-5	Role must match assignment queue (CC ↔ CC roles, Sales ↔ Sales roles)	Backend validation
BR-6	Reassignment requires reason	Validation
BR-7	Transfer requires reason + audit log	Validation
BR-8	Status change requires reason for terminal statuses	Validation
BR-9	Cannot set booking_completed / booking_verified manually (booking flow)	Backend validation
BR-10	Cannot assign/transfer terminal leads	Validation
BR-11	Duplicate resolution requires reason	Validation
BR-12	Duplicate resolution updates both leads	Transaction
BR-13	Attribution lock visible but not editable by City Admin	UI + backend
BR-14	Cannot change lead source or attribution partner	Backend (locked fields)
BR-15	SLA breach visible with filter	Backend
BR-16	Export Excel only	Backend
BR-17	Pagination 20/page, newest first	Backend
BR-18	All writes audit logged	audit_logs
BR-19	No bulk actions	Phase 1
BR-20	City Admin cannot see other cities' leads	Backend scope
Terminal statuses:
booking_verified, partner_paid, lost, not_interested, cancelled, invalid, duplicate

Active statuses (assignable/transferable):
new, assigned, first_call_completed, interested, follow_up, site_visit_scheduled, site_visit_completed, booking_completed, commission_received

11. AUDIT LOG EVENTS
Event	entity_type	action
Lead assigned	lead	assign
Lead reassigned	lead	reassign
Lead status changed	lead	status_change
Lead transferred	lead	transfer
Duplicate resolved	lead	duplicate_resolve
Lead exported	report_export	export
Lead viewed	❌	Not logged
12. UI STATES
Loading states
List skeleton

Detail skeleton

Timeline loading

Modal loading

Empty states
State	Display
No leads yet	"No leads in your city yet"
No filter results	"No leads found matching filters" + "Clear Filters"
No duplicate queue	"All caught up! No duplicate leads." 🎉
No site visits	"No site visits yet"
No communications	"No communications yet"
Error states
API error → toast

Block error (409) → modal with details

Validation error → inline

Forbidden (403) → "You don't have access"

Success states
Assigned → toast "Lead assigned to [name]"

Status changed → toast "Status updated"

Transferred → toast "Lead transferred"

Duplicate resolved → toast "Duplicate resolved"

Export → auto-download

13. ACCEPTANCE CRITERIA
Leads List
□ List loads with filters + pagination
□ Only own city leads visible
□ Filter by search, status, source, project, assigned_to, partner, SLA, duplicate, date
□ Show/hide terminal leads toggle
□ Pagination: 20/page, newest first
□ Role badges / status badges correct
□ Excel export works
Lead Detail
□ Detail loads with all sections
□ Customer + project info correct
□ Source + attribution visible
□ Attribution lock visible
□ Timeline shows all events
□ Follow-ups tab works
□ Site visits tab works
□ Communications tab works
□ Booking link works (if exists)
□ Action buttons (Assign, Status, Transfer) enabled/disabled correctly
Assignment
□ Assign modal opens
□ Queue selection (CC / Sales) filters employee dropdown
□ Employee dropdown shows only own city employees
□ Reassignment requires reason
□ Optimistic update works
□ Notification sent to employee
□ Audit log created
Status Change
□ Status modal opens
□ Terminal statuses require reason
□ Cannot set booking statuses manually
□ Status history updated
□ Audit log created
Transfer
□ Transfer modal opens
□ Reason mandatory
□ Both employees notified
□ Audit log created
Duplicate Queue
□ Queue loads
□ Shows original lead details
□ Resolve modal opens
□ 4 actions work
□ Reason mandatory
□ Both leads updated
□ Audit log created
General
□ Data auto-scoped to own city
□ Cannot see other cities
□ Cannot create/delete leads
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
14. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/leads — list (city scope, filters, pagination)
□ GET /api/leads/:id — detail (all sections)
□ PATCH /api/leads/:id/assign — assign/reassign
□ PATCH /api/leads/:id/status — status change
□ POST /api/leads/:id/transfer — transfer
□ GET /api/leads/:id/timeline — full event timeline
□ GET /api/leads/duplicate-queue — pending duplicates
□ POST /api/leads/duplicate/:id/resolve — resolve duplicate
□ GET /api/leads/:id/site-visits — site visit history
□ GET /api/leads/:id/communications — communication history
□ GET /api/leads/export — Excel
□ GET /api/leads/stats — KPIs
□ City scope middleware
□ Role validation for assignment (queue + role match)
□ Terminal status block for assign/transfer
□ Duplicate resolution transaction
□ Audit log integration
□ Notification triggers (assign, transfer, duplicate resolution)
Frontend
□ Leads list page
□ Filter bar
□ Pagination
□ Status/source badges
□ Lead detail page
□ Timeline tab
□ Follow-ups tab
□ Site visits tab
□ Communications tab
□ Booking link
□ Assign modal
□ Status change modal
□ Transfer modal
□ Duplicate queue page
□ Duplicate resolve modal
□ Export dropdown (Excel)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Optimistic UI updates
□ Responsive layout
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-03

text

---

