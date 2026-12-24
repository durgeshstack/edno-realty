# RESPONSIBILITY #3 — States & Cities Setup (Super Admin)

**Sequence:** #3  
**Role:** Super Admin  
**Depends on:** #1 Auth, Phase 1 base tables (states, cities, users, roles)  
**Blocks:** #5 City Admin creation, #7 Builder onboarding, #8 Partner City mapping, all downstream modules

---

## 1. OVERVIEW

Super Admin city management ka pehla business setup step. Isme:

- **States** — koi menu nahi; sirf dropdown API (read-only, pre-seeded)
- **Cities** — full CRUD with filters, pagination, CSV bulk upload, optimistic UI
- **City Admin assignment** — optional at create, reassign via detail
- **Soft delete** — `is_deleted = true` in DB, list se hide (user ko delete lage)
- **Block rules** — active data ho toh status change aur delete dono blocked

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] `states` table seeded (36 Indian states + UTs)
- [ ] `cities` table exists with `is_deleted` column (add if missing)
- [ ] `users`, `roles` tables exist with seeded `city_admin` role
- [ ] Circular FK between `cities` and `users` resolved

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| 1 | States | **No menu** — dropdown API only, format `[{value:id, label:name}]` |
| 2 | City management | List on click + filter + pagination + Add popup + **optimistic UI** |
| 2b | Bulk upload | **One-by-one + CSV bulk upload** |
| 3 | Name uniqueness | `UNIQUE(name, state_id)` |
| 4 | Admin assign at create | Optional |
| 5 | Reassignment | Old admin `city_id = NULL`, status unchanged |
| 6 | Status change | **Blocked if active data** — warning + block |
| 7 | Delete | **Soft delete** (`is_deleted = true`); **blocked if active data** |
| 8 | State change after creation | **Locked** — cannot change |
| 9 | Timezone | **IST fixed** (Asia/Kolkata) |
| 10 | City slug | **Auto-generated** from name; duplicate → append state code |
| 11 | Admin dropdown | **Only unassigned** city_admin users |
| 13 | List filters | Search + State + Status + Admin + Show Deleted toggle |
| 14 | List columns | Name, State, Admin, 3 counts, Status, Actions |
| 15 | Audit | All writes logged; reads not logged |
| 16 | Detail stats | 7 stats (partners, builders, projects, leads, bookings, monthly) |
| 17 | Export | **PDF + Excel** (filtered list) |
| 18 | CSV format | `state_code, city_name, status` |
| 19 | CSV errors | Row-level error reporting |
| 20 | CSV flow | **Two-step**: upload → preview → confirm → create |
| 21 | CSV limit | **1000 rows max** (Phase 1) |
| 22 | CSV template | Download button on upload modal |
| 23 | Delete with active data | **Blocked** |

---

## 4. "ACTIVE DATA" DEFINITION

Block rules ke liye "active data" ka matlab:

| Data Type | Active means |
|---|---|
| **Active Partners** | `partner_city_mappings` where `city_id = :city` AND `status = 'active'` |
| **Active Builders** | `builder_city_mappings` where `city_id = :city` AND `status = 'active'` |
| **Active Projects** | `projects` where `city_id = :city` AND `status = 'published'` AND `deleted_at IS NULL` |

**Not counted as active** (don't block):
- Historical leads (any status)
- Historical bookings
- `leads` / `bookings` — historical data, city can be deactivated/deleted
- `deleted_at IS NOT NULL` projects
- `status = 'draft'` / `'pending_approval'` / `'rejected'` / `'archived'` projects

**Block condition:**
active_partners_count > 0
OR active_builders_count > 0
OR active_projects_count > 0

text

---

## 5. DATABASE SCHEMA (Changes Needed)

### `states` table (read-only, pre-seeded)

```sql
CREATE TABLE states (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    code        VARCHAR(10) NOT NULL UNIQUE,
    status      VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed: 28 states + 8 UTs (36 rows)
-- Rajasthan (RJ), Delhi (DL), Maharashtra (MH), Uttar Pradesh (UP), ...
cities table (updated)
sql
CREATE TABLE cities (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    state_id        BIGINT NOT NULL REFERENCES states(id),
    name            VARCHAR(100) NOT NULL,
    slug            VARCHAR(120) NOT NULL UNIQUE,           -- NEW: auto-generated
    status          VARCHAR(20) NOT NULL DEFAULT 'active',   -- active | inactive
    city_admin_id   BIGINT,                                  -- FK added after users table
    is_deleted      BOOLEAN NOT NULL DEFAULT FALSE,          -- NEW: soft delete
    deleted_at      TIMESTAMPTZ,                             -- NEW: soft delete timestamp
    deleted_by      BIGINT,                                  -- NEW: FK users (who deleted)
    created_by      BIGINT,                                  -- FK users
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (name, state_id)
);

CREATE INDEX idx_cities_state     ON cities(state_id);
CREATE INDEX idx_cities_status    ON cities(status);
CREATE INDEX idx_cities_slug      ON cities(slug);
CREATE INDEX idx_cities_deleted   ON cities(is_deleted);

-- 1 active city_admin per city
CREATE UNIQUE INDEX idx_city_admin_unique
    ON cities(city_admin_id)
    WHERE city_admin_id IS NOT NULL;
Slug generation logic
javascript
function generateSlug(cityName, stateCode) {
  const baseSlug = cityName.toLowerCase().replace(/\s+/g, '-');
  // Check if slug exists globally
  if (slugExists(baseSlug)) {
    return `${baseSlug}-${stateCode.toLowerCase()}`;  // e.g. jaipur-rj
  }
  return baseSlug;  // e.g. jaipur
}
Examples:

"Jaipur" → jaipur

"New Delhi" → new-delhi

"Bilaspur" (HP) → bilaspur (first), "Bilaspur" (CG) → bilaspur-cg

Duplicate across states: append state code

6. API ENDPOINTS
States (dropdown only)
Method	Endpoint	Purpose
GET	/api/states/dropdown	Dropdown data
Response:

json
[
  { "value": 1, "label": "Rajasthan" },
  { "value": 2, "label": "Delhi" },
  { "value": 3, "label": "Maharashtra" }
]
Note: No list/edit/create/delete for states in Phase 1.

Cities (CRUD)
#	Method	Endpoint	Purpose	Auth
1	GET	/api/cities	List with filters + pagination	Super Admin
2	POST	/api/cities	Create city	Super Admin
3	GET	/api/cities/:id	City detail	Super Admin
4	PATCH	/api/cities/:id	Update (name, status)	Super Admin
5	PATCH	/api/cities/:id/status	Change status (active ↔ inactive)	Super Admin
6	DELETE	/api/cities/:id	Soft delete	Super Admin
7	POST	/api/cities/:id/restore	Restore soft-deleted	Super Admin
8	PATCH	/api/cities/:id/assign-admin	Assign/reassign City Admin	Super Admin
9	DELETE	/api/cities/:id/assign-admin	Unassign admin	Super Admin
10	GET	/api/cities/check-active-data/:id	Check block condition	Super Admin
City Admin Dropdown
Method	Endpoint	Purpose
GET	/api/users/city-admin/dropdown	Unassigned city_admin users
Response:

json
[
  { "value": 10, "label": "Rahul Sharma (rahul@company.com)" },
  { "value": 11, "label": "Priya Singh (priya@company.com)" }
]
Query:

sql
SELECT id, first_name || ' ' || last_name AS name, email
FROM users
WHERE role_slug = 'city_admin'
  AND city_id IS NULL
  AND deleted_at IS NULL
  AND status = 'active';
CSV Bulk Upload
#	Method	Endpoint	Purpose
11	POST	/api/cities/bulk/validate	Upload CSV → parse → preview (valid + invalid rows)
12	POST	/api/cities/bulk/confirm	Confirm valid rows → create cities
13	GET	/api/cities/bulk/template	Download sample CSV
Export
#	Method	Endpoint	Purpose
14	GET	/api/cities/export	PDF + Excel export (filtered)
7. API DETAILS
7.1 GET /api/cities — List
Query params:

text
?search=jaipur                    (optional — city name partial match)
&state_id=1                       (optional — single state)
&status=active                    (optional — active | inactive | all)
&admin=assigned|unassigned|all    (optional)
&show_deleted=false               (optional — default false)
&page=1                           (optional — default 1)
&limit=20                         (optional — default 20, max 100)
&sort_by=name                     (optional — name | state | status | created_at)
&sort_order=asc                   (optional — asc | desc)
Response:

json
{
  "data": [
    {
      "id": 1,
      "name": "Jaipur",
      "slug": "jaipur",
      "state": { "id": 1, "name": "Rajasthan", "code": "RJ" },
      "city_admin": {
        "id": 10,
        "name": "Rahul Sharma",
        "email": "rahul@company.com"
      },
      "status": "active",
      "is_deleted": false,
      "stats": {
        "active_partners": 5,
        "active_builders": 3,
        "active_projects": 12
      },
      "created_at": "2026-12-01T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 8,
    "total_pages": 1
  },
  "filters": {
    "search": null,
    "state_id": null,
    "status": null,
    "admin": null,
    "show_deleted": false
  }
}
7.2 POST /api/cities — Create
Request:

json
{
  "state_id": 1,
  "name": "Jaipur",
  "city_admin_id": 10,        // optional — null if not assigning
  "status": "active"          // optional — default 'active'
}
Validation:

state_id — required, must exist in states, must be active

name — required, 2-100 chars, UNIQUE(name, state_id)

city_admin_id — optional; if given, must be unassigned city_admin user

status — active | inactive

Success (201):

json
{
  "id": 1,
  "name": "Jaipur",
  "slug": "jaipur",
  "state": { "id": 1, "name": "Rajasthan", "code": "RJ" },
  "city_admin": { "id": 10, "name": "Rahul Sharma", "email": "rahul@company.com" },
  "status": "active",
  "created_at": "2026-12-20T10:00:00Z"
}
Errors:

400 — validation error

409 — duplicate city name in same state

7.3 GET /api/cities/:id — Detail
Response:

json
{
  "id": 1,
  "name": "Jaipur",
  "slug": "jaipur",
  "state": { "id": 1, "name": "Rajasthan", "code": "RJ" },
  "city_admin": {
    "id": 10,
    "name": "Rahul Sharma",
    "email": "rahul@company.com",
    "mobile": "9876543210"
  },
  "status": "active",
  "is_deleted": false,
  "stats": {
    "active_partners": 5,
    "active_builders": 3,
    "active_projects": 12,
    "total_leads": 2400,
    "total_bookings": 140,
    "leads_this_month": 180,
    "bookings_this_month": 12
  },
  "created_by": { "id": 1, "name": "Super Admin" },
  "created_at": "2026-12-01T10:00:00Z",
  "updated_at": "2026-12-20T09:00:00Z"
}
7.4 PATCH /api/cities/:id — Update
Request (name only — state locked):

json
{
  "name": "Jaipur City"      // optional
}
Note: State cannot be updated. Status change via separate endpoint (PATCH /status).

Response (200): Updated city object

7.5 PATCH /api/cities/:id/status — Change Status
Request:

json
{
  "status": "inactive"       // active | inactive
}
Block check:

javascript
// If transitioning active → inactive, check active data
if (currentStatus === 'active' && newStatus === 'inactive') {
  const { partners, builders, projects } = await getActiveDataCount(cityId);
  if (partners > 0 || builders > 0 || projects > 0) {
    return 409 "Cannot deactivate: city has active partners/builders/projects"
  }
}
// inactive → active: always allowed
Success (200): Updated city object

Error (409):

json
{
  "error": "active_data_block",
  "message": "Cannot deactivate city",
  "details": {
    "active_partners": 5,
    "active_builders": 3,
    "active_projects": 12
  }
}
7.6 DELETE /api/cities/:id — Soft Delete
Block check (same as status change):

javascript
const { partners, builders, projects } = await getActiveDataCount(cityId);
if (partners > 0 || builders > 0 || projects > 0) {
  return 409 "Cannot delete: city has active partners/builders/projects"
}
On success:

is_deleted = true

deleted_at = NOW()

deleted_by = current_user.id

If city has a city_admin_id → also set users.city_id = NULL for that admin (unassign)

Audit log

Success (200):

json
{
  "message": "City deleted successfully",
  "id": 1
}
Error (409):

json
{
  "error": "active_data_block",
  "message": "Cannot delete city",
  "details": {
    "active_partners": 5,
    "active_builders": 3,
    "active_projects": 12
  }
}
7.7 POST /api/cities/:id/restore — Restore Soft-Deleted
Request: empty body

Behavior:

is_deleted = false

deleted_at = NULL

deleted_by = NULL

Audit log

Success (200): Restored city object

Error (404): If city not found or not deleted

7.8 PATCH /api/cities/:id/assign-admin — Assign/Reassign Admin
Request:

json
{
  "city_admin_id": 11          // required — must be unassigned city_admin
}
Logic:

javascript
async function assignAdmin(cityId, newAdminId) {
  const city = await getCity(cityId);
  const oldAdminId = city.city_admin_id;
  const newAdmin = await getUser(newAdminId);
  
  // Validate
  if (!newAdmin || newAdmin.role_slug !== 'city_admin') {
    throw 400 "Invalid city admin";
  }
  if (newAdmin.city_id !== null) {
    throw 409 "This user is already assigned to another city";
  }
  
  // Transaction
  await begin();
  try {
    // If old admin exists → unassign
    if (oldAdminId) {
      await updateUser(oldAdminId, { city_id: null });
    }
    // Assign new admin
    await updateUser(newAdminId, { city_id: cityId });
    await updateCity(cityId, { city_admin_id: newAdminId });
    await commit();
    await auditLog('city_admin_reassigned', { oldAdminId, newAdminId, cityId });
  } catch (e) {
    await rollback();
    throw e;
  }
}
Success (200):

json
{
  "id": 1,
  "city_admin": {
    "id": 11,
    "name": "Priya Singh",
    "email": "priya@company.com"
  },
  "previous_admin": {
    "id": 10,
    "name": "Rahul Sharma"
  }
}
Errors:

400 — invalid admin / not city_admin role

409 — user already assigned to another city

7.9 DELETE /api/cities/:id/assign-admin — Unassign Admin
Logic:

cities.city_admin_id = NULL

users.city_id = NULL for that admin

Audit log

Success (200):

json
{
  "message": "City admin unassigned",
  "city_id": 1
}
7.10 GET /api/cities/check-active-data/:id — Block Check
Purpose: Frontend can pre-check before showing delete/status modal.

Response:

json
{
  "can_delete": false,
  "can_change_status": false,
  "active_data": {
    "active_partners": 5,
    "active_builders": 3,
    "active_projects": 12
  }
}
7.11 CSV Bulk Upload — POST /api/cities/bulk/validate
Request: multipart/form-data with file (CSV)

CSV format:

csv
state_code,city_name,status
RJ,Jaipur,active
RJ,Udaipur,active
DL,New Delhi,active
UP,Lucknow,active
Validation per row:

Check	Fail →
state_code exists in states	Row error: "Invalid state code"
city_name non-empty, 2-100 chars	Row error: "Invalid city name"
city_name not duplicate in same state	Row error: "City already exists in this state"
city_name not duplicate within CSV	Row error: "Duplicate in CSV"
status is active/inactive	Default 'active' if empty; reject if invalid value
Response:

json
{
  "valid_rows": [
    {
      "row_number": 2,
      "state_code": "RJ",
      "state_name": "Rajasthan",
      "city_name": "Jaipur",
      "status": "active"
    }
  ],
  "invalid_rows": [
    {
      "row_number": 5,
      "state_code": "XX",
      "city_name": "Test City",
      "status": "active",
      "error": "Invalid state code: XX"
    }
  ],
  "summary": {
    "total_rows": 10,
    "valid": 7,
    "invalid": 3
  },
  "upload_token": "uuid-here"        // used in confirm step
}
7.12 CSV Bulk Upload — POST /api/cities/bulk/confirm
Request:

json
{
  "upload_token": "uuid-here",
  "rows_to_create": [2, 3, 4, 6, 7, 8, 9]    // row numbers from valid_rows
}
Logic:

Validate upload_token (not expired, valid)

Create cities in transaction

Generate slugs

Audit log

Return result

Success (200):

json
{
  "created": 7,
  "failed": 0,
  "cities": [
    { "id": 9, "name": "Jaipur", "slug": "jaipur", "state_id": 1 }
  ]
}
7.13 CSV Template — GET /api/cities/bulk/template
Response: CSV file download

csv
state_code,city_name,status
RJ,Jaipur,active
RJ,Udaipur,active
DL,New Delhi,active
Headers:

text
Content-Type: text/csv
Content-Disposition: attachment; filename="cities_template.csv"
7.14 GET /api/cities/export
Query params: same as list + format=pdf|excel

Response: File download

PDF: City table with all visible columns + filters applied
Excel: Single sheet with all rows (no pagination — max 5000 rows)

Filename:

Cities_2026-12-20.pdf

Cities_2026-12-20.xlsx

8. FRONTEND SCREENS
Screen 1: Cities List (Main Page)
URL: /admin/cities

Layout:

text
┌──────────────────────────────────────────────────────────────┐
│  Cities              [Export ▾] [+ Add City] [Upload CSV]    │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [State ▾] [Status ▾] [Admin ▾] [Show 🗑️]   │
├──────────────────────────────────────────────────────────────┤
│  Table:                                                       │
│  ┌────────┬───────┬────────┬────┬────┬────┬──────┬─────────┐│
│  │Name    │State  │Admin   │Ptr │Bld │Prj │Status│Actions  ││
│  ├────────┼───────┼────────┼────┼────┼────┼──────┼─────────┤│
│  │Jaipur  │RJ     │Rahul   │ 5  │ 3  │ 12 │ 🟢   │[⋮]      ││
│  │Delhi   │DL     │Priya   │ 3  │ 2  │ 8  │ 🟢   │[⋮]      ││
│  │Lucknow │UP     │—       │ 0  │ 0  │ 0  │ 🟢   │[⋮]      ││
│  └────────┴───────┴────────┴────┴────┴────┴──────┴─────────┘│
│                                                               │
│  ◀ 1 2 3 ▶     Showing 1–20 of 45      20 per page ▾        │
└──────────────────────────────────────────────────────────────┘
Filters:

Search input (debounced 300ms)

State dropdown (from /api/states/dropdown)

Status dropdown (active/inactive/all)

Admin dropdown (assigned/unassigned/all)

"Show Deleted" toggle switch

Row actions (dropdown menu):

View / Edit

Change Status (Active ↔ Inactive)

Assign Admin (if unassigned) / Reassign Admin (if assigned)

Delete

Optimistic UI behaviors:

Delete → row fades + removes immediately; API call in background; on failure → row returns + error toast

Status change → badge toggles immediately; on failure → revert + toast

Add city → new row appears at top (if filter allows); on failure → remove row + toast

Edit city → name updates immediately; on failure → revert

Screen 2: Add City Modal
Opens on: "Add City" button click

text
┌──────────────────────────────────────┐
│  Add City                        ✕  │
├──────────────────────────────────────┤
│  State *         [Dropdown ▾]       │
│  City Name *     [____________]     │
│  City Admin      [Dropdown ▾]       │
│                  (Optional)         │
│  Status          ⦿ Active  ○ Inactive│
├──────────────────────────────────────┤
│           [Cancel]  [Create City]   │
└──────────────────────────────────────┘
Behavior:

State dropdown → /api/states/dropdown

Admin dropdown → /api/users/city-admin/dropdown (unassigned only)

On submit → optimistic add to table → API call

On success → modal closes + toast "City created"

On error → modal stays, show error (e.g., duplicate)

Screen 3: Edit City Modal
Opens on: Row → Edit

text
┌──────────────────────────────────────┐
│  Edit City — Jaipur              ✕  │
├──────────────────────────────────────┤
│  State (locked)  Rajasthan (RJ)     │
│  City Name *     [Jaipur______]     │
│  Status          ⦿ Active  ○ Inactive│
├──────────────────────────────────────┤
│           [Cancel]  [Save Changes]  │
└──────────────────────────────────────┘
Note: State field is disabled/locked (read-only).

Screen 4: Delete Confirmation Modal
Opens on: Row → Delete

Case A — No active data:

text
┌──────────────────────────────────────┐
│  Delete "Lucknow"?               ✕  │
├──────────────────────────────────────┤
│  This city has no active data.       │
│  It will be hidden from the list.    │
│  Data is preserved in database.      │
│                                      │
│           [Cancel]  [Delete]         │
└──────────────────────────────────────┘
Case B — Active data exists (blocked):

text
┌──────────────────────────────────────┐
│  Cannot Delete "Jaipur"          ✕  │
├──────────────────────────────────────┤
│  ⚠️ This city has active data:       │
│  • 5 active partners                 │
│  • 3 active builders                 │
│  • 12 active projects                │
│                                      │
│  Deactivate or remove these before   │
│  deleting the city.                  │
│                                      │
│                    [Understood]      │
└──────────────────────────────────────┘
Note: "Delete" button disabled/hidden in Case B.

Screen 5: Status Change Confirmation
Opens on: Row → Change Status (active → inactive)

Case A — No active data:

Toggle direct (optimistic) — no modal needed

Case B — Active data exists (blocked):

text
┌──────────────────────────────────────┐
│  Cannot Deactivate "Jaipur"      ✕  │
├──────────────────────────────────────┤
│  ⚠️ This city has active data:       │
│  • 5 active partners                 │
│  • 3 active builders                 │
│  • 12 active projects                │
│                                      │
│  Deactivate or remove these before   │
│  deactivating the city.              │
│                                      │
│                    [Understood]      │
└──────────────────────────────────────┘
Screen 6: CSV Upload Flow
Step 1 — Upload Modal:

text
┌──────────────────────────────────────┐
│  Upload Cities CSV               ✕  │
├──────────────────────────────────────┤
│  [Download Template]                 │
│                                      │
│  ┌──────────────────────────────┐   │
│  │  Drag & drop CSV here        │   │
│  │  or                          │   │
│  │  [Choose File]               │   │
│  └──────────────────────────────┘   │
│                                      │
│  Max 1000 rows. Format:              │
│  state_code, city_name, status       │
├──────────────────────────────────────┤
│           [Cancel]  [Validate]       │
└──────────────────────────────────────┘
Step 2 — Preview Modal:

text
┌──────────────────────────────────────┐
│  Preview CSV Data                ✕  │
├──────────────────────────────────────┤
│  Total: 10  ✅ Valid: 7  ❌ Invalid: 3│
│                                      │
│  VALID ROWS (7)                      │
│  ┌───┬────┬──────────┬────────┐     │
│  │ # │Code│ City     │ Status │     │
│  ├───┼────┼──────────┼────────┤     │
│  │ 2 │ RJ │ Jaipur   │ active │     │
│  │ 3 │ RJ │ Udaipur  │ active │     │
│  └───┴────┴──────────┴────────┘     │
│                                      │
│  INVALID ROWS (3)                    │
│  ┌───┬────┬──────────┬─────────────┐│
│  │ # │Code│ City     │ Error       ││
│  ├───┼────┼──────────┼─────────────┤│
│  │ 5 │ XX │ Test City│ Invalid state│
│  └───┴────┴──────────┴─────────────┘│
│                                      │
│  [ ] Create only valid rows          │
│                                      │
│           [Cancel]  [Create 7 Cities]│
└──────────────────────────────────────┘
Step 3 — Success:

Modal closes

Toast: "7 cities created"

Table refreshes (optimistic — new rows appear)

Screen 7: City Detail Page
URL: /admin/cities/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Cities           Jaipur       [Edit] [⋮]         │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ State               │ Rajasthan (RJ)                 │    │
│  │ Slug                │ jaipur                         │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ Created             │ Dec 1, 2026 · by Super Admin   │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  CITY ADMIN                                                   │
│  ┌────────────────────────────────────────────────────┐      │
│  │  Rahul Sharma                                       │      │
│  │  rahul@company.com · 9876543210                     │      │
│  │  [Reassign Admin]                                   │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  STATS                                                        │
│  ┌─────────┬─────────┬─────────┬─────────┐                  │
│  │Partners │Builders │Projects │Total    │                  │
│  │   5     │   3     │   12    │Leads    │                  │
│  │         │         │         │ 2400    │                  │
│  └─────────┴─────────┴─────────┴─────────┘                  │
│  ┌─────────┬─────────┬─────────┐                             │
│  │Bookings │Leads/   │Bookings/│                             │
│  │  140    │month 180│month 12 │                             │
│  └─────────┴─────────┴─────────┘                             │
│                                                               │
│  RECENT ACTIVITY (audit log — last 10)                       │
│  ┌────────────────────────────────────────────────────┐      │
│  │ • Dec 20 10:00 · Admin assigned: Priya Singh       │      │
│  │ • Dec 15 09:00 · Status changed: Active            │      │
│  └────────────────────────────────────────────────────┘      │
└──────────────────────────────────────────────────────────────┘
9. BUSINESS RULES
#	Rule	Enforcement
BR-1	States read-only — dropdown only	No create/edit/delete endpoints
BR-2	City name unique per state	DB UNIQUE(name, state_id)
BR-3	City slug auto-generated (global unique)	On create — from name; duplicate → append state code
BR-4	1 City Admin = 1 city	Unique index cities.city_admin_id
BR-5	City Admin assignment optional	city_admin_id nullable
BR-6	Reassignment: old admin city_id = NULL, status unchanged	Transaction
BR-7	Status change (active→inactive) blocked if active data	Pre-check
BR-8	Delete blocked if active data	Pre-check
BR-9	Soft delete: is_deleted = true, list hidden	DB column
BR-10	Soft-deleted city can be restored	/restore endpoint
BR-11	State immutable after creation	Update endpoint ignores state_id
BR-12	State locked — cannot change	Validation rejects
BR-13	Admin dropdown = unassigned city_admin only	Query filter
BR-14	CSV upload: preview first, then confirm	Two-step flow
BR-15	CSV: max 1000 rows	Validation
BR-16	CSV: row-level error reporting	Response includes invalid rows + reason
BR-17	CSV: duplicate detection (in DB + within CSV)	Validation
BR-18	Optimistic UI for all mutations	Frontend pattern
BR-19	Audit log for all writes	audit_logs table
BR-20	Timezone = IST	Display
BR-21	Export: filtered list (PDF + Excel)	Export endpoint
BR-22	Show deleted toggle: default OFF	Frontend default
Active data definition (BR-7, BR-8):

Active partners (mapped + active)

Active builders (mapped + active)

Active projects (published)

10. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
City created	city	create	name, state_id, slug, status, city_admin_id
City updated	city	update	old vs new name
City status changed	city	update	old status vs new status
City deleted (soft)	city	delete	is_deleted → true
City restored	city	restore	is_deleted → false
City admin assigned	city	assign_admin	old_admin_id, new_admin_id
City admin unassigned	city	unassign_admin	old_admin_id
City viewed	❌	—	Not logged
List viewed	❌	—	Not logged
CSV bulk created	city	bulk_create	count, rows
11. UI STATES
Loading states
Table skeleton (rows placeholder)

Dropdown loading spinners

Button loading state (spinner on primary button)

Modal submit loading

Empty states
State	Display
No cities yet	"No cities yet" + "Add City" CTA
No results for filter	"No cities found matching filters" + "Clear Filters" button
No unassigned city_admin	Dropdown: "No unassigned city_admin. Create one first." + link to users
CSV: all invalid	"No valid rows to create" + "Download error report"
Error states
API error → toast notification

Optimistic UI failure → rollback + toast

CSV upload failure → inline error in modal

Success states
Create: toast "City created"

Update: toast "City updated"

Delete: toast "City deleted"

Status change: toast "Status updated"

CSV: toast "X cities created"

Reassign: toast "Admin reassigned"

12. ACCEPTANCE CRITERIA
□ States dropdown API works — returns [{value, label}]
□ Cities list loads with pagination (default 20/page)
□ All filters work: search, state, status, admin, show_deleted
□ Filter state persists in URL
□ Add City modal works — state + name + optional admin + status
□ Optimistic update: new city appears immediately
□ Edit City modal — state locked, name + status editable
□ Status change: blocked with warning if active data
□ Status change: allowed if no active data (optimistic toggle)
□ Delete: blocked with warning if active data
□ Delete: allowed if no active data (soft delete, row hides optimistically)
□ Soft-deleted city hidden from list (default)
□ "Show Deleted" toggle shows soft-deleted cities
□ Restore soft-deleted city works
□ Assign Admin: dropdown shows only unassigned city_admin
□ Reassign Admin: old admin unassigned, new admin assigned
□ City detail page shows 7 stats + admin info + recent activity
□ CSV upload: download template works
□ CSV upload: validate step returns valid + invalid rows
□ CSV upload: preview modal shows both
□ CSV upload: confirm creates only selected valid rows
□ CSV upload: row-level error messages
□ CSV upload: 1000 row limit enforced
□ CSV upload: duplicate detection (in DB + within CSV)
□ Export PDF works (filtered)
□ Export Excel works (filtered)
□ Audit log for all writes (create, update, delete, restore, assign, unassign)
□ Slug auto-generated (duplicate → append state code)
□ State immutable after creation
□ 1 City Admin = 1 city enforced
□ Timezone = IST display
□ Empty states shown (no cities, no filter results)
□ Error states + retry
□ Loading skeletons
□ Responsive (desktop + tablet)
13. IMPLEMENTATION CHECKLIST
Backend
□ states table seeded (36 rows)
□ cities table updated — is_deleted, deleted_at, deleted_by, slug
□ GET /api/states/dropdown
□ GET /api/users/city-admin/dropdown
□ GET /api/cities (list + filters + pagination)
□ POST /api/cities (create + slug gen + optional admin assign)
□ GET /api/cities/:id (detail + stats)
□ PATCH /api/cities/:id (update name)
□ PATCH /api/cities/:id/status (with active data block)
□ DELETE /api/cities/:id (soft delete + active data block)
□ POST /api/cities/:id/restore
□ PATCH /api/cities/:id/assign-admin
□ DELETE /api/cities/:id/assign-admin
□ GET /api/cities/check-active-data/:id
□ POST /api/cities/bulk/validate
□ POST /api/cities/bulk/confirm
□ GET /api/cities/bulk/template
□ GET /api/cities/export (PDF + Excel)
□ Active data check helper
□ Slug generation helper
□ CSV parser + validator
□ Audit log integration for all writes
□ Transaction for assign/reassign
Frontend
□ Cities list page
□ Filter bar (search + 4 filters + show deleted toggle)
□ Pagination component
□ Add City modal
□ Edit City modal
□ Delete confirmation modal (case A + case B blocked)
□ Status change modal (case A + case B blocked)
□ Assign/Reassign admin modal
□ City detail page
□ Stats cards
□ Recent activity widget
□ CSV upload modal (3 steps: upload → preview → success)
□ CSV template download
□ Export dropdown (PDF + Excel)
□ Optimistic update handlers
□ Toast notifications
□ Loading skeletons
□ Empty states
□ Error states + retry
□ URL persistence (filters)
□ City admin dropdown (from API)
□ State dropdown (from API)
14. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #3

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `RESPONSIBILITY-03-States-Cities-Setup.md` naam se save karo
3. Coding agent ko de do

---

## ✅ Is File Mein Kya Covered Hai

| Section | Contents |
|---|---|
| Overview | Purpose + scope |
| Prerequisites | Tables + auth |
| Confirmed Decisions | All 20 decisions |
| Active Data Definition | Block condition clarity |
| DB Schema | `states` + `cities` updated |
| API Endpoints | 14 endpoints |
| API Details | Request/response examples |
| Frontend Screens | 7 screens with wireframes |
| Business Rules | 22 rules |
| Audit Events | All write actions |
| UI States | Loading, empty, error, success |
| Acceptance Criteria | 34 checklist items |
| Implementation Checklist | Backend + frontend tasks |

---
