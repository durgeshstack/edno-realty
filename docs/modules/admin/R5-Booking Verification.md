# RESPONSIBILITY-CA-05 — Booking Verification (City Admin)

**Sequence:** CA-05 (City Admin #5)  
**Role:** City Admin  
**Depends on:** #1 Auth, #3 Cities, CA-02 Employee Management, CA-03 Leads Management, CA-04 Site Visits, #11 Booking Verification (Super Admin), #13 Commission Calculation  
**Blocks:** Commission calculation (own city), Sales pipeline completion

---

## 1. OVERVIEW

City Admin apne city ke **all bookings** manage karta hai — verification + operational control. Own city bookings ka CRM verify (parallel to Super Admin), reject, cancel, edit (pending), documents view.

**Core principle:**
- **Auto-scoped to own city** (via `project.city_id`)
- **CRM verify** — same as Super Admin (#11), parallel verification
- **CRM reject** — with mandatory reason
- **Cancel** — with category + reason + clawback warning
- **Edit** — only while `pending`
- **Builder confirms** (Builder Portal) + **CRM verifies** (City Admin / Super Admin) — dual verification
- **View commission link** — read-only (Accountant manages payouts)

**What City Admin does:**
- View all bookings (own city)
- View booking detail (full context)
- **CRM verify** bookings (after builder confirmed)
- **CRM reject** bookings (with reason)
- **Cancel** bookings (with category + reason)
- **Edit** bookings (while pending only)
- View/upload documents
- View commission link (read-only)
- Excel export

**What City Admin does NOT do:**
- Create booking (Sales Exec)
- Builder confirm (Builder Portal)
- Enter builder commission received (Accountant)
- Process partner payout (Accountant)
- Configure commission rules (Super Admin)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] CA-02 Employee Management complete — Sales Executives + CC Executives exist
- [ ] CA-03 Leads Management complete — leads exist in own city
- [ ] CA-04 Site Visits complete — site visits exist
- [ ] #11 Booking Verification (Super Admin) complete — booking schema + base endpoints
- [ ] #13 Commission Calculation complete — commission link
- [ ] Phase 1 base tables: `bookings`, `booking_status_history`, `booking_documents`, `units`, `leads`, `customers`, `projects`, `builder_commissions`, `partner_commissions`, `commission_clawbacks`
- [ ] `projects.city_id` link exists (for city scoping)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city** (via `project.city_id`) |
| D-2 | CRM verify | **Same as Super Admin** — parallel verification |
| D-3 | Builder confirm | **❌ Not City Admin's role** (Builder Portal) |
| D-4 | CRM reject | **✅ Allowed** with mandatory reason |
| D-5 | Cancel | **✅ Allowed** with category + reason |
| D-6 | Edit | **✅ While pending only** |
| D-7 | Create booking | **❌ Not allowed** (Sales Exec) |
| D-8 | Documents | **View + upload** (Sales Exec uploads, City Admin can add) |
| D-9 | Commission link | **View only** (read-only) |
| D-10 | Clawback | **Auto-triggered** on cancel (within 30-day window) |
| D-11 | Pagination | **20/page**, newest first |
| D-12 | Filters | Date, status, project, partner, executive, cancellation category |
| D-13 | Export | **Excel only** |
| D-14 | Bulk actions | **No** (Phase 1) |
| D-15 | Auto-cancel | **Visible** (system-triggered after 7 days if builder doesn't confirm) |
| D-16 | Commission link visibility | **Yes** — read-only link to partner commission |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Booking list** (own city) — filter + pagination
- **Booking detail** — customer, project, unit, amounts, timeline, documents, commission
- **CRM verify** — after builder confirmed → `crm_verified` → `confirmed`
- **CRM reject** — with mandatory reason → `rejected`
- **Cancel booking** — with category + reason (any stage)
- **Edit booking** — while `pending` only
- **Documents** — view + upload
- **Commission link** — read-only view
- **Timeline** — status history
- **Filters** — date, status, project, partner, executive, cancellation category
- **Excel export**
- **Audit log**

### ❌ OUT OF SCOPE

- **Create booking** — Sales Exec only (from lead detail)
- **Builder confirmation** — Builder Portal only
- **Edit after builder confirms** — locked (must cancel + recreate)
- **Enter builder commission received** — Accountant only
- **Partner payout** — Accountant only
- **Configure commission rules** — Super Admin only
- **Bulk actions** — Phase 1
- **Delete booking** — never (business data)

---

## 5. BOOKING STATUSES (from #11)

| Status | Meaning | Unit status |
|---|---|---|
| `pending` | Created by Sales Exec — awaiting builder confirmation | `on_hold` |
| `builder_confirmed` | Builder confirmed — awaiting CRM verification | `on_hold` |
| `crm_verified` | CRM verified — final confirmation in progress | `on_hold` |
| `confirmed` | Both confirmations done — booking complete | `booked` |
| `rejected` | Rejected by builder OR CRM | `available` |
| `cancelled` | Cancelled (customer backed out, etc.) | `available` |
| `auto_cancelled` | Auto-cancelled after X days (builder didn't act) | `available` |

### City Admin Actions by Status

| Status | Can Verify? | Can Reject? | Can Cancel? | Can Edit? |
|---|---|---|---|---|
| `pending` | ❌ (builder must confirm first) | ❌ | ✅ | ✅ |
| `builder_confirmed` | ✅ | ✅ | ✅ | ❌ |
| `crm_verified` | (auto → confirmed) | ❌ | ✅ | ❌ |
| `confirmed` | ❌ | ❌ | ✅ (clawback window) | ❌ |
| `rejected` | ❌ | ❌ | ❌ | ❌ |
| `cancelled` | ❌ | ❌ | ❌ | ❌ |
| `auto_cancelled` | ❌ | ❌ | ❌ | ❌ |

---

## 6. DATABASE SCHEMA

### Existing tables (from #11 — no changes needed)

```sql
-- bookings (already exists)
-- booking_status_history (already exists)
-- booking_documents (already exists)
-- units (already exists)
-- builder_commissions (already exists)
-- partner_commissions (already exists)
-- commission_clawbacks (already exists)
bookings table — confirm key columns
sql
-- Key columns (from #11):
--   id, booking_code, lead_id, customer_id, project_id, unit_id,
--   partner_id, sales_exec_id, call_center_exec_id,
--   booking_date, booking_amount, total_value, agreement_value,
--   status, builder_confirmed_at, builder_confirmed_by,
--   crm_verified_at, crm_verified_by,
--   cancellation_date, cancellation_reason,
--   cancelled_by, cancelled_at, cancellation_category,
--   builder_action_deadline, notes, created_by, created_at, updated_at
No schema changes needed.

City scoping
sql
-- Auto-filter via project's city_id
JOIN projects p ON p.id = bookings.project_id
WHERE p.city_id = :currentUserCityId
7. API ENDPOINTS
7.1 Booking Management (City Admin)
#	Method	Endpoint	Purpose
1	GET	/api/bookings	List (own city, filters + pagination)
2	GET	/api/bookings/:id	Detail (full context)
3	POST	/api/bookings/:id/verify	CRM verify
4	POST	/api/bookings/:id/reject	CRM reject
5	POST	/api/bookings/:id/cancel	Cancel booking
6	PATCH	/api/bookings/:id	Edit (pending only)
7	GET	/api/bookings/:id/timeline	Status history
8	GET	/api/bookings/export	Excel export
7.2 Documents
#	Method	Endpoint	Purpose
9	GET	/api/bookings/:id/documents	List documents
10	POST	/api/bookings/:id/documents	Upload document
11	DELETE	/api/bookings/:id/documents/:docId	Delete document
12	GET	/api/bookings/:id/documents/:docId/download	Download (signed URL)
7.3 Stats
#	Method	Endpoint	Purpose
13	GET	/api/bookings/stats	KPI counts for dashboard
8. API DETAILS
8.1 GET /api/bookings — List
Query params:

text
?search=BOOK-2026-0001             (booking_code, customer name/mobile, unit number, project name)
&status=pending|builder_confirmed|crm_verified|confirmed|rejected|cancelled|auto_cancelled|all
&project_id=25
&partner_id=10
&partner_filter=attributed|direct|all   (default all)
&sales_exec_id=15
&call_center_exec_id=8
&cancellation_category=customer_backed_out|payment_failed|found_other_property|builder_issue|price_disagreement|other|all
&date_from=2026-12-01
&date_to=2026-12-31
&show_cancelled=false               (default false — hide cancelled/rejected/auto_cancelled)
&page=1&limit=20
&sort_by=booking_date|created_at|status
&sort_order=desc
Role scoping: Middleware auto-filters by project.city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "customer": {
        "id": 250,
        "name": "Rahul Sharma",
        "mobile": "9876543210"
      },
      "project": {
        "id": 25,
        "name": "Green Valley Residency"
      },
      "unit": {
        "id": 1001,
        "unit_number": "A-101",
        "unit_type": "2 BHK"
      },
      "partner": {
        "id": 10,
        "name": "Sharma Properties",
        "partner_code": "PART0001"
      },
      "sales_exec": { "id": 15, "name": "Amit Kumar" },
      "call_center_exec": { "id": 8, "name": "Priya Singh" },
      "booking_date": "2026-12-12",
      "booking_amount": 200000,
      "total_value": 4500000,
      "agreement_value": 4450000,
      "status": "builder_confirmed",
      "builder_action_deadline": "2026-12-19T10:00:00Z",
      "builder_confirmed_at": "2026-12-13T14:00:00Z",
      "crm_verified_at": null,
      "created_at": "2026-12-12T10:00:00Z",
      "actions_available": {
        "can_verify": true,
        "can_reject": true,
        "can_cancel": true,
        "can_edit": false
      }
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 140,
    "total_pages": 7
  },
  "filters": {
    "status": "all",
    "partner_filter": "all",
    "show_cancelled": false
  }
}
8.2 GET /api/bookings/:id — Detail
Response:

json
{
  "id": 100,
  "booking_code": "BOOK-2026-0001",
  "status": "builder_confirmed",
  "booking_date": "2026-12-12",
  "booking_amount": 200000,
  "total_value": 4500000,
  "agreement_value": 4450000,
  "notes": "Customer visited builder office, paid token amount",

  "customer": {
    "id": 250,
    "customer_code": "CUST0250",
    "name": "Rahul Sharma",
    "mobile": "9876543210",
    "email": "rahul@example.com"
  },

  "lead": {
    "id": 500,
    "lead_code": "LEAD0500",
    "source": "partner",
    "source_partner": {
      "id": 10,
      "partner_code": "PART0001",
      "name": "Sharma Properties",
      "referral_code": "RAJESH10"
    },
    "attribution_type": "partner"
  },

  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "builder": { "id": 1, "name": "ABC Developers" },
    "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" }
  },

  "unit": {
    "id": 1001,
    "unit_number": "A-101",
    "floor": "1",
    "unit_type": "2 BHK",
    "area_sqft": 1000,
    "price": 4500000
  },

  "sales_exec": {
    "id": 15,
    "employee_code": "EMP0015",
    "name": "Amit Kumar"
  },
  "call_center_exec": {
    "id": 8,
    "employee_code": "EMP0008",
    "name": "Priya Singh"
  },

  "timeline": {
    "created_at": "2026-12-12T10:00:00Z",
    "created_by": { "id": 15, "name": "Amit Kumar" },
    "builder_action_deadline": "2026-12-19T10:00:00Z",
    "builder_confirmed_at": "2026-12-13T14:00:00Z",
    "builder_confirmed_by": { "id": 1, "name": "ABC Developers" },
    "crm_verified_at": null,
    "crm_verified_by": null,
    "confirmed_at": null,
    "cancelled_at": null,
    "cancelled_by": null
  },

  "documents": [
    {
      "id": 50,
      "doc_type": "booking_form",
      "file_name": "booking_form.pdf",
      "file_url": "https://s3.../booking_form.pdf",
      "uploaded_at": "2026-12-12T11:00:00Z",
      "uploaded_by": { "id": 15, "name": "Amit Kumar" }
    }
  ],

  "status_history": [
    {
      "from_status": null,
      "to_status": "pending",
      "actor_type": "sales_exec",
      "changed_by": { "id": 15, "name": "Amit Kumar" },
      "created_at": "2026-12-12T10:00:00Z"
    },
    {
      "from_status": "pending",
      "to_status": "builder_confirmed",
      "actor_type": "builder",
      "changed_by": { "id": 1, "name": "ABC Developers" },
      "created_at": "2026-12-13T14:00:00Z"
    }
  ],

  "commission": {
    "partner_commission_id": null,
    "status": "pending_booking_confirmation",
    "view_link": null
  },

  "actions_available": {
    "can_verify": true,
    "can_reject": true,
    "can_cancel": true,
    "can_edit": false
  }
}
Actions available logic:

can_verify = status == 'builder_confirmed'

can_reject = status == 'builder_confirmed'

can_cancel = status IN ('pending','builder_confirmed','crm_verified','confirmed')

can_edit = status == 'pending'

8.3 POST /api/bookings/:id/verify — CRM Verify
Request:

json
{
  "notes": "Data verified against builder confirmation"
}
Validation:

Booking status = builder_confirmed (builder must have confirmed first)

City Admin scope: booking's project's city = own city

notes — optional

On success:

Update bookings.status = 'crm_verified'

crm_verified_at = NOW(), crm_verified_by = currentUser

Auto-confirm (both verifications done): status = 'confirmed'

Update unit: units.status = 'booked'

Insert booking_status_history entries (crm_verified + confirmed)

Trigger commission calculation (#13)

Send notifications:

Builder — booking confirmed

Partner (if attributed) — booking confirmed

Sales Exec — booking confirmed

Audit log

Success (200):

json
{
  "id": 100,
  "status": "confirmed",
  "verified_at": "2026-12-14T16:00:00Z",
  "verified_by": { "id": 5, "name": "City Admin" },
  "unit_status_updated": { "id": 1001, "status": "booked" },
  "commission_triggered": true,
  "message": "Booking verified and confirmed."
}
Errors:

400 — booking not in builder_confirmed status

403 — City Admin trying to verify other city's booking

404 — not found

8.4 POST /api/bookings/:id/reject — CRM Reject
Request:

json
{
  "reason": "Booking amount mismatch — builder confirmed 2.5L, CRM shows 2L"
}
Validation:

Booking status = builder_confirmed

reason — required, 10–500 chars

City Admin scope

On success:

status = 'rejected'

crm_rejected_at = NOW(), crm_rejected_by = currentUser, crm_rejection_reason = reason

Release unit: units.status = 'available'

Insert booking_status_history entry

Notify builder + sales exec

Audit log

Success (200):

json
{
  "id": 100,
  "status": "rejected",
  "reason": "Booking amount mismatch — builder confirmed 2.5L, CRM shows 2L",
  "unit_released": { "id": 1001, "status": "available" },
  "message": "Booking rejected. Builder and sales exec notified."
}
8.5 POST /api/bookings/:id/cancel — Cancel Booking
Request:

json
{
  "category": "customer_backed_out",
  "reason": "Customer found another property nearby"
}
Categories (predefined):

customer_backed_out

payment_failed

found_other_property

builder_issue

price_disagreement

other

Validation:

category — required, one of predefined

reason — required, 10–500 chars

Booking status in pending | builder_confirmed | crm_verified | confirmed

City Admin scope

On success:

sql
BEGIN;
  -- Cancel booking
  UPDATE bookings SET
    status = 'cancelled',
    cancelled_at = NOW(),
    cancelled_by = :currentUserId,
    cancellation_category = :category,
    cancellation_reason = :reason
  WHERE id = :bookingId;

  -- Release unit
  UPDATE units SET status = 'available', last_verified_at = NOW()
  WHERE id = :unitId;

  -- Insert history
  INSERT INTO booking_status_history ...

  -- Commission clawback check (if confirmed)
  IF was_confirmed THEN
    -- Check 30-day window (from settings)
    IF days_since_confirmation <= clawback_window_days THEN
      -- Full clawback triggered
      -- Reverse builder commission (if received)
      -- Reverse partner commission (if paid) OR add clawback
    ELSE
      -- Flag for manual review
    END IF;
  END IF;
COMMIT;
Success (200):

json
{
  "id": 100,
  "status": "cancelled",
  "unit_released": { "id": 1001, "status": "available" },
  "clawback": {
    "applicable": true,
    "days_since_confirmation": 15,
    "within_window": true,
    "status": "triggered"
  },
  "message": "Booking cancelled. Unit released. Clawback triggered."
}
8.6 PATCH /api/bookings/:id — Edit (Pending Only)
Request (partial):

json
{
  "booking_amount": 250000,
  "agreement_value": 4400000,
  "notes": "Updated after customer negotiation"
}
Editable fields (only while pending):

booking_amount

agreement_value

notes

call_center_exec_id

Locked fields (cannot edit):

customer_id, project_id, unit_id, partner_id, booking_date, total_value

Validation:

Booking status = pending

City Admin scope

booking_amount > 0

agreement_value > 0, ≤ total_value

On success:

Update fields

Insert booking_status_history entry (status stays pending, notes log edit)

Notify builder — "Booking updated, please re-confirm" (if already notified)

Audit log

Success (200): Updated booking object

Error (409):

json
{
  "error": "not_editable",
  "message": "Booking can only be edited while pending. Current status: builder_confirmed"
}
8.7 GET /api/bookings/:id/timeline
Response:

json
{
  "booking_id": 100,
  "booking_code": "BOOK-2026-0001",
  "timeline": [
    {
      "from_status": null,
      "to_status": "pending",
      "actor_type": "sales_exec",
      "changed_by": { "id": 15, "name": "Amit Kumar" },
      "notes": "Booking created",
      "created_at": "2026-12-12T10:00:00Z"
    },
    {
      "from_status": "pending",
      "to_status": "builder_confirmed",
      "actor_type": "builder",
      "changed_by": { "id": 1, "name": "ABC Developers" },
      "notes": "Builder confirmed",
      "created_at": "2026-12-13T14:00:00Z"
    },
    {
      "from_status": "builder_confirmed",
      "to_status": "crm_verified",
      "actor_type": "city_admin",
      "changed_by": { "id": 5, "name": "City Admin" },
      "notes": "CRM verified",
      "created_at": "2026-12-14T16:00:00Z"
    },
    {
      "from_status": "crm_verified",
      "to_status": "confirmed",
      "actor_type": "system",
      "changed_by": null,
      "notes": "Auto-confirmed (both verifications done)",
      "created_at": "2026-12-14T16:00:00Z"
    }
  ]
}
8.8 GET /api/bookings/export — Excel
Query params: same as list

Response: Excel file download
Filename: Bookings_Jaipur_2026-12-21.xlsx

Columns: Booking Code, Customer, Project, Unit, Partner, Booking Amount, Total Value, Agreement Value, Status, Booking Date, Builder Confirmed At, CRM Verified At, Confirmed At, Cancelled At, Cancellation Reason

8.9 Documents Endpoints
GET /api/bookings/:id/documents — list documents
POST /api/bookings/:id/documents — upload (multipart)

doc_type: booking_form | payment_receipt | id_proof | agreement | other

File: max 10 MB, PDF/JPG/PNG
DELETE /api/bookings/:id/documents/:docId — delete
GET /api/bookings/:id/documents/:docId/download — signed URL (5 min expiry)

8.10 GET /api/bookings/stats — KPIs
Response:

json
{
  "city_id": 1,
  "today": {
    "bookings_created": 5,
    "bookings_confirmed": 3,
    "bookings_cancelled": 1
  },
  "this_month": {
    "total_bookings": 140,
    "pending_builder_confirmation": 15,
    "pending_crm_verification": 8,
    "confirmed": 95,
    "cancelled": 18,
    "rejected": 4,
    "total_value": 630000000,
    "avg_booking_value": 4500000
  },
  "by_status": {
    "pending": 15,
    "builder_confirmed": 8,
    "crm_verified": 0,
    "confirmed": 95,
    "cancelled": 18,
    "rejected": 4,
    "auto_cancelled": 0
  }
}
9. FRONTEND SCREENS
9.1 Bookings List
URL: /admin/bookings

text
┌──────────────────────────────────────────────────────────────┐
│  Bookings · Jaipur                         [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Project ▾] [Partner ▾]          │
│  [Sales Exec ▾] [Date Range ▾] [Show Cancelled ☐]           │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬─────────────┬──────────┬───────┬───────┬─────────┐ │
│  │Code  │Customer     │Project   │Unit   │Partner│Status   │ │
│  ├──────┼─────────────┼──────────┼───────┼───────┼─────────┤ │
│  │B0001 │Rahul Sharma │GreenVal. │A-101  │Sharma │🟡 BC    │ │
│  │B0002 │Priya Singh  │Skyline   │B-205  │—      │🟡 Pnd   │ │
│  │B0003 │Amit Kumar   │GreenVal. │A-102  │Royal  │🟢 Cnf   │ │
│  └──────┴─────────────┴──────────┴───────┴───────┴─────────┘ │
│                                                              │
│  ◀ 1 2 3 ... 7 ▶   Showing 1–20 of 140   20/page ▾        │
└──────────────────────────────────────────────────────────────┘
Status badges:

🟢 Confirmed

🟡 Builder Confirmed (pending CRM verify) — actionable

⏳ Pending (builder confirmation)

🔴 Rejected

⚫ Cancelled

⚠️ Auto-Cancelled

Row actions:

View

Verify (if builder_confirmed)

Reject (if builder_confirmed)

Cancel (if cancellable)

Edit (if pending)

9.2 Booking Detail
URL: /admin/bookings/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back  BOOK-2026-0001 · Builder Confirmed [Verify] [⋮]   │
├──────────────────────────────────────────────────────────────┤
│  STATUS TIMELINE                                              │
│  ┌────────────────────────────────────────────────────┐      │
│  │ ✅ Created         Dec 12, 10:00 · Amit Kumar      │      │
│  │ ✅ Builder Conf.   Dec 13, 14:00 · ABC Developers  │      │
│  │ ⏳ CRM Verified    Pending...                       │      │
│  │ ⏳ Confirmed       Pending...                       │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  CUSTOMER                                                     │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Name                │ Rahul Sharma                   │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Email               │ rahul@example.com              │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  PROJECT & UNIT                                               │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Builder             │ ABC Developers                 │    │
│  │ Unit                │ A-101 · 2 BHK · 1000 sqft      │    │
│  │ Price               │ ₹45,00,000                     │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BOOKING DETAILS                                              │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Booking Date        │ Dec 12, 2026                   │    │
│  │ Booking Amount      │ ₹2,00,000                      │    │
│  │ Total Value         │ ₹45,00,000                     │    │
│  │ Agreement Value     │ ₹44,50,000                     │    │
│  │ Partner             │ Sharma Properties (PART0001)   │    │
│  │ Sales Executive     │ Amit Kumar                     │    │
│  │ Call Center Exec    │ Priya Singh                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  DOCUMENTS (1)                                                │
│  • booking_form.pdf · [View] [Delete]                        │
│  [+ Upload Document]                                          │
│                                                               │
│  COMMISSION                                                   │
│  • Partner Commission: Pending calculation                    │
│  (After booking confirmed → commission will be calculated)   │
│                                                               │
│  AUDIT HISTORY                                                │
│  [View full →]                                                │
└──────────────────────────────────────────────────────────────┘
Action bar (contextual):

pending → [Edit] [Cancel]

builder_confirmed → [Verify & Confirm] [Reject] [Cancel]

crm_verified → [Cancel]

confirmed → [Cancel] (with clawback warning)

Terminal statuses → no actions

9.3 CRM Verify Modal
text
┌──────────────────────────────────────┐
│  Verify Booking                  ✕  │
├──────────────────────────────────────┤
│  BOOK-2026-0001                      │
│  Rahul Sharma · A-101 · Green Valley │
│                                      │
│  Builder Confirmation:                │
│  ✅ Confirmed by ABC Developers      │
│     Dec 13, 14:00                    │
│                                      │
│  Verify booking data:                 │
│  ☐ Booking amount matches builder    │
│  ☐ Agreement value matches           │
│  ☐ Customer details correct          │
│                                      │
│  Notes (optional)                     │
│  [__________________________________]│
│                                      │
│  Once verified:                       │
│  ✅ Unit → Booked                     │
│  ✅ Booking confirmed                 │
│  ✅ Commission calculation triggered │
│  ✅ Partner + Builder + Sales notified│
│                                      │
│  [Cancel]  [Verify & Confirm]        │
└──────────────────────────────────────┘
9.4 CRM Reject Modal
text
┌──────────────────────────────────────┐
│  Reject Booking                  ✕  │
├──────────────────────────────────────┤
│  BOOK-2026-0001                      │
│                                      │
│  Reason * (mandatory, 10-500 chars)   │
│  ┌──────────────────────────────────┐│
│  │ Booking amount mismatch — builder ││
│  │ confirmed 2.5L, CRM shows 2L      ││
│  └──────────────────────────────────┘│
│                                      │
│  ⚠️ Builder and sales exec will be   │
│  notified. Unit will be released.    │
│                                      │
│  [Cancel]  [Reject]                  │
└──────────────────────────────────────┘
9.5 Cancel Booking Modal
text
┌──────────────────────────────────────┐
│  Cancel Booking                  ✕  │
├──────────────────────────────────────┤
│  BOOK-2026-0001 · Builder Confirmed  │
│  Rahul Sharma · A-101 · Green Valley │
│                                      │
│  Category *                           │
│  [Dropdown ▾]                         │
│    • Customer backed out              │
│    • Payment failed                   │
│    • Found other property             │
│    • Builder issue                    │
│    • Price disagreement               │
│    • Other                            │
│                                      │
│  Reason * (10-500 chars)              │
│  [__________________________________]│
│                                      │
│  ⚠️ This will:                        │
│  • Release unit to Available          │
│  • Notify builder + partner + sales   │
│  • Trigger clawback (if confirmed)    │
│                                      │
│  [Back]  [Cancel Booking]            │
└──────────────────────────────────────┘
If booking is confirmed:

Additional warning: "This booking was confirmed X days ago. Cancellation will trigger full clawback (within 30-day window)."

9.6 Edit Booking Modal (Pending only)
text
┌──────────────────────────────────────┐
│  Edit Booking                    ✕  │
├──────────────────────────────────────┤
│  BOOK-2026-0002 · Pending            │
│                                      │
│  Booking Amount *  [₹2,50,000]        │
│  Agreement Value   [₹44,00,000]       │
│  Call Center Exec  [Priya Singh ▾]    │
│  Notes             [Updated after    │
│                     negotiation____]  │
│                                      │
│  Locked fields: Customer, Unit,       │
│  Project, Partner, Booking Date       │
│                                      │
│  ⚠️ Editing will notify builder to   │
│  re-confirm.                          │
│                                      │
│  [Cancel]  [Save Changes]            │
└──────────────────────────────────────┘
10. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city (via project.city_id)	Backend middleware
BR-2	Cannot create booking	No POST endpoint
BR-3	Cannot builder confirm	No endpoint (Builder Portal)
BR-4	CRM verify only when builder_confirmed	Status check
BR-5	CRM reject only when builder_confirmed	Status check
BR-6	Reject reason mandatory (10–500 chars)	Validation
BR-7	Cancel allowed at pending/builder_confirmed/crm_verified/confirmed	Status check
BR-8	Cancel requires category + reason	Validation
BR-9	Cancel after confirmed → clawback (within 30-day window)	Trigger
BR-10	Cancel >30 days → flag for manual review	Flag
BR-11	Edit only while pending	Status check
BR-12	Locked fields cannot be edited	Backend validation
BR-13	Edit → notify builder to re-confirm	Notification
BR-14	Documents — max 10 MB, PDF/JPG/PNG	Upload validation
BR-15	Unit released on reject/cancel	Auto-update
BR-16	Unit → booked on confirm	Auto-update
BR-17	Commission calculated on confirm	Trigger (#13)
BR-18	Commission view — read-only	No edit endpoints
BR-19	Cannot delete bookings	No DELETE endpoint
BR-20	No bulk actions	Phase 1
BR-21	Pagination 20/page, newest first	Backend
BR-22	All writes audit logged	audit_logs
BR-23	Excel export filtered	Export endpoint
BR-24	Auto-cancel visible (from #11 cron)	Read-only display
11. AUDIT LOG EVENTS
Event	entity_type	action
Booking verified (CRM)	booking	crm_verify
Booking rejected (CRM)	booking	crm_reject
Booking cancelled	booking	cancel
Booking edited	booking	update
Document uploaded	booking_document	create
Document deleted	booking_document	delete
Booking exported	report_export	export
Booking viewed	❌	Not logged
12. UI STATES
Loading states
List skeleton

Detail skeleton

Timeline loading

Modal loading

Empty states
State	Display
No bookings yet	"No bookings in your city yet"
No filter results	"No bookings found matching filters" + "Clear Filters"
No pending verification	"No bookings pending CRM verification" 🎉
No documents	"No documents uploaded" + "Upload" CTA
Error states
API error → toast

Block error (409) → modal with details

Validation error → inline

Forbidden (403) → "You don't have access"

Success states
Verified → toast "Booking confirmed. Commission calculation triggered."

Rejected → toast "Booking rejected. Builder notified."

Cancelled → toast "Booking cancelled. Unit released."

Edited → toast "Booking updated. Builder notified to re-confirm."

Document uploaded → toast

Export → auto-download

13. ACCEPTANCE CRITERIA
List
□ List loads with filters + pagination
□ Only own city bookings visible
□ Filter by search, status, project, partner, sales exec, date range, cancellation category
□ Show cancelled toggle
□ Pagination: 20/page, newest first
□ Status badges correct
□ Excel export works
Detail
□ Detail loads with all sections
□ Customer, project, unit, amounts info correct
□ Timeline shows all events
□ Documents list + download works
□ Commission link visible (if calculated)
□ Action buttons enabled/disabled based on status
CRM Verify
□ Verify modal opens (only when builder_confirmed)
□ Checklist shown
□ Confirm → crm_verified → confirmed (auto)
□ Unit → booked
□ Commission calculation triggered
□ Notifications sent
□ Audit log created
CRM Reject
□ Reject modal opens (only when builder_confirmed)
□ Reason required
□ Confirm → status = rejected
□ Unit released
□ Notifications sent
□ Audit log created
Cancel
□ Cancel modal opens (any active status)
□ Category required
□ Reason required
□ Confirm → status = cancelled
□ Unit released
□ Clawback triggered (if confirmed ≤30 days)
□ Clawback flag (if confirmed >30 days)
□ Notifications sent
□ Audit log created
Edit
□ Edit modal opens (only when pending)
□ Editable fields: amounts, notes, call_center_exec
□ Locked fields not editable
□ Save → updates + notify builder
□ Audit log created
Documents
□ Upload document (max 10 MB, PDF/JPG/PNG)
□ Multiple documents per booking
□ Download via signed URL
□ Delete document
General
□ Data auto-scoped to own city
□ Cannot create bookings
□ Cannot builder confirm
□ Cannot edit after builder confirms
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
14. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/bookings — list (city scope, filters, pagination)
□ GET /api/bookings/:id — detail (full context)
□ POST /api/bookings/:id/verify — CRM verify
□ POST /api/bookings/:id/reject — CRM reject
□ POST /api/bookings/:id/cancel — cancel (with clawback trigger)
□ PATCH /api/bookings/:id — edit (pending only)
□ GET /api/bookings/:id/timeline — status history
□ GET /api/bookings/export — Excel
□ Documents endpoints (4) — list, upload, delete, download
□ GET /api/bookings/stats — KPIs
□ City scope middleware (via project's city_id)
□ Status validation (verify/reject/cancel/edit)
□ Clawback trigger logic (on cancel)
□ Commission calculation trigger (on confirm)
□ Unit status auto-update
□ Notification triggers (verify, reject, cancel, edit)
□ Audit log integration
Frontend
□ Bookings list page
□ Filter bar
□ Pagination
□ Status badges
□ Detail page
□ Timeline component
□ Documents section (list, upload, delete)
□ Commission link (view only)
□ Verify modal (checklist + notes)
□ Reject modal (reason)
□ Cancel modal (category + reason + clawback warning)
□ Edit modal (pending only)
□ Export dropdown (Excel)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Optimistic UI updates
□ Responsive layout
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-05

text

---

