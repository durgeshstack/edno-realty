# RESPONSIBILITY-BB-03 — Inventory (Builder Portal)

**Sequence:** BB-03 (Builder Portal #3)  
**Role:** Builder (external — single login)  
**Depends on:** #1 Auth, #7 Builder Onboarding, BB-02 Projects, #10 Inventory Verification, #11 Booking Verification  
**Blocks:** Customer-facing inventory accuracy, post-publish unit management

---

## 1. OVERVIEW

Builder apne **published projects ke units** ke changes **propose** karta hai — price change, status change, new unit add, unit removal. Ye changes **City Admin / Super Admin verify** karte hain (dual control — from #10).

**Core principle:**
- **Auto-scoped to own builder** (`projects.builder_id = currentUser.builder_id`)
- **Propose only** — admin verifies before customer sees
- **Dual control** — builder proposes → admin verifies → customer-visible
- **Change types** — price, status, new_unit, removal
- **Latest wins** — new pending supersedes old for same (unit, change_type)
- **Booked/sold units** — all manual changes blocked
- **Structural fields locked** — area, floor, unit_type, unit_number (must remove + add new)
- **Bulk price change** — propose multiple units at once
- **Pending changes visible** — builder sees status of own proposals
- **No direct edit** — changes go through verification queue

**What Builder does:**
- View inventory list (own published projects' units)
- View unit detail (current state + pending changes + history)
- Propose price change (single)
- Propose status change (single)
- **Bulk price change** (multiple units)
- Propose new unit
- Propose unit removal
- View change request status (pending / verified / rejected)
- View unit change history
- Cancel pending change (before verification)

**What Builder does NOT do:**
- Directly edit units of published projects
- Change structural fields (area, floor, unit_type, unit_number)
- Change booked/sold unit price/status/removal
- Verify own changes (admin only)
- Edit already-verified changes
- Edit rejected changes (must create new)
- View internal admin notes
- View other builders' inventory

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Builder login
- [ ] #7 Builder Onboarding complete — builder active
- [ ] BB-02 Projects complete — at least 1 published project
- [ ] #10 Inventory Verification complete — verification workflow + `unit_change_requests` table
- [ ] #11 Booking Verification complete — `bookings` table (for booked/sold block checks)
- [ ] Phase 1 base tables: `units`, `projects`, `unit_change_requests`, `bookings`, `audit_logs`
- [ ] `unit_change_requests` table exists with: `id`, `project_id`, `unit_id`, `change_type`, `old_value`, `new_value`, `submitted_by_builder_id`, `submitted_at`, `status`, `superseded_at`, `bulk_id`, `reviewed_by`, `reviewed_at`, `rejection_reason`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own builder** (`projects.builder_id = currentUser.builder_id`) |
| D-2 | Change types | **price + status + new_unit + removal** (structural locked) |
| D-3 | Structural fields | **🔒 Locked** — area, floor, unit_type, unit_number |
| D-4 | Booked/sold units | **All manual changes blocked** |
| D-5 | Latest wins | **New pending supersedes old** (same unit + change_type) |
| D-6 | Bulk price change | **Allowed** — multiple units, single request |
| D-7 | Bulk ID | **UUID** groups bulk changes |
| D-8 | Pending change visible | **Yes** — builder sees status |
| D-9 | Cancel pending change | **Allowed** before verification |
| D-10 | Edit rejected change | **❌ Not allowed** — must create new |
| D-11 | Change history | **Visible** per unit |
| D-12 | Admin notes | **❌ Hidden** (only rejection reason visible) |
| D-13 | Verification SLA | **❌ No** — dashboard alert tracks pending |
| D-14 | Filters | Project, change type, status, date range |
| D-15 | Pagination | **20/page**, newest first |
| D-16 | Export | **❌ Not available** |
| D-17 | Unit detail | **Separate page** (drill-down) |
| D-18 | Initial units | **BB-02** (part of project approval) |
| D-19 | Post-publish unit add | **BB-03** (verification flow) |
| D-20 | Removal block | **Blocked if any booking exists** |
| D-21 | New unit fields | All fields required (unit_number, floor, unit_type, area_sqft, price, status) |
| D-22 | Price change — max per request | Single unit or bulk (max 100 units per bulk) |
| D-23 | Rejection reason | **Mandatory** (admin provides) |
| D-24 | Status display | Partner-friendly labels |
| D-25 | Queue visibility | **Builder sees own proposals** (pending + resolved) |
| D-26 | Change history retention | **All changes** (verified + rejected + superseded) |
| D-27 | Cancel window | **Before admin verification** only |
| D-28 | Audit log | All proposals + cancels logged |

---

## 4. SCOPE

### ✅ IN SCOPE

#### Inventory List
- Unit list across own published projects
- Filter by project, unit status, pending change
- Search by unit number
- Pagination (20/page)
- Bulk action (select multiple → bulk price change)
- Pending change indicator per unit

#### Unit Detail
- Current verified state (customer-visible data)
- Pending change (if any)
- Unit change history (last 10)
- Propose price change button
- Propose status change button
- Request removal button
- Cancel pending change button (if pending exists)
- No direct edit

#### Change Proposals
- **Price change** — single unit or bulk
- **Status change** — available ↔ blocked (or on_hold ↔ available)
- **New unit** — add unit to published project
- **Removal** — soft delete (blocked if booking exists)
- **Bulk price change** — multiple units at once

#### Change Request Status
- List all own change requests (pending + resolved)
- Status: pending / verified / rejected / superseded
- Filter by project, change type, status, date range
- View rejection reason
- Cancel pending request

#### Unit History
- All changes per unit (verified, rejected, superseded, pending)

### ❌ OUT OF SCOPE

- Initial unit creation — BB-02 (project creation)
- Direct edit of published units
- Structural field changes — locked
- Verification — admin only (#10)
- Edit rejected changes — must create new
- View admin internal notes
- View other builders' inventory
- Export — Phase 1 no
- Scheduled price updates — Phase 2
- Price change by percentage — Phase 2 (fixed amount only)

---

## 5. CHANGE TYPES & RULES

### Change Type Matrix

| Change Type | Fields | Who can propose | Blocked if |
|---|---|---|---|
| `price` | new `price` | Builder | Unit booked/sold |
| `status` | new `status` | Builder | Unit booked/sold |
| `new_unit` | full unit data | Builder | — |
| `removal` | — | Builder | Unit has any booking (active/historical) |

### What's Blocked (Structural Fields)

**Cannot change after project approval:**
- `area_sqft` — locked
- `floor` — locked
- `unit_type` — locked
- `unit_number` — locked

**If builder needs structural change:**
- Remove unit (via BB-03) + add new unit (via BB-03)
- OR contact admin for special case

**Error if builder tries:**
- `PATCH /api/builder/inventory/units/:id` with structural field → 400 "Structural fields locked. Remove and add new unit instead."

### Status Change Rules

**Allowed transitions (builder proposes):**

| From | To | Allowed |
|---|---|---|
| `available` | `blocked` | ✅ |
| `blocked` | `available` | ✅ |
| `available` | `on_hold` | ✅ |
| `on_hold` | `available` | ✅ |
| `on_hold` | `blocked` | ✅ |
| `blocked` | `on_hold` | ✅ |
| `available`/`on_hold`/`blocked` | `booked` | ❌ (booking flow) |
| `available`/`on_hold`/`blocked` | `sold` | ❌ (booking flow) |
| `booked`/`sold` | * | ❌ (blocked — booked/sold units locked) |

**Note:** `booked` and `sold` are managed by booking flow (#11). Builder cannot manually set these.

### Booked/Sold Unit Rules

**If unit status = `booked` or `sold`:**
- ❌ Price change blocked
- ❌ Status change blocked
- ❌ Removal blocked
- ✅ New unit addition (for same project) still allowed

**Error:**
```json
{
  "error": "unit_booked",
  "message": "This unit has an active booking. Price/status changes are blocked.",
  "details": {
    "booking_id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_status": "confirmed"
  }
}
Latest Wins (Superseding)
Scenario: Builder changes price of unit A-101 from ₹45L → ₹50L (request R1, pending). Then changes again ₹50L → ₹48L (request R2).

Behavior:

R1 → status = 'superseded', superseded_at = NOW()

R2 → status = 'pending' (active)

Admin queue sees only R2

R1 history preserved

Rule: Same (unit_id, change_type) with status = 'pending' → new request supersedes old.

Superseding triggered by:

New price change request on same unit

New status change request on same unit

(Note: Different change types don't supersede each other — price change + status change both pending separately)

Example:

Unit A-101 has pending price change (45L → 50L)

Builder proposes status change (available → blocked)

Both pending (different change_types)

Admin verifies both

Latest wins only applies within same change_type

6. INVENTORY LIST
Filters
Filter	Type	Default	Notes
Search	Text	—	Unit number, project name
Project	Dropdown	All	Own published projects
Unit Status	Dropdown	All	available / on_hold / booked / sold / blocked
Pending Change	Toggle	All	Show only units with pending changes
Date Range	Preset + custom	This Month	For last change date
Columns
Column	Details
Unit Number	A-101
Project	Project name
Unit Type	2 BHK / 3 BHK / ...
Area	sqft
Current Price	₹ (verified)
Current Status	Badge
Pending Change	Badge (⏳ Price / ⏳ Status / ⏳ New / ⏳ Removal)
Last Verified	Relative time
Actions	View / Propose Change
Bulk Action
Checkbox column for bulk price change:

text
┌──┬──────────┬──────────┬──────────┬──────────┬────────┐
│☐ │A-101     │2 BHK     │₹45,00,000│Available │[View]  │
│☑ │A-102     │3 BHK     │₹65,00,000│Available │[View]  │
│☑ │A-103     │2 BHK     │₹46,00,000│Available │[View]  │
└──┴──────────┴──────────┴──────────┴──────────┴────────┘

[☑ 2 selected]  [Bulk Price Change]
Bulk price change:

Select multiple units → click "Bulk Price Change"

Modal opens → enter new price (same for all) OR per-unit prices

Submit → creates unit_change_requests rows with same bulk_id (UUID)

Max 100 units per bulk request

7. UNIT DETAIL VIEW
URL: /builder/inventory/units/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Inventory   A-101 · Green Valley Residency        │
├──────────────────────────────────────────────────────────────┤
│  CURRENT VERIFIED STATE (customer-visible)                    │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Unit Number         │ A-101                          │    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Floor               │ 1 🔒                           │    │
│  │ Unit Type           │ 2 BHK 🔒                       │    │
│  │ Area                │ 1000 sqft 🔒                   │    │
│  │ Current Price       │ ₹45,00,000                     │    │
│  │ Current Status      │ Available                      │    │
│  │ Last Verified       │ Dec 15, 2026 · 9 days ago     │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  PENDING CHANGE (if any)                                      │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ ⏳ Price Change Pending                                │    │
│  │ Proposed: ₹45,00,000 → ₹50,00,000                     │    │
│  │ Submitted: Dec 20, 2026 · 4 days ago                 │    │
│  │ Status: Pending Admin Verification                    │    │
│  │ [Cancel Pending Change]                               │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  ACTIONS                                                      │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ [Propose Price Change]  [Propose Status Change]      │    │
│  │ [Request Removal]                                     │    │
│  │ (actions disabled if unit booked/sold)               │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  CHANGE HISTORY (last 10)                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Dec 20 · Price change 45L → 50L · ⏳ Pending          │    │
│  │ Dec 15 · Price change 40L → 45L · ✅ Verified         │    │
│  │ Dec 1 · Status blocked → available · ✅ Verified      │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Locked fields: Floor, Unit Type, Area — shown with 🔒 icon. Cannot be edited.

Actions disabled if booked/sold:

Booked/sold unit → show info banner:

text
┌──────────────────────────────────────────────────────┐
│  🔒 Unit A-101 has an active booking                  │
│  BOOK-2026-0001 (Confirmed)                           │
│  Price and status changes are blocked.                │
└──────────────────────────────────────────────────────┘
Pending change section:

Shows pending change (if any)

Cancel button (before admin verification)

If no pending → section hidden

8. PROPOSE CHANGE FLOWS
Flow 1: Propose Price Change (Single Unit)
text
1. Unit detail → click "Propose Price Change"
2. Modal opens:
   - Current Price: ₹45,00,000 (read-only)
   - New Price * [5000000]
   - Notes (optional)
3. Validation:
   - New price > 0
   - New price ≠ current price
   - Unit not booked/sold
4. Submit → POST /api/builder/inventory/units/:id/price-change
5. Server:
   - Create unit_change_requests row (change_type='price', status='pending')
   - Supersede any existing pending price change for same unit
6. Success:
   - Toast: "Price change proposed. Pending admin verification."
   - Modal closes
   - Pending change section shows new request
   - Unit list updates pending badge
Success (201):

json
{
  "id": 501,
  "change_type": "price",
  "unit_id": 1001,
  "unit_number": "A-101",
  "old_value": { "price": 4500000 },
  "new_value": { "price": 5000000 },
  "status": "pending",
  "submitted_at": "2026-12-24T10:00:00Z",
  "superseded_previous": true,
  "message": "Price change proposed. Pending admin verification."
}
Errors:

400 — validation (new price = current / invalid)

409 — unit booked/sold

404 — unit not found

Flow 2: Propose Status Change
text
1. Unit detail → click "Propose Status Change"
2. Modal opens:
   - Current Status: Available (read-only)
   - New Status * ⦿ Blocked ○ On Hold
   - Notes (optional)
3. Validation:
   - New status ≠ current
   - Valid transition (not to booked/sold)
   - Unit not booked/sold
4. Submit → POST /api/builder/inventory/units/:id/status-change
5. Server:
   - Create unit_change_requests (change_type='status', status='pending')
   - Supersede existing pending status change
6. Success: toast + modal closes
Success (201):

json
{
  "id": 502,
  "change_type": "status",
  "unit_id": 1001,
  "unit_number": "A-101",
  "old_value": { "status": "available" },
  "new_value": { "status": "blocked" },
  "status": "pending",
  "submitted_at": "2026-12-24T10:00:00Z",
  "message": "Status change proposed. Pending admin verification."
}
Flow 3: Bulk Price Change
text
1. Inventory list → select multiple units (checkbox)
2. Click "Bulk Price Change"
3. Modal opens:
   - Selected: 5 units
   - Mode: ⦿ Same price for all  ○ Per-unit prices
   - If same: New Price * [5000000]
   - If per-unit: table with each unit + price input
4. Validation per unit:
   - Not booked/sold
   - New price valid
5. Submit → POST /api/builder/inventory/bulk-price-change
6. Server:
   - Generate bulk_id (UUID)
   - Create unit_change_requests rows (one per unit, same bulk_id)
   - Supersede existing pending price changes per unit
7. Success: toast "5 price changes proposed"
Request:

json
{
  "bulk_mode": "same_price",
  "new_price": 5000000,
  "unit_ids": [1001, 1002, 1003]
}
Or per-unit:

json
{
  "bulk_mode": "per_unit",
  "units": [
    { "unit_id": 1001, "new_price": 4800000 },
    { "unit_id": 1002, "new_price": 6800000 }
  ]
}
Success (201):

json
{
  "bulk_id": "550e8400-e29b-41d4-a716-446655440000",
  "created": 3,
  "failed": [],
  "requests": [
    { "id": 503, "unit_number": "A-101", "old_price": 4500000, "new_price": 5000000 },
    { "id": 504, "unit_number": "A-102", "old_price": 6500000, "new_price": 5000000 },
    { "id": 505, "unit_number": "A-103", "old_price": 4600000, "new_price": 5000000 }
  ],
  "message": "3 price changes proposed. Pending admin verification."
}
Partial failure:

json
{
  "bulk_id": "...",
  "created": 2,
  "failed": [
    {
      "unit_id": 1003,
      "unit_number": "A-103",
      "error": "unit_booked",
      "message": "Unit has active booking"
    }
  ],
  "requests": [...]
}
Limit: Max 100 units per bulk request. Larger → 400.

Flow 4: Propose New Unit
text
1. Inventory list or project detail → "Add New Unit" button
2. Modal opens:
   - Project * (dropdown — own published projects)
   - Unit Number *
   - Floor *
   - Unit Type *
   - Area (sqft) *
   - Price *
   - Status * (available / on_hold / blocked)
3. Submit → POST /api/builder/inventory/new-unit
4. Server:
   - Create unit_change_requests (change_type='new_unit', status='pending', unit_id=null)
   - No actual unit created yet (created on verify)
5. Success: toast "New unit proposed. Pending admin verification."
Request:

json
{
  "project_id": 25,
  "unit_number": "A-201",
  "floor": "2",
  "unit_type": "2 BHK",
  "area_sqft": 1000,
  "price": 4600000,
  "status": "available",
  "notes": "New phase unit"
}
Validation:

project_id — required, must be own published project

unit_number — required, unique (against existing units + pending new_unit requests)

All fields required

status — available / on_hold / blocked only

Success (201):

json
{
  "id": 506,
  "change_type": "new_unit",
  "project_id": 25,
  "project_name": "Green Valley Residency",
  "new_value": {
    "unit_number": "A-201",
    "floor": "2",
    "unit_type": "2 BHK",
    "area_sqft": 1000,
    "price": 4600000,
    "status": "available"
  },
  "status": "pending",
  "submitted_at": "2026-12-24T10:00:00Z",
  "message": "New unit proposed. Pending admin verification."
}
Note: Unit is NOT created in units table until admin verifies. Customer/partner don't see it until verified.

Flow 5: Request Unit Removal
text
1. Unit detail → click "Request Removal"
2. Confirmation modal:
   - Unit A-101 · Green Valley
   - ⚠️ Removal will be proposed. Admin must verify.
   - Once verified: unit hidden from customer portal.
   - Notes (optional)
3. Submit → POST /api/builder/inventory/units/:id/removal-request
4. Validation:
   - Unit not booked/sold
   - No booking history (active or cancelled)
5. Server:
   - Create unit_change_requests (change_type='removal', status='pending')
   - Supersede existing pending removal for same unit
6. Success: toast "Removal requested. Pending admin verification."
Request:

json
{
  "notes": "Unit mis-entry — duplicate"
}
Validation:

Unit has NO booking (active or historical) → else 409

Unit status not booked/sold → else 409

Success (201):

json
{
  "id": 507,
  "change_type": "removal",
  "unit_id": 1001,
  "unit_number": "A-101",
  "old_value": {
    "unit_number": "A-101",
    "status": "available",
    "price": 4500000
  },
  "status": "pending",
  "submitted_at": "2026-12-24T10:00:00Z",
  "message": "Removal requested. Pending admin verification."
}
Blocked (409) — has booking:

json
{
  "error": "unit_has_booking",
  "message": "Cannot request removal: unit has booking history.",
  "details": {
    "booking_id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_status": "cancelled"
  }
}
Flow 6: Cancel Pending Change
text
1. Unit detail → pending change section → "Cancel Pending Change"
   OR change request list → row action "Cancel"
2. Confirmation modal: "Cancel this pending change request?"
3. Confirm → POST /api/builder/inventory/change-requests/:id/cancel
4. Validation:
   - Change request status = 'pending'
   - Belongs to own builder
5. Server:
   - status = 'cancelled' (or deleted — Phase 1: mark as cancelled)
   - Audit log
6. Success: toast "Pending change cancelled."
Note: Only pending changes can be cancelled. Already verified/rejected cannot be cancelled.

Success (200):

json
{
  "id": 501,
  "status": "cancelled",
  "message": "Pending change cancelled."
}
Error (409) — already verified:

json
{
  "error": "cannot_cancel",
  "message": "Change request already verified. Cannot cancel.",
  "current_status": "verified"
}
9. CHANGE REQUESTS LIST
URL: /builder/inventory/change-requests

Purpose: View all own change requests (pending + resolved)

Filters
Filter	Type	Default
Search	Text	—
Project	Dropdown	All
Change Type	Dropdown	All (price/status/new_unit/removal)
Status	Dropdown	All (pending/verified/rejected/superseded/cancelled)
Date Range	Preset + custom	This Month
Columns
Column	Details
Unit / New Unit	Unit number or "New: A-201"
Project	Project name
Change Type	Badge (price / status / new / removal)
Old → New	For price: 45L → 50L; status: Avail → Blocked
Status	Badge (pending / verified / rejected / superseded)
Submitted	Relative time
Reviewed	Relative time (if resolved)
Actions	View / Cancel (if pending)
Status badges:

🟡 Pending

🟢 Verified

🔴 Rejected

⚪ Superseded

⚫ Cancelled

Rejection reason visible for rejected requests (in detail modal or expandable row).

10. DATABASE SCHEMA
Existing tables (no changes needed)
sql
-- unit_change_requests (exists from #10)
-- units (exists from #9)
-- projects (exists from #9)
-- bookings (exists from #11)
-- audit_logs (exists from #15)
unit_change_requests — key columns
sql
-- id, project_id, unit_id (NULL for new_unit),
-- change_type (price|status|new_unit|removal),
-- old_value (JSONB), new_value (JSONB),
-- submitted_by_builder_id, submitted_at,
-- status (pending|verified|rejected|superseded|cancelled),
-- superseded_at, bulk_id (UUID),
-- reviewed_by, reviewed_at, rejection_reason,
-- created_at
Note: cancelled status — may need to add if not in #10. From #10, statuses were pending, verified, rejected, superseded. For builder cancellation, add cancelled OR reuse superseded with reason.

Recommended: Add cancelled status + cancelled_at, cancelled_by columns:

sql
ALTER TABLE unit_change_requests
    ADD COLUMN cancelled_at TIMESTAMPTZ,
    ADD COLUMN cancelled_by BIGINT REFERENCES builders(id);
Alternatively: Mark as superseded with superseded_at = NOW() and note "Cancelled by builder". But cleaner to add cancelled status.

Query for inventory list (builder-scoped)
sql
SELECT
    u.id, u.unit_number, u.floor, u.unit_type,
    u.area_sqft, u.price, u.status, u.last_verified_at,
    p.id AS project_id, p.name AS project_name,
    (
        SELECT jsonb_build_object(
            'id', ucr.id,
            'change_type', ucr.change_type,
            'new_value', ucr.new_value,
            'status', ucr.status
        )
        FROM unit_change_requests ucr
        WHERE ucr.unit_id = u.id
          AND ucr.status = 'pending'
        ORDER BY ucr.submitted_at DESC
        LIMIT 1
    ) AS pending_change
FROM units u
JOIN projects p ON p.id = u.project_id
WHERE p.builder_id = :builderId
  AND p.status = 'published'
  AND u.deleted_at IS NULL
ORDER BY p.name, u.unit_number;
Query for change requests list
sql
SELECT
    ucr.id, ucr.change_type, ucr.old_value, ucr.new_value,
    ucr.status, ucr.submitted_at, ucr.reviewed_at,
    ucr.rejection_reason,
    u.unit_number,
    p.name AS project_name
FROM unit_change_requests ucr
JOIN projects p ON p.id = ucr.project_id
LEFT JOIN units u ON u.id = ucr.unit_id
WHERE p.builder_id = :builderId
ORDER BY ucr.submitted_at DESC;
Query for unit change history
sql
SELECT
    id, change_type, old_value, new_value,
    status, submitted_at, reviewed_at, rejection_reason,
    superseded_at
FROM unit_change_requests
WHERE unit_id = :unitId
ORDER BY submitted_at DESC
LIMIT 10;
Booked/sold check
sql
SELECT COUNT(*) AS booking_count
FROM bookings
WHERE unit_id = :unitId
  AND status IN ('pending', 'builder_confirmed', 'crm_verified', 'confirmed');
For removal: Also check historical bookings (any status):

sql
SELECT COUNT(*) AS booking_count
FROM bookings
WHERE unit_id = :unitId;
11. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/builder/inventory	Inventory list (own published projects' units)
2	GET	/api/builder/inventory/units/:id	Unit detail (current state + pending + history)
3	POST	/api/builder/inventory/units/:id/price-change	Propose price change
4	POST	/api/builder/inventory/units/:id/status-change	Propose status change
5	POST	/api/builder/inventory/units/:id/removal-request	Request removal
6	POST	/api/builder/inventory/new-unit	Propose new unit
7	POST	/api/builder/inventory/bulk-price-change	Bulk price change
8	GET	/api/builder/inventory/change-requests	List change requests (filters + pagination)
9	GET	/api/builder/inventory/change-requests/:id	Change request detail
10	POST	/api/builder/inventory/change-requests/:id/cancel	Cancel pending change
11	GET	/api/builder/inventory/filters	Filter options
12	GET	/api/builder/inventory/stats	KPI counts
12. API DETAILS
12.1 GET /api/builder/inventory — Inventory List
Query params:

text
?search=A-101                      (unit number, project name)
&project_id=25
&unit_status=available|on_hold|booked|sold|blocked|all
&pending_change=true|false|all     (filter units with pending change)
&page=1&limit=20
&sort_by=unit_number|project|price|status|last_verified_at
&sort_order=asc|desc
Role scoping: Auto-filtered by projects.builder_id = currentUser.builder_id AND projects.status = 'published'

Response:

json
{
  "data": [
    {
      "id": 1001,
      "unit_number": "A-101",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "floor": "1",
      "unit_type": "2 BHK",
      "area_sqft": 1000,
      "price": 4500000,
      "status": "available",
      "last_verified_at": "2026-12-15T10:00:00Z",
      "pending_change": {
        "id": 501,
        "change_type": "price",
        "change_type_display": "Price Change",
        "new_value": { "price": 5000000 },
        "status": "pending",
        "submitted_at": "2026-12-20T09:00:00Z"
      },
      "has_booking": false,
      "actions_available": {
        "can_propose_price": true,
        "can_propose_status": true,
        "can_request_removal": true
      }
    },
    {
      "id": 1002,
      "unit_number": "A-102",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "floor": "1",
      "unit_type": "3 BHK",
      "area_sqft": 1400,
      "price": 6500000,
      "status": "booked",
      "last_verified_at": "2026-12-15T10:00:00Z",
      "pending_change": null,
      "has_booking": true,
      "actions_available": {
        "can_propose_price": false,
        "can_propose_status": false,
        "can_request_removal": false
      }
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 100,
    "total_pages": 5
  },
  "filters": {
    "project_id": null,
    "unit_status": "all",
    "pending_change": "all"
  }
}
12.2 GET /api/builder/inventory/units/:id — Unit Detail
Role scoping: Unit must belong to own builder's project — else 403

Response:

json
{
  "id": 1001,
  "unit_number": "A-101",
  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "city": { "id": 1, "name": "Jaipur" }
  },
  "floor": "1",
  "unit_type": "2 BHK",
  "area_sqft": 1000,
  "current_verified": {
    "price": 4500000,
    "status": "available",
    "last_verified_at": "2026-12-15T10:00:00Z"
  },
  "locked_fields": ["floor", "unit_type", "area_sqft", "unit_number"],
  "pending_change": {
    "id": 501,
    "change_type": "price",
    "old_value": { "price": 4500000 },
    "new_value": { "price": 5000000 },
    "status": "pending",
    "submitted_at": "2026-12-20T09:00:00Z",
    "can_cancel": true
  },
  "has_booking": false,
  "booking_info": null,
  "change_history": [
    {
      "id": 501,
      "change_type": "price",
      "old_value": { "price": 4500000 },
      "new_value": { "price": 5000000 },
      "status": "pending",
      "submitted_at": "2026-12-20T09:00:00Z",
      "reviewed_at": null,
      "rejection_reason": null
    },
    {
      "id": 480,
      "change_type": "price",
      "old_value": { "price": 4000000 },
      "new_value": { "price": 4500000 },
      "status": "verified",
      "submitted_at": "2026-12-14T09:00:00Z",
      "reviewed_at": "2026-12-15T10:00:00Z",
      "rejection_reason": null
    },
    {
      "id": 470,
      "change_type": "status",
      "old_value": { "status": "blocked" },
      "new_value": { "status": "available" },
      "status": "verified",
      "submitted_at": "2026-11-30T09:00:00Z",
      "reviewed_at": "2026-12-01T10:00:00Z",
      "rejection_reason": null
    }
  ],
  "actions_available": {
    "can_propose_price": true,
    "can_propose_status": true,
    "can_request_removal": true,
    "can_cancel_pending": true
  }
}
When unit booked:

json
{
  "has_booking": true,
  "booking_info": {
    "id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_status": "confirmed",
    "booking_date": "2026-12-12"
  },
  "actions_available": {
    "can_propose_price": false,
    "can_propose_status": false,
    "can_request_removal": false,
    "can_cancel_pending": false
  }
}
12.3 POST /api/builder/inventory/units/:id/price-change
Request:

json
{
  "new_price": 5000000,
  "notes": "Price revision after market survey"
}
Validation:

Unit belongs to own builder's published project

Unit status NOT in (booked, sold)

new_price > 0

new_price ≠ current price

On success:

Check existing pending price change for same unit → supersede (status='superseded', superseded_at=NOW())

Create unit_change_requests row:

change_type = 'price'

old_value = {"price": current_price}

new_value = {"price": new_price}

status = 'pending'

submitted_by_builder_id = currentUser.builder_id

Notify City Admin (queue update)

Audit log

Success (201):

json
{
  "id": 501,
  "change_type": "price",
  "unit_id": 1001,
  "unit_number": "A-101",
  "old_value": { "price": 4500000 },
  "new_value": { "price": 5000000 },
  "status": "pending",
  "submitted_at": "2026-12-24T10:00:00Z",
  "superseded_previous": true,
  "message": "Price change proposed. Pending admin verification."
}
Errors:

400 — validation error (price same as current)

403 — cross-builder access

409 — unit booked/sold

12.4 POST /api/builder/inventory/units/:id/status-change
Request:

json
{
  "new_status": "blocked",
  "notes": "Unit reserved for internal use"
}
Validation:

Unit belongs to own builder's published project

Unit status NOT in (booked, sold)

new_status in (available, on_hold, blocked)

new_status ≠ current status

On success:

Supersede existing pending status change (same unit)

Create unit_change_requests (change_type='status', status='pending')

Audit log

Success (201):

json
{
  "id": 502,
  "change_type": "status",
  "unit_id": 1001,
  "unit_number": "A-101",
  "old_value": { "status": "available" },
  "new_value": { "status": "blocked" },
  "status": "pending",
  "submitted_at": "2026-12-24T10:00:00Z",
  "message": "Status change proposed. Pending admin verification."
}
12.5 POST /api/builder/inventory/units/:id/removal-request
Request:

json
{
  "notes": "Duplicate entry"
}
Validation:

Unit belongs to own builder's published project

Unit has NO booking (active or historical) → else 409

Unit status NOT in (booked, sold)

On success:

Supersede existing pending removal

Create unit_change_requests (change_type='removal', status='pending')

Audit log

Success (201):

json
{
  "id": 507,
  "change_type": "removal",
  "unit_id": 1001,
  "unit_number": "A-101",
  "old_value": {
    "unit_number": "A-101",
    "status": "available",
    "price": 4500000
  },
  "status": "pending",
  "submitted_at": "2026-12-24T10:00:00Z",
  "message": "Removal requested. Pending admin verification."
}
Error (409) — has booking:

json
{
  "error": "unit_has_booking",
  "message": "Cannot request removal: unit has booking history.",
  "details": {
    "booking_id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_status": "cancelled"
  }
}
12.6 POST /api/builder/inventory/new-unit
Request:

json
{
  "project_id": 25,
  "unit_number": "A-201",
  "floor": "2",
  "unit_type": "2 BHK",
  "area_sqft": 1000,
  "price": 4600000,
  "status": "available",
  "notes": "New phase addition"
}
Validation:

project_id — own published project

All fields required

unit_number — unique against existing units + pending new_unit requests

status — available / on_hold / blocked

On success:

Create unit_change_requests (change_type='new_unit', unit_id=NULL, status='pending')

Audit log

Success (201):

json
{
  "id": 506,
  "change_type": "new_unit",
  "project_id": 25,
  "project_name": "Green Valley Residency",
  "new_value": {
    "unit_number": "A-201",
    "floor": "2",
    "unit_type": "2 BHK",
    "area_sqft": 1000,
    "price": 4600000,
    "status": "available"
  },
  "status": "pending",
  "submitted_at": "2026-12-24T10:00:00Z",
  "message": "New unit proposed. Pending admin verification."
}
Error (409) — duplicate unit number:

json
{
  "error": "unit_number_exists",
  "message": "Unit A-201 already exists in this project",
  "details": { "existing_type": "unit" }  // or "pending_request"
}
12.7 POST /api/builder/inventory/bulk-price-change
Request (same price):

json
{
  "bulk_mode": "same_price",
  "new_price": 5000000,
  "unit_ids": [1001, 1002, 1003]
}
Request (per-unit):

json
{
  "bulk_mode": "per_unit",
  "units": [
    { "unit_id": 1001, "new_price": 4800000 },
    { "unit_id": 1002, "new_price": 6800000 }
  ]
}
Validation:

unit_ids / units — max 100 per request

All units belong to own builder's published projects

New price > 0

Not booked/sold (per unit — partial failure allowed)

New price ≠ current price

On success:

Generate bulk_id (UUID)

For each unit:

Supersede existing pending price change

Create unit_change_requests (change_type='price', bulk_id=uuid)

If unit booked/sold → add to failed list (don't block others)

Audit log

Success (201) — all success:

json
{
  "bulk_id": "550e8400-e29b-41d4-a716-446655440000",
  "created": 3,
  "failed": [],
  "requests": [
    { "id": 503, "unit_number": "A-101", "old_price": 4500000, "new_price": 5000000 },
    { "id": 504, "unit_number": "A-102", "old_price": 6500000, "new_price": 5000000 },
    { "id": 505, "unit_number": "A-103", "old_price": 4600000, "new_price": 5000000 }
  ],
  "message": "3 price changes proposed. Pending admin verification."
}
Partial failure (201):

json
{
  "bulk_id": "550e8400-e29b-41d4-a716-446655440000",
  "created": 2,
  "failed": [
    {
      "unit_id": 1003,
      "unit_number": "A-103",
      "error": "unit_booked",
      "message": "Unit has active booking"
    }
  ],
  "requests": [
    { "id": 503, "unit_number": "A-101", "old_price": 4500000, "new_price": 5000000 },
    { "id": 504, "unit_number": "A-102", "old_price": 6500000, "new_price": 5000000 }
  ],
  "message": "2 price changes proposed. 1 failed."
}
Error (400) — limit exceeded:

json
{
  "error": "limit_exceeded",
  "message": "Maximum 100 units per bulk request",
  "max_allowed": 100,
  "requested": 150
}
12.8 GET /api/builder/inventory/change-requests — List
Query params:

text
?search=A-101
&project_id=25
&change_type=price|status|new_unit|removal|all
&status=pending|verified|rejected|superseded|cancelled|all
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=submitted_at|status
&sort_order=desc
Response:

json
{
  "data": [
    {
      "id": 501,
      "change_type": "price",
      "change_type_display": "Price Change",
      "unit": { "id": 1001, "unit_number": "A-101" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "old_value": { "price": 4500000 },
      "new_value": { "price": 5000000 },
      "status": "pending",
      "status_display": "Pending Admin Verification",
      "submitted_at": "2026-12-20T09:00:00Z",
      "reviewed_at": null,
      "rejection_reason": null,
      "can_cancel": true
    },
    {
      "id": 480,
      "change_type": "price",
      "change_type_display": "Price Change",
      "unit": { "id": 1002, "unit_number": "A-102" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "old_value": { "price": 4000000 },
      "new_value": { "price": 4500000 },
      "status": "verified",
      "status_display": "Verified",
      "submitted_at": "2026-12-14T09:00:00Z",
      "reviewed_at": "2026-12-15T10:00:00Z",
      "rejection_reason": null,
      "can_cancel": false
    },
    {
      "id": 475,
      "change_type": "price",
      "change_type_display": "Price Change",
      "unit": { "id": 1003, "unit_number": "A-103" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "old_value": { "price": 4600000 },
      "new_value": { "price": 5500000 },
      "status": "rejected",
      "status_display": "Rejected",
      "submitted_at": "2026-12-10T09:00:00Z",
      "reviewed_at": "2026-12-11T10:00:00Z",
      "rejection_reason": "Price revision not approved — exceeds market rate",
      "can_cancel": false
    }
  ],
  "pagination": { ... }
}
12.9 GET /api/builder/inventory/change-requests/:id — Detail
Response:

json
{
  "id": 501,
  "change_type": "price",
  "change_type_display": "Price Change",
  "unit": {
    "id": 1001,
    "unit_number": "A-101",
    "floor": "1",
    "unit_type": "2 BHK",
    "area_sqft": 1000
  },
  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency"
  },
  "old_value": { "price": 4500000 },
  "new_value": { "price": 5000000 },
  "difference": "+₹5,00,000 (+11.11%)",
  "status": "rejected",
  "status_display": "Rejected",
  "submitted_at": "2026-12-20T09:00:00Z",
  "reviewed_at": "2026-12-21T10:00:00Z",
  "rejection_reason": "Price revision not approved — exceeds market rate",
  "can_cancel": false,
  "actions_available": {
    "can_cancel": false,
    "can_create_new": true
  }
}
Note: can_create_new = true for rejected changes — builder can create a new request.

12.10 POST /api/builder/inventory/change-requests/:id/cancel
Validation:

Change request belongs to own builder

Status = pending only

On success:

Status → cancelled (or mark as cancelled)

cancelled_at = NOW(), cancelled_by = currentUser.builder_id

Audit log

Success (200):

json
{
  "id": 501,
  "status": "cancelled",
  "message": "Pending change cancelled."
}
Error (409) — already verified/rejected:

json
{
  "error": "cannot_cancel",
  "message": "Change request already reviewed. Cannot cancel.",
  "current_status": "verified"
}
12.11 GET /api/builder/inventory/filters
Response:

json
{
  "projects": [
    { "id": 25, "name": "Green Valley Residency", "city_name": "Jaipur" },
    { "id": 26, "name": "Skyline Towers", "city_name": "Delhi" }
  ],
  "unit_statuses": [
    { "value": "available", "label": "Available" },
    { "value": "on_hold", "label": "On Hold" },
    { "value": "booked", "label": "Booked" },
    { "value": "sold", "label": "Sold" },
    { "value": "blocked", "label": "Blocked" }
  ],
  "change_types": [
    { "value": "price", "label": "Price Change" },
    { "value": "status", "label": "Status Change" },
    { "value": "new_unit", "label": "New Unit" },
    { "value": "removal", "label": "Removal" }
  ],
  "change_statuses": [
    { "value": "pending", "label": "Pending Admin Verification" },
    { "value": "verified", "label": "Verified" },
    { "value": "rejected", "label": "Rejected" },
    { "value": "superseded", "label": "Superseded" },
    { "value": "cancelled", "label": "Cancelled" }
  ]
}
12.12 GET /api/builder/inventory/stats
Response:

json
{
  "builder_id": 1,
  "total_units": 180,
  "by_status": {
    "available": 120,
    "on_hold": 0,
    "booked": 40,
    "sold": 20,
    "blocked": 0
  },
  "pending_changes": {
    "total": 15,
    "by_type": {
      "price": 8,
      "status": 3,
      "new_unit": 3,
      "removal": 1
    }
  },
  "recent_changes": {
    "verified_last_7_days": 5,
    "rejected_last_7_days": 1
  }
}
13. FRONTEND SCREENS
Screen 1: Inventory List
URL: /builder/inventory

text
┌──────────────────────────────────────────────────────────────┐
│  Inventory · ABC Developers                  [+ Add New Unit]│
├──────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                               │
│  ┌────────┬────────┬────────┬────────┬────────┬────────────┐│
│  │Total   │Avail.  │Booked  │Sold    │Blocked │Pending Chg ││
│  │ 180    │ 120    │  40    │  20    │  0     │  15        ││
│  └────────┴────────┴────────┴────────┴────────┴────────────┘│
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Project ▾] [Unit Status ▾] [Pending ☐]    │
├──────────────────────────────────────────────────────────────┤
│  ┌──┬──────────┬──────────┬───────┬──────────┬────────┬────┐│
│  │☐ │Unit      │Project   │Type   │Price     │Status  │Pnd ││
│  ├──┼──────────┼──────────┼───────┼──────────┼────────┼────┤│
│  │☑ │A-101     │GreenVal. │2 BHK  │₹45,00,000│🟢 Avail│⏳ Pr││
│  │☑ │A-102     │GreenVal. │3 BHK  │₹65,00,000│🟢 Avail│—   ││
│  │☐ │A-103     │GreenVal. │2 BHK  │₹46,00,000│🔴 Book │—   ││
│  └──┴──────────┴──────────┴───────┴──────────┴────────┴────┘│
│                                                              │
│  [☑ 2 selected]  [Bulk Price Change]                        │
│                                                              │
│  ◀ 1 2 3 ▶   Showing 1–20 of 180    20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Features:

KPI cards (total, available, booked, sold, blocked, pending changes)

Filters (search, project, unit status, pending toggle)

Checkbox column for bulk selection

Bulk price change button (enabled if ≥1 selected)

"Add New Unit" button (opens new unit modal)

Pending change badge (⏳) on rows with pending changes

Row click → unit detail

Pagination (20/page)

Screen 2: Unit Detail
URL: /builder/inventory/units/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Inventory   A-101 · Green Valley Residency        │
├──────────────────────────────────────────────────────────────┤
│  CURRENT VERIFIED STATE (customer-visible)                    │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Unit Number         │ A-101 🔒                       │    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Floor               │ 1 🔒                           │    │
│  │ Unit Type           │ 2 BHK 🔒                       │    │
│  │ Area                │ 1000 sqft 🔒                   │    │
│  │ Current Price       │ ₹45,00,000                     │    │
│  │ Current Status      │ 🟢 Available                    │    │
│  │ Last Verified       │ Dec 15, 2026 · 9 days ago     │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  PENDING CHANGE (if any)                                      │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ ⏳ Price Change Pending                                │    │
│  │ Proposed: ₹45,00,000 → ₹50,00,000 (+11.1%)            │    │
│  │ Submitted: Dec 20, 2026 · 4 days ago                 │    │
│  │ Status: Pending Admin Verification                    │    │
│  │ [Cancel Pending Change]                               │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  ACTIONS                                                      │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ [Propose Price Change]  [Propose Status Change]      │    │
│  │ [Request Removal]                                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  CHANGE HISTORY (last 10)                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Dec 20 · Price 45L → 50L · ⏳ Pending                 │    │
│  │ Dec 15 · Price 40L → 45L · ✅ Verified                │    │
│  │ Dec 1 · Status Blocked → Available · ✅ Verified      │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Features:

Current verified state with lock icons on structural fields

Pending change section (if any) with cancel button

Actions (disabled if booked/sold)

Change history (last 10)

Booking info banner (if booked/sold)

Screen 3: Propose Price Change Modal
text
┌──────────────────────────────────────────┐
│  Propose Price Change                ✕  │
├──────────────────────────────────────────┤
│  Unit A-101 · Green Valley Residency      │
│  Current Price: ₹45,00,000                │
│                                           │
│  New Price *                              │
│  [5000000_________________________]       │
│  Difference: +₹5,00,000 (+11.11%)         │
│                                           │
│  Notes (optional)                         │
│  [Price revision after market survey__]   │
│                                           │
│  ⚠️ Change will be pending admin verification.│
│  Customer portal shows current price until verified.│
│                                           │
│  [Cancel]  [Propose Change]               │
└──────────────────────────────────────────┘
Screen 4: Propose Status Change Modal
text
┌──────────────────────────────────────────┐
│  Propose Status Change               ✕  │
├──────────────────────────────────────────┤
│  Unit A-101 · Green Valley Residency      │
│  Current Status: 🟢 Available             │
│                                           │
│  New Status *                             │
│  ⦿ Blocked  ○ On Hold                     │
│                                           │
│  Notes (optional)                         │
│  [________________________________]       │
│                                           │
│  ⚠️ Change will be pending admin verification.│
│                                           │
│  [Cancel]  [Propose Change]               │
└──────────────────────────────────────────┘
Screen 5: Bulk Price Change Modal
text
┌──────────────────────────────────────────────┐
│  Bulk Price Change (2 units)             ✕  │
├──────────────────────────────────────────────┤
│  SELECTED UNITS                               │
│  • A-101 · 2 BHK · ₹45,00,000                │
│  • A-102 · 3 BHK · ₹65,00,000                │
│                                               │
│  PRICING MODE                                 │
│  ⦿ Same price for all  ○ Per-unit prices    │
│                                               │
│  New Price *  [5000000_______________]        │
│                                               │
│  ⚠️ All 2 price changes will be pending       │
│  admin verification.                          │
│                                               │
│  [Cancel]  [Propose 2 Changes]                │
└──────────────────────────────────────────────┘
Per-unit mode:

text
┌──────────────────────────────────────────────┐
│  PRICING MODE                                 │
│  ○ Same price for all  ⦿ Per-unit prices    │
│                                               │
│  ┌──────────┬──────────┬──────────────┐      │
│  │Unit      │Current   │New Price     │      │
│  ├──────────┼──────────┼──────────────┤      │
│  │A-101     │₹45,00,000│[4800000___]  │      │
│  │A-102     │₹65,00,000│[6800000___]  │      │
│  └──────────┴──────────┴──────────────┘      │
└──────────────────────────────────────────────┘
Screen 6: Add New Unit Modal
text
┌──────────────────────────────────────────┐
│  Add New Unit                        ✕  │
├──────────────────────────────────────────┤
│  Project *        [Green Valley Res ▾]    │
│  Unit Number *    [A-201____________]     │
│  Floor *          [2________________]     │
│  Unit Type *      [2 BHK ▾]               │
│  Area (sqft) *    [1000_____________]     │
│  Price (₹) *      [4600000__________]     │
│  Status *         ⦿ Available ○ On Hold ○ Blocked│
│                                           │
│  Notes (optional)                         │
│  [________________________________]       │
│                                           │
│  ⚠️ New unit will be pending admin        │
│  verification before appearing on        │
│  customer portal.                         │
│                                           │
│  [Cancel]  [Propose New Unit]             │
└──────────────────────────────────────────┘
Screen 7: Request Removal Modal
text
┌──────────────────────────────────────────┐
│  Request Unit Removal                ✕  │
├──────────────────────────────────────────┤
│  Unit A-101 · Green Valley Residency      │
│  Status: 🟢 Available · ₹45,00,000        │
│                                           │
│  ⚠️ Removal will be proposed. Admin       │
│  must verify before unit is hidden from   │
│  customer portal.                         │
│                                           │
│  Notes (optional)                         │
│  [Duplicate entry__________________]      │
│                                           │
│  [Cancel]  [Request Removal]              │
└──────────────────────────────────────────┘
Blocked case (has booking):

text
┌──────────────────────────────────────────┐
│  Cannot Request Removal              ✕  │
├──────────────────────────────────────────┤
│  🔒 Unit A-101 has booking history.       │
│  BOOK-2026-0001 (Confirmed)               │
│                                           │
│  Units with any booking cannot be         │
│  removed.                                 │
│                                           │
│  [Understood]                             │
└──────────────────────────────────────────┘
Screen 8: Change Requests List
URL: /builder/inventory/change-requests

text
┌──────────────────────────────────────────────────────────────┐
│  Change Requests · ABC Developers                            │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Project ▾] [Type ▾] [Status ▾] [Date ▾]   │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────┬───────────┬─────────────┬─────────┐│
│  │Unit  │Project       │Change     │Old → New    │Status   ││
│  ├──────┼──────────────┼───────────┼─────────────┼─────────┤│
│  │A-101 │Green Valley  │Price      │45L → 50L    │🟡 Pending││
│  │A-102 │Green Valley  │Price      │40L → 45L    │🟢 Verif.││
│  │A-103 │Green Valley  │Price      │46L → 55L    │🔴 Reject││
│  │A-201 │Green Valley  │New Unit   │— → 46L      │🟡 Pending││
│  └──────┴──────────────┴───────────┴─────────────┴─────────┘│
│                                                              │
│  ◀ 1 ▶   Showing 1–20 of 15        20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Row actions:

View Detail (modal)

Cancel (if pending)

Rejected rows show reason (expandable row or tooltip):

text
┌──────────────────────────────────────────────────────┐
│ Reason: Price revision not approved — exceeds market rate│
└──────────────────────────────────────────────────────┘
14. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own builder	Backend middleware
BR-2	Only published projects' units shown in inventory	Backend filter
BR-3	Structural fields (area, floor, unit_type, unit_number) locked	Backend validation
BR-4	Price change allowed (not booked/sold)	Backend check
BR-5	Status change allowed (not booked/sold; not to booked/sold)	Backend check
BR-6	New unit allowed (any published project)	Backend check
BR-7	Removal blocked if any booking (active/historical)	Backend check (409)
BR-8	Latest wins — new pending supersedes old (same unit, change_type)	Backend
BR-9	Bulk price change max 100 units	Backend validation
BR-10	Bulk price change — partial success allowed	Backend
BR-11	New unit not visible until verified	Backend (no unit created until verify)
BR-12	Removal soft-deletes unit on verify	Backend (via #10)
BR-13	Cancel pending change only	Backend check
BR-14	Cancel allowed before admin verification	Backend
BR-15	Cannot cancel verified/rejected	Backend (409)
BR-16	Cannot edit rejected change — create new	No edit endpoint
BR-17	Rejection reason visible to builder	Backend response
BR-18	Admin internal notes NOT visible	Backend filter
BR-19	Change history visible per unit	Backend
BR-20	Pagination 20/page	Backend
BR-21	Filters (project, type, status, date, search)	Backend
BR-22	No export	No export endpoint
BR-23	Cross-builder access blocked (403)	Backend scope
BR-24	Audit log all writes	audit_logs
BR-25	Bulk ID (UUID) groups bulk changes	Backend
BR-26	Unit number unique per project (existing + pending new_unit)	Backend validation
BR-27	Status change valid transitions only	Backend enum
BR-28	New unit requires all fields	Backend validation
BR-29	Price change new_price > 0	Backend validation
BR-30	Price change new_price ≠ current	Backend validation
15. AUDIT LOG EVENTS
Event	entity_type	action
Price change proposed	unit_change_request	create
Status change proposed	unit_change_request	create
New unit proposed	unit_change_request	create
Removal proposed	unit_change_request	create
Bulk price change proposed	unit_change_request	bulk_create
Change request cancelled	unit_change_request	cancel
Change request superseded	unit_change_request	supersede
Change request viewed	❌	Not logged
16. UI STATES
Loading states
Inventory list skeleton

Unit detail skeleton

Modal loading

Bulk price change spinner

New unit submission spinner

Empty states
State	Display
No published projects	"No published projects yet" + "Create a project first" (link to BB-02)
No units	"No units in this project yet" + "Add New Unit" CTA
No pending change	(pending section hidden)
No change history	"No changes yet"
No filter results	"No units found matching filters" + "Clear Filters"
No change requests	"No change requests yet"
Error states
API error → toast + retry

Validation error → inline

409 (booked/sold) → modal with message

409 (has booking for removal) → modal

409 (cannot cancel verified) → modal

403 (cross-builder) → "You don't have access"

Duplicate unit number → inline error

Success states
Price change proposed → toast "Price change proposed. Pending admin verification."

Status change proposed → toast

Bulk price change → toast "X price changes proposed"

New unit proposed → toast "New unit proposed. Pending admin verification."

Removal requested → toast "Removal requested. Pending admin verification."

Pending change cancelled → toast "Pending change cancelled."

Superseding → toast "Previous pending change superseded."

17. ACCEPTANCE CRITERIA
Inventory List
□ List loads with filters + pagination
□ Only own published projects' units visible
□ KPI counts correct (total, available, booked, sold, blocked, pending changes)
□ Filters work (search, project, unit status, pending toggle)
□ Pending change badge shown on rows with pending
□ Checkbox for bulk selection
□ Pagination: 20/page
□ Row click → unit detail
□ Empty state shown if no published projects
Unit Detail
□ Detail loads with current verified state
□ Structural fields shown with 🔒 lock icon
□ Pending change section shown (if any)
□ Cancel pending button shown (if pending)
□ Change history shown (last 10)
□ Actions enabled/disabled based on status
□ Booking info banner shown (if booked/sold)
Propose Price Change
□ Modal opens
□ Current price shown
□ New price input + difference preview
□ Validation (new ≠ current, > 0)
□ Submit → creates change request
□ Supersedes existing pending price change
□ Unit booked → 409 blocked
□ Toast shown
Propose Status Change
□ Modal opens
□ Status options (available, on_hold, blocked)
□ Validation (new ≠ current)
□ Submit → creates change request
□ Supersedes existing pending status change
□ Toast shown
Bulk Price Change
□ Modal opens with selected units
□ Same price / per-unit modes
□ Validation (max 100 units)
□ Partial failure handled
□ Bulk ID generated
□ Toast shown
Add New Unit
□ Modal opens
□ All fields required
□ Unit number unique check (existing + pending)
□ Submit → creates change request (no unit created yet)
□ Toast shown
Request Removal
□ Modal opens
□ Blocked if has booking (409)
□ Submit → creates change request
□ Supersedes existing pending removal
□ Toast shown
Cancel Pending Change
□ Button shown on pending changes
□ Cancel → status = cancelled
□ Blocked if already verified/rejected
□ Toast shown
Change Requests List
□ List loads with filters + pagination
□ Only own change requests visible
□ Status badges (pending/verified/rejected/superseded/cancelled)
□ Rejection reason visible for rejected
□ Cancel button shown for pending only
□ Pagination: 20/page
Security
□ Cross-builder access blocked (403)
□ Structural fields locked
□ Booked/sold units blocked for manual changes
□ Removal blocked if booking exists
□ Cannot verify own changes
General
□ Data auto-scoped to own builder
□ Audit log all writes
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
18. IMPLEMENTATION CHECKLIST
Backend
□ MIGRATION: Add cancelled status + cancelled_at, cancelled_by to unit_change_requests
□ GET /api/builder/inventory — inventory list (builder scope)
□ GET /api/builder/inventory/units/:id — unit detail
□ POST /api/builder/inventory/units/:id/price-change
□ POST /api/builder/inventory/units/:id/status-change
□ POST /api/builder/inventory/units/:id/removal-request
□ POST /api/builder/inventory/new-unit
□ POST /api/builder/inventory/bulk-price-change
□ GET /api/builder/inventory/change-requests — list
□ GET /api/builder/inventory/change-requests/:id — detail
□ POST /api/builder/inventory/change-requests/:id/cancel
□ GET /api/builder/inventory/filters
□ GET /api/builder/inventory/stats
□ Builder scope middleware (via projects.builder_id)
□ Booked/sold check helper
□ Booking history check (for removal)
□ Supersede logic (new pending supersedes old)
□ Bulk ID (UUID) generation
□ Unit number uniqueness check (existing + pending)
□ Status transition validation
□ Structural field lock enforcement
□ Audit log integration
□ Notification to City Admin (queue update)
□ Cross-builder block check
Frontend
□ Inventory list page (KPI cards + filters + table + bulk actions)
□ Unit detail page
□ Propose price change modal
□ Propose status change modal
□ Bulk price change modal
□ Add new unit modal
□ Request removal modal
□ Cancel pending change modal
□ Change requests list page
□ Change request detail modal
□ Pending change badge
□ Structural field lock icons
□ Booked/sold action disabled state
□ Booking info banner
□ Status badges
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
19. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-BB-03

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-BB-03-Builder-Inventory.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-filtered to own builder |
| **Propose only** | Admin verifies before customer sees |
| **Change types** | price, status, new_unit, removal |
| **Structural fields** | 🔒 Locked (area, floor, unit_type, unit_number) |
| **Booked/sold units** | All manual changes blocked |
| **Removal block** | Blocked if any booking (active/historical) |
| **Latest wins** | New pending supersedes old (same unit, change_type) |
| **Bulk price change** | Max 100 units, partial success |
| **Cancel pending** | Allowed before admin verification |
| **Edit rejected** | ❌ Not allowed — create new |
| **New unit** | Created on verify (not before) |
| **Change history** | Visible per unit |
| **Rejection reason** | Visible to builder |
| **Admin notes** | ❌ Hidden |
| **Filters** | Search, project, unit status, pending toggle |
| **Pagination** | 20/page |
| **Export** | ❌ Not available |

---


