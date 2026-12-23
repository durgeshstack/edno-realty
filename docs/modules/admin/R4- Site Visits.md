 RESPONSIBILITY-CA-04 — Site Visits (City Admin)

**Sequence:** CA-04 (City Admin #4)  
**Role:** City Admin  
**Depends on:** #1 Auth, #3 Cities, CA-02 Employee Management, CA-03 Leads Management, #11 Booking Verification  
**Blocks:** Sales pipeline visibility

---

## 1. OVERVIEW

City Admin apne city ke **all site visits** dekh sakta hai — sales pipeline tracking ke liye. Site visits **Sales Executive schedule + update** karta hai; City Admin **oversight + admin override** karta hai (cancel / reassign / reschedule with reason).

**Core principle:**
- **Auto-scoped to own city** — no city filter
- **View all site visits** in own city
- **Admin override** — cancel / reassign / reschedule (with reason, audit logged)
- **Feedback visibility** — customer feedback per visit
- **Calendar view** — scheduling oversight
- **KPIs** — scheduled today, completed this week, no-show rate

**What City Admin does:**
- View all site visits (own city)
- View detail (lead, customer, project, executive, feedback)
- View timeline / status history
- Calendar view (date-grouped)
- Admin override: cancel / reassign / reschedule (with reason)
- Export Excel

**What City Admin does NOT do:**
- Create site visit (Sales Exec creates from lead detail)
- Mark completed (Sales Exec does after visit)
- Edit feedback (Sales Exec enters)
- Mark no-show (Sales Exec does)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] CA-02 Employee Management complete — Sales Executives exist in own city
- [ ] CA-03 Leads Management complete — leads exist in own city
- [ ] #11 Booking Verification complete — site_visits schema
- [ ] Phase 1 base tables: `site_visits`, `leads`, `customers`, `projects`, `units`, `bookings`
- [ ] `site_visits` table exists with: `site_visit_code`, `lead_id`, `project_id`, `scheduled_date`, `scheduled_time`, `assigned_sales_executive`, `status`, `feedback`, `created_by`, `created_at`, `updated_at`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city** (via project's city_id) |
| D-2 | View type | **Full view + admin override** (cancel/reassign/reschedule) |
| D-3 | Create | **❌ Not allowed** (Sales Exec creates) |
| D-4 | Mark complete | **❌ Not allowed** (Sales Exec does) |
| D-5 | Admin override | **✅ Allowed** — cancel/reassign/reschedule with reason |
| D-6 | Feedback | **View only** (Sales Exec enters) |
| D-7 | Calendar view | **Yes** — date-grouped oversight |
| D-8 | KPIs | **Yes** — dashboard widget |
| D-9 | Export | **Excel only** |
| D-10 | Pagination | **20/page**, newest first |
| D-11 | Filters | Date range, project, executive, status, feedback |
| D-12 | Status badges | Color-coded |
| D-13 | Bulk actions | **No** (Phase 1) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Site visits list** (own city) — filter + pagination
- **Site visit detail** — lead, customer, project, executive, feedback, timeline
- **Calendar view** — date-grouped grid (month/week)
- **Admin override:**
  - Cancel (with reason)
  - Reassign executive (with reason)
  - Reschedule date/time (with reason)
- **KPIs** — for dashboard widget
- **Filters** — date range, project, executive, status, feedback presence
- **Excel export**
- **Audit log**

### ❌ OUT OF SCOPE

- **Create site visit** — Sales Exec only (from lead detail)
- **Mark completed** — Sales Exec only
- **Edit feedback** — Sales Exec only
- **Mark no-show** — Sales Exec only
- **Bulk actions** — Phase 1
- **Reschedule history visual timeline** — Phase 2
- **Google Maps / route planning** — Phase 2

---

## 5. SITE VISIT STATUSES

| Status | Meaning | Who sets |
|---|---|---|
| `scheduled` | Booked — future visit | Sales Exec |
| `completed` | Visit done — feedback added | Sales Exec |
| `cancelled` | Visit cancelled (customer / admin) | Sales Exec / City Admin |
| `no_show` | Customer did not show up | Sales Exec |

**Status transitions:**

| From → To | Trigger | Who |
|---|---|---|
| (new) → `scheduled` | Sales Exec schedules | Sales Exec |
| `scheduled` → `completed` | Visit done + feedback | Sales Exec |
| `scheduled` → `cancelled` | Cancelled | Sales Exec / City Admin |
| `scheduled` → `no_show` | Customer no-show | Sales Exec |
| `cancelled` → `scheduled` | Reschedule | Sales Exec / City Admin (override) |

**Admin override transitions:**

| From → To | Trigger | Who |
|---|---|---|
| `scheduled` → `cancelled` | Admin cancel | City Admin (with reason) |
| `scheduled` → `scheduled` | Admin reassign / reschedule | City Admin (with reason) |

---

## 6. DATABASE SCHEMA

### Existing table (from #11 — confirm)

```sql
CREATE TABLE site_visits (
    id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    site_visit_code             VARCHAR(30) NOT NULL UNIQUE,        -- SV-2026-0200
    lead_id                     BIGINT NOT NULL REFERENCES leads(id),
    project_id                  BIGINT NOT NULL REFERENCES projects(id),
    scheduled_date              DATE NOT NULL,
    scheduled_time              TIME,
    assigned_sales_executive    BIGINT REFERENCES users(id),
    status                      VARCHAR(20) NOT NULL DEFAULT 'scheduled',
    feedback                    TEXT,
    created_by                  BIGINT REFERENCES users(id),
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sv_lead     ON site_visits(lead_id);
CREATE INDEX idx_sv_exec     ON site_visits(assigned_sales_executive);
CREATE INDEX idx_sv_schedule ON site_visits(scheduled_date);
CREATE INDEX idx_sv_status   ON site_visits(status);
No schema changes needed.

City scoping
City scoping via project_id → projects.city_id:

sql
-- Auto-filter every query
JOIN projects p ON p.id = sv.project_id
WHERE p.city_id = :currentUserCityId
Alternatively: Denormalize city_id on site_visits for faster queries (optional, Phase 2 optimization).

New column (optional — for override tracking)
sql
ALTER TABLE site_visits
    ADD COLUMN cancelled_by BIGINT REFERENCES users(id),
    ADD COLUMN cancelled_at TIMESTAMPTZ,
    ADD COLUMN cancellation_reason TEXT,
    ADD COLUMN reassigned_by BIGINT REFERENCES users(id),
    ADD COLUMN reassigned_at TIMESTAMPTZ,
    ADD COLUMN reassignment_reason TEXT,
    ADD COLUMN rescheduled_by BIGINT REFERENCES users(id),
    ADD COLUMN rescheduled_at TIMESTAMPTZ,
    ADD COLUMN reschedule_reason TEXT,
    ADD COLUMN reschedule_count INT NOT NULL DEFAULT 0;
7. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/site-visits	List (own city, filters + pagination)
2	GET	/api/site-visits/:id	Detail (full context)
3	GET	/api/site-visits/calendar	Calendar view (month/week)
4	POST	/api/site-visits/:id/cancel	Admin cancel (with reason)
5	POST	/api/site-visits/:id/reassign	Admin reassign executive
6	POST	/api/site-visits/:id/reschedule	Admin reschedule date/time
7	GET	/api/site-visits/:id/history	Status history / timeline
8	GET	/api/site-visits/export	Excel export
9	GET	/api/site-visits/stats	KPIs for dashboard
8. API DETAILS
8.1 GET /api/site-visits — List
Query params:

text
?search=rahul                    (site_visit_code, lead_code, customer name/mobile)
&status=scheduled|completed|cancelled|no_show|all
&project_id=25
&assigned_to=15                  (executive ID — own city only)
&date_from=2026-12-01
&date_to=2026-12-31
&feedback_present=true|false|all (has feedback or not)
&page=1&limit=20
&sort_by=scheduled_date|created_at|status
&sort_order=asc|desc             (default asc for scheduled_date — upcoming first)
Role scoping: Middleware auto-filters by projects.city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 200,
      "site_visit_code": "SV-2026-0200",
      "lead": {
        "id": 500,
        "lead_code": "LEAD0500",
        "customer": {
          "id": 250,
          "name": "Rahul Sharma",
          "mobile": "9876543210"
        },
        "status": "site_visit_scheduled"
      },
      "project": {
        "id": 25,
        "name": "Green Valley Residency",
        "builder": { "id": 1, "name": "ABC Developers" }
      },
      "scheduled_date": "2026-12-10",
      "scheduled_time": "10:00",
      "assigned_sales_executive": {
        "id": 15,
        "employee_code": "EMP0015",
        "name": "Amit Kumar",
        "mobile": "9876543211"
      },
      "status": "completed",
      "feedback": "Customer liked A-101. Interested in 2 BHK.",
      "has_feedback": true,
      "created_at": "2026-12-08T10:00:00Z",
      "updated_at": "2026-12-10T11:30:00Z",
      "actions_available": {
        "can_cancel": false,
        "can_reassign": false,
        "can_reschedule": false
      }
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 320,
    "total_pages": 16
  },
  "filters": {
    "status": "all",
    "project_id": null,
    "assigned_to": null,
    "date_from": "2026-12-01",
    "date_to": "2026-12-31"
  }
}
Sorting behavior:

scheduled_date ASC default — upcoming visits first

created_at DESC — newest created first

8.2 GET /api/site-visits/:id — Detail
Response:

json
{
  "id": 200,
  "site_visit_code": "SV-2026-0200",
  "status": "completed",
  "scheduled_date": "2026-12-10",
  "scheduled_time": "10:00",
  "feedback": "Customer liked A-101. Interested in 2 BHK.",
  "created_by": { "id": 15, "name": "Amit Kumar" },
  "created_at": "2026-12-08T10:00:00Z",
  "updated_at": "2026-12-10T11:30:00Z",

  "lead": {
    "id": 500,
    "lead_code": "LEAD0500",
    "status": "site_visit_completed",
    "source": "partner",
    "source_partner": {
      "id": 10,
      "name": "Sharma Properties",
      "partner_code": "PART0001"
    },
    "attribution_type": "partner",
    "attribution_locked_until": "2027-03-03T10:00:00Z"
  },

  "customer": {
    "id": 250,
    "customer_code": "CUST0250",
    "name": "Rahul Sharma",
    "mobile": "9876543210",
    "email": "rahul@example.com"
  },

  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "builder": { "id": 1, "name": "ABC Developers" },
    "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
    "location": "Ajmer Road, Jaipur"
  },

  "assigned_sales_executive": {
    "id": 15,
    "employee_code": "EMP0015",
    "name": "Amit Kumar",
    "mobile": "9876543211",
    "email": "amit@company.com"
  },

  "booking": {
    "id": 100,
    "booking_code": "BOOK-2026-0001",
    "status": "confirmed",
    "booking_date": "2026-12-12"
  },

  "override_info": {
    "cancelled_by": null,
    "cancelled_at": null,
    "cancellation_reason": null,
    "reassigned_by": null,
    "reassigned_at": null,
    "reassignment_reason": null,
    "rescheduled_by": null,
    "rescheduled_at": null,
    "reschedule_reason": null,
    "reschedule_count": 0
  },

  "status_history": [
    {
      "from_status": null,
      "to_status": "scheduled",
      "changed_by": { "id": 15, "name": "Amit Kumar" },
      "notes": "Scheduled for Dec 10, 10:00 AM",
      "created_at": "2026-12-08T10:00:00Z"
    },
    {
      "from_status": "scheduled",
      "to_status": "completed",
      "changed_by": { "id": 15, "name": "Amit Kumar" },
      "notes": "Customer liked A-101",
      "created_at": "2026-12-10T11:30:00Z"
    }
  ],

  "actions_available": {
    "can_cancel": false,
    "can_reassign": false,
    "can_reschedule": false
  }
}
Actions available logic:

can_cancel = true if status = 'scheduled' (not already terminal)

can_reassign = true if status = 'scheduled'

can_reschedule = true if status = 'scheduled'

8.3 GET /api/site-visits/calendar — Calendar View
Query params:

text
?month=12                        (required, 1-12)
&year=2026                       (required)
&project_id=25                   (optional)
&assigned_to=15                  (optional)
&view=month|week                 (optional, default month)
Response (month view):

json
{
  "month": 12,
  "year": 2026,
  "days": [
    {
      "date": "2026-12-01",
      "total": 5,
      "scheduled": 3,
      "completed": 2,
      "cancelled": 0,
      "no_show": 0,
      "visits": [
        {
          "id": 200,
          "site_visit_code": "SV-2026-0200",
          "scheduled_time": "10:00",
          "customer_name": "Rahul Sharma",
          "project_name": "Green Valley Residency",
          "assigned_to": "Amit Kumar",
          "status": "scheduled"
        }
      ]
    },
    {
      "date": "2026-12-02",
      "total": 3,
      "visits": [ ... ]
    }
  ],
  "summary": {
    "total_visits": 320,
    "scheduled": 150,
    "completed": 140,
    "cancelled": 20,
    "no_show": 10
  }
}
Features:

Days with 0 visits → not returned (or return empty)

Click day → filter list

Click visit → detail

Color-coded by status

8.4 POST /api/site-visits/:id/cancel — Admin Cancel
Request:

json
{
  "reason": "Customer requested cancellation due to personal reasons"
}
Validation:

reason — required (10–500 chars)

Site visit status must be scheduled

Only City Admin can use this endpoint (or Super Admin)

On success:

Update site_visits.status = 'cancelled'

cancelled_by = currentUser, cancelled_at = NOW(), cancellation_reason = reason

Insert site_visit_status_history (new row or reuse booking_status_history pattern)

Notify assigned Sales Exec + Lead's customer (if applicable)

Update lead status (optional — site_visit_scheduled → back to interested?)

Audit log

Success (200):

json
{
  "id": 200,
  "status": "cancelled",
  "cancelled_at": "2026-12-21T10:00:00Z",
  "cancelled_by": { "id": 5, "name": "City Admin" },
  "reason": "Customer requested cancellation due to personal reasons",
  "message": "Site visit cancelled. Sales executive notified."
}
Errors:

400 — invalid reason / status not scheduled

403 — employee not in own city

404 — not found

8.5 POST /api/site-visits/:id/reassign — Admin Reassign
Request:

json
{
  "new_executive_id": 16,
  "reason": "Assigned executive on leave"
}
Validation:

new_executive_id — required; must be Sales Executive or Sales Manager in own city

reason — required (10–500 chars)

Status must be scheduled

New executive cannot be same as current

On success:

Update assigned_sales_executive = new_executive_id

reassigned_by = currentUser, reassigned_at = NOW(), reassignment_reason = reason

Notify old executive (removed) + new executive (assigned)

Audit log

Success (200):

json
{
  "id": 200,
  "from_executive": { "id": 15, "name": "Amit Kumar" },
  "to_executive": { "id": 16, "name": "Priya Singh" },
  "reassigned_at": "2026-12-21T10:00:00Z",
  "reason": "Assigned executive on leave",
  "message": "Site visit reassigned. Both executives notified."
}
8.6 POST /api/site-visits/:id/reschedule — Admin Reschedule
Request:

json
{
  "new_date": "2026-12-15",
  "new_time": "14:00",
  "reason": "Customer requested a later date"
}
Validation:

new_date — required, valid date, future date

new_time — optional (if not provided, keep current)

reason — required (10–500 chars)

Status must be scheduled

Cannot reschedule to same date/time (no-op)

Max reschedule count: 5 (configurable — from settings)

On success:

Update scheduled_date, scheduled_time

rescheduled_by = currentUser, rescheduled_at = NOW(), reschedule_reason = reason

reschedule_count = reschedule_count + 1

Notify Sales Exec + Customer (SMS/email if available)

Audit log

Success (200):

json
{
  "id": 200,
  "from_date": "2026-12-10",
  "to_date": "2026-12-15",
  "from_time": "10:00",
  "to_time": "14:00",
  "rescheduled_at": "2026-12-21T10:00:00Z",
  "reason": "Customer requested a later date",
  "reschedule_count": 1,
  "message": "Site visit rescheduled. Executive and customer notified."
}
Error (409) — max reschedules reached:

json
{
  "error": "max_reschedules_reached",
  "message": "Site visit already rescheduled 5 times. Cancel and create new instead.",
  "details": { "reschedule_count": 5, "max_allowed": 5 }
}
8.7 GET /api/site-visits/:id/history — Status History
Response:

json
{
  "site_visit_id": 200,
  "site_visit_code": "SV-2026-0200",
  "history": [
    {
      "id": 1000,
      "from_status": null,
      "to_status": "scheduled",
      "changed_by": { "id": 15, "name": "Amit Kumar" },
      "notes": "Scheduled for Dec 10, 10:00 AM",
      "created_at": "2026-12-08T10:00:00Z"
    },
    {
      "id": 1001,
      "from_status": "scheduled",
      "to_status": "scheduled",
      "changed_by": { "id": 5, "name": "City Admin" },
      "notes": "Rescheduled from Dec 10 to Dec 15 (reason: customer request)",
      "created_at": "2026-12-09T15:00:00Z"
    },
    {
      "id": 1002,
      "from_status": "scheduled",
      "to_status": "completed",
      "changed_by": { "id": 15, "name": "Amit Kumar" },
      "notes": "Customer liked A-101",
      "created_at": "2026-12-15T16:00:00Z"
    }
  ]
}
Note: Reuses existing status history pattern. If site_visit_status_history table doesn't exist, create from pattern:

sql
CREATE TABLE site_visit_status_history (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    site_visit_id   BIGINT NOT NULL REFERENCES site_visits(id) ON DELETE CASCADE,
    from_status     VARCHAR(20),
    to_status       VARCHAR(20) NOT NULL,
    changed_by      BIGINT REFERENCES users(id),
    notes           TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_svsh_sv ON site_visit_status_history(site_visit_id);
8.8 GET /api/site-visits/export — Excel Export
Query params: same as list

Response: Excel file download
Filename: SiteVisits_Jaipur_2026-12-21.xlsx

Columns: Site Visit Code, Lead Code, Customer Name, Mobile, Project, Scheduled Date, Scheduled Time, Executive, Status, Feedback, Created At, Updated At

8.9 GET /api/site-visits/stats — KPIs (for dashboard)
Response:

json
{
  "city_id": 1,
  "today": {
    "scheduled": 12,
    "completed": 0,
    "cancelled": 1,
    "no_show": 0
  },
  "this_week": {
    "total": 45,
    "scheduled": 20,
    "completed": 22,
    "cancelled": 2,
    "no_show": 1,
    "completion_rate_percent": 88.0
  },
  "this_month": {
    "total": 320,
    "scheduled": 150,
    "completed": 140,
    "cancelled": 20,
    "no_show": 10,
    "completion_rate_percent": 43.75,
    "no_show_rate_percent": 3.13
  },
  "by_executive": [
    { "id": 15, "name": "Amit Kumar", "scheduled": 50, "completed": 45, "completion_rate": 90.0 },
    { "id": 16, "name": "Priya Singh", "scheduled": 40, "completed": 35, "completion_rate": 87.5 }
  ]
}
9. FRONTEND SCREENS
9.1 Site Visits List (Main)
URL: /admin/site-visits

text
┌──────────────────────────────────────────────────────────────┐
│  Site Visits · Jaipur                      [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Project ▾] [Executive ▾]       │
│  [Date Range ▾] [Feedback: All ▾]                           │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────┬─────────────┬──────────┬───────┬───────┬──────┐│
│  │Code      │Customer     │Project   │Date   │Exec   │Status││
│  ├──────────┼─────────────┼──────────┼───────┼───────┼──────┤│
│  │SV-0200   │Rahul Sharma │GreenVal. │Dec 10 │Amit   │🟢 Cmp││
│  │SV-0201   │Priya Singh  │Skyline   │Dec 12 │Priya  │🟡 Sch││
│  │SV-0202   │Anil Verma   │GreenVal. │Dec 14 │Amit   │🔴 Cnc││
│  └──────────┴─────────────┴──────────┴───────┴───────┴──────┘│
│                                                              │
│  ◀ 1 2 3 ... 16 ▶   Showing 1–20 of 320     20/page ▾     │
└──────────────────────────────────────────────────────────────┘
Status badges:

🟢 Completed

🟡 Scheduled

🔴 Cancelled

⚫ No-show

Row actions:

View

Cancel (if scheduled)

Reassign (if scheduled)

Reschedule (if scheduled)

9.2 Site Visit Detail
URL: /admin/site-visits/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   SV-2026-0200 · Completed              [⋮]         │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Site Visit Code     │ SV-2026-0200                   │    │
│  │ Scheduled Date/Time │ Dec 10, 2026 · 10:00 AM       │    │
│  │ Status              │ 🟢 Completed                    │    │
│  │ Assigned Executive  │ Amit Kumar (Sales Executive)   │    │
│  │ Created By          │ Amit Kumar · Dec 8, 2026       │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  CUSTOMER & PROJECT                                           │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Customer            │ Rahul Sharma · 9876543210      │    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Builder             │ ABC Developers                 │    │
│  │ Location            │ Ajmer Road, Jaipur             │    │
│  │ Lead                │ LEAD0500 · Partner attributed  │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  FEEDBACK                                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ "Customer liked A-101. Interested in 2 BHK."         │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  BOOKING LINK                                                 │
│  • BOOK-2026-0001 · Confirmed · ₹45,00,000                  │
│  [View Booking →]                                             │
│                                                               │
│  STATUS HISTORY                                               │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Dec 8, 10:00 · Scheduled by Amit Kumar               │    │
│  │ Dec 10, 11:30 · Completed by Amit Kumar              │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Admin override actions:

If status = 'scheduled' → show Cancel / Reassign / Reschedule buttons in top bar

If status = 'completed' → no actions (read-only)

9.3 Cancel Modal
text
┌──────────────────────────────────────┐
│  Cancel Site Visit               ✕  │
├──────────────────────────────────────┤
│  SV-2026-0200 · Rahul Sharma          │
│  Scheduled: Dec 10, 10:00 AM         │
│  Executive: Amit Kumar                │
│                                      │
│  Reason * (10–500 chars)              │
│  ┌──────────────────────────────────┐│
│  │ Customer requested cancellation   ││
│  │ due to personal reasons           ││
│  └──────────────────────────────────┘│
│                                      │
│  ⚠️ Executive and customer will be   │
│  notified. This action is logged.    │
│                                      │
│  [Cancel]  [Confirm Cancel]          │
└──────────────────────────────────────┘
9.4 Reassign Modal
text
┌──────────────────────────────────────┐
│  Reassign Site Visit             ✕  │
├──────────────────────────────────────┤
│  SV-2026-0200 · Rahul Sharma          │
│  Current Executive: Amit Kumar        │
│                                      │
│  New Executive *                      │
│  [Select Sales Executive ▾]           │
│    • Priya Singh (Sales Executive)    │
│    • Suresh Manager (Sales Manager)   │
│                                      │
│  Reason * (10–500 chars)              │
│  [__________________________________]│
│                                      │
│  [Cancel]  [Reassign]                │
└──────────────────────────────────────┘
Dropdown: Own city's Sales Executives + Sales Managers only

9.5 Reschedule Modal
text
┌──────────────────────────────────────┐
│  Reschedule Site Visit           ✕  │
├──────────────────────────────────────┤
│  SV-2026-0200 · Rahul Sharma          │
│  Current: Dec 10, 10:00 AM            │
│                                      │
│  New Date *  [Date picker]            │
│  New Time    [Time picker]            │
│                                      │
│  Reason * (10–500 chars)              │
│  [__________________________________]│
│                                      │
│  ⚠️ Executive and customer will be   │
│  notified. Reschedule count: 0/5.    │
│                                      │
│  [Cancel]  [Reschedule]              │
└──────────────────────────────────────┘
9.6 Calendar View
URL: /admin/site-visits/calendar

text
┌──────────────────────────────────────────────────────────────┐
│  Site Visits Calendar · December 2026                        │
│  [◀ Prev] [Today] [Next ▶]   [Month | Week]  [Executive ▾]  │
├──────────────────────────────────────────────────────────────┤
│  ┌────┬────┬────┬────┬────┬────┬────┐                        │
│  │Mon │Tue │Wed │Thu │Fri │Sat │Sun │                        │
│  ├────┼────┼────┼────┼────┼────┼────┤                        │
│  │ 1  │ 2  │ 3  │ 4  │ 5  │ 6  │ 7  │                        │
│  │ 5  │ 3  │ 2  │ 4  │ 6  │ 1  │ 0  │                        │
│  ├────┼────┼────┼────┼────┼────┼────┤                        │
│  │ 8  │ 9  │10  │11  │12  │13  │14  │                        │
│  │ 2  │ 4  │ 8  │ 5  │ 7  │ 3  │ 1  │                        │
│  │    │    │🟢5 │    │    │    │    │                        │
│  │    │    │🟡3 │    │    │    │    │                        │
│  ├────┼────┼────┼────┼────┼────┼────┤                        │
│  │15  │16  │17  │18  │19  │20  │21  │                        │
│  │ ...│    │    │    │    │    │    │                        │
│  └────┴────┴────┴────┴────┴────┴────┘                        │
│                                                               │
│  SUMMARY · December 2026                                      │
│  • Total: 320  • Scheduled: 150  • Completed: 140            │
│  • Cancelled: 20  • No-show: 10                              │
└──────────────────────────────────────────────────────────────┘
Features:

Month/week view toggle

Executive filter

Day click → filtered list

Visit click → detail

Color-coded status counts (🟢 completed, 🟡 scheduled, 🔴 cancelled, ⚫ no-show)

10. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city (via project's city_id)	Backend middleware
BR-2	Cannot create site visit	No POST endpoint (Sales Exec only)
BR-3	Cannot mark completed	No endpoint (Sales Exec only)
BR-4	Admin cancel — only scheduled status	Status check
BR-5	Admin reassign — only scheduled status	Status check
BR-6	Admin reschedule — only scheduled status	Status check
BR-7	Cancel requires reason (10–500 chars)	Validation
BR-8	Reassign requires reason (10–500 chars)	Validation
BR-9	Reschedule requires reason (10–500 chars)	Validation
BR-10	Reassign target — own city Sales Exec / Sales Manager only	Validation
BR-11	Reschedule — future date only	Validation
BR-12	Max reschedule count: 5 (configurable)	Validation
BR-13	Cannot reschedule to same date/time	Validation
BR-14	Cannot reassign to same executive	Validation
BR-15	Notifications sent on cancel/reassign/reschedule	Backend
BR-16	Audit log all override actions	audit_logs
BR-17	Calendar view — own city only	Backend scope
BR-18	Export — Excel only, filtered	Export endpoint
BR-19	Pagination — 20/page, upcoming first (scheduled_date ASC)	Backend
BR-20	No bulk actions	Phase 1
BR-21	Completed/cancelled/no-show — read-only	Status check
BR-22	Lead status sync (optional — on cancel, revert to interested)	Business logic
11. AUDIT LOG EVENTS
Event	entity_type	action
Site visit cancelled (admin)	site_visit	cancel
Site visit reassigned (admin)	site_visit	reassign
Site visit rescheduled (admin)	site_visit	reschedule
Site visit exported	report_export	export
Site visit viewed	❌	Not logged
12. UI STATES
Loading states
List skeleton

Detail skeleton

Calendar skeleton

Modal loading

Empty states
State	Display
No site visits yet	"No site visits in your city yet"
No filter results	"No site visits found matching filters" + "Clear Filters"
No visits today	"No site visits scheduled for today"
No calendar data	"No site visits this month"
Error states
API error → toast

Block error (409) → modal with details

Validation error → inline

Forbidden (403) → "You don't have access"

Success states
Cancelled → toast "Site visit cancelled. Notifications sent."

Reassigned → toast "Site visit reassigned. Both executives notified."

Rescheduled → toast "Site visit rescheduled. Notifications sent."

Export → auto-download

13. ACCEPTANCE CRITERIA
List
□ List loads with filters + pagination
□ Only own city site visits visible
□ Filter by search, status, project, executive, date range, feedback presence
□ Status badges correct
□ Pagination: 20/page
□ Excel export works
Detail
□ Detail loads with all sections
□ Customer, project, lead, executive info correct
□ Feedback shown (if exists)
□ Booking link works (if exists)
□ Status history visible
□ Override actions enabled only for scheduled status
Cancel
□ Cancel modal opens
□ Reason required (10–500 chars)
□ Confirm → status = cancelled
□ Sales Exec notified
□ Audit log created
□ Cancel button hidden after cancel
Reassign
□ Reassign modal opens
□ Dropdown shows own city Sales Exec + Sales Manager
□ Reason required
□ Confirm → executive changed
□ Both executives notified
□ Audit log created
Reschedule
□ Reschedule modal opens
□ Date/time picker works
□ Future date validation
□ Reason required
□ Reschedule count shown (0/5)
□ Max reschedule enforced (409 if > 5)
□ Confirm → date/time updated
□ Executive + customer notified
□ Audit log created
Calendar
□ Month view loads
□ Week view toggle works
□ Day click → filtered list
□ Visit click → detail
□ Executive filter works
□ Color-coded status counts
□ Summary stats shown
General
□ Data auto-scoped to own city
□ Cannot create/complete site visits
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
14. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/site-visits — list (city scope, filters, pagination)
□ GET /api/site-visits/:id — detail (all sections)
□ GET /api/site-visits/calendar — calendar view
□ POST /api/site-visits/:id/cancel — admin cancel
□ POST /api/site-visits/:id/reassign — admin reassign
□ POST /api/site-visits/:id/reschedule — admin reschedule
□ GET /api/site-visits/:id/history — status history
□ GET /api/site-visits/export — Excel
□ GET /api/site-visits/stats — KPIs
□ City scope middleware (via project's city_id)
□ Status validation (scheduled for override actions)
□ Role validation for reassign target (Sales Exec / Sales Manager)
□ Reschedule count check (max 5)
□ Future date validation
□ Notification triggers (cancel, reassign, reschedule)
□ Audit log integration
□ Optional: site_visit_status_history table (if not exists)
□ Optional: ALTER site_visits (override tracking columns)
Frontend
□ Site visits list page
□ Filter bar
□ Pagination
□ Status badges
□ Detail page
□ Status history timeline
□ Booking link
□ Cancel modal
□ Reassign modal
□ Reschedule modal
□ Calendar page (month/week toggle)
□ Calendar day click → filter
□ Export dropdown (Excel)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Optimistic UI updates
□ Responsive layout
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-04

text

---

## 🎯 Next: RESPONSIBILITY-CA-05 — Booking Verification (City Admin)


