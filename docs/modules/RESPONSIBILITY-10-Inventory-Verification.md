# RESPONSIBILITY #10 — Inventory Verification (Super Admin + City Admin)

**Sequence:** #10  
**Role:** City Admin (primary — own city) + Super Admin (parallel/override access)  
**Depends on:** #1 Auth, #3 Cities, #4 Roles, #7 Builder Onboarding, #9 Project Approval  
**Blocks:** Customer portal inventory accuracy, #11 Booking flow

---

## 1. OVERVIEW

After a project is **published (#9)**, builder proposes unit changes (price/status/new unit/removal) from Builder Portal. These changes go through **dual control** — admin verifies before customer sees the update.

**Core principle:**
- **Dual control:** Builder proposes → Admin verifies → Customer sees updated data
- **Initial units** (created at project creation) — verified with project approval (#9)
- **Post-publish unit changes** — pending verification (#10)
- **Booking-driven status updates** (booked/sold) — auto-verified (separate flow — #11)
- Customer sees **only verified data** + `last_verified_at` timestamp

**What needs verification:**
- ✅ Price change
- ✅ Status change (manual — available → blocked, etc.)
- ✅ New unit added
- ✅ Unit removed (soft delete)
- ❌ Structural fields (area, floor, unit_type, unit_number) — locked after project approval
- ❌ Booking-driven status changes — auto-verified (separate flow)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #3 Cities setup complete
- [ ] #4 Roles & Permissions complete — `unit.approve` permission configured
- [ ] #7 Builder Onboarding complete — builder can propose changes
- [ ] #9 Project Approval complete — projects can be published
- [ ] Phase 1 base tables: `units`, `projects`, `builders`, `bookings`, `audit_logs`, `notifications`
- [ ] New table created (Section 6): `unit_change_requests`
- [ ] `units` table altered (deleted_at, deleted_by)
- [ ] Email + notification infra configured

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | What changes need verification | **B — Price + Status only** (structural locked after approval) |
| Q2 | New unit after publish | **A — Needs verification** |
| Q3 | Unit removal after publish | **A — Needs verification**; block if any booking exists |
| Q4 | Verification authority | **A — City Admin (own city) + Super Admin (parallel)** |
| Q5 | Individual or bulk verify | **C — Both** (individual + bulk) |
| Q6 | Reject behavior | **B — Revert + notify**; reason mandatory (10–500 chars) |
| Q7 | Booked/sold unit changes | **A — Blocked** (all manual changes locked) |
| Q8 | Booking-driven status auto-updates | **A — Auto-verify** (separate flow — #11) |
| Q9 | Queue — separate or combined | **A — Separate queue** (`/admin/inventory/pending`) |
| Q10 | Multiple pending changes same unit | **A — Latest wins** (previous pending superseded) |
| Q11 | Customer impact + timestamp | ✅ `last_verified_at` shown on customer portal |
| Q12 | Bulk price change | **C — Bulk edit + bulk verify** |
| Q13 | Filters / columns | Section 11 |
| Q14 | Export | **Excel only** |
| Q15 | Audit | All writes logged |
| Q16 | Notifications | All 6 events (Section 10) |
| Q17 | SLA | **A — No SLA** (dashboard alert tracks count) |
| Q18 | Stale data handling | **A — Still visible + timestamp** (no auto-hide) |
| Q19 | Blocked units — customer view | **A — Hidden** from customer portal |
| Q20 | Unit creation fields | All fields required (Section 6.3) |
| Q21 | Reject reason format | **A — Free text** |
| Q22 | Bulk verify UI | **C — Checkbox + filter verify** |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Verification queue** — pending unit changes list (separate menu)
- **Review detail** — unit info + proposed change + history
- **Individual verify** — one change at a time
- **Bulk verify** — select multiple or filter + verify all
- **Reject** — with mandatory reason → revert to verified state
- **New unit verification** — creates actual unit on verify
- **Unit removal verification** — soft delete unit on verify
- **Filters + pagination**
- **Excel export**
- **Notifications** — 6 events
- **Audit log** — all writes
- **Stats** — pending count for dashboard/sidebar badge
- **Customer portal timestamp** — `last_verified_at` exposure (cross-responsibility)

### ❌ OUT OF SCOPE

- **Structural field changes** (area, floor, unit_type, unit_number) — locked after approval; builder must remove + add new unit
- **Booking-driven status updates** (booked/sold) — #11 Booking flow (auto-verified)
- **Builder side** — Builder Portal (cross-responsibility; documented for context)
- **New project unit creation** — #9 Project Approval (initial units verified with project)
- **Commission calculation** — #12/#13
- **Customer portal UI** — separate work (just expose timestamp)
- **SLA / auto-verify / reminders** — no (Q17=A)
- **Bulk reject** — not required (individual reject only)
- **Admin field edit** — no (approve/reject only)

---

## 5. CORE MODEL — DUAL CONTROL

### Two States Per Unit
┌─────────────────────────────────────────────┐
│ VERIFIED STATE (customer-visible) │
│ units.price, units.status, units.last_ │
│ verified_at │
└────────────────┬────────────────────────────┘
│
│ Admin verifies → updates verified state
│ Admin rejects → verified state unchanged
│
┌────────────────▼────────────────────────────┐
│ PENDING STATE (not customer-visible) │
│ unit_change_requests rows (status=pending) │
└────────────────▲────────────────────────────┘
│
│ Builder proposes
│
┌────────────────┴────────────────────────────┐
│ BUILDER PORTAL │
└─────────────────────────────────────────────┘

text

### Flow — Price Change Example
Builder updates price ₹45L → ₹50L (Builder Portal)

System: unit_change_requests row created (status=pending)

old_value: {price: 4500000}

new_value: {price: 5000000}

Customer portal: still shows ₹45L (verified state unchanged)

Admin sees pending change in queue

Admin verifies:

units.price = 5000000

units.last_verified_at = NOW()

unit_change_requests.status = 'verified'

Customer portal: now shows ₹50L + "Last verified: just now"

OR Admin rejects:

unit_change_requests.status = 'rejected'

unit_change_requests.rejection_reason = reason

units.price remains 4500000

Builder notified

text

### Flow — New Unit Example
Builder adds unit A-201 (Builder Portal)

System: unit_change_requests row created

unit_id: NULL

change_type: 'new_unit'

new_value: {unit_number, floor, unit_type, area_sqft, price, status}

Customer portal: unit A-201 not visible

Admin verifies:

INSERT units row with new_value data

units.last_verified_at = NOW()

unit_change_requests.status = 'verified'

Customer portal: A-201 now visible

OR Admin rejects → no unit created; builder notified

text

### Flow — Removal Example
Builder requests removal of unit A-101 (Builder Portal)

System: unit_change_requests row created

unit_id: A-101's ID

change_type: 'removal'

Block check: if unit has any booking (active/historical) → builder blocked at request time

Admin verifies:

units.deleted_at = NOW()

units.deleted_by = current_user

unit_change_requests.status = 'verified'

Customer portal: A-101 hidden

OR Admin rejects → unit remains

text

### Latest Wins (Q10=A)
Builder changes price: 45L → 50L (request R1, status=pending)
Builder changes again: 50L → 48L (request R2, status=pending)
↓
System: R1 → superseded_at = NOW(), status = 'superseded'
R2 → pending (active)
↓
Admin queue shows: R2 only (48L proposed)

text

**Rule:** Same `(unit_id, change_type)` with status `pending` → new request supersedes old one. History preserved (`status = 'superseded'`).

---

## 6. DATABASE SCHEMA

### New table: `unit_change_requests`

```sql
CREATE TABLE unit_change_requests (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id              BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    unit_id                 BIGINT REFERENCES units(id),          -- NULL for new_unit
    change_type             VARCHAR(20) NOT NULL,                  -- price | status | new_unit | removal
    old_value               JSONB,                                 -- NULL for new_unit
    new_value               JSONB,                                 -- NULL for removal
    submitted_by_builder_id BIGINT NOT NULL REFERENCES builders(id),
    submitted_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status                  VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | verified | rejected | superseded
    superseded_at           TIMESTAMPTZ,
    bulk_id                 UUID,                                  -- groups bulk changes
    reviewed_by             BIGINT REFERENCES users(id),
    reviewed_at             TIMESTAMPTZ,
    rejection_reason        TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ucr_project   ON unit_change_requests(project_id);
CREATE INDEX idx_ucr_unit      ON unit_change_requests(unit_id);
CREATE INDEX idx_ucr_status    ON unit_change_requests(status);
CREATE INDEX idx_ucr_submitted ON unit_change_requests(submitted_at DESC);
CREATE INDEX idx_ucr_bulk      ON unit_change_requests(bulk_id) WHERE bulk_id IS NOT NULL;
CREATE INDEX idx_ucr_pending   ON unit_change_requests(status, submitted_at) WHERE status = 'pending';
ALTER units table
sql
ALTER TABLE units
    ADD COLUMN deleted_at TIMESTAMPTZ,
    ADD COLUMN deleted_by BIGINT REFERENCES users(id);

CREATE INDEX idx_units_deleted ON units(deleted_at);
units.last_verified_at — existing (from Phase 1)
Used to show "Last verified: X ago" on customer portal (Q11).

Change type values
change_type	old_value	new_value
price	{"price": 4500000}	{"price": 5000000}
status	{"status": "available"}	{"status": "blocked"}
new_unit	NULL	{"unit_number": "A-201", "floor": "2", "unit_type": "2 BHK", "area_sqft": 1000, "price": 4600000, "status": "available"}
removal	{"unit_number": "A-101", "status": "available", "price": 4500000}	NULL
7. API ENDPOINTS
7.1 Verification Queue (Admin side)
#	Method	Endpoint	Purpose
1	GET	/api/units/change-requests	List pending changes (filter + pagination)
2	GET	/api/units/change-requests/:id	Detail
3	POST	/api/units/change-requests/:id/verify	Verify single change
4	POST	/api/units/change-requests/:id/reject	Reject single change
5	POST	/api/units/change-requests/bulk-verify	Bulk verify (ids array)
6	GET	/api/units/change-requests/export	Excel export
7	GET	/api/units/change-requests/stats	Pending count for badge
7.2 Builder side (cross-responsibility — Builder Portal)
#	Method	Endpoint	Purpose
—	POST	/api/builder/units/:unitId/price	Propose price change
—	POST	/api/builder/units/:unitId/status	Propose status change
—	POST	/api/builder/units/price/bulk	Bulk price change
—	POST	/api/builder/units	Propose new unit
—	DELETE	/api/builder/units/:unitId	Request removal
Note: Builder side endpoints are part of Builder Portal work. Documented here for flow context.

8. API DETAILS
8.1 GET /api/units/change-requests — Pending Queue
Query params:

text
?city_id=1                      (optional — super_admin; city_admin auto-scoped)
&builder_id=5                   (optional)
&project_id=25                  (optional)
&change_type=price|status|new_unit|removal|all  (optional, default all)
&date_from=2026-12-01           (optional)
&date_to=2026-12-31             (optional)
&page=1&limit=20
&sort_by=submitted_at           (submitted_at | project | unit_number)
&sort_order=asc                 (default asc — oldest first)
Role scoping:

City Admin — auto-filtered to own city

Super Admin — all cities (or filtered by city_id param)

Response:

json
{
  "data": [
    {
      "id": 501,
      "project": { "id": 25, "name": "Green Valley Residency", "project_code": "PRJ0025" },
      "builder": { "id": 1, "name": "ABC Developers" },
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
      "bulk_id": null
    },
    {
      "id": 502,
      "project": { "id": 25, "name": "Green Valley Residency", "project_code": "PRJ0025" },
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
      "bulk_id": null
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 15,
    "total_pages": 1
  }
}
8.2 GET /api/units/change-requests/:id — Detail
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
  "unit_history": [
    {
      "change_type": "price",
      "old_value": { "price": 4000000 },
      "new_value": { "price": 4500000 },
      "status": "verified",
      "reviewed_at": "2026-12-15T10:00:00Z"
    }
  ],
  "can_verify": true,
  "can_reject": true
}
8.3 POST /api/units/change-requests/:id/verify — Verify Single
Request: empty body (no payload needed)

Validation:

Change request must be status = 'pending'

Reviewer = City Admin (own city) or Super Admin

Unit not booked/sold (for price/status/removal — Q7=A)

On success:

Change type	Action
price	units.price = new_value.price; units.last_verified_at = NOW()
status	units.status = new_value.status; units.last_verified_at = NOW()
new_unit	INSERT units row from new_value; units.last_verified_at = NOW()
removal	units.deleted_at = NOW(); units.deleted_by = current_user
Plus:

unit_change_requests.status = 'verified'

unit_change_requests.reviewed_by = current_user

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
    "last_verified_at": "2026-12-20T10:00:00Z"
  },
  "message": "Price change verified."
}
Errors:

400 — not pending status

403 — City Admin trying to verify other city's unit

409 — unit is booked/sold (blocked)

404 — not found

8.4 POST /api/units/change-requests/:id/reject — Reject Single
Request:

json
{
  "reason": "Price revision not approved — exceeds market rate"  // REQUIRED
}
Validation:

Change request status = 'pending'

reason — required, 10–500 chars

Reviewer = City Admin (own city) or Super Admin

On success:

unit_change_requests.status = 'rejected'

unit_change_requests.reviewed_by = current_user

unit_change_requests.reviewed_at = NOW()

unit_change_requests.rejection_reason = reason

Verified state unchanged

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

All must be within reviewer's scope (city admin: own city)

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
    }
  ],
  "summary": {
    "total": 4,
    "verified": 3,
    "failed": 1
  }
}
Note: Bulk verify processes each independently. Failed ones show error. Verified ones succeed.

Limit: Max 100 IDs per request. Larger → 400.

8.6 GET /api/units/change-requests/export — Excel Export
Query params: same as list

Response: Excel file download
Filename: InventoryChanges_2026-12-20.xlsx

Columns: ID, Project, Builder, City, Unit Number, Change Type, Old Value, New Value, Submitted At, Status, Reviewed By, Reviewed At, Rejection Reason

8.7 GET /api/units/change-requests/stats — Pending Count
Response:

json
{
  "pending_count": 15,
  "by_change_type": {
    "price": 8,
    "status": 3,
    "new_unit": 3,
    "removal": 1
  },
  "by_city": [
    { "city_id": 1, "city_name": "Jaipur", "pending": 10 },
    { "city_id": 2, "city_name": "Delhi", "pending": 5 }
  ]
}
Used by: Sidebar badge, dashboard alert

8.8 Builder Side (cross-responsibility)
POST /api/builder/units/:unitId/price

json
{
  "price": 5000000
}
→ Creates unit_change_requests (price change), latest-wins logic

POST /api/builder/units/:unitId/status

json
{
  "status": "blocked"
}
→ Creates unit_change_requests (status change), latest-wins

POST /api/builder/units/price/bulk

json
{
  "unit_ids": [1001, 1002, 1003],
  "price": 5000000
}
→ Creates multiple requests with same bulk_id (UUID)

POST /api/builder/units

json
{
  "project_id": 25,
  "unit_number": "A-201",
  "floor": "2",
  "unit_type": "2 BHK",
  "area_sqft": 1000,
  "price": 4600000,
  "status": "available"
}
→ Creates unit_change_requests (new_unit)

DELETE /api/builder/units/:unitId
→ Creates unit_change_requests (removal); blocked if unit has any booking

9. FRONTEND SCREENS
9.1 Verification Queue
URL: /admin/inventory/pending

text
┌──────────────────────────────────────────────────────────────┐
│  Inventory Verification (15 pending)               [Export ▾]│
├──────────────────────────────────────────────────────────────┤
│  [Search______] [City ▾] [Builder ▾] [Project ▾] [Type ▾]   │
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

Filter bar (search, city, builder, project, change type, date range)

Row click → detail view

Row actions (dropdown):

View / Review

Verify

Reject

9.2 Review Detail
URL: /admin/inventory/pending/:id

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
│  Reason * (mandatory)                │
│  ┌──────────────────────────────────┐│
│  │ Price revision not approved —     ││
│  │ exceeds market rate              ││
│  └──────────────────────────────────┘│
│  10–500 characters                   │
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
Price change proposed	City Admin (of project's city) + Super Admin	In-app (daily digest? — Phase 1: instant email)
Status change proposed	City Admin + Super Admin	Email + in-app
New unit proposed	City Admin + Super Admin	Email + in-app
Removal proposed	City Admin + Super Admin	Email + in-app
Change verified	Builder	Email + in-app
Change rejected	Builder (with reason)	Email + in-app
Bulk verify complete	Builder	Email (summary)
Note: For "proposed" notifications — since these can be frequent, Phase 1 uses instant email. Phase 2 can add digest mode.

11. LIST FILTERS & COLUMNS
11.1 Filters
Filter	Type	Options
Search	Text	Unit number, project name, builder name
City	Dropdown	Multi-select
Builder	Dropdown	Multi-select
Project	Dropdown	Depends on city/builder
Change Type	Dropdown	Price / Status / New Unit / Removal / All
Date From	Date picker	—
Date To	Date picker	—
11.2 Columns
Column	Details
Checkbox	Bulk selection
Project	Name + code
Builder	Name
City	Name + code
Unit	Unit number (or "New unit" badge)
Change Type	Badge (price / status / new / removal)
Old → New	For price: ₹45L → ₹50L; for status: Available → Blocked; for new: — → ₹46L; for removal: Available → —
Submitted At	Relative time
Actions	View / Verify / Reject
12. EMAIL TEMPLATES
Change Proposed (to Admin)
text
Subject: New inventory change pending — [Unit Number] · [Project Name]

Hi [Reviewer Name],

A builder has proposed an inventory change:

Project: [Project Name]
Unit: [Unit Number]
Change Type: [Price / Status / New Unit / Removal]
Old Value: [Old]
New Value: [New]

Review it here: [Review Link]

Thanks,
[Company Name]
Change Verified (to Builder)
text
Subject: Inventory change verified — [Unit Number]

Hi [Builder Contact Name],

Your inventory change has been verified:

Project: [Project Name]
Unit: [Unit Number]
Change: [Old] → [New]

The update is now live on the customer portal.

Thanks,
[Company Name]
Change Rejected (to Builder)
text
Subject: Inventory change rejected — [Unit Number]

Hi [Builder Contact Name],

Your inventory change has been rejected:

Project: [Project Name]
Unit: [Unit Number]
Change: [Old] → [New]
Reason: [Rejection Reason]

Please update the unit in your Builder Portal if needed.

[Open Project Link]

Thanks,
[Company Name]
13. BUSINESS RULES
#	Rule	Enforcement
BR-1	Price and status changes need verification	Change request flow
BR-2	Structural fields (area, floor, unit_type, unit_number) locked after project approval	Builder side validation
BR-3	New unit → needs verification	Change request flow
BR-4	Unit removal → needs verification; block if any booking exists	Pre-check on builder side + admin side
BR-5	City Admin verifies own city; Super Admin parallel access	Scope filter
BR-6	Individual + bulk verify both supported	API endpoints
BR-7	Reject reason mandatory (10–500 chars)	Validation
BR-8	Booked/sold units — all manual changes blocked (Q7=A)	Backend block check
BR-9	Booking-driven status updates — auto-verify (Q8=A)	#11 Booking flow — not part of #10
BR-10	Latest wins — new pending request for same (unit, change_type) supersedes old	superseded_at + status='superseded'
BR-11	Customer portal shows last_verified_at	units.last_verified_at exposure
BR-12	Blocked units hidden from customer portal	Customer portal query filter
BR-13	No SLA — no auto-verify, no auto-reminders	No timer
BR-14	Stale data still visible with timestamp	Customer portal shows "X days ago"
BR-15	Bulk price change — builder side bulk edit → multiple requests with same bulk_id	Builder side
BR-16	Bulk verify — max 100 IDs per request	API limit
BR-17	Partial success in bulk verify	Return verified + failed separately
BR-18	No bulk reject	Individual reject only
BR-19	All writes audit logged	audit_logs
BR-20	Notification for all 6 events	Backend
BR-21	Excel export filtered list	Export endpoint
BR-22	Removal = soft delete (units.deleted_at)	DB column
BR-23	New unit created on verify (not before)	Backend
BR-24	Verify requires pending status	Status check
BR-25	Cannot verify already-verified/rejected/superseded requests	Status check
Booking existence check (BR-4, BR-8):

javascript
// For unit removal or manual changes on booked/sold unit
const hasBooking = await db.query(`
  SELECT COUNT(*) FROM bookings
  WHERE unit_id = :unitId
    AND status IN ('pending', 'builder_confirmed', 'crm_verified', 'confirmed')
`);

if (hasBooking > 0) → block with 409
Note: This check applies to:

Builder proposing removal (block at request time)

Builder proposing price/status change (block at request time)

Admin verifying removal (block at verify time — in case booking happened after request)

Admin verifying price/status change (block at verify time — in case unit became booked)

14. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Change proposed (builder)	unit_change_request	create	change_type, unit_id, old, new
Change superseded	unit_change_request	supersede	old request id, new request id
Change verified	unit_change_request	verify	reviewed_by, unit updated
Change rejected	unit_change_request	reject	reason, reviewed_by
Bulk verify	unit_change_request	bulk_verify	count, ids
New unit created	unit	create	from change request
Unit removed	unit	delete	soft delete
Unit price updated	unit	update	price change
Unit status updated	unit	update	status change
View / list	❌	—	Not logged
15. UI STATES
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

Validation error → inline error

Forbidden (403) → "You don't have access"

Success states
Verified → toast "Change verified"

Rejected → toast "Change rejected. Builder notified."

Bulk verify → toast "X verified, Y failed" + details modal

16. ACCEPTANCE CRITERIA
Queue
□ Queue loads with filters + pagination
□ City Admin sees only own city's pending changes
□ Super Admin sees all pending changes
□ Filter by search, city, builder, project, change type, date range works
□ Sort by submitted time (oldest first default)
□ Stats endpoint returns pending count
Review Detail
□ Tabbed/sectioned view shows: project, builder, unit, proposed change, history
□ For price change: shows old → new with diff %
□ For status change: shows old → new
□ For new unit: shows full proposed unit data
□ For removal: shows unit + warning
□ Unit change history shown (last 5)
□ Block check shown (if unit booked → verify button disabled)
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
Latest Wins
□ New pending request for same (unit, change_type) → old becomes superseded
□ Queue shows only latest pending per unit
□ History preserved
Block Rules
□ Booked/sold unit → manual changes blocked (builder side)
□ Booked/sold unit → verify blocked (admin side)
□ Unit with any booking → removal blocked
□ Existing bookings preserved (soft delete)
Customer Portal
□ last_verified_at shown on customer portal
□ Blocked units hidden from customer portal
□ Price/status changes reflected after verify
□ New units visible after verify
□ Removed units hidden after verify
Notifications
□ Change proposed → City Admin + Super Admin notified
□ Change verified → Builder notified
□ Change rejected → Builder notified with reason
□ Bulk verify complete → Builder notified (summary)
Export
□ Excel export works (filtered)
General
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Status badges consistent
17. IMPLEMENTATION CHECKLIST
Backend
□ Create unit_change_requests table
□ ALTER units table (deleted_at, deleted_by)
□ GET /api/units/change-requests — list + filters
□ GET /api/units/change-requests/:id — detail
□ POST /api/units/change-requests/:id/verify — verify single
□ POST /api/units/change-requests/:id/reject — reject single
□ POST /api/units/change-requests/bulk-verify — bulk verify
□ GET /api/units/change-requests/export — Excel
□ GET /api/units/change-requests/stats — counts
□ Builder side endpoints (5) — cross-responsibility
□ Latest-wins logic (supersede old pending)
□ Booking existence check helper
□ City Admin scope filter middleware
□ Notification triggers (6 events)
□ Email templates (3)
□ Audit log integration
□ Bulk verify partial success handling
□ Unit creation on new_unit verify
□ Soft delete on removal verify
□ last_verified_at update on all verifies
Frontend — Admin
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
□ Verify button + confirmation modal
□ Reject button + reason modal
□ Block check display (unit booked → disabled)
□ Export dropdown (Excel)
□ Status badges
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Optimistic UI updates
□ Responsive layout
Frontend — Builder Portal (cross-responsibility)
□ Price change form (per unit)
□ Status change form (per unit)
□ Bulk price change form
□ New unit form
□ Unit removal confirmation
□ Pending change indicator on unit list
□ Rejection reason display
Frontend — Customer Portal (cross-responsibility)
□ last_verified_at display per unit/project
□ "Last verified: X ago" text
□ Blocked units hidden (query filter)
18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #10

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-10-Inventory-Verification.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| Verification scope | Price + Status + New Unit + Removal |
| Structural fields | Locked after project approval (#9) |
| Authority | City Admin (own city) + Super Admin (parallel) |
| Queue | Separate (`/admin/inventory/pending`) |
| Bulk verify | ✅ Yes (checkbox + max 100 IDs) |
| Reject reason | Mandatory (10–500 chars) |
| Latest wins | New pending supersedes old for same (unit, change_type) |
| Booked/sold units | All manual changes blocked |
| Booking-driven updates | Auto-verify (separate #11 flow) |
| SLA | None (dashboard alert tracks count) |
| Stale data | Still visible + timestamp |
| Blocked units | Hidden from customer portal |
| Export | Excel only |
| Notifications | 6 events |

---

