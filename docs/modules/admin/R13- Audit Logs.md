# RESPONSIBILITY-CA-13 — Audit Logs (City Admin)

**Sequence:** CA-13 (City Admin #13)  
**Role:** City Admin (own city logs only)  
**Depends on:** #1 Auth, #3 Cities, #15 Audit Logs (Super Admin), CA-02 to CA-12 (all city modules)  
**Blocks:** City-level compliance + dispute resolution visibility

---

## 1. OVERVIEW

City Admin apne city ke **audit logs** dekh sakta hai — read-only. Super Admin Audit Logs (#15) ka city-scoped subset. Sab logs immutable hain (DB trigger), City Admin sirf view + export kar sakta hai.

**Core principle:**
- **Auto-scoped to own city** (via entity's `city_id`)
- **View only** — no edit/delete (audit logs are immutable anyway)
- **Own city entities only** — leads, bookings, projects, units, city users, city partners, city builders, etc.
- **Login history** — own city users' logins
- **Export history** — own city users' exports
- **Same UI pattern as #15** — list + filters + detail modal + entity trail + user trail
- **Excel export only** (no PDF Phase 1)
- **Immutability enforced at DB** — no code-level changes needed

**What City Admin does:**
- View audit logs for own city entities
- View detail modal (old vs new diff)
- View entity trail (chronological)
- View user trail (own city users only)
- View login history (own city users)
- View export history (own city users)
- Filter + pagination
- Excel export

**What City Admin does NOT do:**
- View other cities' audit logs
- Modify/delete audit logs (immutable — no endpoint anyway)
- View Super Admin's actions on global config (roles, settings, tax)
- View cross-city entities' audit
- Export login/audit history beyond own city

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] #15 Audit Logs (Super Admin) complete — schema + base endpoints
- [ ] CA-02 to CA-12 complete — city modules operational
- [ ] `audit_logs` table exists (Phase 1 base)
- [ ] `login_history` table exists (Phase 1 base)
- [ ] `report_export_history` table exists (from #14)
- [ ] **NEW:** `city_id` column on `audit_logs` (denormalized) — recommended for city scoping performance (Section 6)
- [ ] Redis cache configured (optional)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Access type | **View only** — no edit/delete (immutable) |
| D-2 | Data scope | **Auto-filtered to own city** (via entity's city_id) |
| D-3 | Audit logs | **Own city entities only** |
| D-4 | Login history | **Own city users only** |
| D-5 | Export history | **Own city users only** |
| D-6 | Detail modal | **Old vs new diff** (same as #15) |
| D-7 | Entity trail | **Chronological** — own city entities |
| D-8 | User trail | **Own city users only** |
| D-9 | Filters | Date range, user, entity type, action, IP, impersonation |
| D-10 | Pagination | **50/page**, newest first |
| D-11 | Export | **Excel only** |
| D-12 | Sensitive masking | **Same rules as #15** (password, bank, PAN) |
| D-13 | Impersonation filter | **Available** — shows impersonated actions in own city |
| D-14 | Audit log writes | **Not allowed** (no POST/PATCH/DELETE) |
| D-15 | Cross-city access | **Blocked (403)** |
| D-16 | Audit log view tracking | **Views not logged**; exports logged |

---

## 4. SCOPE

### ✅ IN SCOPE

#### Audit Logs
- **Audit log list** (own city) — filter + pagination
- **Audit log detail modal** — old vs new diff, user, entity, IP, user agent
- **Entity trail** — chronological actions on a specific entity
- **User trail** — own city users' actions
- **Impersonation filter** — show only impersonated actions in own city
- **Sensitive read logging visible** — KYC docs view, bank details view
- **Excel export**
- **Filters** — date range, user, entity type, action, IP, impersonation

#### Login History
- **Login history list** (own city users) — filter + pagination
- **Login detail** — success/fail, IP, device, failure reason
- **Excel export**

#### Export History
- **Export history list** (own city users) — filter + pagination
- **Excel export**

### ❌ OUT OF SCOPE

- **Modify/delete audit logs** — immutable (no endpoint)
- **Other cities' audit logs** — blocked
- **Super Admin global actions** (role config, settings, tax config, city admin creation)
- **Accountant actions** (finance audit — Accountant view separate)
- **Cross-city entity trails**
- **Bulk actions** — Phase 1
- **Scheduled reports** — Phase 2
- **PDF export** — Phase 1 (Excel only)

---

## 5. CITY SCOPING — HOW IT WORKS

### Audit Logs City Scoping

`audit_logs` is **polymorphic** — `entity_type` + `entity_id`. Need to resolve `city_id` based on entity type:

| `entity_type` | City resolution |
|---|---|
| `lead` | `leads.city_id` |
| `customer` | `customers.city_id` |
| `booking` | `bookings.project_id → projects.city_id` |
| `project` | `projects.city_id` |
| `unit` | `units.project_id → projects.city_id` |
| `unit_change_request` | `unit_change_requests.project_id → projects.city_id` |
| `partner_commission` | `partner_commissions.booking_id → bookings.project_id → projects.city_id` |
| `quarterly_true_up` | `quarterly_true_ups.commission_rule_id → commission_rules.project_id → projects.city_id` |
| `commission_rule` | `commission_rules.project_id → projects.city_id` |
| `campaign_bonus` | `campaign_bonuses.project_id → projects.city_id` (NULL project = global — skip) |
| `site_visit` | `site_visits.project_id → projects.city_id` |
| `user` | `users.city_id` (own city users only) |
| `partner` | `partner_city_mappings` (own city mapped partners) |
| `builder` | `builder_city_mappings` (own city mapped builders) |
| `city` | `city_id` itself — **own city only** |
| `role` | **Skip** (Super Admin global config) |
| `setting` | **Skip** (Super Admin global config) |
| `impersonation` | Target user's city (if own city) |

### ⚠️ Recommended Approach — Denormalized `city_id`

**Problem:** Resolving city_id at query time (UNION across many tables) is slow.

**Solution:** Add `city_id` column to `audit_logs`, populate at log time (in `logAudit()` helper).

```sql
-- Add column (NEW — migration needed)
ALTER TABLE audit_logs
    ADD COLUMN city_id BIGINT REFERENCES cities(id);

CREATE INDEX idx_audit_city ON audit_logs(city_id);

-- Backfill existing rows (one-time migration)
-- Run after adding column — populate based on entity_type
Then city scoping is simple:

sql
WHERE audit_logs.city_id = :currentUserCityId
Populating city_id in logAudit() helper:

typescript
async function logAudit(params: AuditLogParams) {
  // Resolve city_id from entity
  let cityId = params.city_id;  // allow explicit override
  
  if (!cityId) {
    cityId = await resolveCityIdFromEntity(params.entity_type, params.entity_id);
  }
  
  await db.insert('audit_logs', {
    ...params,
    city_id: cityId,
  });
}

async function resolveCityIdFromEntity(entityType: string, entityId: number): Promise<number | null> {
  switch (entityType) {
    case 'lead':
      return (await db.query('SELECT city_id FROM leads WHERE id = $1', [entityId]))[0]?.city_id;
    case 'customer':
      return (await db.query('SELECT city_id FROM customers WHERE id = $1', [entityId]))[0]?.city_id;
    case 'booking':
      return (await db.query(
        'SELECT p.city_id FROM bookings b JOIN projects p ON p.id = b.project_id WHERE b.id = $1',
        [entityId]
      ))[0]?.city_id;
    case 'project':
      return (await db.query('SELECT city_id FROM projects WHERE id = $1', [entityId]))[0]?.city_id;
    case 'unit':
      return (await db.query(
        'SELECT p.city_id FROM units u JOIN projects p ON p.id = u.project_id WHERE u.id = $1',
        [entityId]
      ))[0]?.city_id;
    case 'user':
      return (await db.query('SELECT city_id FROM users WHERE id = $1', [entityId]))[0]?.city_id;
    // ... etc
    default:
      return null;  // Global entity — not city-scoped (Super Admin only)
  }
}
For global entities (role, setting, city creation): city_id = NULL → City Admin cannot see (correct behavior).

Backfill strategy for existing logs:

Run migration script

For logs with resolvable city_id → set city_id

For global logs (role, setting) → city_id = NULL

Logs with city_id = NULL → only Super Admin sees

6. DATABASE SCHEMA
Existing tables (from #15 + #1 + #14)
sql
-- audit_logs (exists from Phase 1)
-- login_history (exists from Phase 1)
-- report_export_history (exists from #14)
⚠️ NEW Migration — Add city_id to audit_logs
sql
-- NEW: Add city_id for city scoping
ALTER TABLE audit_logs
    ADD COLUMN city_id BIGINT REFERENCES cities(id);

CREATE INDEX idx_audit_city ON audit_logs(city_id);

-- Composite index for common queries (city + date)
CREATE INDEX idx_audit_city_created ON audit_logs(city_id, created_at DESC);
Note: Backfill script required for existing rows. New rows populated via logAudit() helper.

audit_logs — final structure
sql
CREATE TABLE audit_logs (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    city_id         BIGINT REFERENCES cities(id),        -- NEW: for city scoping (NULL for global)
    user_type       VARCHAR(30) NOT NULL,
    user_id         BIGINT,
    entity_type     VARCHAR(50) NOT NULL,
    entity_id       BIGINT NOT NULL,
    action          VARCHAR(50) NOT NULL,
    old_value       JSONB,
    new_value       JSONB,
    ip_address      VARCHAR(45),
    user_agent      TEXT,
    impersonator_id BIGINT REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_city         ON audit_logs(city_id);
CREATE INDEX idx_audit_city_created ON audit_logs(city_id, created_at DESC);
CREATE INDEX idx_audit_entity       ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_user         ON audit_logs(user_type, user_id);
CREATE INDEX idx_audit_action       ON audit_logs(action);
CREATE INDEX idx_audit_created      ON audit_logs(created_at DESC);
Immutability (already enforced from #15)
sql
-- Already in place from #15
CREATE TRIGGER trg_audit_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();
No changes needed — immutability covers all roles.

7. API ENDPOINTS
7.1 Audit Logs (City Admin)
#	Method	Endpoint	Purpose
1	GET	/api/city/audit-logs	List (own city, filters + pagination)
2	GET	/api/city/audit-logs/:id	Detail (old vs new diff)
3	GET	/api/city/audit-logs/export	Excel export
7.2 Helper Endpoints
#	Method	Endpoint	Purpose
4	GET	/api/city/audit-logs/entity/:entityType/:entityId	Entity trail (own city)
5	GET	/api/city/audit-logs/user/:userType/:userId	User trail (own city user)
7.3 Login History (City Admin)
#	Method	Endpoint	Purpose
6	GET	/api/city/login-history	List (own city users)
7	GET	/api/city/login-history/export	Excel export
7.4 Export History (City Admin)
#	Method	Endpoint	Purpose
8	GET	/api/city/report-export-history	List (own city users)
9	GET	/api/city/report-export-history/export	Excel export
Note: All endpoints are read-only GET. No POST/PATCH/DELETE.

8. API DETAILS
8.1 GET /api/city/audit-logs — List
Query params:

text
?search=BOOK-2026-0001            (entity description, entity_id, user name)
&date_from=2026-12-01             (default: last 7 days)
&date_to=2026-12-31               (default: today)
&user_type=user|partner|builder|system|all
&user_id=15                       (own city users only)
&entity_type=booking|lead|user|partner|builder|project|unit|...|all
&entity_id=500
&action=create|update|delete|approve|confirm|cancel|assign|...
&ip_address=1.2.3.4
&impersonation_only=false
&page=1&limit=50                  (default 50, max 100)
&sort_by=created_at|action
&sort_order=desc                  (default desc — newest first)
Role scoping: Middleware auto-filters WHERE audit_logs.city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 5001,
      "user_type": "user",
      "user": {
        "id": 15,
        "employee_code": "EMP0015",
        "name": "Amit Kumar",
        "role": "Sales Executive"
      },
      "entity_type": "booking",
      "entity_id": 100,
      "entity_label": "BOOK-2026-0001",
      "action": "confirm",
      "ip_address": "1.2.3.4",
      "impersonator": null,
      "created_at": "2026-12-20T16:00:00Z"
    },
    {
      "id": 5000,
      "user_type": "user",
      "user": {
        "id": 5,
        "name": "City Admin"
      },
      "entity_type": "project",
      "entity_id": 25,
      "entity_label": "PRJ0025 · Green Valley Residency",
      "action": "approve",
      "ip_address": "1.2.3.4",
      "impersonator": null,
      "created_at": "2026-12-21T10:00:00Z"
    },
    {
      "id": 4999,
      "user_type": "user",
      "user": {
        "id": 15,
        "name": "Amit Kumar"
      },
      "entity_type": "booking",
      "entity_id": 100,
      "entity_label": "BOOK-2026-0001",
      "action": "crm_verify",
      "ip_address": "1.2.3.4",
      "impersonator": {
        "id": 1,
        "name": "Super Admin"
      },
      "created_at": "2026-12-20T15:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 50,
    "total": 234,
    "total_pages": 5
  },
  "filters": {
    "date_from": "2026-12-16",
    "date_to": "2026-12-23",
    "user_type": "all",
    "entity_type": null,
    "action": null
  }
}
Note: Impersonated actions still visible in city logs (Super Admin impersonated own city user → action happened in own city). impersonator field shown.

8.2 GET /api/city/audit-logs/:id — Detail
Response:

json
{
  "id": 5001,
  "city": { "id": 1, "name": "Jaipur" },
  "user_type": "user",
  "user": {
    "id": 15,
    "employee_code": "EMP0015",
    "name": "Amit Kumar",
    "role": "Sales Executive",
    "email": "amit@company.com"
  },
  "entity_type": "booking",
  "entity_id": 100,
  "entity_label": "BOOK-2026-0001",
  "action": "confirm",
  "old_value": {
    "status": "builder_confirmed",
    "crm_verified_at": null
  },
  "new_value": {
    "status": "confirmed",
    "crm_verified_at": "2026-12-20T16:00:00Z"
  },
  "diff": [
    { "field": "status", "old": "builder_confirmed", "new": "confirmed" },
    { "field": "crm_verified_at", "old": null, "new": "2026-12-20T16:00:00Z" }
  ],
  "ip_address": "1.2.3.4",
  "user_agent": "Chrome on macOS",
  "impersonator": null,
  "created_at": "2026-12-20T16:00:00Z",
  "entity_link": "/admin/bookings/100",
  "user_link": "/admin/employees/15",
  "actions_available": {
    "can_view_entity": true,
    "can_view_user": true,
    "can_edit": false,
    "can_delete": false
  }
}
Same diff structure as #15. All sensitive data masked (same rules).

8.3 GET /api/city/audit-logs/entity/:entityType/:entityId — Entity Trail
Purpose: Chronological actions on a specific entity (own city only)

Validation:

Entity must belong to own city (via city_id resolution)

Otherwise → 403 "You don't have access to this entity"

Response:

json
{
  "entity_type": "booking",
  "entity_id": 100,
  "entity_label": "BOOK-2026-0001",
  "city_id": 1,
  "total_actions": 8,
  "entries": [
    {
      "id": 4995,
      "action": "create",
      "user": { "id": 15, "name": "Amit Kumar" },
      "created_at": "2026-12-12T10:00:00Z",
      "summary": "Booking created (amount ₹2,00,000)"
    },
    {
      "id": 4996,
      "action": "builder_confirm",
      "user_type": "builder",
      "user": { "id": 1, "name": "ABC Developers" },
      "created_at": "2026-12-13T14:00:00Z",
      "summary": "Builder confirmed booking"
    },
    {
      "id": 4997,
      "action": "crm_verify",
      "user": { "id": 5, "name": "City Admin" },
      "created_at": "2026-12-14T16:00:00Z",
      "summary": "CRM verified booking"
    },
    {
      "id": 4998,
      "action": "confirm",
      "user": { "id": 5, "name": "City Admin" },
      "created_at": "2026-12-14T16:00:00Z",
      "summary": "Status: crm_verified → confirmed"
    }
  ]
}
Order: Chronological (oldest → newest) for entity trail view.

Limit: Max 100 entries (no pagination — same as #15).

8.4 GET /api/city/audit-logs/user/:userType/:userId — User Trail
Purpose: All actions by a specific user (own city user only)

Validation:

User must belong to own city (user.city_id = currentUser.city_id)

Otherwise → 403

Response:

json
{
  "user_type": "user",
  "user_id": 15,
  "user_name": "Amit Kumar",
  "employee_code": "EMP0015",
  "role": "Sales Executive",
  "total_actions": 156,
  "entries": [
    {
      "id": 5001,
      "entity_type": "booking",
      "entity_id": 100,
      "entity_label": "BOOK-2026-0001",
      "action": "confirm",
      "created_at": "2026-12-20T16:00:00Z"
    }
    // ... paginated
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 50,
    "total": 156,
    "total_pages": 4
  }
}
8.5 GET /api/city/audit-logs/export — Excel Export
Query params: same as list + format=excel

Response: Excel file download
Filename: AuditLogs_Jaipur_2026-12-23.xlsx

Columns: ID, Date/Time, User Type, User, Entity Type, Entity, Action, IP, Impersonator, Summary

Limit: 100,000 rows max

On success:

Log to report_export_history

Log to audit_logs (export action)

8.6 GET /api/city/login-history — Login History
Query params:

text
?search=amit                      (user name, email)
&user_id=15                       (own city users only)
&status=success|failed|all
&failure_reason=bad_password|otp_invalid|locked|inactive
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=50
Role scoping: Only own city users' logins (user.city_id = currentUser.city_id)

Response:

json
{
  "data": [
    {
      "id": 1000,
      "user_type": "user",
      "user": {
        "id": 15,
        "employee_code": "EMP0015",
        "name": "Amit Kumar",
        "role": "Sales Executive",
        "email": "amit@company.com"
      },
      "ip_address": "1.2.3.4",
      "user_agent": "Chrome on macOS",
      "status": "success",
      "failure_reason": null,
      "created_at": "2026-12-20T09:00:00Z"
    },
    {
      "id": 999,
      "user_type": "user",
      "user": { "id": 15, "name": "Amit Kumar" },
      "ip_address": "1.2.3.4",
      "status": "failed",
      "failure_reason": "bad_password",
      "created_at": "2026-12-20T08:59:30Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 50,
    "total": 320,
    "total_pages": 7
  }
}
Note: Builder + Partner logins — NOT shown to City Admin (external entities, Super Admin only). Only own city internal users.

8.7 GET /api/city/login-history/export — Excel
Query params: same as list

Response: Excel download
Filename: LoginHistory_Jaipur_2026-12-23.xlsx

8.8 GET /api/city/report-export-history — Export History
Query params:

text
?report_code=LEAD_FUNNEL
&user_id=15                       (own city users only)
&format=excel
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=50
Role scoping: Only own city users' exports

Response:

json
{
  "data": [
    {
      "id": 50,
      "report_code": "LEAD_FUNNEL",
      "report_name": "Lead Funnel Report",
      "user": { "id": 15, "name": "Amit Kumar" },
      "export_format": "excel",
      "filters": { "from": "2026-12-01", "to": "2026-12-31" },
      "row_count": 2400,
      "file_name": "LeadFunnel_Jaipur_2026-12-23.xlsx",
      "status": "completed",
      "created_at": "2026-12-23T10:00:00Z"
    }
  ],
  "pagination": { ... }
}
8.9 GET /api/city/report-export-history/export — Excel
Query params: same as list

Response: Excel download
Filename: ExportHistory_Jaipur_2026-12-23.xlsx

9. FRONTEND SCREENS
9.1 Audit Logs Page
URL: /admin/audit-logs

text
┌──────────────────────────────────────────────────────────────┐
│  Audit Logs · Jaipur                           [Export ▾]    │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Date Range ▾] [User ▾] [Entity ▾]          │
│  [Action ▾] [IP] [Impersonation ☐]                           │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────┬─────────────┬────────────┬────────┬──────┐│
│  │Date/Time     │User         │Entity      │Action  │IP    ││
│  ├──────────────┼─────────────┼────────────┼────────┼──────┤│
│  │Dec 21 10:00  │City Admin   │PRJ0025     │approve │1.2.3 ││
│  │Dec 20 16:00  │Amit Kumar   │BOOK-0001   │confirm │1.2.3 ││
│  │Dec 20 15:00  │Amit 👁       │BOOK-0001   │crm_ver │1.2.3 ││
│  │Dec 19 10:00  │Priya Singh  │LEAD0500    │assign  │1.2.3 ││
│  └──────────────┴─────────────┴────────────┴────────┴──────┘│
│                                                              │
│  ◀ 1 2 3 4 5 ▶   Showing 1–50 of 234    50 per page ▾     │
└──────────────────────────────────────────────────────────────┘
Filters:

Search (entity, description, user name)

Date range (default last 7 days)

User (own city users only)

Entity type

Action

IP

Impersonation toggle

Features:

👁 icon for impersonated actions

Click row → detail modal

Pagination 50/page

Export button (Excel)

Info banner:

text
┌──────────────────────────────────────────────────────────┐
│  ℹ️ Showing audit logs for Jaipur entities only.         │
│  Global configuration changes (roles, settings) are       │
│  visible to Super Admin only.                             │
└──────────────────────────────────────────────────────────┘
9.2 Audit Detail Modal
text
┌──────────────────────────────────────────────────┐
│  Audit Log #5001                             ✕  │
├──────────────────────────────────────────────────┤
│  ACTION DETAILS                                  │
│  Date/Time:    Dec 20, 2026 · 4:00 PM           │
│  User:         Amit Kumar (Sales Executive)     │
│  Entity:       Booking BOOK-2026-0001           │
│  Action:       confirm                           │
│  IP Address:   1.2.3.4                          │
│  User Agent:   Chrome on macOS                  │
│  City:         Jaipur                            │
│                                                  │
│  CHANGES                                         │
│  ┌──────────────────┬──────────┬───────────┐    │
│  │Field             │Old       │New        │    │
│  ├──────────────────┼──────────┼───────────┤    │
│  │status            │builder_  │confirmed  │    │
│  │                  │confirmed │           │    │
│  │crm_verified_at   │null      │Dec 20 16h │    │
│  └──────────────────┴──────────┴───────────┘    │
│                                                  │
│  RELATED                                         │
│  [View Booking →]  [View Employee →]  [Entity Trail]│
└──────────────────────────────────────────────────┘
Same structure as #15 — but all links scoped to own city.

9.3 Entity Trail View
URL: /admin/audit-logs/entity/booking/100

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Entity Trail · BOOK-2026-0001 · Jaipur             │
├──────────────────────────────────────────────────────────────┤
│  BOOKING: Rahul Sharma · Green Valley · A-101                │
│  Total actions: 8                                             │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────────┐      │
│  │ Dec 12 · 10:00 · Amit Kumar · create                │      │
│  │ Created booking (amount ₹2,00,000)                   │      │
│  ├────────────────────────────────────────────────────┤      │
│  │ Dec 13 · 14:00 · ABC Developers · builder_confirm   │      │
│  │ Builder confirmed booking                           │      │
│  ├────────────────────────────────────────────────────┤      │
│  │ Dec 14 · 16:00 · City Admin · crm_verify            │      │
│  │ CRM verified booking                                │      │
│  ├────────────────────────────────────────────────────┤      │
│  │ Dec 14 · 16:00 · City Admin · confirm               │      │
│  │ Status: crm_verified → confirmed                    │      │
│  └────────────────────────────────────────────────────┘      │
└──────────────────────────────────────────────────────────────┘
9.4 Login History Page
URL: /admin/login-history

text
┌──────────────────────────────────────────────────────────────┐
│  Login History · Jaipur                        [Export ▾]    │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Date Range ▾]                    │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────┬─────────────┬──────┬──────────┬──────────┐│
│  │Date/Time     │User         │Status│IP        │Reason    ││
│  ├──────────────┼─────────────┼──────┼──────────┼──────────┤│
│  │Dec 20 09:00  │Amit Kumar   │ 🟢   │1.2.3.4   │—         ││
│  │Dec 20 08:59  │Amit Kumar   │ 🔴   │1.2.3.4   │bad_pass  ││
│  │Dec 19 15:00  │Priya Singh  │ 🟢   │1.2.3.5   │—         ││
│  └──────────────┴─────────────┴──────┴──────────┴──────────┘│
└──────────────────────────────────────────────────────────────┘
Note: Only own city internal users' logins. Builder/partner logins not shown.

9.5 Export History Page
URL: /admin/export-history

(Reused from CA-12 — own city's export history)

10. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city (audit_logs.city_id)	Backend middleware
BR-2	Audit logs immutable — no edit/delete	DB trigger (from #15)
BR-3	No POST/PATCH/DELETE endpoints	No write endpoints
BR-4	Global entities (city_id = NULL) not visible	Backend filter
BR-5	Entity trail — entity must belong to own city	Backend validation
BR-6	User trail — user must belong to own city	Backend validation
BR-7	Login history — own city internal users only	Backend filter
BR-8	Export history — own city users only	Backend filter
BR-9	Impersonated actions visible (if own city target)	Backend includes
BR-10	Sensitive data masking (same as #15)	maskSensitiveData()
BR-11	Pagination 50/page, newest first	Backend
BR-12	Export Excel only	Backend
BR-13	Export limit 100,000 rows	Validation
BR-14	Export logged to report_export_history + audit_logs	Backend
BR-15	Views not logged	No log on read
BR-16	Cross-city access blocked (403)	Backend scope
BR-17	Date range default: last 7 days	Backend
BR-18	Entity trail max 100 entries	Backend
BR-19	User trail paginated	Backend
BR-20	Search supports entity_id, description, user name	Query builder
11. AUDIT LOG EVENTS
Event	entity_type	action
Audit log exported	audit_log	export
Login history exported	login_history	export
Export history exported	report_export_history	export
Note: Meta-audit — exports of audit logs are themselves logged (compliance).

12. UI STATES
Loading states
List skeleton

Detail modal skeleton

Export generation spinner

Empty states
State	Display
No audit logs for filters	"No audit logs found for selected filters" + "Clear Filters"
No entity trail	"No actions found for this entity"
No login history	"No login history found"
No export history	"No exports yet"
Entity not in own city	"This entity is not part of your city"
Error states
API error → toast + retry

Forbidden (403) → "You don't have access to this entity"

Export limit exceeded → modal with message

Success states
Export started → toast "Exporting..."

Export complete → auto-download + toast

13. ACCEPTANCE CRITERIA
Audit Logs
□ Audit logs list loads with filters + pagination
□ Only own city logs visible (city_id filter)
□ Global logs (city_id = NULL) not visible
□ Filters work: search, date range, user type, user, entity, action, IP
□ Impersonation filter works
□ Pagination: 50/page, newest first
□ Click row → detail modal opens
□ Detail modal shows: user, entity, action, old/new diff, IP, user agent, city
□ Diff table field-by-field — correct old/new values
□ Sensitive data masked in old/new
□ Related links work (view entity, view user, entity trail)
□ Entity trail view works (chronological, own city entities only)
□ User trail view works (own city users only)
□ Impersonated actions show 👁 icon
□ Info banner shown
□ Export to Excel works (100k limit)
□ Export logged
Entity Trail
□ Entity trail loads for own city entity
□ Non-own-city entity → 403
□ Chronological order (oldest first)
□ Max 100 entries
□ Click entry → detail modal
User Trail
□ User trail loads for own city user
□ Non-own-city user → 403
□ Paginated (50/page)
Login History
□ Login history page loads
□ Only own city internal users visible
□ Builder/partner logins not visible
□ Filters work (search, status, date, failure_reason)
□ Shows success/fail with reason
□ Export works
Export History
□ Export history page loads
□ Only own city users' exports visible
□ Filters work
□ Export works
Security
□ Cross-city access blocked (403)
□ Global logs not visible
□ Impersonated actions visible only if target in own city
□ No write endpoints accessible
General
□ Data auto-scoped to own city
□ Views not logged; exports logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
14. IMPLEMENTATION CHECKLIST
Backend
□ MIGRATION: Add city_id column to audit_logs + index
□ MIGRATION: Backfill city_id for existing rows (script)
□ Update logAudit() helper — populate city_id (via entity resolution)
□ GET /api/city/audit-logs — list (city scope, filters, pagination)
□ GET /api/city/audit-logs/:id — detail (with diff)
□ GET /api/city/audit-logs/export — Excel
□ GET /api/city/audit-logs/entity/:type/:id — entity trail (city validation)
□ GET /api/city/audit-logs/user/:type/:id — user trail (city validation)
□ GET /api/city/login-history — list (city scope)
□ GET /api/city/login-history/export — Excel
□ GET /api/city/report-export-history — list (city scope)
□ GET /api/city/report-export-history/export — Excel
□ City scope middleware (city_id filter)
□ Diff calculator (reuse from #15)
□ Entity label resolver (reuse from #15)
□ Sensitive data masking (reuse from #15)
□ Entity city validation (for entity trail)
□ User city validation (for user trail)
□ Audit log for exports
□ Cross-city block check
Frontend
□ Audit Logs page
□ Filter bar (search, date, user, entity, action, IP)
□ Impersonation toggle
□ Table (50/page)
□ Pagination
□ Detail modal (with diff table)
□ Related links (entity, user, trail)
□ Entity trail page
□ User trail page
□ Login History page
□ Login History filters
□ Export History page (from CA-12)
□ Export dropdown (Excel)
□ Impersonation 👁 indicator
□ Info banner ("Jaipur entities only")
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-13

text

---

