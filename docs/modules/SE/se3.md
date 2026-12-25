RESPONSIBILITY-SE-03 — My Site Visits (Sales Executive)
Sequence: SE-03 (Sales Executive #3)
Role: Sales Executive (internal — created by City Admin under Sales Manager)
Depends on: #1 Auth, SE-01 Dashboard, SE-02 My Leads, CA-04 Site Visits, #17 Leads Management
Blocks: Sales Executive site visit operations — scheduling, completion, reschedule, cancel

1. OVERVIEW
Sales Executive ka dedicated site visit management screen — apne sabhi site visits ko ek jagah dekhna, manage karna, aur complete karna. SE-01 dashboard "today's site visits" dikhata hai, SE-02 lead detail ke andar site visit tab hai, lekin SE-03 full site visit lifecycle handle karta hai — list, detail, schedule, complete, reschedule, cancel.

Core principle:

Auto-scoped to own site visits — site_visits.assigned_sales_executive = currentUser.id

Own city only

Full lifecycle — schedule → complete / reschedule / cancel

Actionable list — one-click complete, call, reschedule

Detail page — full site visit context + lead + customer + project

Quick schedule — from list screen (lead picker)

No team data — individual contributor

No reassign — Sales Manager only

No CRM verify — City Admin / Super Admin only

No builder confirm — Builder Portal only

No partner info — source label only ("Partner")

No commission — hidden

What Sales Executive does:

View my site visits list (filters + pagination)

View site visit detail (full context)

Schedule new site visit (from list — lead picker)

Mark site visit complete (with feedback + outcome)

Reschedule site visit (own only, before completion)

Cancel site visit (own only, before completion)

Call customer (from site visit row)

View site visit history (completed, cancelled, no-show)

Today's site visits quick filter

Upcoming site visits (next 7 days)

Export (own site visits — Excel)

What Sales Executive does NOT do:

See other executives' site visits

Reassign site visits (Sales Manager — SM-03)

View team performance

View reports (Sales Manager — SM-06)

View CC team data

View partner info (name/code) — source label only

View builder commission / partner commission

CRM verify bookings

Builder confirm bookings

Create booking — from lead detail (SE-02) only

Delete site visit

Bulk actions — Phase 1

Escalate to City Admin (Sales Manager only)

2. PREREQUISITES
□ #1 Auth complete — Sales Executive login
□ SE-01 Dashboard complete — KPI patterns, today's site visits
□ SE-02 My Leads complete — lead detail, call logging, site visit schedule/complete
□ CA-04 Site Visits complete — site visit schema + workflow
□ #17 Leads Management complete — lead schema, statuses
□ Phase 1 base tables: site_visits, leads, lead_assignments, lead_status_history, customers, projects, units, users, cities, audit_logs
□ site_visits has: lead_id, project_id, scheduled_date, scheduled_time, assigned_sales_executive, status, feedback, reschedule_count, rescheduled_at, rescheduled_by, cancelled_at, cancelled_by, cancellation_reason
□ site_visits.status enum: scheduled, completed, cancelled, no_show
□ Settings: site_visit.max_reschedule_count (5), site_visit.booking_hours (9 AM–6 PM), site_visit.date_range_days (30)
□ Redis cache configured
3. CONFIRMED DECISIONS
#	Decision	Value
D-1	Data scope	Own site visits only (assigned_sales_executive = currentUser.id)
D-2	View modes	List view (default) + Calendar view (toggle, optional)
D-3	List default	Newest first, 20/page
D-4	Filters	Search, status, date range, project, reschedule count
D-5	Date range	Default: this month; max 2 years
D-6	Today's filter	Quick preset "Today"
D-7	Upcoming filter	Quick preset "Next 7 days"
D-8	Schedule new	✅ Allowed — from list (lead picker modal)
D-9	Mark complete	✅ Allowed — with feedback + outcome
D-10	Reschedule	✅ Allowed — own only, before completion, max 5
D-11	Cancel	✅ Allowed — own only, before completion, reason required
D-12	Call customer	✅ Allowed — from list row
D-13	Reschedule after completion	❌ Not allowed
D-14	Cancel after completion	❌ Not allowed
D-15	Reassign	❌ Not allowed (Sales Manager — SM-03)
D-16	Delete	❌ Not allowed
D-17	Bulk actions	❌ Phase 1
D-18	Export	✅ Excel only (own site visits)
D-19	Pagination	20/page, newest first
D-20	Detail page	Separate page (not modal)
D-21	Partner info	❌ Hidden — source label only ("Partner")
D-22	Commission data	❌ Hidden
D-23	CC team data	❌ Hidden
D-24	Calendar view	Optional toggle — month/week view
D-25	Auto-status on completion	Auto-update (liked/interested → site_visit_completed; not interested → not_interested)
D-26	Auto-status on schedule	Auto-update lead status → site_visit_scheduled
D-27	Auto-status on cancel	Lead status unchanged (unless cancelled for reason)
D-28	Cross-executive access	❌ Blocked (403)
D-29	Cross-city access	❌ Blocked (403)
D-30	Audit log	All schedule, complete, reschedule, cancel logged
D-31	Booking from site visit	❌ Not directly — must go via lead detail (SE-02)
D-32	Reschedule count	Shown in list + detail
D-33	No-show	Can be marked complete with outcome = no-show
D-34	Tomorrow+ scheduling	Date: tomorrow to 30 days
D-35	Time window	9 AM–6 PM
D-36	Duplicate check	Same lead + same date + same time → blocked
4. SCOPE
✅ IN SCOPE
My Site Visits list — filters + pagination

Today's site visits quick preset

Upcoming site visits (next 7 days) quick preset

Site visit detail — full context + lead + customer + project

Schedule new site visit — lead picker modal

Mark complete — outcome + feedback + next step

Reschedule — own scheduled site visits only (max 5)

Cancel — own scheduled site visits only (reason required)

Call customer — from list row

Calendar view (optional toggle) — month view

Filters (search, status, date range, project, reschedule count)

Excel export (own site visits)

Audit log

No-show handling — mark complete with outcome = no-show

❌ OUT OF SCOPE
Reassign site visits (Sales Manager — SM-03)

View other executives' site visits

View team data / reports (Sales Manager)

CC team data

Partner info (name, code, commission) — hidden

Commission data — hidden

Booking creation — from lead detail (SE-02) only

CRM verify

Builder confirm

Delete site visits

Bulk actions — Phase 1

Real-time updates — manual refresh only

Escalate to City Admin (Sales Manager only)

5. LIST VIEW LAYOUT
text
┌──────────────────────────────────────────────────────────────────────┐
│  My Site Visits · Amit Kumar · Jaipur           [Export ▾]         │
├──────────────────────────────────────────────────────────────────────┤
│  QUICK PRESETS                                                       │
│  [Today (2)] [Upcoming 7 Days (5)] [All] [Completed (6)] [Cancelled] │
├──────────────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                                      │
│  ┌────────┬────────┬────────┬────────┬────────┬────────┐            │
│  │Total   │Sched.  │Completed│Cancelled│No-show │Resched.│            │
│  │ 13     │ 5      │  6      │  1      │  1      │  3     │            │
│  └────────┴────────┴────────┴────────┴────────┴────────┘            │
├──────────────────────────────────────────────────────────────────────┤
│  [Search________] [Status ▾] [Date Range ▾] [Project ▾]             │
│  [Reschedule Count ▾]  [List / Calendar ▾]                          │
├──────────────────────────────────────────────────────────────────────┤
│  ┌────────────┬──────────────┬────────────┬──────────┬──────┬──────┐│
│  │Code        │Customer      │Project     │Date/Time │Status│Count ││
│  ├────────────┼──────────────┼────────────┼──────────┼──────┼──────┤│
│  │SV-2026-0200│Rahul Sharma  │Green Valley│Dec 10    │✅ Comp│0     ││
│  │            │[📞] [→]      │A-101       │10:00 AM  │      │      ││
│  ├────────────┼──────────────┼────────────┼──────────┼──────┼──────┤│
│  │SV-2026-0205│Priya Singh   │Skyline     │Dec 25    │🟣 Sched│1    ││
│  │            │[📞] [✓] [↻] │B-205       │2:00 PM   │      │      ││
│  │            │[→]           │            │(Today)   │      │      ││
│  ├────────────┼──────────────┼────────────┼──────────┼──────┼──────┤│
│  │SV-2026-0206│Neha Gupta    │Skyline     │Dec 28    │🟣 Sched│0    ││
│  │            │[📞] [↻] [→]  │A-102       │11:00 AM  │      │      ││
│  └────────────┴──────────────┴────────────┴──────────┴──────┴──────┘│
│                                                                      │
│  ◀ 1 ▶   Showing 1–20 of 13        20 per page ▾                    │
└──────────────────────────────────────────────────────────────────────┘
Row actions:

📞 Call — opens call modal (same as SE-02)

✓ Mark Complete — only for scheduled

↻ Reschedule — only for scheduled

✕ Cancel — only for scheduled

→ View Detail — always

Scheduled rows: show action buttons inline
Completed/cancelled/no-show rows: no actions (view only)

6. CALENDAR VIEW (Optional Toggle)
text
┌──────────────────────────────────────────────────────────────────────┐
│  My Site Visits · Calendar View        [List / Calendar ▾]          │
├──────────────────────────────────────────────────────────────────────┤
│  ◀ December 2026 ▶                    [Today] [This Week]            │
├──────┬──────┬──────┬──────┬──────┬──────┬──────┐                    │
│ Sun  │ Mon  │ Tue  │ Wed  │ Thu  │ Fri  │ Sat  │                    │
├──────┼──────┼──────┼──────┼──────┼──────┼──────┤                    │
│ 1    │ 2    │ 3    │ 4    │ 5    │ 6    │ 7    │                    │
│      │      │      │      │      │      │      │                    │
├──────┼──────┼──────┼──────┼──────┼──────┼──────┤                    │
│ ...  │ ...  │ ...  │ ...  │ ...  │ ...  │ ...  │                    │
├──────┼──────┼──────┼──────┼──────┼──────┼──────┤                    │
│ 25   │ 26   │ 27   │ 28   │ 29   │ 30   │ 31   │                    │
│      │      │      │      │      │      │      │                    │
│      │🟣 SV- │      │🟣 SV- │      │      │      │                    │
│      │0205  │      │0206  │      │      │      │                    │
│      │2:00PM│      │11:00 │      │      │      │                    │
└──────┴──────┴──────┴──────┴──────┴──────┴──────┘                    │
Month view; click on day → filtered list

Colored dots for status (scheduled = purple, completed = green, cancelled = grey, no-show = orange)

Click on site visit → detail page

Click on empty day → "Schedule site visit" modal (if within allowed date range)

7. FILTERS
Filter	Type	Default	Notes
Search	Text	—	Site visit code, lead code, customer name, mobile, project
Status	Dropdown	All	Scheduled / Completed / Cancelled / No-show
Date Range	Preset + custom	This Month	Max 2 years
Project	Dropdown	All	Own site visits' projects
Reschedule Count	Dropdown	All	0 / 1–2 / 3–5
View Toggle	Button	List	List / Calendar
Quick Presets
Preset	Filter
Today	scheduled_date = CURRENT_DATE
Upcoming 7 Days	scheduled_date BETWEEN CURRENT_DATE + 1 AND CURRENT_DATE + 7
All	Default — all own site visits
Completed	status = 'completed'
Cancelled	status = 'cancelled'
URL Persistence
text
/crm/sales-executive/site-visits?status=scheduled&from=2026-12-01&to=2026-12-31&project_id=25&view=list
8. SITE VISIT DETAIL VIEW
URL: /crm/sales-executive/site-visits/:id

text
┌──────────────────────────────────────────────────────────────────────┐
│  ← Back to My Site Visits     SV-2026-0205 · Scheduled              │
├──────────────────────────────────────────────────────────────────────┤
│  SITE VISIT INFO                                                     │
│  ┌─────────────────────┬────────────────────────────────────┐       │
│  │ Site Visit Code     │ SV-2026-0205                        │       │
│  │ Scheduled Date      │ Dec 25, 2026 (Today)                │       │
│  │ Scheduled Time      │ 2:00 PM (2h away)                   │       │
│  │ Status              │ 🟣 Scheduled                        │       │
│  │ Reschedule Count    │ 1 (max 5)                           │       │
│  │ Created             │ Dec 20, 2026                        │       │
│  └─────────────────────┴────────────────────────────────────┘       │
├──────────────────────────────────────────────────────────────────────┤
│  LEAD & CUSTOMER                                                     │
│  ┌─────────────────────┬────────────────────────────────────┐       │
│  │ Lead Code           │ LEAD0501                            │       │
│  │ Customer            │ Priya Singh · 9876543210            │       │
│  │ Lead Status         │ 🟣 Site Visit Scheduled             │       │
│  │ Source              │ Partner                             │       │
│  │ Assigned To         │ You (Amit Kumar)                    │       │
│  └─────────────────────┴────────────────────────────────────┘       │
├──────────────────────────────────────────────────────────────────────┤
│  PROJECT & UNIT                                                      │
│  ┌─────────────────────┬────────────────────────────────────┐       │
│  │ Project             │ Skyline Towers                     │       │
│  │ Location            │ Ajmer Road, Jaipur                  │       │
│  │ Builder             │ ABC Developers                      │       │
│  │ Interested Unit     │ B-205 · 2 BHK · 1000 sqft          │       │
│  └─────────────────────┴────────────────────────────────────┘       │
├──────────────────────────────────────────────────────────────────────┤
│  ACTIONS                                                             │
│  [📞 Call Customer] [✓ Mark Complete] [↻ Reschedule] [✕ Cancel]     │
├──────────────────────────────────────────────────────────────────────┤
│  FEEDBACK / NOTES (if completed)                                     │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ Outcome: Customer liked the property                        │     │
│  │ Feedback: Customer liked B-205. Interested in 2 BHK.        │     │
│  │ Next Step: Create booking                                   │     │
│  └────────────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────────┘
Detail sections:

Site visit info — code, date, time, status, reschedule count, created

Lead & customer — lead code, customer, lead status, source (label), assigned to

Project & unit — project, location, builder, interested unit

Actions — Call, Mark Complete, Reschedule, Cancel (conditional on status)

Feedback / notes — shown if completed or cancelled

NOT shown:

Partner name/code (source label only)

Commission data

Internal admin notes

CC team's internal notes

Other executives' data

9. MODALS
9.1 Schedule Site Visit Modal (from List)
text
┌──────────────────────────────────────────────────┐
│  Schedule Site Visit                         ✕  │
├──────────────────────────────────────────────────┤
│  SELECT LEAD *                                    │
│  [Search lead by code / name / mobile...]        │
│    • LEAD0500 · Rahul Sharma · Green Valley      │
│    • LEAD0501 · Priya Singh · Skyline            │
│    • LEAD0502 · Neha Gupta · Skyline             │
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
Lead picker search:

Searches own sales-queue leads (status not terminal)

Shows: lead code, customer name, project

Limit: 20 results

Validation:

Lead required (must be own sales-queue lead)

Project required (default: lead's project; can change to another project in city)

Date: tomorrow to 30 days

Time: 9 AM–6 PM

No duplicate site visit (same lead + date + time)

No existing scheduled site visit for same lead + same date

9.2 Mark Complete Modal
text
┌──────────────────────────────────────────────────┐
│  Mark Site Visit Complete                    ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0205 · Priya Singh · B-205              │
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
│  │ Customer liked B-205. Interested in    │      │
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

site_visits.status = 'completed'

site_visits.feedback set

Lead status auto-updated:

Liked / Interested → site_visit_completed

Not interested → not_interested (reason required)

No-show → follow_up (lead status unchanged if other)

lead_status_history entry

If "Create booking" selected → redirect to lead detail with booking modal open (SE-02)

9.3 Reschedule Modal
text
┌──────────────────────────────────────────────────┐
│  Reschedule Site Visit                       ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0205 · Priya Singh                      │
│  Current: Dec 25, 2026 · 2:00 PM                 │
│  Reschedule count: 1 of 5                        │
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

Status = scheduled

New date/time: tomorrow to 30 days, 9 AM–6 PM

Reason required (10–500 chars)

Reschedule count < 5 (else 409)

No duplicate (same lead + new date + new time)

On success:

scheduled_date, scheduled_time updated

rescheduled_at, rescheduled_by, reschedule_reason set

reschedule_count incremented

Customer notified

Audit log

9.4 Cancel Modal
text
┌──────────────────────────────────────────────────┐
│  Cancel Site Visit                           ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0205 · Priya Singh                      │
│  Dec 25, 2026 · 2:00 PM                          │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Customer unavailable — requested cancellation  ]│
│  [                                               ]│
│                                                   │
│  ⚠️ This cannot be undone. Lead status will       │
│  remain unchanged unless you update it.          │
│                                                   │
│  [Keep Site Visit]  [Cancel Site Visit]          │
└──────────────────────────────────────────────────┘
Validation:

Site visit assigned to current executive

Status = scheduled

Reason required (10–500 chars)

On success:

site_visits.status = 'cancelled'

cancelled_at, cancelled_by, cancellation_reason set

Lead status unchanged (unless manually updated by user)

Customer notified

Audit log

9.5 Call Modal
Same as SE-02 — opens call modal from site visit row.

10. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/crm/sales-executive/site-visits	List (own site visits, filters + pagination)
2	GET	/api/crm/sales-executive/site-visits/:id	Site visit detail
3	POST	/api/crm/sales-executive/site-visits	Schedule new site visit
4	POST	/api/crm/sales-executive/site-visits/:id/complete	Mark complete
5	POST	/api/crm/sales-executive/site-visits/:id/reschedule	Reschedule
6	POST	/api/crm/sales-executive/site-visits/:id/cancel	Cancel
7	GET	/api/crm/sales-executive/site-visits/export	Excel export (own site visits)
8	GET	/api/crm/sales-executive/site-visits/filters	Filter options
9	GET	/api/crm/sales-executive/site-visits/calendar	Calendar data (month view)
10	GET	/api/crm/sales-executive/leads/search	Lead picker for schedule modal
Role Scoping
All endpoints auto-filtered by site_visits.assigned_sales_executive = currentUser.id + city_id = currentUser.city_id.

11. API DETAILS
11.1 GET /api/crm/sales-executive/site-visits — List
Query params:

text
?search=priya
&status=scheduled|completed|cancelled|no_show|all
&date_from=2026-12-01
&date_to=2026-12-31
&project_id=26
&reschedule_count=all|0|1-2|3-5
&preset=today|upcoming_7_days|all|completed|cancelled
&page=1&limit=20
&sort_by=scheduled_date|scheduled_time|created_at
&sort_order=asc|desc
Response:

json
{
  "data": [
    {
      "id": 205,
      "site_visit_code": "SV-2026-0205",
      "status": "scheduled",
      "status_display": "Scheduled",
      "scheduled_date": "2026-12-25",
      "scheduled_time": "14:00",
      "hours_until_visit": 2,
      "reschedule_count": 1,
      "lead": {
        "id": 501,
        "lead_code": "LEAD0501",
        "status": "site_visit_scheduled",
        "source_display": "Partner"
      },
      "customer": {
        "name": "Priya Singh",
        "mobile": "98765****1"
      },
      "project": {
        "id": 26,
        "name": "Skyline Towers"
      },
      "unit": {
        "unit_number": "B-205",
        "unit_type": "2 BHK"
      },
      "actions_available": {
        "can_call": true,
        "can_mark_complete": true,
        "can_reschedule": true,
        "can_cancel": true
      }
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 13,
    "total_pages": 1
  }
}
11.2 GET /api/crm/sales-executive/site-visits/:id — Detail
Role scoping: assigned_sales_executive = currentUser.id — else 403

Response:

json
{
  "id": 205,
  "site_visit_code": "SV-2026-0205",
  "status": "scheduled",
  "status_display": "Scheduled",
  "scheduled_date": "2026-12-25",
  "scheduled_time": "14:00",
  "hours_until_visit": 2,
  "reschedule_count": 1,
  "feedback": null,
  "outcome": null,
  "next_step": null,
  "created_at": "2026-12-20T10:00:00Z",

  "lead": {
    "id": 501,
    "lead_code": "LEAD0501",
    "status": "site_visit_scheduled",
    "status_display": "Site Visit Scheduled",
    "source": "partner",
    "source_display": "Partner"
  },

  "customer": {
    "id": 251,
    "name": "Priya Singh",
    "mobile": "9876543210",
    "email": "priya@example.com"
  },

  "project": {
    "id": 26,
    "name": "Skyline Towers",
    "location": "Ajmer Road, Jaipur",
    "builder": { "id": 1, "name": "ABC Developers" }
  },

  "unit": {
    "id": 2005,
    "unit_number": "B-205",
    "unit_type": "2 BHK",
    "area_sqft": 1000
  },

  "assigned_to": {
    "id": 30,
    "employee_code": "EMP0030",
    "name": "Amit Kumar"
  },

  "actions_available": {
    "can_call": true,
    "can_mark_complete": true,
    "can_reschedule": true,
    "can_cancel": true,
    "can_create_booking": false
  }
}
11.3 POST /api/crm/sales-executive/site-visits — Schedule New
Request:

json
{
  "lead_id": 502,
  "project_id": 26,
  "date": "2026-12-28",
  "time": "11:00",
  "notes": "Customer prefers morning visit"
}
Validation:

Lead must be own sales-queue lead

Lead not in terminal status

Project exists + in same city

Date: tomorrow to 30 days

Time: 9 AM–6 PM

No duplicate (same lead + date + time)

No existing scheduled site visit for same lead + same date

Success (201):

json
{
  "id": 206,
  "site_visit_code": "SV-2026-0206",
  "lead_id": 502,
  "project": { "id": 26, "name": "Skyline Towers" },
  "scheduled_date": "2026-12-28",
  "scheduled_time": "11:00",
  "status": "scheduled",
  "lead_status_updated_to": "site_visit_scheduled",
  "message": "Site visit scheduled for Dec 28, 11:00 AM. Customer notified."
}
11.4 POST /api/crm/sales-executive/site-visits/:id/complete
Request:

json
{
  "outcome": "liked_property",
  "feedback": "Customer liked B-205. Interested in 2 BHK with parking.",
  "next_step": "create_booking"
}
Validation:

Site visit assigned to current executive

Status = scheduled

Outcome required

Feedback required (10–1000 chars)

Next step: create_booking / schedule_followup / no_action

On success:

site_visits.status = 'completed'

Lead status auto-updated (liked/interested → site_visit_completed; not_interested → not_interested)

Audit log

If next_step = 'create_booking' → response includes redirect_url: /crm/sales-executive/leads/:leadId?open_booking=true

Response:

json
{
  "site_visit_id": 205,
  "status": "completed",
  "lead_status_updated_to": "site_visit_completed",
  "next_step": "create_booking",
  "redirect_url": "/crm/sales-executive/leads/501?open_booking=true",
  "message": "Site visit completed. Customer liked the property."
}
11.5 POST /api/crm/sales-executive/site-visits/:id/reschedule
Request:

json
{
  "date": "2026-12-30",
  "time": "15:00",
  "reason": "Customer requested change"
}
Validation:

Site visit assigned to current executive

Status = scheduled

Date future, 9 AM–6 PM

Reason required (10–500 chars)

Reschedule count < 5

Response:

json
{
  "site_visit_id": 205,
  "from_date": "2026-12-25",
  "to_date": "2026-12-30",
  "from_time": "14:00",
  "to_time": "15:00",
  "reschedule_count": 2,
  "message": "Site visit rescheduled. Customer notified."
}
11.6 POST /api/crm/sales-executive/site-visits/:id/cancel
Request:

json
{
  "reason": "Customer unavailable — requested cancellation"
}
Validation:

Site visit assigned to current executive

Status = scheduled

Reason required (10–500 chars)

Response:

json
{
  "site_visit_id": 205,
  "status": "cancelled",
  "cancelled_at": "2026-12-25T10:00:00Z",
  "message": "Site visit cancelled. Customer notified."
}
11.7 GET /api/crm/sales-executive/site-visits/export
Query params: same as list

Response: Excel file
Filename: MySiteVisits_Sales_Jaipur_2026-12-25.xlsx

Columns: Site Visit Code, Customer, Mobile, Lead Code, Project, Unit, Scheduled Date, Scheduled Time, Status, Reschedule Count, Feedback

11.8 GET /api/crm/sales-executive/site-visits/filters
Response:

json
{
  "statuses": [
    { "value": "scheduled", "label": "Scheduled" },
    { "value": "completed", "label": "Completed" },
    { "value": "cancelled", "label": "Cancelled" },
    { "value": "no_show", "label": "No-show" }
  ],
  "projects": [
    { "id": 25, "name": "Green Valley Residency" },
    { "id": 26, "name": "Skyline Towers" }
  ],
  "reschedule_options": [
    { "value": "0", "label": "0 reschedules" },
    { "value": "1-2", "label": "1–2 reschedules" },
    { "value": "3-5", "label": "3–5 reschedules" }
  ],
  "presets": [
    { "value": "today", "label": "Today" },
    { "value": "upcoming_7_days", "label": "Upcoming 7 Days" },
    { "value": "all", "label": "All" },
    { "value": "completed", "label": "Completed" },
    { "value": "cancelled", "label": "Cancelled" }
  ]
}
11.9 GET /api/crm/sales-executive/site-visits/calendar
Query params:

text
?month=2026-12
Response:

json
{
  "month": "2026-12",
  "days": [
    {
      "date": "2026-12-25",
      "site_visits": [
        {
          "id": 205,
          "site_visit_code": "SV-2026-0205",
          "scheduled_time": "14:00",
          "status": "scheduled",
          "customer_name": "Priya Singh",
          "project_name": "Skyline Towers"
        }
      ]
    }
  ]
}
11.10 GET /api/crm/sales-executive/leads/search
Query params:

text
?q=priya&limit=20
Response:

json
{
  "leads": [
    {
      "id": 501,
      "lead_code": "LEAD0501",
      "customer_name": "Priya Singh",
      "customer_mobile": "98765****1",
      "project_name": "Skyline Towers",
      "status": "site_visit_scheduled"
    }
  ]
}
Scope: Own sales-queue leads, not in terminal status.

12. FRONTEND SCREENS
Screen 1: Site Visits List
URL: /crm/sales-executive/site-visits

Features:

KPI mini cards (total, scheduled, completed, cancelled, no-show, reschedule count)

Quick presets (Today, Upcoming 7 Days, All, Completed, Cancelled)

Filters (search, status, date range, project, reschedule count)

View toggle (List / Calendar)

Table with actions per row

Pagination (20/page)

Export dropdown

Screen 2: Site Visit Detail
URL: /crm/sales-executive/site-visits/:id

Features:

Site visit info

Lead & customer

Project & unit

Actions (Call, Mark Complete, Reschedule, Cancel)

Feedback / notes (if completed)

Screen 3: Schedule Site Visit Modal
Lead picker (search + select)

Project (default: lead's project)

Date + time picker

Notes

Screen 4: Mark Complete Modal
Outcome radio

Feedback textarea

Next step radio

Screen 5: Reschedule Modal
New date + time

Reason

Reschedule count display

Screen 6: Cancel Modal
Reason

Warning message

Screen 7: Call Modal
Same as SE-02.

Screen 8: Calendar View
Month navigation

Site visit dots on days

Click day → filtered list

Click site visit → detail

Click empty day → schedule modal (if within date range)

13. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own site visits	Backend middleware
BR-2	Only assigned_sales_executive = currentUser.id + same city visible	Backend scope
BR-3	No team data visible	Backend filter
BR-4	No reassign / no assignment control	No endpoint
BR-5	No delete	No endpoint
BR-6	No bulk actions	No endpoint (Phase 1)
BR-7	Partner info hidden — source label only ("Partner")	Backend filter
BR-8	Commission hidden	Backend filter
BR-9	CC team data hidden	Backend filter
BR-10	Schedule new site visit — own sales-queue leads only	Backend validation
BR-11	Schedule date: tomorrow to 30 days	Validation
BR-12	Schedule time: 9 AM–6 PM	Validation
BR-13	Duplicate site visit (same lead + date + time) → 409	Backend
BR-14	Schedule → lead status auto-updated to site_visit_scheduled	Backend
BR-15	Mark complete — only scheduled site visits	Backend (409)
BR-16	Mark complete — outcome + feedback required	Validation
BR-17	Mark complete → lead status auto-updated based on outcome	Backend
BR-18	Mark complete with next_step = create_booking → redirect to lead detail	Backend response
BR-19	Reschedule — only scheduled site visits	Backend (409)
BR-20	Reschedule — max 5	Backend (409)
BR-21	Reschedule — reason required	Validation
BR-22	Reschedule → customer notified	Backend
BR-23	Cancel — only scheduled site visits	Backend (409)
BR-24	Cancel — reason required	Validation
BR-25	Cancel → lead status unchanged	Backend
BR-26	Completed/cancelled site visits — no actions	Backend (409 on action)
BR-27	Cross-executive access blocked (403)	Backend scope
BR-28	Cross-city access blocked (403)	Backend scope
BR-29	Excel export filtered (own site visits)	Backend
BR-30	Audit log all writes	audit_logs
BR-31	Views not logged	No audit on read
BR-32	Calendar view — month data only	Backend
BR-33	Lead picker — own sales-queue leads, non-terminal	Backend
BR-34	Pagination 20/page, newest first (list)	Backend
BR-35	Date range max 2 years	Validation
14. AUDIT LOG EVENTS
Event	entity_type	action
Site visit scheduled	site_visit	create
Site visit completed	site_visit	complete
Site visit rescheduled	site_visit	reschedule
Site visit cancelled	site_visit	cancel
Site visit exported	report_export	export
Site visit viewed	❌	Not logged
15. UI STATES
Loading States
KPI cards skeleton

Table skeleton

Detail page skeleton

Calendar skeleton

Modal loading

Complete/reschedule/cancel spinner

Export spinner

Empty States
State	Display
No site visits	"No site visits scheduled yet. Schedule your first site visit."
No filter results	"No site visits found matching filters" + "Clear Filters"
No today's site visits	"No site visits scheduled for today. 🎉"
No upcoming site visits	"No upcoming site visits in next 7 days."
No completed site visits	"No completed site visits yet."
No cancelled site visits	"No cancelled site visits."
No feedback (completed)	"No feedback recorded."
Error States
API error → toast + retry

409 (duplicate site visit) → modal with message

409 (max reschedule) → modal with message

409 (terminal status) → modal with message

403 (cross-executive) → "You don't have access"

404 → not found

Validation error → inline

Success States
Site visit scheduled → toast "Site visit scheduled. Customer notified."

Site visit completed → toast "Site visit completed."

Site visit rescheduled → toast "Site visit rescheduled. Customer notified."

Site visit cancelled → toast "Site visit cancelled. Customer notified."

Export → auto-download + toast

16. ACCEPTANCE CRITERIA
List View
☐ List loads with filters + pagination

☐ Only own site visits visible

☐ KPI mini cards correct

☐ Quick presets work (Today, Upcoming 7 Days, All, Completed, Cancelled)

☐ Search by site visit code, lead code, customer name, mobile, project

☐ All filters work (status, date range, project, reschedule count)

☐ Call, Mark Complete, Reschedule, Cancel buttons per row (conditional)

☐ Row click → detail page

☐ Pagination 20/page

☐ Excel export works (own site visits)

☐ View toggle (List / Calendar) works

Calendar View
☐ Month navigation works

☐ Site visit dots shown on days

☐ Click day → filtered list

☐ Click site visit → detail

☐ Click empty day → schedule modal (if within date range)

Site Visit Detail
☐ Detail loads with all sections

☐ Actions conditional on status

☐ Feedback shown if completed

☐ No partner info, no commission visible

☐ Back to list works

Schedule New Site Visit
☐ Modal opens from list

☐ Lead picker search works (own sales-queue leads)

☐ Project dropdown works (default: lead's project)

☐ Date + time picker works

☐ Validation (future, 30 days max, 9 AM–6 PM)

☐ Duplicate check (same lead + date + time)

☐ Confirm → site visit created + lead status updated + customer notified

☐ Audit log created

Mark Complete
☐ Modal opens from list or detail

☐ Outcome selection works

☐ Feedback required

☐ Next step selection works

☐ Confirm → status completed + lead status updated

☐ If "Create booking" → redirect to lead detail with booking modal

☐ Audit log created

Reschedule
☐ Modal opens from list or detail

☐ New date + time picker works

☐ Reason required

☐ Reschedule count display + limit enforced

☐ Confirm → rescheduled + customer notified

☐ Audit log created

Cancel
☐ Modal opens from list or detail

☐ Reason required

☐ Confirm → cancelled + customer notified

☐ Lead status unchanged

☐ Audit log created

Security
☐ Cross-executive access blocked (403)

☐ Cross-city access blocked (403)

☐ Cannot reassign

☐ Cannot delete

☐ Cannot bulk

☐ Partner info hidden

☐ Commission hidden

☐ CC team data hidden

General
☐ Data auto-scoped to own site visits

☐ Audit log on all writes

☐ Views not logged

☐ Empty / error / loading states

☐ Responsive (desktop + tablet)

☐ Currency INR, timezone IST

17. IMPLEMENTATION CHECKLIST
Backend
☐ GET /api/crm/sales-executive/site-visits — list (own site visits, filters, pagination)

☐ GET /api/crm/sales-executive/site-visits/:id — detail

☐ POST /api/crm/sales-executive/site-visits — schedule new

☐ POST /api/crm/sales-executive/site-visits/:id/complete

☐ POST /api/crm/sales-executive/site-visits/:id/reschedule

☐ POST /api/crm/sales-executive/site-visits/:id/cancel

☐ GET /api/crm/sales-executive/site-visits/export — Excel

☐ GET /api/crm/sales-executive/site-visits/filters

☐ GET /api/crm/sales-executive/site-visits/calendar

☐ GET /api/crm/sales-executive/leads/search

☐ Sales Executive scope middleware (own site visits + own city)

☐ Schedule validation (lead scope, date, time, duplicate)

☐ Complete transaction (status + lead status + audit)

☐ Reschedule validation (max 5, reason, duplicate)

☐ Cancel validation (reason, status)

☐ Lead status auto-update logic (schedule/complete)

☐ Calendar month aggregation

☐ Lead picker search (own sales-queue, non-terminal)

☐ Data filtering (partner info, commission, CC team data hidden)

☐ Cross-executive / cross-city block check

☐ Audit log integration

☐ Redis cache (list 60s, detail 60s, calendar 5m)

Frontend
☐ Site visits list page

☐ KPI mini cards

☐ Quick presets

☐ Filters (search, status, date, project, reschedule count)

☐ View toggle (List / Calendar)

☐ Table with conditional row actions

☐ Pagination

☐ Export dropdown

☐ Site visit detail page

☐ Header + sections + conditional action buttons

☐ Feedback section (if completed)

☐ Calendar view component

☐ Schedule site visit modal (lead picker + project + date + time)

☐ Mark complete modal

☐ Reschedule modal

☐ Cancel modal

☐ Call modal (from list row)

☐ Loading skeletons

☐ Empty states

☐ Error states + retry

☐ Toast notifications

☐ Responsive layout

RESPONSIBILITY-SE-03 — My Site Visits (Sales Executive)
Sequence: SE-03 (Sales Executive #3)
Role: Sales Executive (internal — created by City Admin under Sales Manager)
Depends on: #1 Auth, SE-01 Dashboard, SE-02 My Leads, CA-04 Site Visits, #17 Leads Management
Blocks: Sales Executive site visit operations — scheduling, completion, reschedule, cancel

1. OVERVIEW
Sales Executive ka dedicated site visit management screen — apne sabhi site visits ko ek jagah dekhna, manage karna, aur complete karna. SE-01 dashboard "today's site visits" dikhata hai, SE-02 lead detail ke andar site visit tab hai, lekin SE-03 full site visit lifecycle handle karta hai — list, detail, schedule, complete, reschedule, cancel.

Core principle:

Auto-scoped to own site visits — site_visits.assigned_sales_executive = currentUser.id

Own city only

Full lifecycle — schedule → complete / reschedule / cancel

Actionable list — one-click complete, call, reschedule

Detail page — full site visit context + lead + customer + project

Quick schedule — from list screen (lead picker)

No team data — individual contributor

No reassign — Sales Manager only

No CRM verify — City Admin / Super Admin only

No builder confirm — Builder Portal only

No partner info — source label only ("Partner")

No commission — hidden

What Sales Executive does:

View my site visits list (filters + pagination)

View site visit detail (full context)

Schedule new site visit (from list — lead picker)

Mark site visit complete (with feedback + outcome)

Reschedule site visit (own only, before completion)

Cancel site visit (own only, before completion)

Call customer (from site visit row)

View site visit history (completed, cancelled, no-show)

Today's site visits quick filter

Upcoming site visits (next 7 days)

Export (own site visits — Excel)

What Sales Executive does NOT do:

See other executives' site visits

Reassign site visits (Sales Manager — SM-03)

View team performance

View reports (Sales Manager — SM-06)

View CC team data

View partner info (name/code) — source label only

View builder commission / partner commission

CRM verify bookings

Builder confirm bookings

Create booking — from lead detail (SE-02) only

Delete site visit

Bulk actions — Phase 1

Escalate to City Admin (Sales Manager only)

2. PREREQUISITES
□ #1 Auth complete — Sales Executive login
□ SE-01 Dashboard complete — KPI patterns, today's site visits
□ SE-02 My Leads complete — lead detail, call logging, site visit schedule/complete
□ CA-04 Site Visits complete — site visit schema + workflow
□ #17 Leads Management complete — lead schema, statuses
□ Phase 1 base tables: site_visits, leads, lead_assignments, lead_status_history, customers, projects, units, users, cities, audit_logs
□ site_visits has: lead_id, project_id, scheduled_date, scheduled_time, assigned_sales_executive, status, feedback, reschedule_count, rescheduled_at, rescheduled_by, cancelled_at, cancelled_by, cancellation_reason
□ site_visits.status enum: scheduled, completed, cancelled, no_show
□ Settings: site_visit.max_reschedule_count (5), site_visit.booking_hours (9 AM–6 PM), site_visit.date_range_days (30)
□ Redis cache configured
3. CONFIRMED DECISIONS
#	Decision	Value
D-1	Data scope	Own site visits only (assigned_sales_executive = currentUser.id)
D-2	View modes	List view (default) + Calendar view (toggle, optional)
D-3	List default	Newest first, 20/page
D-4	Filters	Search, status, date range, project, reschedule count
D-5	Date range	Default: this month; max 2 years
D-6	Today's filter	Quick preset "Today"
D-7	Upcoming filter	Quick preset "Next 7 days"
D-8	Schedule new	✅ Allowed — from list (lead picker modal)
D-9	Mark complete	✅ Allowed — with feedback + outcome
D-10	Reschedule	✅ Allowed — own only, before completion, max 5
D-11	Cancel	✅ Allowed — own only, before completion, reason required
D-12	Call customer	✅ Allowed — from list row
D-13	Reschedule after completion	❌ Not allowed
D-14	Cancel after completion	❌ Not allowed
D-15	Reassign	❌ Not allowed (Sales Manager — SM-03)
D-16	Delete	❌ Not allowed
D-17	Bulk actions	❌ Phase 1
D-18	Export	✅ Excel only (own site visits)
D-19	Pagination	20/page, newest first
D-20	Detail page	Separate page (not modal)
D-21	Partner info	❌ Hidden — source label only ("Partner")
D-22	Commission data	❌ Hidden
D-23	CC team data	❌ Hidden
D-24	Calendar view	Optional toggle — month/week view
D-25	Auto-status on completion	Auto-update (liked/interested → site_visit_completed; not interested → not_interested)
D-26	Auto-status on schedule	Auto-update lead status → site_visit_scheduled
D-27	Auto-status on cancel	Lead status unchanged (unless cancelled for reason)
D-28	Cross-executive access	❌ Blocked (403)
D-29	Cross-city access	❌ Blocked (403)
D-30	Audit log	All schedule, complete, reschedule, cancel logged
D-31	Booking from site visit	❌ Not directly — must go via lead detail (SE-02)
D-32	Reschedule count	Shown in list + detail
D-33	No-show	Can be marked complete with outcome = no-show
D-34	Tomorrow+ scheduling	Date: tomorrow to 30 days
D-35	Time window	9 AM–6 PM
D-36	Duplicate check	Same lead + same date + same time → blocked
4. SCOPE
✅ IN SCOPE
My Site Visits list — filters + pagination

Today's site visits quick preset

Upcoming site visits (next 7 days) quick preset

Site visit detail — full context + lead + customer + project

Schedule new site visit — lead picker modal

Mark complete — outcome + feedback + next step

Reschedule — own scheduled site visits only (max 5)

Cancel — own scheduled site visits only (reason required)

Call customer — from list row

Calendar view (optional toggle) — month view

Filters (search, status, date range, project, reschedule count)

Excel export (own site visits)

Audit log

No-show handling — mark complete with outcome = no-show

❌ OUT OF SCOPE
Reassign site visits (Sales Manager — SM-03)

View other executives' site visits

View team data / reports (Sales Manager)

CC team data

Partner info (name, code, commission) — hidden

Commission data — hidden

Booking creation — from lead detail (SE-02) only

CRM verify

Builder confirm

Delete site visits

Bulk actions — Phase 1

Real-time updates — manual refresh only

Escalate to City Admin (Sales Manager only)

5. LIST VIEW LAYOUT
text
┌──────────────────────────────────────────────────────────────────────┐
│  My Site Visits · Amit Kumar · Jaipur           [Export ▾]         │
├──────────────────────────────────────────────────────────────────────┤
│  QUICK PRESETS                                                       │
│  [Today (2)] [Upcoming 7 Days (5)] [All] [Completed (6)] [Cancelled] │
├──────────────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                                      │
│  ┌────────┬────────┬────────┬────────┬────────┬────────┐            │
│  │Total   │Sched.  │Completed│Cancelled│No-show │Resched.│            │
│  │ 13     │ 5      │  6      │  1      │  1      │  3     │            │
│  └────────┴────────┴────────┴────────┴────────┴────────┘            │
├──────────────────────────────────────────────────────────────────────┤
│  [Search________] [Status ▾] [Date Range ▾] [Project ▾]             │
│  [Reschedule Count ▾]  [List / Calendar ▾]                          │
├──────────────────────────────────────────────────────────────────────┤
│  ┌────────────┬──────────────┬────────────┬──────────┬──────┬──────┐│
│  │Code        │Customer      │Project     │Date/Time │Status│Count ││
│  ├────────────┼──────────────┼────────────┼──────────┼──────┼──────┤│
│  │SV-2026-0200│Rahul Sharma  │Green Valley│Dec 10    │✅ Comp│0     ││
│  │            │[📞] [→]      │A-101       │10:00 AM  │      │      ││
│  ├────────────┼──────────────┼────────────┼──────────┼──────┼──────┤│
│  │SV-2026-0205│Priya Singh   │Skyline     │Dec 25    │🟣 Sched│1    ││
│  │            │[📞] [✓] [↻] │B-205       │2:00 PM   │      │      ││
│  │            │[→]           │            │(Today)   │      │      ││
│  ├────────────┼──────────────┼────────────┼──────────┼──────┼──────┤│
│  │SV-2026-0206│Neha Gupta    │Skyline     │Dec 28    │🟣 Sched│0    ││
│  │            │[📞] [↻] [→]  │A-102       │11:00 AM  │      │      ││
│  └────────────┴──────────────┴────────────┴──────────┴──────┴──────┘│
│                                                                      │
│  ◀ 1 ▶   Showing 1–20 of 13        20 per page ▾                    │
└──────────────────────────────────────────────────────────────────────┘
Row actions:

📞 Call — opens call modal (same as SE-02)

✓ Mark Complete — only for scheduled

↻ Reschedule — only for scheduled

✕ Cancel — only for scheduled

→ View Detail — always

Scheduled rows: show action buttons inline
Completed/cancelled/no-show rows: no actions (view only)

6. CALENDAR VIEW (Optional Toggle)
text
┌──────────────────────────────────────────────────────────────────────┐
│  My Site Visits · Calendar View        [List / Calendar ▾]          │
├──────────────────────────────────────────────────────────────────────┤
│  ◀ December 2026 ▶                    [Today] [This Week]            │
├──────┬──────┬──────┬──────┬──────┬──────┬──────┐                    │
│ Sun  │ Mon  │ Tue  │ Wed  │ Thu  │ Fri  │ Sat  │                    │
├──────┼──────┼──────┼──────┼──────┼──────┼──────┤                    │
│ 1    │ 2    │ 3    │ 4    │ 5    │ 6    │ 7    │                    │
│      │      │      │      │      │      │      │                    │
├──────┼──────┼──────┼──────┼──────┼──────┼──────┤                    │
│ ...  │ ...  │ ...  │ ...  │ ...  │ ...  │ ...  │                    │
├──────┼──────┼──────┼──────┼──────┼──────┼──────┤                    │
│ 25   │ 26   │ 27   │ 28   │ 29   │ 30   │ 31   │                    │
│      │      │      │      │      │      │      │                    │
│      │🟣 SV- │      │🟣 SV- │      │      │      │                    │
│      │0205  │      │0206  │      │      │      │                    │
│      │2:00PM│      │11:00 │      │      │      │                    │
└──────┴──────┴──────┴──────┴──────┴──────┴──────┘                    │
Month view; click on day → filtered list

Colored dots for status (scheduled = purple, completed = green, cancelled = grey, no-show = orange)

Click on site visit → detail page

Click on empty day → "Schedule site visit" modal (if within allowed date range)

7. FILTERS
Filter	Type	Default	Notes
Search	Text	—	Site visit code, lead code, customer name, mobile, project
Status	Dropdown	All	Scheduled / Completed / Cancelled / No-show
Date Range	Preset + custom	This Month	Max 2 years
Project	Dropdown	All	Own site visits' projects
Reschedule Count	Dropdown	All	0 / 1–2 / 3–5
View Toggle	Button	List	List / Calendar
Quick Presets
Preset	Filter
Today	scheduled_date = CURRENT_DATE
Upcoming 7 Days	scheduled_date BETWEEN CURRENT_DATE + 1 AND CURRENT_DATE + 7
All	Default — all own site visits
Completed	status = 'completed'
Cancelled	status = 'cancelled'
URL Persistence
text
/crm/sales-executive/site-visits?status=scheduled&from=2026-12-01&to=2026-12-31&project_id=25&view=list
8. SITE VISIT DETAIL VIEW
URL: /crm/sales-executive/site-visits/:id

text
┌──────────────────────────────────────────────────────────────────────┐
│  ← Back to My Site Visits     SV-2026-0205 · Scheduled              │
├──────────────────────────────────────────────────────────────────────┤
│  SITE VISIT INFO                                                     │
│  ┌─────────────────────┬────────────────────────────────────┐       │
│  │ Site Visit Code     │ SV-2026-0205                        │       │
│  │ Scheduled Date      │ Dec 25, 2026 (Today)                │       │
│  │ Scheduled Time      │ 2:00 PM (2h away)                   │       │
│  │ Status              │ 🟣 Scheduled                        │       │
│  │ Reschedule Count    │ 1 (max 5)                           │       │
│  │ Created             │ Dec 20, 2026                        │       │
│  └─────────────────────┴────────────────────────────────────┘       │
├──────────────────────────────────────────────────────────────────────┤
│  LEAD & CUSTOMER                                                     │
│  ┌─────────────────────┬────────────────────────────────────┐       │
│  │ Lead Code           │ LEAD0501                            │       │
│  │ Customer            │ Priya Singh · 9876543210            │       │
│  │ Lead Status         │ 🟣 Site Visit Scheduled             │       │
│  │ Source              │ Partner                             │       │
│  │ Assigned To         │ You (Amit Kumar)                    │       │
│  └─────────────────────┴────────────────────────────────────┘       │
├──────────────────────────────────────────────────────────────────────┤
│  PROJECT & UNIT                                                      │
│  ┌─────────────────────┬────────────────────────────────────┐       │
│  │ Project             │ Skyline Towers                     │       │
│  │ Location            │ Ajmer Road, Jaipur                  │       │
│  │ Builder             │ ABC Developers                      │       │
│  │ Interested Unit     │ B-205 · 2 BHK · 1000 sqft          │       │
│  └─────────────────────┴────────────────────────────────────┘       │
├──────────────────────────────────────────────────────────────────────┤
│  ACTIONS                                                             │
│  [📞 Call Customer] [✓ Mark Complete] [↻ Reschedule] [✕ Cancel]     │
├──────────────────────────────────────────────────────────────────────┤
│  FEEDBACK / NOTES (if completed)                                     │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ Outcome: Customer liked the property                        │     │
│  │ Feedback: Customer liked B-205. Interested in 2 BHK.        │     │
│  │ Next Step: Create booking                                   │     │
│  └────────────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────────┘
Detail sections:

Site visit info — code, date, time, status, reschedule count, created

Lead & customer — lead code, customer, lead status, source (label), assigned to

Project & unit — project, location, builder, interested unit

Actions — Call, Mark Complete, Reschedule, Cancel (conditional on status)

Feedback / notes — shown if completed or cancelled

NOT shown:

Partner name/code (source label only)

Commission data

Internal admin notes

CC team's internal notes

Other executives' data

9. MODALS
9.1 Schedule Site Visit Modal (from List)
text
┌──────────────────────────────────────────────────┐
│  Schedule Site Visit                         ✕  │
├──────────────────────────────────────────────────┤
│  SELECT LEAD *                                    │
│  [Search lead by code / name / mobile...]        │
│    • LEAD0500 · Rahul Sharma · Green Valley      │
│    • LEAD0501 · Priya Singh · Skyline            │
│    • LEAD0502 · Neha Gupta · Skyline             │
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
Lead picker search:

Searches own sales-queue leads (status not terminal)

Shows: lead code, customer name, project

Limit: 20 results

Validation:

Lead required (must be own sales-queue lead)

Project required (default: lead's project; can change to another project in city)

Date: tomorrow to 30 days

Time: 9 AM–6 PM

No duplicate site visit (same lead + date + time)

No existing scheduled site visit for same lead + same date

9.2 Mark Complete Modal
text
┌──────────────────────────────────────────────────┐
│  Mark Site Visit Complete                    ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0205 · Priya Singh · B-205              │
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
│  │ Customer liked B-205. Interested in    │      │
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

site_visits.status = 'completed'

site_visits.feedback set

Lead status auto-updated:

Liked / Interested → site_visit_completed

Not interested → not_interested (reason required)

No-show → follow_up (lead status unchanged if other)

lead_status_history entry

If "Create booking" selected → redirect to lead detail with booking modal open (SE-02)

9.3 Reschedule Modal
text
┌──────────────────────────────────────────────────┐
│  Reschedule Site Visit                       ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0205 · Priya Singh                      │
│  Current: Dec 25, 2026 · 2:00 PM                 │
│  Reschedule count: 1 of 5                        │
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

Status = scheduled

New date/time: tomorrow to 30 days, 9 AM–6 PM

Reason required (10–500 chars)

Reschedule count < 5 (else 409)

No duplicate (same lead + new date + new time)

On success:

scheduled_date, scheduled_time updated

rescheduled_at, rescheduled_by, reschedule_reason set

reschedule_count incremented

Customer notified

Audit log

9.4 Cancel Modal
text
┌──────────────────────────────────────────────────┐
│  Cancel Site Visit                           ✕  │
├──────────────────────────────────────────────────┤
│  SV-2026-0205 · Priya Singh                      │
│  Dec 25, 2026 · 2:00 PM                          │
│                                                   │
│  Reason * (10–500 chars)                          │
│  [Customer unavailable — requested cancellation  ]│
│  [                                               ]│
│                                                   │
│  ⚠️ This cannot be undone. Lead status will       │
│  remain unchanged unless you update it.          │
│                                                   │
│  [Keep Site Visit]  [Cancel Site Visit]          │
└──────────────────────────────────────────────────┘
Validation:

Site visit assigned to current executive

Status = scheduled

Reason required (10–500 chars)

On success:

site_visits.status = 'cancelled'

cancelled_at, cancelled_by, cancellation_reason set

Lead status unchanged (unless manually updated by user)

Customer notified

Audit log

9.5 Call Modal
Same as SE-02 — opens call modal from site visit row.

10. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/crm/sales-executive/site-visits	List (own site visits, filters + pagination)
2	GET	/api/crm/sales-executive/site-visits/:id	Site visit detail
3	POST	/api/crm/sales-executive/site-visits	Schedule new site visit
4	POST	/api/crm/sales-executive/site-visits/:id/complete	Mark complete
5	POST	/api/crm/sales-executive/site-visits/:id/reschedule	Reschedule
6	POST	/api/crm/sales-executive/site-visits/:id/cancel	Cancel
7	GET	/api/crm/sales-executive/site-visits/export	Excel export (own site visits)
8	GET	/api/crm/sales-executive/site-visits/filters	Filter options
9	GET	/api/crm/sales-executive/site-visits/calendar	Calendar data (month view)
10	GET	/api/crm/sales-executive/leads/search	Lead picker for schedule modal
Role Scoping
All endpoints auto-filtered by site_visits.assigned_sales_executive = currentUser.id + city_id = currentUser.city_id.

11. API DETAILS
11.1 GET /api/crm/sales-executive/site-visits — List
Query params:

text
?search=priya
&status=scheduled|completed|cancelled|no_show|all
&date_from=2026-12-01
&date_to=2026-12-31
&project_id=26
&reschedule_count=all|0|1-2|3-5
&preset=today|upcoming_7_days|all|completed|cancelled
&page=1&limit=20
&sort_by=scheduled_date|scheduled_time|created_at
&sort_order=asc|desc
Response:

json
{
  "data": [
    {
      "id": 205,
      "site_visit_code": "SV-2026-0205",
      "status": "scheduled",
      "status_display": "Scheduled",
      "scheduled_date": "2026-12-25",
      "scheduled_time": "14:00",
      "hours_until_visit": 2,
      "reschedule_count": 1,
      "lead": {
        "id": 501,
        "lead_code": "LEAD0501",
        "status": "site_visit_scheduled",
        "source_display": "Partner"
      },
      "customer": {
        "name": "Priya Singh",
        "mobile": "98765****1"
      },
      "project": {
        "id": 26,
        "name": "Skyline Towers"
      },
      "unit": {
        "unit_number": "B-205",
        "unit_type": "2 BHK"
      },
      "actions_available": {
        "can_call": true,
        "can_mark_complete": true,
        "can_reschedule": true,
        "can_cancel": true
      }
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 13,
    "total_pages": 1
  }
}
11.2 GET /api/crm/sales-executive/site-visits/:id — Detail
Role scoping: assigned_sales_executive = currentUser.id — else 403

Response:

json
{
  "id": 205,
  "site_visit_code": "SV-2026-0205",
  "status": "scheduled",
  "status_display": "Scheduled",
  "scheduled_date": "2026-12-25",
  "scheduled_time": "14:00",
  "hours_until_visit": 2,
  "reschedule_count": 1,
  "feedback": null,
  "outcome": null,
  "next_step": null,
  "created_at": "2026-12-20T10:00:00Z",

  "lead": {
    "id": 501,
    "lead_code": "LEAD0501",
    "status": "site_visit_scheduled",
    "status_display": "Site Visit Scheduled",
    "source": "partner",
    "source_display": "Partner"
  },

  "customer": {
    "id": 251,
    "name": "Priya Singh",
    "mobile": "9876543210",
    "email": "priya@example.com"
  },

  "project": {
    "id": 26,
    "name": "Skyline Towers",
    "location": "Ajmer Road, Jaipur",
    "builder": { "id": 1, "name": "ABC Developers" }
  },

  "unit": {
    "id": 2005,
    "unit_number": "B-205",
    "unit_type": "2 BHK",
    "area_sqft": 1000
  },

  "assigned_to": {
    "id": 30,
    "employee_code": "EMP0030",
    "name": "Amit Kumar"
  },

  "actions_available": {
    "can_call": true,
    "can_mark_complete": true,
    "can_reschedule": true,
    "can_cancel": true,
    "can_create_booking": false
  }
}
11.3 POST /api/crm/sales-executive/site-visits — Schedule New
Request:

json
{
  "lead_id": 502,
  "project_id": 26,
  "date": "2026-12-28",
  "time": "11:00",
  "notes": "Customer prefers morning visit"
}
Validation:

Lead must be own sales-queue lead

Lead not in terminal status

Project exists + in same city

Date: tomorrow to 30 days

Time: 9 AM–6 PM

No duplicate (same lead + date + time)

No existing scheduled site visit for same lead + same date

Success (201):

json
{
  "id": 206,
  "site_visit_code": "SV-2026-0206",
  "lead_id": 502,
  "project": { "id": 26, "name": "Skyline Towers" },
  "scheduled_date": "2026-12-28",
  "scheduled_time": "11:00",
  "status": "scheduled",
  "lead_status_updated_to": "site_visit_scheduled",
  "message": "Site visit scheduled for Dec 28, 11:00 AM. Customer notified."
}
11.4 POST /api/crm/sales-executive/site-visits/:id/complete
Request:

json
{
  "outcome": "liked_property",
  "feedback": "Customer liked B-205. Interested in 2 BHK with parking.",
  "next_step": "create_booking"
}
Validation:

Site visit assigned to current executive

Status = scheduled

Outcome required

Feedback required (10–1000 chars)

Next step: create_booking / schedule_followup / no_action

On success:

site_visits.status = 'completed'

Lead status auto-updated (liked/interested → site_visit_completed; not_interested → not_interested)

Audit log

If next_step = 'create_booking' → response includes redirect_url: /crm/sales-executive/leads/:leadId?open_booking=true

Response:

json
{
  "site_visit_id": 205,
  "status": "completed",
  "lead_status_updated_to": "site_visit_completed",
  "next_step": "create_booking",
  "redirect_url": "/crm/sales-executive/leads/501?open_booking=true",
  "message": "Site visit completed. Customer liked the property."
}
11.5 POST /api/crm/sales-executive/site-visits/:id/reschedule
Request:

json
{
  "date": "2026-12-30",
  "time": "15:00",
  "reason": "Customer requested change"
}
Validation:

Site visit assigned to current executive

Status = scheduled

Date future, 9 AM–6 PM

Reason required (10–500 chars)

Reschedule count < 5

Response:

json
{
  "site_visit_id": 205,
  "from_date": "2026-12-25",
  "to_date": "2026-12-30",
  "from_time": "14:00",
  "to_time": "15:00",
  "reschedule_count": 2,
  "message": "Site visit rescheduled. Customer notified."
}
11.6 POST /api/crm/sales-executive/site-visits/:id/cancel
Request:

json
{
  "reason": "Customer unavailable — requested cancellation"
}
Validation:

Site visit assigned to current executive

Status = scheduled

Reason required (10–500 chars)

Response:

json
{
  "site_visit_id": 205,
  "status": "cancelled",
  "cancelled_at": "2026-12-25T10:00:00Z",
  "message": "Site visit cancelled. Customer notified."
}
11.7 GET /api/crm/sales-executive/site-visits/export
Query params: same as list

Response: Excel file
Filename: MySiteVisits_Sales_Jaipur_2026-12-25.xlsx

Columns: Site Visit Code, Customer, Mobile, Lead Code, Project, Unit, Scheduled Date, Scheduled Time, Status, Reschedule Count, Feedback

11.8 GET /api/crm/sales-executive/site-visits/filters
Response:

json
{
  "statuses": [
    { "value": "scheduled", "label": "Scheduled" },
    { "value": "completed", "label": "Completed" },
    { "value": "cancelled", "label": "Cancelled" },
    { "value": "no_show", "label": "No-show" }
  ],
  "projects": [
    { "id": 25, "name": "Green Valley Residency" },
    { "id": 26, "name": "Skyline Towers" }
  ],
  "reschedule_options": [
    { "value": "0", "label": "0 reschedules" },
    { "value": "1-2", "label": "1–2 reschedules" },
    { "value": "3-5", "label": "3–5 reschedules" }
  ],
  "presets": [
    { "value": "today", "label": "Today" },
    { "value": "upcoming_7_days", "label": "Upcoming 7 Days" },
    { "value": "all", "label": "All" },
    { "value": "completed", "label": "Completed" },
    { "value": "cancelled", "label": "Cancelled" }
  ]
}
11.9 GET /api/crm/sales-executive/site-visits/calendar
Query params:

text
?month=2026-12
Response:

json
{
  "month": "2026-12",
  "days": [
    {
      "date": "2026-12-25",
      "site_visits": [
        {
          "id": 205,
          "site_visit_code": "SV-2026-0205",
          "scheduled_time": "14:00",
          "status": "scheduled",
          "customer_name": "Priya Singh",
          "project_name": "Skyline Towers"
        }
      ]
    }
  ]
}
11.10 GET /api/crm/sales-executive/leads/search
Query params:

text
?q=priya&limit=20
Response:

json
{
  "leads": [
    {
      "id": 501,
      "lead_code": "LEAD0501",
      "customer_name": "Priya Singh",
      "customer_mobile": "98765****1",
      "project_name": "Skyline Towers",
      "status": "site_visit_scheduled"
    }
  ]
}
Scope: Own sales-queue leads, not in terminal status.

12. FRONTEND SCREENS
Screen 1: Site Visits List
URL: /crm/sales-executive/site-visits

Features:

KPI mini cards (total, scheduled, completed, cancelled, no-show, reschedule count)

Quick presets (Today, Upcoming 7 Days, All, Completed, Cancelled)

Filters (search, status, date range, project, reschedule count)

View toggle (List / Calendar)

Table with actions per row

Pagination (20/page)

Export dropdown

Screen 2: Site Visit Detail
URL: /crm/sales-executive/site-visits/:id

Features:

Site visit info

Lead & customer

Project & unit

Actions (Call, Mark Complete, Reschedule, Cancel)

Feedback / notes (if completed)

Screen 3: Schedule Site Visit Modal
Lead picker (search + select)

Project (default: lead's project)

Date + time picker

Notes

Screen 4: Mark Complete Modal
Outcome radio

Feedback textarea

Next step radio

Screen 5: Reschedule Modal
New date + time

Reason

Reschedule count display

Screen 6: Cancel Modal
Reason

Warning message

Screen 7: Call Modal
Same as SE-02.

Screen 8: Calendar View
Month navigation

Site visit dots on days

Click day → filtered list

Click site visit → detail

Click empty day → schedule modal (if within date range)

13. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own site visits	Backend middleware
BR-2	Only assigned_sales_executive = currentUser.id + same city visible	Backend scope
BR-3	No team data visible	Backend filter
BR-4	No reassign / no assignment control	No endpoint
BR-5	No delete	No endpoint
BR-6	No bulk actions	No endpoint (Phase 1)
BR-7	Partner info hidden — source label only ("Partner")	Backend filter
BR-8	Commission hidden	Backend filter
BR-9	CC team data hidden	Backend filter
BR-10	Schedule new site visit — own sales-queue leads only	Backend validation
BR-11	Schedule date: tomorrow to 30 days	Validation
BR-12	Schedule time: 9 AM–6 PM	Validation
BR-13	Duplicate site visit (same lead + date + time) → 409	Backend
BR-14	Schedule → lead status auto-updated to site_visit_scheduled	Backend
BR-15	Mark complete — only scheduled site visits	Backend (409)
BR-16	Mark complete — outcome + feedback required	Validation
BR-17	Mark complete → lead status auto-updated based on outcome	Backend
BR-18	Mark complete with next_step = create_booking → redirect to lead detail	Backend response
BR-19	Reschedule — only scheduled site visits	Backend (409)
BR-20	Reschedule — max 5	Backend (409)
BR-21	Reschedule — reason required	Validation
BR-22	Reschedule → customer notified	Backend
BR-23	Cancel — only scheduled site visits	Backend (409)
BR-24	Cancel — reason required	Validation
BR-25	Cancel → lead status unchanged	Backend
BR-26	Completed/cancelled site visits — no actions	Backend (409 on action)
BR-27	Cross-executive access blocked (403)	Backend scope
BR-28	Cross-city access blocked (403)	Backend scope
BR-29	Excel export filtered (own site visits)	Backend
BR-30	Audit log all writes	audit_logs
BR-31	Views not logged	No audit on read
BR-32	Calendar view — month data only	Backend
BR-33	Lead picker — own sales-queue leads, non-terminal	Backend
BR-34	Pagination 20/page, newest first (list)	Backend
BR-35	Date range max 2 years	Validation
14. AUDIT LOG EVENTS
Event	entity_type	action
Site visit scheduled	site_visit	create
Site visit completed	site_visit	complete
Site visit rescheduled	site_visit	reschedule
Site visit cancelled	site_visit	cancel
Site visit exported	report_export	export
Site visit viewed	❌	Not logged
15. UI STATES
Loading States
KPI cards skeleton

Table skeleton

Detail page skeleton

Calendar skeleton

Modal loading

Complete/reschedule/cancel spinner

Export spinner

Empty States
State	Display
No site visits	"No site visits scheduled yet. Schedule your first site visit."
No filter results	"No site visits found matching filters" + "Clear Filters"
No today's site visits	"No site visits scheduled for today. 🎉"
No upcoming site visits	"No upcoming site visits in next 7 days."
No completed site visits	"No completed site visits yet."
No cancelled site visits	"No cancelled site visits."
No feedback (completed)	"No feedback recorded."
Error States
API error → toast + retry

409 (duplicate site visit) → modal with message

409 (max reschedule) → modal with message

409 (terminal status) → modal with message

403 (cross-executive) → "You don't have access"

404 → not found

Validation error → inline

Success States
Site visit scheduled → toast "Site visit scheduled. Customer notified."

Site visit completed → toast "Site visit completed."

Site visit rescheduled → toast "Site visit rescheduled. Customer notified."

Site visit cancelled → toast "Site visit cancelled. Customer notified."

Export → auto-download + toast

16. ACCEPTANCE CRITERIA
List View
☐ List loads with filters + pagination

☐ Only own site visits visible

☐ KPI mini cards correct

☐ Quick presets work (Today, Upcoming 7 Days, All, Completed, Cancelled)

☐ Search by site visit code, lead code, customer name, mobile, project

☐ All filters work (status, date range, project, reschedule count)

☐ Call, Mark Complete, Reschedule, Cancel buttons per row (conditional)

☐ Row click → detail page

☐ Pagination 20/page

☐ Excel export works (own site visits)

☐ View toggle (List / Calendar) works

Calendar View
☐ Month navigation works

☐ Site visit dots shown on days

☐ Click day → filtered list

☐ Click site visit → detail

☐ Click empty day → schedule modal (if within date range)

Site Visit Detail
☐ Detail loads with all sections

☐ Actions conditional on status

☐ Feedback shown if completed

☐ No partner info, no commission visible

☐ Back to list works

Schedule New Site Visit
☐ Modal opens from list

☐ Lead picker search works (own sales-queue leads)

☐ Project dropdown works (default: lead's project)

☐ Date + time picker works

☐ Validation (future, 30 days max, 9 AM–6 PM)

☐ Duplicate check (same lead + date + time)

☐ Confirm → site visit created + lead status updated + customer notified

☐ Audit log created

Mark Complete
☐ Modal opens from list or detail

☐ Outcome selection works

☐ Feedback required

☐ Next step selection works

☐ Confirm → status completed + lead status updated

☐ If "Create booking" → redirect to lead detail with booking modal

☐ Audit log created

Reschedule
☐ Modal opens from list or detail

☐ New date + time picker works

☐ Reason required

☐ Reschedule count display + limit enforced

☐ Confirm → rescheduled + customer notified

☐ Audit log created

Cancel
☐ Modal opens from list or detail

☐ Reason required

☐ Confirm → cancelled + customer notified

☐ Lead status unchanged

☐ Audit log created

Security
☐ Cross-executive access blocked (403)

☐ Cross-city access blocked (403)

☐ Cannot reassign

☐ Cannot delete

☐ Cannot bulk

☐ Partner info hidden

☐ Commission hidden

☐ CC team data hidden

General
☐ Data auto-scoped to own site visits

☐ Audit log on all writes

☐ Views not logged

☐ Empty / error / loading states

☐ Responsive (desktop + tablet)

☐ Currency INR, timezone IST

17. IMPLEMENTATION CHECKLIST
Backend
☐ GET /api/crm/sales-executive/site-visits — list (own site visits, filters, pagination)

☐ GET /api/crm/sales-executive/site-visits/:id — detail

☐ POST /api/crm/sales-executive/site-visits — schedule new

☐ POST /api/crm/sales-executive/site-visits/:id/complete

☐ POST /api/crm/sales-executive/site-visits/:id/reschedule

☐ POST /api/crm/sales-executive/site-visits/:id/cancel

☐ GET /api/crm/sales-executive/site-visits/export — Excel

☐ GET /api/crm/sales-executive/site-visits/filters

☐ GET /api/crm/sales-executive/site-visits/calendar

☐ GET /api/crm/sales-executive/leads/search

☐ Sales Executive scope middleware (own site visits + own city)

☐ Schedule validation (lead scope, date, time, duplicate)

☐ Complete transaction (status + lead status + audit)

☐ Reschedule validation (max 5, reason, duplicate)

☐ Cancel validation (reason, status)

☐ Lead status auto-update logic (schedule/complete)

☐ Calendar month aggregation

☐ Lead picker search (own sales-queue, non-terminal)

☐ Data filtering (partner info, commission, CC team data hidden)

☐ Cross-executive / cross-city block check

☐ Audit log integration

☐ Redis cache (list 60s, detail 60s, calendar 5m)

Frontend
☐ Site visits list page

☐ KPI mini cards

☐ Quick presets

☐ Filters (search, status, date, project, reschedule count)

☐ View toggle (List / Calendar)

☐ Table with conditional row actions

☐ Pagination

☐ Export dropdown

☐ Site visit detail page

☐ Header + sections + conditional action buttons

☐ Feedback section (if completed)

☐ Calendar view component

☐ Schedule site visit modal (lead picker + project + date + time)

☐ Mark complete modal

☐ Reschedule modal

☐ Cancel modal

☐ Call modal (from list row)

☐ Loading skeletons

☐ Empty states

☐ Error states + retry

☐ Toast notifications

☐ Responsive layout

18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-SE-03

