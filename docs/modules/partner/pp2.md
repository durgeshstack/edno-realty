# RESPONSIBILITY-PP-02 — Leads Management (Partner Portal)

**Sequence:** PP-02 (Partner Portal #2 — combined Submit + My Leads)  
**Role:** Partner  
**Depends on:** #1 Auth, #8 Partner Approval, #17 Leads Management (Super Admin), CA-03 Leads Management (City Admin)  
**Blocks:** Partner's core business operation — lead submission

---

## 1. OVERVIEW

Partner ka **primary business screen** — lead submit karna + apne submitted leads dekhna. Ek hi page par dono — "Submit Lead" button (modal) + "My Leads" list.

**Core principle:**
- **Single page** — `/partner/leads`
- **Submit Lead** — modal form (button click)
- **My Leads** — table below (filters + pagination)
- **Auto-scoped to own partner** — `source_partner_id = currentUser.partner_id`
- **Submit only in mapped cities** — dropdown shows only own city's projects
- **Duplicate detection** — same mobile + same project → flagged as duplicate pending review
- **Own visibility only** (D-06) — own leads, no other partners
- **No follow-up edits** — partner submits, company handles (D-05)
- **Read-only lead detail** — status, booking, commission visible

**What Partner does:**
- Submit new lead (modal form)
- View my leads list (filters + pagination)
- View lead detail (customer info, project, status, timeline, booking, commission)
- Search own leads
- Filter by status, project, date range

**What Partner does NOT do:**
- Edit submitted lead (immutable after submission)
- Delete lead (no DELETE endpoint)
- View other partners' leads
- View follow-up notes / call history / internal notes
- View employee details (who's handling their lead)
- Submit in non-mapped cities
- Submit for unpublished projects
- Change attribution / source

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login (email/mobile + password + optional 2FA)
- [ ] #8 Partner Approval complete — partner approved + password set
- [ ] Partner has ≥1 active city mapping (`partner_city_mappings`)
- [ ] Published projects exist in mapped cities
- [ ] #17 Leads Management (Super Admin) — base schema + endpoints
- [ ] CA-03 Leads Management (City Admin) — duplicate detection flow
- [ ] Phase 1 base tables: `leads`, `lead_status_history`, `customers`, `projects`, `partner_city_mappings`, `bookings`, `partner_commissions`, `audit_logs`
- [ ] `leads` table has: `source_partner_id`, `source_referral_code`, `duplicate_status`, `attribution_type`, `attribution_locked_until`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Page layout | **Single page** — Submit button + My Leads list |
| D-2 | Submit form | **Modal** — opens on "Submit Lead" button |
| D-3 | Data scope | **Auto-filtered to own partner** (`source_partner_id = currentUser.partner_id`) |
| D-4 | City restriction | **Mapped cities only** (dropdown) |
| D-5 | Project restriction | **Published projects in mapped cities** |
| D-6 | Duplicate detection | **Same mobile + same project** → `duplicate_status = 'pending_review'` |
| D-7 | Consent | **Mandatory checkbox** (customer contact consent) |
| D-8 | Edit after submit | **❌ Not allowed** (immutable) |
| D-9 | Delete | **❌ Not allowed** |
| D-10 | Lead detail | **Separate page** (drill-down from list) |
| D-11 | Status display | **Partner-friendly labels** (mapped from internal) |
| D-12 | Employee visibility | **❌ Not visible** (only "company team" mentioned) |
| D-13 | Follow-up visibility | **❌ Not visible** (internal) |
| D-14 | Booking info | **Visible** (status, date, unit, value) |
| D-15 | Commission info | **Visible** (amount, status) |
| D-16 | Attribution lock | **Visible** (locked until date) |
| D-17 | Filters | Search, status, project, date range |
| D-18 | Pagination | **20/page**, newest first |
| D-19 | Export | **❌ Not available** (Phase 1) |
| D-20 | Rate limit | **Max 50 leads/day** (configurable, optional — anti-spam) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Single page** — `/partner/leads`
- **Submit Lead button** → modal form
- **Submit form fields** — customer, project, budget, notes, consent
- **Duplicate detection** — auto-check on submit
- **My Leads list** — table with filters + pagination
- **Lead detail page** — customer, project, status, timeline, booking, commission
- **Status display** — partner-friendly labels
- **Referral code display** — in submit form (auto-shown)
- **Attribution lock info** — visible in detail
- **Booking info** — read-only
- **Commission info** — read-only
- **Search + filter + pagination**
- **Audit log** (submission logged)

### ❌ OUT OF SCOPE

- Edit submitted lead — immutable
- Delete lead — no DELETE endpoint
- View other partners' leads
- View follow-up notes / call history
- View employee details
- View internal notes
- Submit in non-mapped cities
- Submit for unpublished projects
- Attribution change
- Bulk submit
- Import CSV
- Export (Phase 1)
- Lead scoring
- Lead assignment to specific employee

---

## 5. LEAD SUBMISSION FORM

### Modal Fields

| Field | Type | Required | Validation |
|---|---|---|---|
| **Customer Name** | Text | ✅ | 2–100 chars |
| **Customer Mobile** | Text | ✅ | 10 digits, India format |
| **Customer Email** | Email | ❌ | Valid email format |
| **City** | Dropdown | ✅ | **Mapped cities only** (auto from `partner_city_mappings`) |
| **Project** | Dropdown | ✅ | **Published projects in selected city** |
| **Property Type** | Dropdown | ❌ | 2 BHK / 3 BHK / Villa / Plot / Commercial / Any |
| **Budget Min** | Number | ❌ | ₹ amount |
| **Budget Max** | Number | ❌ | ₹ amount, ≥ budget_min |
| **Preferred Location** | Text | ❌ | 2–200 chars |
| **Notes** | Textarea | ❌ | Max 1000 chars |
| **Customer Consent** | Checkbox | ✅ | Must be checked |

**Auto-filled fields (not editable by partner):**
- `source` = `'partner'`
- `source_partner_id` = `currentUser.partner_id`
- `source_referral_code` = `currentUser.referral_code`
- `attribution_type` = `'partner'`
- `attribution_locked_until` = `NOW() + 90 days` (from settings)
- `city_id` = selected city
- `project_id` = selected project
- `created_by` = `currentUser.partner_id`

### Form Behavior
Partner clicks "Submit Lead" button

Modal opens with form

City dropdown → fetched from mapped cities (partner_city_mappings)

On city select → project dropdown fetches published projects in that city

If partner has no mapped cities → modal shows "No cities mapped. Contact Super Admin."

If no published projects in mapped cities → "No active projects available"

Partner fills form + checks consent

Submit → POST /api/partner/leads

Success → modal closes, toast "Lead submitted", list refreshes

If duplicate → toast "Lead submitted for review (duplicate detected)", list shows "Duplicate pending" badge

text

### Duplicate Detection on Submit

**Same mobile + same project = duplicate:**

```javascript
const existingLead = await db.query(`
  SELECT id, lead_code, source_partner_id, duplicate_status
  FROM leads
  WHERE customer_mobile = :mobile
    AND project_id = :projectId
    AND deleted_at IS NULL
  LIMIT 1
`);

if (existingLead) {
  // Create lead with duplicate_status = 'pending_review'
  await createLead({ ...data, duplicate_status: 'pending_review', duplicate_of_lead_id: existingLead.id });
  // Notify company (city admin + call center)
  // Partner gets toast: "Duplicate pending review"
} else {
  // Create lead with duplicate_status = 'none'
  await createLead({ ...data, duplicate_status: 'none' });
}
Different project = not duplicate — same customer can be submitted for different projects.

Consent Checkbox
Mandatory — must be checked to submit.

Text: "I confirm that this customer has given consent to be contacted by the company and its team regarding this property enquiry."

Stored: consent_given = true, consent_at = NOW(), consent_ip = request_ip

From D-24 + #8: Consent is customer-side acknowledgment. Partner confirms they have customer's consent.

6. MY LEADS LIST
Filters
Filter	Type	Default	Notes
Search	Text	—	Lead code, customer name, mobile
Status	Dropdown	All	Partner-friendly statuses
Project	Dropdown	All	Own leads' projects
Date Range	Preset + custom	This Month	Max 2 years
Columns
Column	Details
Lead Code	LEAD0500
Customer	Name + mobile (masked: 98765****0)
Project	Project name
Status	Partner-friendly badge
Submitted At	Relative time
Actions	View Detail
Note: No "Edit" or "Delete" actions (immutable).

Status Mapping — Partner View
Internal Status	Partner-Friendly Display	Badge Color
new	New	🟢 Green
assigned	Under Review	🟡 Yellow
first_call_completed	Contacted	🟡 Yellow
interested	Interested	🟡 Yellow
not_interested	Not Interested	🔴 Red
follow_up	Follow-up	🟡 Yellow
site_visit_scheduled	Site Visit Scheduled	🟡 Yellow
site_visit_completed	Site Visit Completed	🟡 Yellow
booking_completed	Booking In Progress	🔵 Blue
booking_verified	Booking Confirmed	🔵 Blue
commission_received	(hidden — company internal)	—
partner_paid	Commission Paid	🟢 Green
lost	Lost	🔴 Red
cancelled	Cancelled	🔴 Red
duplicate	Duplicate	🔴 Red
invalid	Invalid	🔴 Red
Note: commission_received is internal — partner doesn't need to know when builder pays company. Partner sees partner_paid after payout.

Duplicate Status Badge
If duplicate_status = 'pending_review' → extra badge "⏳ Duplicate review" appended to status.

7. LEAD DETAIL VIEW
URL: /partner/leads/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Leads   LEAD0500 · Booking Confirmed              │
├──────────────────────────────────────────────────────────────┤
│  CUSTOMER (submitted by you)                                  │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Name                │ Rahul Sharma                   │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Email               │ rahul@example.com              │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  PROJECT                                                      │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Builder             │ ABC Developers                 │    │
│  │ City                │ Jaipur (RJ)                    │    │
│  │ Location            │ Ajmer Road, Jaipur             │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  SUBMISSION DETAILS                                           │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Lead Code           │ LEAD0500                       │    │
│  │ Submitted At        │ Dec 5, 2026 · 10:00 AM         │    │
│  │ Source              │ Partner (Sharma Properties)    │    │
│  │ Referral Code       │ RAJESH10                       │    │
│  │ Attribution Lock    │ 🔒 Locked until Mar 5, 2027   │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  CURRENT STATUS                                               │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 🔵 Booking Confirmed                                  │    │
│  │ Updated: Dec 14, 2026 · 4:00 PM                       │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  TIMELINE                                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Dec 5 · Lead submitted                                │    │
│  │ Dec 5 · Under review                                  │    │
│  │ Dec 7 · Contacted                                     │    │
│  │ Dec 10 · Site visit completed                         │    │
│  │ Dec 12 · Booking in progress                          │    │
│  │ Dec 14 · Booking confirmed                            │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  BOOKING (if booked)                                          │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Booking Code        │ BOOK-2026-0001                 │    │
│  │ Booking Date        │ Dec 12, 2026                   │    │
│  │ Unit                │ A-101 · 2 BHK · 1000 sqft      │    │
│  │ Agreement Value     │ ₹44,50,000                     │    │
│  │ Booking Status      │ ✅ Confirmed                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  COMMISSION (if booking confirmed)                            │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Commission Amount   │ ₹65,625                        │    │
│  │ Status              │ 🟡 Payable                     │    │
│  │ Calculated At       │ Dec 14, 2026                   │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  [View Commission Details →]  (goes to PP-05)
└──────────────────────────────────────────────────────────────┘
Sections:

Customer — what partner submitted

Project — read-only info

Submission details — lead code, submitted at, source, attribution lock

Current status — partner-friendly badge

Timeline — status changes (not internal follow-ups — just status)

Booking — if exists (status, date, unit, value)

Commission — if calculated (amount, status)

NOT shown to partner:

Employee names (who called/followed up)

Call recordings

Follow-up notes

Internal notes

Builder commission details

Documents

8. DATABASE SCHEMA
Existing tables (no changes needed)
sql
-- leads (exists)
-- lead_status_history (exists)
-- customers (exists)
-- projects (exists)
-- partner_city_mappings (exists)
-- bookings (exists)
-- partner_commissions (exists)
leads — key columns used
sql
-- Source tracking
source_partner_id        -- partner who submitted
source_referral_code     -- partner's referral code at time of submission
attribution_type         -- 'partner'
attribution_locked_until -- 90 days from submission

-- Duplicate tracking
duplicate_status         -- 'none' | 'pending_review' | 'approved' | 'rejected' | 'merged'
duplicate_of_lead_id     -- if duplicate

-- Status
status                   -- 16 statuses
Partner-facing views — no new tables needed
For partner list:

sql
SELECT
    l.id, l.lead_code, l.status, l.duplicate_status,
    l.created_at, l.updated_at,
    c.first_name || ' ' || c.last_name AS customer_name,
    c.mobile AS customer_mobile,
    p.name AS project_name
FROM leads l
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = l.project_id
WHERE l.source_partner_id = :partnerId
  AND l.deleted_at IS NULL
ORDER BY l.created_at DESC;
For partner detail:

sql
-- Similar + join bookings + partner_commissions
9. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/partner/leads	My Leads list (filters + pagination)
2	POST	/api/partner/leads	Submit new lead
3	GET	/api/partner/leads/:id	Lead detail (partner view)
4	GET	/api/partner/leads/:id/timeline	Lead status timeline
5	GET	/api/partner/leads/filters	Available filters (cities, projects, statuses)
6	GET	/api/partner/leads/stats	KPI counts (for page header)
Note: No PUT/PATCH/DELETE endpoints — leads are immutable.

10. API DETAILS
10.1 GET /api/partner/leads — My Leads List
Query params:

text
?search=rahul                     (lead_code, customer name, mobile)
&status=new|assigned|interested|...|all
&project_id=25
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=created_at|status
&sort_order=desc
Role scoping: Middleware auto-filters source_partner_id = currentUser.partner_id

Response:

json
{
  "data": [
    {
      "id": 500,
      "lead_code": "LEAD0500",
      "customer": {
        "name": "Rahul Sharma",
        "mobile": "98765****0"
      },
      "project": {
        "id": 25,
        "name": "Green Valley Residency"
      },
      "status": "booking_verified",
      "status_display": "Booking Confirmed",
      "duplicate_status": "none",
      "submitted_at": "2026-12-05T10:00:00Z",
      "updated_at": "2026-12-14T16:00:00Z"
    },
    {
      "id": 501,
      "lead_code": "LEAD0501",
      "customer": {
        "name": "Priya Singh",
        "mobile": "98765****1"
      },
      "project": {
        "id": 26,
        "name": "Skyline Towers"
      },
      "status": "interested",
      "status_display": "Interested",
      "duplicate_status": "pending_review",
      "submitted_at": "2026-12-18T10:00:00Z",
      "updated_at": "2026-12-19T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 45,
    "total_pages": 3
  },
  "filters": {
    "search": null,
    "status": "all",
    "project_id": null
  }
}
Note:

customer.mobile masked (98765****0)

status_display = partner-friendly label

duplicate_status = pending_review shown as badge

10.2 POST /api/partner/leads — Submit New Lead
Request:

json
{
  "customer_name": "Rahul Sharma",
  "customer_mobile": "9876543210",
  "customer_email": "rahul@example.com",
  "city_id": 1,
  "project_id": 25,
  "property_type": "2 BHK",
  "budget_min": 4000000,
  "budget_max": 5000000,
  "preferred_location": "Ajmer Road",
  "notes": "Customer interested in 2 BHK, preferred east facing",
  "consent_given": true
}
Validation:

customer_name — required, 2–100 chars

customer_mobile — required, 10 digits, India format

customer_email — optional, valid format if provided

city_id — required, must be in partner's active mapped cities

project_id — required, must be published + in selected city

property_type — optional, one of predefined values

budget_min, budget_max — optional; if both provided, min ≤ max

preferred_location — optional, 2–200 chars

notes — optional, max 1000 chars

consent_given — required, must be true

On success:

sql
BEGIN;
  -- 1. Check duplicate (same mobile + same project)
  SELECT id, lead_code FROM leads
  WHERE customer_mobile = :mobile
    AND project_id = :projectId
    AND deleted_at IS NULL
  LIMIT 1;

  IF existing_lead THEN
    -- Duplicate detected
    duplicate_status = 'pending_review';
    duplicate_of_lead_id = existing_lead.id;
  ELSE
    duplicate_status = 'none';
  END IF;

  -- 2. Find or create customer (dedup by mobile)
  customer_id = findOrCreateCustomer(mobile, name, email, city_id, partner_id);

  -- 3. Create lead
  INSERT INTO leads (
    lead_code, customer_id, project_id, city_id,
    source, source_partner_id, source_referral_code,
    attribution_type, attribution_locked_until,
    status, duplicate_status, duplicate_of_lead_id,
    property_type, budget_min, budget_max,
    preferred_location, notes, consent_given,
    created_by, created_at
  ) VALUES (...);

  -- 4. Insert status history
  INSERT INTO lead_status_history (lead_id, to_status, changed_by, notes)
  VALUES (new_lead_id, 'new', partner_id, 'Submitted by partner');

  -- 5. If duplicate → notify company (city admin + call center)
  -- 6. If not duplicate → assign to call center queue (auto-assign)
  -- 7. Audit log
COMMIT;
Success (201):

json
{
  "id": 500,
  "lead_code": "LEAD0500",
  "status": "new",
  "status_display": "New",
  "duplicate_status": "none",
  "project": { "id": 25, "name": "Green Valley Residency" },
  "submitted_at": "2026-12-23T10:00:00Z",
  "message": "Lead submitted successfully. Company team will contact the customer."
}
Success with duplicate (201):

json
{
  "id": 502,
  "lead_code": "LEAD0502",
  "status": "new",
  "status_display": "New",
  "duplicate_status": "pending_review",
  "duplicate_message": "This customer has been previously contacted for this project. Your lead has been submitted for admin review.",
  "project": { "id": 25, "name": "Green Valley Residency" },
  "submitted_at": "2026-12-23T10:00:00Z",
  "message": "Lead submitted for review (duplicate detected)."
}
Errors:

400 — validation error

403 — city not mapped to partner / project not published / project not in selected city

409 — duplicate (handled gracefully — see above — not an error)

429 — rate limit exceeded (50 leads/day)

10.3 GET /api/partner/leads/:id — Lead Detail
Role scoping: Only if lead.source_partner_id = currentUser.partner_id — else 403

Response:

json
{
  "id": 500,
  "lead_code": "LEAD0500",
  "status": "booking_verified",
  "status_display": "Booking Confirmed",

  "customer": {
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

  "submission": {
    "submitted_at": "2026-12-05T10:00:00Z",
    "source": "partner",
    "source_partner": {
      "id": 10,
      "partner_code": "PART0001",
      "name": "Sharma Properties",
      "referral_code": "RAJESH10"
    },
    "attribution_type": "partner",
    "attribution_locked_until": "2027-03-05T10:00:00Z",
    "property_type": "2 BHK",
    "budget_min": 4000000,
    "budget_max": 5000000,
    "preferred_location": "Ajmer Road",
    "notes": "Customer interested in 2 BHK"
  },

  "duplicate_info": null,

  "booking": {
    "id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_date": "2026-12-12",
    "status": "confirmed",
    "status_display": "Confirmed",
    "unit": {
      "unit_number": "A-101",
      "unit_type": "2 BHK",
      "area_sqft": 1000
    },
    "agreement_value": 4450000
  },

  "commission": {
    "id": 75,
    "amount": 65625,
    "status": "payable",
    "status_display": "Payable",
    "calculated_at": "2026-12-14T16:00:00Z",
    "paid_at": null,
    "view_details_link": "/partner/commission/75"
  },

  "timeline_preview": [
    { "date": "2026-12-05", "event": "Lead submitted" },
    { "date": "2026-12-05", "event": "Under review" },
    { "date": "2026-12-07", "event": "Contacted" },
    { "date": "2026-12-10", "event": "Site visit completed" },
    { "date": "2026-12-12", "event": "Booking in progress" },
    { "date": "2026-12-14", "event": "Booking confirmed" }
  ],

  "actions_available": {
    "can_edit": false,
    "can_delete": false,
    "can_view_booking": true,
    "can_view_commission": true
  }
}
Note:

Full mobile + email shown in detail (partner submitted these)

No employee names

No follow-up notes

No internal notes

No builder commission

Booking + commission info = read-only summary

10.4 GET /api/partner/leads/:id/timeline — Status Timeline
Response:

json
{
  "lead_id": 500,
  "lead_code": "LEAD0500",
  "total_events": 6,
  "events": [
    { "date": "2026-12-05", "status": "new", "display": "Lead submitted" },
    { "date": "2026-12-05", "status": "assigned", "display": "Under review" },
    { "date": "2026-12-07", "status": "interested", "display": "Interested" },
    { "date": "2026-12-10", "status": "site_visit_completed", "display": "Site visit completed" },
    { "date": "2026-12-12", "status": "booking_completed", "display": "Booking in progress" },
    { "date": "2026-12-14", "status": "booking_verified", "display": "Booking confirmed" }
  ]
}
Note: Only status changes visible — not internal follow-up details.

10.5 GET /api/partner/leads/filters — Available Filters
Purpose: Populate dropdown filters in list page

Response:

json
{
  "mapped_cities": [
    { "id": 1, "name": "Jaipur", "state_code": "RJ" },
    { "id": 2, "name": "Delhi", "state_code": "DL" }
  ],
  "projects_in_mapped_cities": [
    { "id": 25, "name": "Green Valley Residency", "city_id": 1 },
    { "id": 26, "name": "Skyline Towers", "city_id": 2 }
  ],
  "statuses": [
    { "value": "new", "label": "New" },
    { "value": "assigned", "label": "Under Review" },
    { "value": "interested", "label": "Interested" },
    { "value": "not_interested", "label": "Not Interested" },
    { "value": "site_visit_scheduled", "label": "Site Visit Scheduled" },
    { "value": "site_visit_completed", "label": "Site Visit Completed" },
    { "value": "booking_completed", "label": "Booking In Progress" },
    { "value": "booking_verified", "label": "Booking Confirmed" },
    { "value": "partner_paid", "label": "Commission Paid" },
    { "value": "lost", "label": "Lost" },
    { "value": "cancelled", "label": "Cancelled" },
    { "value": "duplicate", "label": "Duplicate" },
    { "value": "invalid", "label": "Invalid" }
  ]
}
10.6 GET /api/partner/leads/stats — KPI Counts
Response:

json
{
  "partner_id": 10,
  "total_leads": 45,
  "approved_leads": 40,
  "duplicate_pending": 3,
  "rejected_leads": 2,
  "bookings_confirmed": 8,
  "commission_payable": 140000
}
Used by: Page header KPI cards

11. FRONTEND SCREENS
Screen 1: Leads Page (Submit + My Leads Combined)
URL: /partner/leads

text
┌──────────────────────────────────────────────────────────────┐
│  Leads · Sharma Properties                  [+ Submit Lead]  │
├──────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                               │
│  ┌────────┬────────┬────────┬────────┐                       │
│  │Total   │Approved│Dup.    │Booked  │                       │
│  │  45    │  40    │  3     │  8     │                       │
│  └────────┴────────┴────────┴────────┘                       │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Project ▾] [Date Range ▾]       │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬─────────────┬──────────┬──────────────┬──────────┐│
│  │Code  │Customer     │Project   │Status        │Submitted ││
│  ├──────┼─────────────┼──────────┼──────────────┼──────────┤│
│  │L0500 │Rahul Sharma │GreenVal. │🔵 Booking Cnf│2 days ago││
│  │L0501 │Priya Singh  │Skyline   │🟡 Interested │1 day ago ││
│  │L0502 │Amit Kumar   │GreenVal. │🟢 New        │2h ago    ││
│  │L0503 │Neha Gupta   │Skyline   │🟡 Interested │5h ago    ││
│  │L0504 │Vikram Singh │GreenVal. │⏳ Dup Review │1d ago    ││
│  └──────┴─────────────┴──────────┴──────────────┴──────────┘│
│                                                              │
│  ◀ 1 2 3 ▶   Showing 1–20 of 45      20 per page ▾        │
└──────────────────────────────────────────────────────────────┘
Header elements:

Title: "Leads · [Partner Name]"

Primary CTA: "+ Submit Lead" button (opens modal)

Mini KPI cards: Total, Approved, Duplicate Pending, Bookings

List features:

Search box (lead code, customer name, mobile)

Status filter (dropdown — partner-friendly statuses)

Project filter (dropdown — own leads' projects)

Date range filter

Table with pagination (20/page)

Row click → lead detail page

Duplicate badge shown on rows with duplicate_status = 'pending_review'

Mobile masked (98765****0)

Empty state:

text
┌──────────────────────────────────────────────────────┐
│  No leads yet                                         │
│                                                       │
│  Start submitting leads to earn commission!          │
│                                                       │
│  [+ Submit Your First Lead]                          │
└──────────────────────────────────────────────────────┘
Screen 2: Submit Lead Modal
Opens on: "+ Submit Lead" button click

text
┌──────────────────────────────────────────────┐
│  Submit New Lead                         ✕  │
├──────────────────────────────────────────────┤
│  CUSTOMER DETAILS                             │
│  Customer Name *     [___________________]   │
│  Customer Mobile *   [___________________]   │
│  Customer Email      [___________________]   │
│                       (optional)              │
│                                              │
│  PROJECT DETAILS                              │
│  City *              [Dropdown ▾]             │
│  Project *           [Dropdown ▾]             │
│  Property Type       [Dropdown ▾]             │
│  Budget Min (₹)      [___________________]   │
│  Budget Max (₹)      [___________________]   │
│  Preferred Location  [___________________]   │
│                                              │
│  NOTES                                        │
│  [______________________________________]    │
│  [______________________________________]    │
│                                              │
│  ☐ I confirm that this customer has given    │
│    consent to be contacted by the company    │
│    and its team regarding this property      │
│    enquiry. *                                 │
│                                              │
│  ℹ️ Your referral code RAJESH10 will be      │
│  automatically applied.                      │
│                                              │
│  [Cancel]  [Submit Lead]                     │
└──────────────────────────────────────────────┘
Behavior:

City dropdown → mapped cities only (from /api/partner/leads/filters)

Project dropdown → published projects in selected city (dynamic)

If no mapped cities → form shows "No cities mapped. Contact Super Admin."

If no published projects in selected city → "No active projects in this city"

Property type dropdown: Any / 2 BHK / 3 BHK / Villa / Plot / Commercial

Consent checkbox mandatory → submit button disabled if unchecked

On submit → optimistic add to list (status = New)

If duplicate detected → toast "Duplicate pending review" + row shows badge

Modal closes → list refreshes

Screen 3: Lead Detail Page
URL: /partner/leads/:id

Features:

Back link to /partner/leads

Customer section

Project section

Submission details (with attribution lock)

Current status (large badge)

Timeline (status changes only)

Booking section (if exists)

Commission section (if exists)

Link to commission detail (PP-05)

No edit/delete buttons — read-only.

12. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own partner	Backend middleware
BR-2	Submit only in mapped cities	Backend validation
BR-3	Submit only for published projects	Backend validation
BR-4	Duplicate detection: same mobile + same project	Backend check
BR-5	Duplicate → duplicate_status = 'pending_review'	Backend
BR-6	Consent mandatory	Validation
BR-7	Lead immutable after submission	No PATCH/DELETE endpoints
BR-8	Status display uses partner-friendly labels	Backend + frontend
BR-9	Employee names NOT visible	Backend filter
BR-10	Follow-up notes NOT visible	Backend filter
BR-11	Internal notes NOT visible	Backend filter
BR-12	Builder commission NOT visible	Backend filter
BR-13	Booking info visible (read-only)	Backend join
BR-14	Commission info visible (read-only)	Backend join
BR-15	Attribution lock visible (read-only)	Backend
BR-16	Mobile masked in list, full in detail	Backend response
BR-17	Pagination 20/page, newest first	Backend
BR-18	Rate limit: 50 leads/day per partner	Backend (configurable)
BR-19	Cross-partner access blocked (403)	Backend scope
BR-20	Submit lead → audit logged	audit_logs
BR-21	Auto-assign to call center queue (non-duplicate)	Backend
BR-22	Duplicate → notify city admin + call center	Backend
BR-23	No export	No export endpoint
BR-24	commission_received status hidden from partner	Backend filter
BR-25	duplicate_status = 'pending_review' shown as badge	Backend + frontend
13. AUDIT LOG EVENTS
Event	entity_type	action
Lead submitted	lead	create
Lead viewed	❌	Not logged
Lead list viewed	❌	Not logged
14. UI STATES
Loading states
Page header skeleton

KPI cards skeleton

Table skeleton

Modal submit loading

Detail page skeleton

Empty states
State	Display
No leads yet	"No leads yet" + "Submit Your First Lead" CTA
No filter results	"No leads found matching filters" + "Clear Filters"
No mapped cities	"No cities mapped. Contact Super Admin." (in modal)
No published projects	"No active projects in this city" (in modal)
No booking yet	(booking section hidden)
No commission yet	(commission section hidden)
Error states
API error → toast + retry

Validation error → inline

Rate limit (429) → "Daily submission limit reached. Try again tomorrow."

Forbidden (403) → "You don't have access"

Duplicate → graceful (not error — toast + badge)

Success states
Lead submitted → modal closes + toast "Lead submitted. Company team will contact the customer."

Duplicate submitted → modal closes + toast "Lead submitted for review (duplicate detected)"

15. ACCEPTANCE CRITERIA
Leads Page
□ Page loads with header + Submit button + KPI cards + filters + list
□ Only own leads visible
□ KPI counts correct (total, approved, duplicate pending, bookings)
□ Filters work: search, status, project, date range
□ Pagination: 20/page, newest first
□ Status badges use partner-friendly labels
□ Duplicate badge shown on pending_review rows
□ Mobile masked (98765****0)
□ Empty state shown when no leads
Submit Lead Modal
□ Modal opens on "+ Submit Lead" button
□ All fields render correctly
□ City dropdown shows mapped cities only
□ Project dropdown shows published projects in selected city
□ Property type dropdown shows predefined options
□ Consent checkbox mandatory (submit disabled if unchecked)
□ Referral code auto-shown
□ Validation works on all fields
□ Submit → lead created
□ Duplicate detected → duplicate_status = 'pending_review' + toast
□ Non-duplicate → duplicate_status = 'none'
□ Optimistic add to list
□ Modal closes on success
□ List refreshes
Lead Detail
□ Detail loads with all sections
□ Customer info (full mobile + email)
□ Project info
□ Submission details (source, referral code, attribution lock)
□ Current status badge
□ Timeline (status changes only — no internal follow-ups)
□ Booking section (if exists)
□ Commission section (if exists)
□ Link to commission detail
□ No edit/delete buttons
□ Employee names NOT shown
□ Follow-up notes NOT shown
Security
□ Cross-partner access blocked (403)
□ Cannot submit in non-mapped city (403)
□ Cannot submit for unpublished project (403)
□ Cannot edit submitted lead (no endpoint)
□ Cannot delete lead (no endpoint)
General
□ Data auto-scoped to own partner
□ Audit log on submission
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
16. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/partner/leads — list (own leads, filters, pagination)
□ POST /api/partner/leads — submit + duplicate check + customer dedup
□ GET /api/partner/leads/:id — detail (partner view)
□ GET /api/partner/leads/:id/timeline — status changes only
□ GET /api/partner/leads/filters — mapped cities + projects + statuses
□ GET /api/partner/leads/stats — KPI counts
□ Partner scope middleware (source_partner_id = currentUser.partner_id)
□ City mapping validation (submit)
□ Project validation (published + in city)
□ Duplicate detection (mobile + project)
□ Customer dedup (find or create)
□ Consent validation
□ Rate limit (50 leads/day)
□ Status display mapping (internal → partner-friendly)
□ Data filtering (hide employee names, follow-ups, internal notes, builder commission)
□ Auto-assign to call center queue (non-duplicate)
□ Notification triggers (duplicate → admin)
□ Audit log integration
□ PII masking (list vs detail)
Frontend
□ Leads page (header + KPIs + filters + list)
□ Submit Lead button + modal
□ Form fields + validation
□ City → Project cascade
□ Consent checkbox (mandatory)
□ Referral code display
□ Duplicate toast + badge
□ Table with pagination
□ Filter bar
□ Status badges (partner-friendly)
□ Row click → detail
□ Lead detail page
□ Timeline component
□ Booking section (conditional)
□ Commission section (conditional)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Optimistic UI updates
□ Responsive layout
17. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-PP-02

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-02-Partner-Leads.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Layout** | Single page — Submit modal + My Leads list |
| **Data scope** | Auto-filtered to own partner |
| **City restriction** | Mapped cities only |
| **Project restriction** | Published in mapped city |
| **Duplicate detection** | Same mobile + same project |
| **Consent** | Mandatory checkbox |
| **Immutability** | No edit/delete after submit |
| **Status display** | Partner-friendly labels |
| **Employee visibility** | ❌ Hidden |
| **Booking info** | ✅ Visible (read-only) |
| **Commission info** | ✅ Visible (read-only) |
| **Filters** | Search, status, project, date |
| **Pagination** | 20/page, newest first |
| **Export** | ❌ Not available |
| **Rate limit** | 50 leads/day |

---

