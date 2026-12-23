# RESPONSIBILITY-CA-08 — Inventory Verification (City Admin)

**Sequence:** CA-08 (City Admin #8)  
**Role:** City Admin (primary verifier for own city)  
**Depends on:** #1 Auth, #3 Cities, CA-07 Project Approval, #10 Inventory Verification (Super Admin)  
**Blocks:** Customer portal inventory accuracy, CA-05 Booking Verification

---

## 1. OVERVIEW

City Admin apne city ke **post-publish unit changes** verify karta hai. Builder propose karta hai → City Admin verify karta hai → customer ko updated data dikhta hai. **Dual control** system hai — builder propose, admin verify.

**Core principle:**
- **Auto-scoped to own city** (via `project.city_id = currentUser.city_id`)
- **Primary verifier** — City Admin own city changes verify karta hai
- **Super Admin parallel** — override access (from #10)
- **What needs verification:** price change, status change, new unit, removal
- **Structural fields locked** — area, floor, unit_type, unit_number (after project approval)
- **Booking-driven status updates auto-verify** — separate flow (#11)
- **Latest wins** — new pending request supersedes old for same (unit, change_type)
- **Booked/sold units** — all manual changes blocked
- **Bulk verify** supported (max 100 IDs per request)

**What City Admin does:**
- View verification queue (pending changes — own city)
- View change detail (current verified state + proposed change + history)
- **Verify** individual change
- **Bulk verify** multiple changes
- **Reject** with mandatory reason
- **New unit verification** — creates actual unit on verify
- **Removal verification** — soft delete unit (blocked if booking exists)
- Excel export
- Stats

**What City Admin does NOT do:**
- Propose changes (Builder Portal)
- Verify other cities' units
- Structural field changes (locked — builder must remove + add new)
- Booking-driven status changes (auto from #11)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] #7 Builder Onboarding complete — builders mapped to own city
- [ ] CA-07 Project Approval complete — projects published in own city
- [ ] #10 Inventory Verification (Super Admin) complete — schema + base endpoints
- [ ] #11 Booking Verification complete — `bookings` table exists
- [ ] Phase 1 base tables: `units`, `projects`, `builders`, `bookings`, `unit_change_requests`, `audit_logs`
- [ ] `unit_change_requests` table exists with: `id`, `project_id`, `unit_id`, `change_type`, `old_value`, `new_value`, `submitted_by_builder_id`, `submitted_at`, `status`, `superseded_at`, `bulk_id`, `reviewed_by`, `reviewed_at`, `rejection_reason`
- [ ] `units` table exists with: `deleted_at`, `deleted_by`, `last_verified_at`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city** (via `project.city_id`) |
| D-2 | Verification authority | **City Admin primary** for own city; Super Admin parallel |
| D-3 | What needs verification | **Price + Status + New Unit + Removal** |
| D-4 | Structural fields | **Locked after project approval** (area, floor, unit_type, unit_number) |
| D-5 | Booking-driven updates | **Auto-verify** (separate flow — #11) |
| D-6 | Latest wins | **New pending supersedes old** for same (unit, change_type) |
| D-7 | Booked/sold units | **All manual changes blocked** |
| D-8 | Individual + bulk verify | **Both supported** |
| D-9 | Bulk verify limit | **100 IDs** per request |
| D-10 | Reject reason | **Mandatory** (10–500 chars) |
| D-11 | Reject behavior | **Revert + notify** (verified state unchanged) |
| D-12 | Removal block | **Blocked if any booking exists** |
| D-13 | New unit | **Created on verify** (not before) |
| D-14 | Removal | **Soft delete** (`units.deleted_at`) |
| D-15 | SLA | **❌ No** — dashboard alert tracks pending count |
| D-16 | Pagination | **20/page**, oldest first |
| D-17 | Export | **Excel only** |
| D-18 | Bulk actions | **Bulk verify only** (no bulk reject) |
| D-19 | Notifications | All 6 events (Section 10) |
| D-20 | Customer visibility | `last_verified_at` shown (from #10) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Verification queue** (pending changes — own city)
- **Change detail** — unit current state, proposed change, history
- **Verify** individual change (price/status/new unit/removal)
- **Bulk verify** (checkbox + filter-verify)
- **Reject** with mandatory reason (reverts to verified state)
- **New unit verification** — creates unit
- **Removal verification** — soft deletes unit (block if booking exists)
- **Filters** — search, builder, project, change_type, date range
- **Excel export**
- **Stats** — pending count for dashboard/sidebar badge
- **Audit log**

### ❌ OUT OF SCOPE

- **Propose changes** — Builder Portal only
- **Structural field changes** — locked after project approval
- **Booking-driven status updates** — auto (#11)
- **New project unit creation** — CA-07 (verified with project approval)
- **Bulk reject** — individual reject only
- **Admin field edit** — approve/reject only
- **SLA / auto-verify / reminders** — no
- **Cross-city access** — no

---

## 5. CORE MODEL — DUAL CONTROL (City Scoped)
┌─────────────────────────────────────────────┐
│ VERIFIED STATE (customer-visible) │
│ units.price, units.status, │
│ units.last_verified_at │
└────────────────┬────────────────────────────┘
│
│ City Admin verifies → updates verified state
│ City Admin rejects → verified state unchanged
│
┌────────────────▼────────────────────────────┐
│ PENDING STATE (not customer-visible) │
│ unit_change_requests (status=pending) │
│ Auto-filtered to own city │
└────────────────▲────────────────────────────┘
│
│ Builder proposes (from Builder Portal)
│
┌────────────────┴────────────────────────────┐
│ BUILDER PORTAL │
└─────────────────────────────────────────────┘

text

### Change Types

| `change_type` | `old_value` | `new_value` |
|---|---|---|
| `price` | `{"price": 4500000}` | `{"price": 5000000}` |
| `status` | `{"status": "available"}` | `{"status": "blocked"}` |
| `new_unit` | `NULL` | `{"unit_number": "A-201", "floor": "2", "unit_type": "2 BHK", "area_sqft": 1000, "price": 4600000, "status": "available"}` |
| `removal` | `{"unit_number": "A-101", "status": "available", "price": 4500000}` | `NULL` |

---

## 6. DATABASE SCHEMA

### Existing tables (from #10 — no changes needed)

```sql
-- unit_change_requests (already exists)
-- units (already exists)
-- projects (already exists)
-- bookings (already exists)
unit_change_requests — confirm key columns
sql
-- Key columns (from #10):
--   id, project_id, unit_id (NULL for new_unit),
--   change_type (price|status|new_unit|removal),
--   old_value, new_value,
--   submitted_by_builder_id, submitted_at,
--   status (pending|verified|rejected|superseded),
--   superseded_at, bulk_id,
--   reviewed_by, reviewed_at, rejection_reason,
--   created_at
No schema changes needed.

City scoping
sql
-- Auto-filter every query via project's city_id
JOIN projects p ON p.id = ucr.project_id
WHERE p.city_id = :currentUserCityId
7. API ENDPOINTS
7.1 Verification Queue (City Admin)
#	Method	Endpoint	Purpose
1	GET	/api/units/change-requests	List pending changes (own city, filters + pagination)
2	GET	/api/units/change-requests/:id	Change detail
3	POST	/api/units/change-requests/:id/verify	Verify single change
4	POST	/api/units/change-requests/:id/reject	Reject single change
5	POST	/api/units/change-requests/bulk-verify	Bulk verify (ids array)
6	GET	/api/units/change-requests/export	Excel export
7	GET	/api/units/change-requests/stats	Pending count for badge
8. API DETAILS
8.1 GET /api/units/change-requests — Verification Queue
Query params:

text
?search=A-101                     (unit number, project name, builder name)
&builder_id=1
&project_id=25
&change_type=price|status|new_unit|removal|all
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=submitted_at|project|unit_number  (default: submitted_at asc — oldest first)
&sort_order=asc|desc
Role scoping: Middleware auto-filters by projects.city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 501,
      "project": {
        "id": 25,
        "name": "Green Valley Residency",
        "project_code": "PRJ0025"
      },
      "builder": {
        "id": 1,
        "name": "ABC Developers"
      },
      "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
      "unit": {
        "id": 1001,
        "unit_number": "A-101",
        "current_verified": {
          "price": 4500000,
          "status": "available",
          "last_verified_at": "2026-12-15T10:00:00Z"
        }
      },
      "change_type": "price",
      "old_value": { "price": 4500000 },
      "new_value": { "price": 5000000 },
      "submitted_at": "2026-12-20T09:00:00Z",
      "status": "pending",
      "bulk_id": null,
      "unit_has_booking": false,
      "actions_available": {
        "can_verify": true,
        "can_reject": true
      }
    },
    {
      "id": 502,
      "project": {
        "id": 25,
        "name": "Green Valley Residency",
        "project_code": "PRJ0025"
      },
      "builder": { "id": 1, "name": "ABC Developers" },
      "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
      "unit": null,
      "change_type": "new_unit",
      "old_value": null,
      "new_value": {
        "unit_number": "A-201",
        "floor": "2",
        "unit_type": "2 BHK",
        "area_sqft": 1000,
        "price": 4600000,
        "status": "available"
      },
      "submitted_at": "2026-12-20T09:05:00Z",
      "status": "pending",
      "bulk_id": null,
      "unit_has_booking": false,
      "actions_available": {
        "can_verify": true,
        "can_reject": true
      }
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 15,
    "total_pages": 1
  },
  "filters": {
    "change_type": "all",
    "builder_id": null,
    "project_id": null
  }
}
unit_has_booking field: Helper flag — if true, verify button disabled (for price/status/removal changes on booked units).

8.2 GET /api/units/change-requests/:id — Change Detail
Response:

json
{
  "id": 501,
  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency"
  },
  "builder": {
    "id": 1,
    "builder_code": "BLD0001",
    "name": "ABC Developers",
    "contact_email": "info@abcdev.com"
  },
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "unit": {
    "id": 1001,
    "unit_number": "A-101",
    "floor": "1",
    "unit_type": "2 BHK",
    "area_sqft": 1000,
    "current_verified": {
      "price": 4500000,
      "status": "available",
      "last_verified_at": "2026-12-15T10:00:00Z"
    }
  },
  "change_type": "price",
  "old_value": { "price": 4500000 },
  "new_value": { "price": 5000000 },
  "submitted_at": "2026-12-20T09:00:00Z",
  "status": "pending",
  "bulk_id": null,
  "unit_has_booking": false,
  "unit_booking_info": null,
  "unit_history": [
    {
      "change_type": "price",
      "old_value": { "price": 4000000 },
      "new_value": { "price": 4500000 },
      "status": "verified",
      "reviewed_at": "2026-12-15T10:00:00Z",
      "reviewed_by": { "id": 5, "name": "City Admin" }
    }
  ],
  "actions_available": {
    "can_verify": true,
    "can_reject": true
  }
}
For unit_has_booking = true:

json
{
  "unit_has_booking": true,
  "unit_booking_info": {
    "booking_id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_status": "confirmed",
    "booking_date": "2026-12-12"
  },
  "actions_available": {
    "can_verify": false,
    "can_reject": true
  }
}
8.3 POST /api/units/change-requests/:id/verify — Verify Single
Request: empty body (no payload needed)

Validation:

Change request status = 'pending'

City Admin scope: project's city = own city

Unit not booked/sold (for price/status/removal)

If unit_has_booking = true → block (409)

On success:

Change type	Action
price	units.price = new_value.price; units.last_verified_at = NOW()
status	units.status = new_value.status; units.last_verified_at = NOW()
new_unit	INSERT units row from new_value; units.last_verified_at = NOW()
removal	units.deleted_at = NOW(); units.deleted_by = current_user
Plus:

unit_change_requests.status = 'verified'

unit_change_requests.reviewed_by = currentUser

unit_change_requests.reviewed_at = NOW()

Send notification to builder

Audit log

Success (200):

json
{
  "id": 501,
  "status": "verified",
  "unit_updated": {
    "id": 1001,
    "unit_number": "A-101",
    "price": 5000000,
    "last_verified_at": "2026-12-21T10:00:00Z"
  },
  "message": "Price change verified."
}
For new_unit:

json
{
  "id": 502,
  "status": "verified",
  "unit_created": {
    "id": 1005,
    "unit_number": "A-201",
    "floor": "2",
    "unit_type": "2 BHK",
    "area_sqft": 1000,
    "price": 4600000,
    "status": "available",
    "last_verified_at": "2026-12-21T10:00:00Z"
  },
  "message": "New unit verified and created."
}
For removal:

json
{
  "id": 503,
  "status": "verified",
  "unit_removed": {
    "id": 1002,
    "unit_number": "A-102",
    "deleted_at": "2026-12-21T10:00:00Z"
  },
  "message": "Unit removal verified. Unit hidden from customer portal."
}
Errors:

400 — change request not pending

403 — City Admin trying to verify other city's unit

409 — unit is booked/sold (blocked):

json
{
  "error": "unit_booked",
  "message": "Cannot verify: unit has an active booking",
  "details": {
    "booking_id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_status": "confirmed"
  }
}
404 — not found

8.4 POST /api/units/change-requests/:id/reject — Reject Single
Request:

json
{
  "reason": "Price revision not approved — exceeds market rate"
}
Validation:

Change request status = 'pending'

reason — required, 10–500 chars

City Admin scope

On success:

unit_change_requests.status = 'rejected'

unit_change_requests.reviewed_by = currentUser

unit_change_requests.reviewed_at = NOW()

unit_change_requests.rejection_reason = reason

Verified state unchanged (units table not modified)

Send notification to builder (with reason)

Audit log

Success (200):

json
{
  "id": 501,
  "status": "rejected",
  "reason": "Price revision not approved — exceeds market rate",
  "message": "Change rejected. Builder notified."
}
8.5 POST /api/units/change-requests/bulk-verify — Bulk Verify
Request:

json
{
  "ids": [501, 502, 503, 504]
}
Validation:

ids — required, array of change request IDs (max 100 per request)

All IDs must be pending status

All must be within own city scope (City Admin)

Block check for each (booked/sold unit → skip those with error)

On success (partial success allowed):

For each ID: verify logic (same as individual)

Response:

json
{
  "verified": [
    { "id": 501, "change_type": "price", "unit_number": "A-101", "status": "verified" },
    { "id": 502, "change_type": "new_unit", "unit_number": "A-201", "status": "verified" }
  ],
  "failed": [
    {
      "id": 503,
      "change_type": "price",
      "unit_number": "A-102",
      "error": "unit_booked",
      "message": "Cannot verify: unit is booked"
    },
    {
      "id": 504,
      "change_type": "price",
      "unit_number": "A-103",
      "error": "out_of_scope",
      "message": "Change request belongs to another city"
    }
  ],
  "summary": {
    "total": 4,
    "verified": 2,
    "failed": 2
  }
}
Note: Bulk verify processes each independently. Failed ones show error. Verified ones succeed. Errors in failed don't roll back succeeded ones.

Limit: Max 100 IDs per request. Larger → 400.

8.6 GET /api/units/change-requests/export — Excel Export
Query params: same as list

Response: Excel file download
Filename: InventoryChanges_Jaipur_2026-12-21.xlsx

Columns: ID, Project, Builder, City, Unit Number, Change Type, Old Value, New Value, Submitted At, Status, Reviewed By, Reviewed At, Rejection Reason

8.7 GET /api/units/change-requests/stats — Pending Count
Response:

json
{
  "city_id": 1,
  "pending_count": 15,
  "by_change_type": {
    "price": 8,
    "status": 3,
    "new_unit": 3,
    "removal": 1
  },
  "by_project": [
    { "project_id": 25, "project_name": "Green Valley Residency", "pending": 10 },
    { "project_id": 26, "project_name": "Skyline Towers", "pending": 5 }
  ]
}
Used by: Sidebar badge, dashboard pending actions widget

9. FRONTEND SCREENS
9.1 Verification Queue
URL: /admin/inventory/verification-queue

text
┌──────────────────────────────────────────────────────────────┐
│  Inventory Verification · Jaipur (15 pending)      [Export ▾]│
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Builder ▾] [Project ▾] [Type ▾]            │
│  [Date Range ▾]                                               │
├──────────────────────────────────────────────────────────────┤
│  ┌──┬──────────┬──────┬──────────┬──────────┬──────────┬───┐│
│  │☐ │Project   │Unit  │Change    │Old → New │Submitted │Act││
│  ├──┼──────────┼──────┼──────────┼──────────┼──────────┼───┤│
│  │☐ │GreenVal. │A-101 │Price     │45L → 50L │2h ago   │[⋮]││
│  │☐ │GreenVal. │A-201 │New Unit  │— → 46L   │3h ago   │[⋮]││
│  │☐ │GreenVal. │A-102 │Status    │Avail → Bl│1d ago   │[⋮]││
│  │☐ │Skyline   │B-105 │Removal   │Avail → — │2d ago   │[⋮]││
│  └──┴──────────┴──────┴──────────┴──────────┴──────────┴───┘│
│                                                              │
│  [☑ 2 selected]  [Bulk Verify]  [Clear Selection]           │
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 15       20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Features:

Checkbox column for bulk selection

Bulk verify button (enabled when ≥1 selected)

Filter bar (search, builder, project, change type, date range)

Row click → detail view

unit_has_booking indicator (🔒 icon on row if booked)

Row actions (dropdown):

View / Review

Verify (disabled if booked)

Reject

9.2 Change Detail
URL: /admin/inventory/verification-queue/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Review Inventory Change · #501                     │
├──────────────────────────────────────────────────────────────┤
│  PROJECT                                                      │
│  Green Valley Residency · PRJ0025                             │
│  ABC Developers · Jaipur (RJ)                                 │
├──────────────────────────────────────────────────────────────┤
│  UNIT                                                         │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Unit Number         │ A-101                          │    │
│  │ Floor               │ 1                              │    │
│  │ Type                │ 2 BHK                          │    │
│  │ Area                │ 1000 sqft                      │    │
│  │ Current Price       │ ₹45,00,000                     │    │
│  │ Current Status      │ Available                      │    │
│  │ Last Verified       │ Dec 15, 2026 · 5 days ago     │    │
│  └─────────────────────┴────────────────────────────────┘    │
├──────────────────────────────────────────────────────────────┤
│  PROPOSED CHANGE                                              │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Change Type         │ Price                          │    │
│  │ Old Value           │ ₹45,00,000                     │    │
│  │ New Value           │ ₹50,00,000                     │    │
│  │ Difference          │ +₹5,00,000 (+11.1%)           │    │
│  │ Submitted By        │ ABC Developers                 │    │
│  │ Submitted At        │ Dec 20, 2026 · 2h ago         │    │
│  └─────────────────────┴────────────────────────────────┘    │
├──────────────────────────────────────────────────────────────┤
│  UNIT CHANGE HISTORY (last 5)                                │
│  • Dec 15 · Price 40L → 45L · Verified                      │
│  • Dec 1 · Status Blocked → Available · Verified            │
├──────────────────────────────────────────────────────────────┤
│  BOTTOM ACTION BAR (sticky)                                   │
│  ┌──────────────────────────────────────────────────────┐    │
│  │           [Reject]  [Verify & Apply]                 │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
For new_unit: Show full proposed unit data (unit_number, floor, type, area, price, status)

For removal: Show unit current state + confirmation warning

Block case (unit booked):

Verify button disabled with tooltip "Unit has active booking — cannot verify"

Info banner: "Booking BOOK-2026-0001 (confirmed) exists for this unit."

9.3 Verify Confirmation
For price/status change:

text
┌──────────────────────────────────────┐
│  Verify Change                   ✕  │
├──────────────────────────────────────┤
│  Unit A-101 · Green Valley           │
│                                      │
│  Price: ₹45,00,000 → ₹50,00,000      │
│                                      │
│  Once verified:                      │
│  ✅ Customer portal will show new price│
│  ✅ Last verified timestamp updates   │
│                                      │
│  [Cancel]  [Verify & Apply]          │
└──────────────────────────────────────┘
For new_unit:

text
┌──────────────────────────────────────┐
│  Verify New Unit                 ✕  │
├──────────────────────────────────────┤
│  A-201 · 2 BHK · 1000 sqft           │
│  Price: ₹46,00,000                    │
│  Status: Available                    │
│                                      │
│  Once verified, unit will be visible │
│  on customer portal.                  │
│                                      │
│  [Cancel]  [Verify & Create Unit]    │
└──────────────────────────────────────┘
For removal:

text
┌──────────────────────────────────────┐
│  Verify Removal                  ✕  │
├──────────────────────────────────────┤
│  ⚠️ Unit A-101 will be soft-deleted  │
│  from inventory.                      │
│                                      │
│  Customer portal: unit hidden         │
│  Data: preserved in DB (soft delete)  │
│                                      │
│  [Cancel]  [Verify & Remove]         │
└──────────────────────────────────────┘
9.4 Reject Modal
text
┌──────────────────────────────────────┐
│  Reject Change                   ✕  │
├──────────────────────────────────────┤
│  Unit A-101 · Price change           │
│  ₹45,00,000 → ₹50,00,000              │
│                                      │
│  Reason * (mandatory, 10-500 chars)   │
│  ┌──────────────────────────────────┐│
│  │ Price revision not approved —     ││
│  │ exceeds market rate              ││
│  └──────────────────────────────────┘│
│                                      │
│  ⚠️ Builder will see this reason.   │
│                                      │
│  [Cancel]  [Reject]                  │
└──────────────────────────────────────┘
9.5 Bulk Verify Confirmation
text
┌──────────────────────────────────────┐
│  Bulk Verify (3 items)           ✕  │
├──────────────────────────────────────┤
│  You are about to verify:            │
│  • A-101 · Price 45L → 50L           │
│  • A-201 · New Unit (46L)            │
│  • B-105 · Removal                   │
│                                      │
│  Failed items (if any) will be       │
│  shown separately.                   │
│                                      │
│  [Cancel]  [Verify All (3)]          │
└──────────────────────────────────────┘
Result screen:

Success: X verified, Y failed

Failed items with reasons shown

Successful items with links to updated units

10. NOTIFICATIONS
Event	Notify	Channel
Price change verified	Builder	Email + in-app
Status change verified	Builder	Email + in-app
New unit verified	Builder	Email + in-app
Removal verified	Builder	Email + in-app
Change rejected	Builder (with reason)	Email + in-app
Bulk verify complete	Builder	Email (summary)
Note: City Admin triggers these. Same as Super Admin (#10) — no change in event structure.

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city (via project.city_id)	Backend middleware
BR-2	City Admin = primary verifier for own city	Backend scope
BR-3	Super Admin has parallel access (override)	From #10
BR-4	Price/status changes need verification	Change request flow
BR-5	Structural fields (area, floor, unit_type, unit_number) locked	Builder side validation
BR-6	New unit → needs verification	Change request flow
BR-7	Unit removal → needs verification; block if any booking exists	Pre-check
BR-8	Individual + bulk verify both supported	API endpoints
BR-9	Reject reason mandatory (10–500 chars)	Validation
BR-10	Booked/sold units — all manual changes blocked	Backend block check
BR-11	Booking-driven status updates — auto-verify	#11 Booking flow
BR-12	Latest wins — new pending supersedes old	superseded_at + status='superseded'
BR-13	Customer portal shows last_verified_at	units.last_verified_at
BR-14	Blocked units hidden from customer portal	Customer portal query filter
BR-15	Bulk verify — max 100 IDs per request	API limit
BR-16	Partial success in bulk verify	Return verified + failed separately
BR-17	No bulk reject	Individual reject only
BR-18	Removal = soft delete (units.deleted_at)	DB column
BR-19	New unit created on verify (not before)	Backend
BR-20	Verify requires pending status	Status check
BR-21	Cannot verify already-verified/rejected/superseded requests	Status check
BR-22	All writes audit logged	audit_logs
BR-23	Notification for all 6 events	Backend
BR-24	Excel export filtered	Export endpoint
BR-25	Pagination 20/page, oldest first	Backend
BR-26	Cross-city access blocked	Backend scope
Booking existence check (BR-7, BR-10):

javascript
const hasBooking = await db.query(`
  SELECT COUNT(*) FROM bookings
  WHERE unit_id = :unitId
    AND status IN ('pending', 'builder_confirmed', 'crm_verified', 'confirmed')
`);

if (hasBooking > 0) → block with 409
12. AUDIT LOG EVENTS
Event	entity_type	action
Change verified	unit_change_request	verify
Change rejected	unit_change_request	reject
Bulk verify	unit_change_request	bulk_verify
New unit created	unit	create
Unit removed	unit	delete
Unit price updated	unit	update
Unit status updated	unit	update
Change request exported	report_export	export
Change request viewed	❌	Not logged
13. UI STATES
Loading states
Queue list skeleton

Detail skeleton

Verify/reject button loading

Bulk verify loading

Empty states
State	Display
No pending changes	"All caught up! No pending inventory changes." 🎉
No filter results	"No changes found matching filters" + "Clear Filters"
No history	"No previous changes"
Bulk verify all failed	"No changes verified. Check errors."
Error states
API error → toast

Block error (409) → modal with details

Validation error → inline

Forbidden (403) → "You don't have access"

Success states
Verified → toast "Change verified"

Rejected → toast "Change rejected. Builder notified."

Bulk verify → toast "X verified, Y failed" + details modal

Export → auto-download

14. ACCEPTANCE CRITERIA
Queue
□ Queue loads with filters + pagination
□ Only own city pending changes visible
□ Filter by search, builder, project, change type, date range
□ Sort by submitted time (oldest first default)
□ unit_has_booking indicator shown
□ Stats endpoint returns pending count
Review Detail
□ Sectioned view shows: project, builder, unit, proposed change, history
□ For price change: shows old → new with diff %
□ For status change: shows old → new
□ For new unit: shows full proposed unit data
□ For removal: shows unit + warning
□ Unit change history shown (last 5)
□ Block check shown (if unit booked → verify button disabled + info banner)
Verify
□ Verify button → confirmation modal
□ Confirm → change applied:
Price: units.price updated

Status: units.status updated

New unit: actual unit row created

Removal: units.deleted_at set

□ last_verified_at updated
□ Builder notified
□ Audit log entry created
□ Customer portal shows updated data
Reject
□ Reject button → modal with mandatory reason
□ Reason validation (10–500 chars)
□ Confirm → status = rejected
□ Builder notified with reason
□ Verified state unchanged
Bulk Verify
□ Checkbox selection works
□ Bulk verify button enabled when ≥1 selected
□ Bulk verify confirmation shows selected items
□ Partial success handled (verified + failed)
□ Failed items shown with reasons
□ Limit: max 100 IDs per request
Block Rules
□ Booked/sold unit → verify blocked (with booking info)
□ Unit with any booking → removal blocked
□ Reject still allowed even if unit booked
Customer Portal (cross-responsibility)
□ last_verified_at shown on customer portal
□ Blocked units hidden from customer portal
□ Price/status changes reflected after verify
□ New units visible after verify
□ Removed units hidden after verify
Notifications
□ Change verified → Builder notified
□ Change rejected → Builder notified with reason
□ Bulk verify complete → Builder notified (summary)
Export
□ Excel export works (filtered)
General
□ Data auto-scoped to own city
□ Cross-city changes blocked (403/out_of_scope)
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Status badges consistent
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/units/change-requests — list (city scope, filters, pagination)
□ GET /api/units/change-requests/:id — detail
□ POST /api/units/change-requests/:id/verify — verify single
□ POST /api/units/change-requests/:id/reject — reject single
□ POST /api/units/change-requests/bulk-verify — bulk verify
□ GET /api/units/change-requests/export — Excel
□ GET /api/units/change-requests/stats — counts
□ City scope middleware (via project.city_id)
□ Booking existence check helper
□ Bulk verify partial success handling
□ Unit creation on new_unit verify
□ Soft delete on removal verify
□ last_verified_at update on all verifies
□ Notification triggers (6 events)
□ Email templates (reuse from #10)
□ Audit log integration
□ Status transition validation
□ Cross-city block check
Frontend
□ Verification queue page
□ Filter bar
□ Pagination
□ Checkbox bulk selection
□ Bulk verify button + confirmation
□ Bulk verify result screen (verified + failed)
□ Review detail page
□ Unit current state card
□ Proposed change card
□ History section
□ Booking info banner (if unit booked)
□ Verify button + confirmation modal
□ Reject button + reason modal
□ Block check display (verify disabled if booked)
□ Export dropdown (Excel)
□ Status badges
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Optimistic UI updates
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-08

text

---

## 🎯 Next: RESPONSIBILITY-CA-09 — External Views (Builders + Partners)

Ab **CA-09 (External Views)** bana raha hoon? Ya CA-08 mein koi change chahiye?

**CA-09 mein hoga:**
- **Builders (view only)** — list + detail
  - List of builders mapped to own city
  - Detail (read-only) — company info, projects in own city, contact
  - No edit/onboard/suspend
- **Partners (view only)** — list + detail
  - List of partners mapped to own city
  - Detail (read-only) — profile, performance, leads in own city, commissions
  - No approve/reject/edit/city mapping
- Filters + pagination
- Excel export
- Audit log (views not logged)

**Batao — CA-09 banau?**
