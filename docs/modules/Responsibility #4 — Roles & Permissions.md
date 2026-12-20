# RESPONSIBILITY #4 — Roles & Permissions (Super Admin)

**Sequence:** #4  
**Role:** Super Admin  
**Depends on:** #1 Auth, #3 Cities setup, Phase 1 base tables (roles, permissions, role_permissions, users)  
**Blocks:** #5 City Admin creation, #6 External users, all user creation

---

## 1. OVERVIEW

Super Admin RBAC (Role-Based Access Control) system ka owner hai. Ye responsibility:

- External roles manage karna (Super Admin, City Admin, Accountant, Marketing, HR Manager + custom)
- Naye external roles create karna
- Custom external roles ko edit / deactivate / delete karna
- Permission matrix configure karna (module × action)
- Internal roles par **view-only** access (edit nahi — City Admin ka domain)
- Permission change audit log

**Core principle:** External roles = Super Admin's domain. Internal roles = City Admin's domain (Super Admin view-only).

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] Phase 1 base tables exist: `roles`, `permissions`, `role_permissions`, `users`
- [ ] System roles seeded (9 roles):
  - External: `super_admin`, `city_admin`, `accountant`, `marketing`, `hr_manager`
  - Internal: `call_center_manager`, `call_center_executive`, `sales_manager`, `sales_executive`
- [ ] Permission catalog seeded (curated modules × actions)
- [ ] Default role_permissions seeded for all system roles

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q4 | Internal role creation | ✅ **Only City Admin** (Super Admin cannot) |
| Q4b | Super Admin internal roles access | ✅ **View only** — cannot edit |
| Q1 | Permission matrix editability | ✅ **Partially editable** — Super Admin role locked; others editable |
| Q2 | Flexibility per role | ✅ **Fully flexible** — any permission to any role (with warnings) |
| Q3 | Custom external role | ✅ **Allowed** in Phase 1 |
| Q5 | Permission granularity | ✅ **Module × Action** |
| Q6 | Actions list | ✅ **Standard 8** (curated subset per module) |
| Q7 | Super Admin lock | ✅ **Super Admin role permissions locked** (cannot edit) |
| Q8 | Audit log viewing | ✅ **Yes** — full audit log per role |
| Q9 | Role deactivation | ✅ **Allowed** — custom external roles only |
| Q10 | Bulk permission assign | ✅ **Yes** — per module toggle |
| Q11 | Diff preview before save | ✅ **Yes** — show added / removed |
| Q12 | Role clone | ✅ **Yes** — clone existing role |

---

## 4. SCOPE

### ✅ IN SCOPE

- Roles list (all roles — external + internal, filterable)
- Role detail (info + permissions + assigned users)
- Create custom external role
- Edit external role (name, description)
- Edit external role permissions (permission matrix)
- Delete custom external role (if zero users)
- Deactivate / reactivate custom external role
- Clone existing role
- Permission diff preview before save
- Bulk permission assign / clear per module
- View internal roles (read-only)
- Permission change audit log per role
- Assigned users list per role

### ❌ OUT OF SCOPE

- Create / edit internal roles — City Admin's panel (not here)
- User creation — Responsibilities #5, #6
- Permission catalog management (modules × actions) — code-defined, seeded
- Custom module / action addition — not in Phase 1
- Role assignment to users — User Management screens

---

## 5. ROLE OWNERSHIP MATRIX

| Role Category | Created By | Editable By | Deletable By | Super Admin Access |
|---|---|---|---|---|
| **External system** (`super_admin`, `city_admin`, etc.) | System seed | Super Admin (except `super_admin`) | ❌ No | Full (view + edit except `super_admin`) |
| **External custom** | Super Admin | Super Admin | ✅ (if zero users) | Full |
| **Internal system** (`call_center_manager`, etc.) | System seed | City Admin | ❌ No | **View only** |
| **Internal custom** | City Admin | City Admin | City Admin | **View only** |

**Key rules:**
- `super_admin` role permissions **locked** (Super Admin cannot edit own role's permissions)
- `super_admin` role cannot be deleted or deactivated
- Last Super Admin user cannot be deleted / demoted
- `is_system = true` roles cannot be deleted or deactivated
- `created_by_type = 'city_admin'` roles → Super Admin view only

---

## 6. PERMISSION CATALOG

### Standard 8 Actions

| Action | Code | Meaning |
|---|---|---|
| View | `view` | Read-only access |
| Create | `create` | Add new records |
| Update | `update` | Modify existing records |
| Delete | `delete` | Soft / hard delete |
| Approve | `approve` | Approve workflows |
| Assign | `assign` | Assign to users |
| Export | `export` | PDF / Excel export |
| Configure | `configure` | Rules / settings config |

### Curated Module × Action Catalog

Not every action applies to every module. Curated list:

| Module | Actions Available |
|---|---|
| `city` | view, create, update, delete, assign |
| `user` | view, create, update, delete |
| `role` | view, create, update, delete, configure |
| `builder` | view, create, update, delete, approve |
| `partner` | view, create, update, delete, approve, assign |
| `project` | view, create, update, delete, approve |
| `unit` | view, create, update, delete, approve |
| `lead` | view, create, update, delete, assign, transfer, resolve_duplicate, export |
| `site_visit` | view, create, update, assign, export |
| `booking` | view, create, update, approve, export |
| `commission_rule` | view, create, update, delete, configure, approve |
| `builder_commission` | view, create, update, export |
| `partner_commission` | view, approve, export |
| `partner_payout` | view, create, approve, export |
| `finance` | view, create, update, delete, export, configure |
| `invoice` (#20) | view, create, update, delete, send, cancel, export, mark_paid |
| `expense` (#20) | view, create, update, delete, approve, export |
| `gst` (#20) | view, export, configure |
| `tds` (#20) | view, export, deposit |
| `bank_reconciliation` (#20) | view, import, match, export |
| `journal_entry` (#20) | view, create, update, post, reverse, export |
| `report` | view, export |
| `settings` | view, update, configure |
| `audit` | view, export |
| `communication` | view, create, export |

**Total permissions:** **116 permissions across 25 modules** (83 base + 33 added for #17, #18, #20).

> **Domain-specific workflow actions (added in #17–#20):** `transfer`, `resolve_duplicate`, `send`, `cancel`, `mark_paid`, `deposit`, `import`, `match`, `post`, `reverse`.

### Recommended Role × Permission Matrix (#17–#20 Modules)

Legend: `F` = Full access · `R` = View · `RC` = Create · `RU` = Update · `REx` = Export · `Assign` = Assign/Transfer · `—` = No access

| Module | Super Admin | City Admin | Sales Mgr | CC Mgr | Sales Exec | CC Exec | Accountant | Marketing |
|---|---|---|---|---|---|---|---|---|
| `lead` (#17) | F | RU+REx+Assign (own city) | RU+Assign (team) | RU+Assign (team) | RU (own) | RU (own) | — | REx |
| `site_visit` (#18) | F | R (own city) | R (team) | R (team) | RC+RU (own) | R (own) | — | REx |
| `communication` (#19) | F | R (own city) | R (team) | R (team) | RC (own) | RC (own) | — | REx |
| `invoice` (#20) | F | — | — | — | — | — | F | — |
| `expense` (#20) | F | R (own city) | — | — | — | — | F | — |
| `gst` (#20) | F | — | — | — | — | — | F | — |
| `tds` (#20) | F | — | — | — | — | — | F | — |
| `bank_reconciliation` (#20) | F | — | — | — | — | — | F | — |
| `journal_entry` (#20) | F | — | — | — | — | — | F | — |

> **Note:** On `expense`, Accountant creates (`pending_approval`) while Super Admin / authorized approver runs `expense.approve` (maker ≠ checker enforced in [RESPONSIBILITY-20-Finance-ERP-Complete.md](./RESPONSIBILITY-20-Finance-ERP-Complete.md)). On `lead`, Super Admin holds all 8 actions including `lead.transfer` and `lead.resolve_duplicate`.

### Seeding permissions

```sql
-- Run after Phase 1 base tables
INSERT INTO permissions (module, action) VALUES
  ('city', 'view'), ('city', 'create'), ('city', 'update'), ('city', 'delete'), ('city', 'assign'),
  ('user', 'view'), ('user', 'create'), ('user', 'update'), ('user', 'delete'),
  ('role', 'view'), ('role', 'create'), ('role', 'update'), ('role', 'delete'), ('role', 'configure'),
  ('builder', 'view'), ('builder', 'create'), ('builder', 'update'), ('builder', 'delete'), ('builder', 'approve'),
  ('partner', 'view'), ('partner', 'create'), ('partner', 'update'), ('partner', 'delete'), ('partner', 'approve'), ('partner', 'assign'),
  ('project', 'view'), ('project', 'create'), ('project', 'update'), ('project', 'delete'), ('project', 'approve'),
  ('unit', 'view'), ('unit', 'create'), ('unit', 'update'), ('unit', 'delete'), ('unit', 'approve'),
  ('lead', 'view'), ('lead', 'create'), ('lead', 'update'), ('lead', 'delete'), ('lead', 'assign'), ('lead', 'transfer'), ('lead', 'resolve_duplicate'), ('lead', 'export'),
  ('site_visit', 'view'), ('site_visit', 'create'), ('site_visit', 'update'), ('site_visit', 'assign'), ('site_visit', 'export'),
  ('booking', 'view'), ('booking', 'create'), ('booking', 'update'), ('booking', 'approve'), ('booking', 'export'),
  ('commission_rule', 'view'), ('commission_rule', 'create'), ('commission_rule', 'update'), ('commission_rule', 'delete'), ('commission_rule', 'configure'), ('commission_rule', 'approve'),
  ('builder_commission', 'view'), ('builder_commission', 'create'), ('builder_commission', 'update'), ('builder_commission', 'export'),
  ('partner_commission', 'view'), ('partner_commission', 'approve'), ('partner_commission', 'export'),
  ('partner_payout', 'view'), ('partner_payout', 'create'), ('partner_payout', 'approve'), ('partner_payout', 'export'),
  ('finance', 'view'), ('finance', 'create'), ('finance', 'update'), ('finance', 'delete'), ('finance', 'export'), ('finance', 'configure'),
  ('report', 'view'), ('report', 'export'),
  ('settings', 'view'), ('settings', 'update'), ('settings', 'configure'),
  ('audit', 'view'), ('audit', 'export'),
  ('communication', 'view'), ('communication', 'create'), ('communication', 'export')
ON CONFLICT (module, action) DO NOTHING;

-- Leads Management (#17), Site Visits (#18), Communication Log (#19) — idempotent delta
INSERT INTO permissions (module, action) VALUES
  ('lead', 'view'), ('lead', 'assign'), ('lead', 'update'),
  ('lead', 'transfer'), ('lead', 'export'), ('lead', 'resolve_duplicate'),
  ('site_visit', 'view'), ('site_visit', 'export'),
  ('communication', 'view'), ('communication', 'export')
ON CONFLICT (module, action) DO NOTHING;

-- Finance ERP Complete (#20)
INSERT INTO permissions (module, action) VALUES
  ('invoice', 'view'), ('invoice', 'create'), ('invoice', 'update'),
  ('invoice', 'delete'), ('invoice', 'send'), ('invoice', 'cancel'),
  ('invoice', 'export'), ('invoice', 'mark_paid'),
  ('expense', 'view'), ('expense', 'create'), ('expense', 'update'),
  ('expense', 'delete'), ('expense', 'approve'), ('expense', 'export'),
  ('gst', 'view'), ('gst', 'export'), ('gst', 'configure'),
  ('tds', 'view'), ('tds', 'export'), ('tds', 'deposit'),
  ('bank_reconciliation', 'view'), ('bank_reconciliation', 'import'),
  ('bank_reconciliation', 'match'), ('bank_reconciliation', 'export'),
  ('journal_entry', 'view'), ('journal_entry', 'create'),
  ('journal_entry', 'update'), ('journal_entry', 'post'),
  ('journal_entry', 'reverse'), ('journal_entry', 'export')
ON CONFLICT (module, action) DO NOTHING;
```
7. DATABASE SCHEMA
Existing tables (no change needed — from Phase 1)
sql
-- roles (already created)
-- permissions (already created)
-- role_permissions (already created)
Confirm existing structure
sql
-- roles table (already exists with these columns)
CREATE TABLE roles (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name                VARCHAR(50) NOT NULL,
    slug                VARCHAR(60) NOT NULL UNIQUE,
    description         TEXT,
    role_category       VARCHAR(20) NOT NULL,           -- 'external' | 'internal'
    city_id             BIGINT REFERENCES cities(id),
    created_by          BIGINT REFERENCES users(id),
    created_by_type     VARCHAR(20) NOT NULL DEFAULT 'system',
    is_system           BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_role_category CHECK (role_category IN ('external','internal')),
    CONSTRAINT chk_created_by_type CHECK (created_by_type IN ('system','super_admin','city_admin')),
    CONSTRAINT chk_external_no_city CHECK (role_category <> 'external' OR city_id IS NULL),
    CONSTRAINT chk_city_admin_role_unique UNIQUE (city_id, name, created_by_type)
);

-- permissions table (already exists)
CREATE TABLE permissions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    module          VARCHAR(50) NOT NULL,
    action          VARCHAR(50) NOT NULL,
    description     TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (module, action)
);

-- role_permissions table (already exists)
CREATE TABLE role_permissions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    role_id         BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id   BIGINT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (role_id, permission_id)
);
Note: No new tables needed for this responsibility. Existing schema covers everything.

8. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/roles	List all roles with filters
2	GET	/api/roles/:id	Role detail (info + permissions + users)
3	POST	/api/roles	Create custom external role
4	PATCH	/api/roles/:id	Update role name / description
5	PATCH	/api/roles/:id/permissions	Update permissions (with diff preview)
6	DELETE	/api/roles/:id	Delete custom external role
7	PATCH	/api/roles/:id/status	Deactivate / reactivate custom role
8	POST	/api/roles/:id/clone	Clone existing role
9	GET	/api/roles/:id/permissions/diff	Preview permission diff (before save)
10	GET	/api/roles/:id/audit	Audit log for this role
11	GET	/api/permissions/catalog	Full permission catalog (modules × actions)
12	GET	/api/roles/:id/users	Assigned users list (paginated)
9. API DETAILS
9.1 GET /api/roles — List
Query params:

text
?category=external|internal|all   (optional, default all)
&type=system|custom|all           (optional, default all)
&search=accountant                (optional, name partial match)
&status=active|inactive|all       (optional — based on user count? or is_active flag)
&page=1                           (optional, default 1)
&limit=20                         (optional, max 100)
Response:

json
{
  "data": [
    {
      "id": 1,
      "name": "Super Admin",
      "slug": "super_admin",
      "description": "Full platform control",
      "role_category": "external",
      "is_system": true,
      "created_by_type": "system",
      "user_count": 2,
      "permission_count": 116,
      "is_editable": false,
      "created_at": "2026-12-01T00:00:00Z"
    },
    {
      "id": 2,
      "name": "Accountant",
      "slug": "accountant",
      "description": "Finance, invoices, commission, payment records",
      "role_category": "external",
      "is_system": true,
      "created_by_type": "system",
      "user_count": 3,
      "permission_count": 45,
      "is_editable": true,
      "created_at": "2026-12-01T00:00:00Z"
    },
    {
      "id": 10,
      "name": "Finance Manager",
      "slug": "finance_manager",
      "description": "Custom external role",
      "role_category": "external",
      "is_system": false,
      "created_by_type": "super_admin",
      "user_count": 0,
      "permission_count": 30,
      "is_editable": true,
      "created_at": "2026-12-15T10:00:00Z"
    },
    {
      "id": 6,
      "name": "Call Center Manager",
      "slug": "call_center_manager",
      "description": "Call center operations",
      "role_category": "internal",
      "is_system": true,
      "created_by_type": "system",
      "user_count": 5,
      "permission_count": 20,
      "is_editable": false,
      "is_view_only": true,
      "created_at": "2026-12-01T00:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 9,
    "total_pages": 1
  }
}
Computed fields:

user_count — count of active users with this role

permission_count — count of permissions assigned

is_editable — true if Super Admin can edit (external role, not super_admin)

is_view_only — true for internal roles (view-only for Super Admin)

9.2 GET /api/roles/:id — Detail
Response:

json
{
  "id": 2,
  "name": "Accountant",
  "slug": "accountant",
  "description": "Finance, invoices, commission, payment records",
  "role_category": "external",
  "is_system": true,
  "created_by_type": "system",
  "is_editable": true,
  "user_count": 3,
  "permissions": [
    { "module": "finance", "action": "view", "permission_id": 101 },
    { "module": "finance", "action": "create", "permission_id": 102 },
    { "module": "finance", "action": "update", "permission_id": 103 },
    { "module": "builder_commission", "action": "view", "permission_id": 110 },
    { "module": "builder_commission", "action": "create", "permission_id": 111 },
    { "module": "builder_commission", "action": "update", "permission_id": 112 },
    { "module": "partner_commission", "action": "view", "permission_id": 115 },
    { "module": "partner_commission", "action": "approve", "permission_id": 116 },
    { "module": "partner_payout", "action": "view", "permission_id": 120 },
    { "module": "partner_payout", "action": "create", "permission_id": 121 },
    { "module": "partner_payout", "action": "approve", "permission_id": 122 }
    // ... all permissions
  ],
  "permission_count": 45,
  "created_at": "2026-12-01T00:00:00Z",
  "updated_at": "2026-12-20T09:00:00Z"
}
9.3 POST /api/roles — Create Custom External Role
Request:

json
{
  "name": "Finance Manager",
  "description": "Custom external role for finance operations",
  "permissions": [
    { "module": "finance", "action": "view" },
    { "module": "finance", "action": "create" },
    { "module": "finance", "action": "export" }
  ]
}
Validation:

name — required, 2–50 chars, unique among external roles (UNIQUE(city_id, name, created_by_type) where city_id=NULL, created_by_type='super_admin')

description — optional, max 500 chars

permissions — optional, array of {module, action} pairs; must be valid permissions

role_category — auto-set to 'external'

city_id — auto-set to NULL

created_by — current Super Admin

created_by_type — 'super_admin'

is_system — false

slug — auto-generated from name (e.g., finance_manager); if conflict, append numeric suffix (finance_manager_2)

Success (201):

json
{
  "id": 11,
  "name": "Finance Manager",
  "slug": "finance_manager",
  "description": "Custom external role for finance operations",
  "role_category": "external",
  "is_system": false,
  "created_by_type": "super_admin",
  "permission_count": 3,
  "created_at": "2026-12-20T10:00:00Z"
}
Errors:

400 — validation error

409 — duplicate role name

403 — invalid permissions

9.4 PATCH /api/roles/:id — Update Role Info
Request:

json
{
  "name": "Sr. Finance Manager",
  "description": "Updated description"
}
Validation:

Role must be editable by Super Admin (external + not super_admin)

Cannot change role_category, slug, is_system, created_by_type

name uniqueness check

Response: Updated role object

9.5 PATCH /api/roles/:id/permissions — Update Permissions
Request:

json
{
  "permissions_to_add": [
    { "module": "report", "action": "view" },
    { "module": "report", "action": "export" }
  ],
  "permissions_to_remove": [
    { "module": "finance", "action": "delete" }
  ]
}
Alternative (full replacement):

json
{
  "permissions": [
    { "module": "finance", "action": "view" },
    { "module": "finance", "action": "create" }
  ],
  "mode": "replace"
}
Recommended: diff-based (add + remove) — prevents accidental overwrite. Full replace allowed with mode: "replace".

Block rules:

Cannot edit super_admin role (403)

Cannot edit internal roles (403 — City Admin's domain)

Cannot remove permissions in a way that breaks role's core function (no hard block — just warnings)

Response:

json
{
  "id": 2,
  "permission_count": 47,
  "added": [
    { "module": "report", "action": "view" },
    { "module": "report", "action": "export" }
  ],
  "removed": [
    { "module": "finance", "action": "delete" }
  ],
  "updated_at": "2026-12-20T10:30:00Z"
}
Side-effect: Users with this role — their next API call picks up new permissions (cache invalidated).

9.6 DELETE /api/roles/:id — Delete Custom Role
Validation:

Must be is_system = false (custom role)

Must be role_category = 'external'

Must be created_by_type = 'super_admin'

Must have user_count = 0 (no assigned users)

On success:

Role deleted (cascade deletes role_permissions)

Audit log

Response (200):

json
{
  "message": "Role deleted",
  "id": 11
}
Errors:

403 — cannot delete system role

409 — cannot delete role with assigned users

404 — not found

9.7 PATCH /api/roles/:id/status — Deactivate / Reactivate
Request:

json
{
  "is_active": false
}
Note: Add is_active column to roles table if not present:

sql
ALTER TABLE roles ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;
Behavior:

Inactive roles cannot be assigned to new users

Existing users keep their role + permissions (not affected)

Cannot deactivate super_admin role or system roles

Only custom external roles can be deactivated

Response: Updated role object

9.8 POST /api/roles/:id/clone — Clone Role
Request:

json
{
  "name": "Finance Manager 2",
  "description": "Cloned from Finance Manager"
}
Behavior:

Creates new role with same permissions as source

role_category copied (external → external)

New role name must be unique

is_system = false, created_by_type = 'super_admin'

Cannot clone super_admin role

Response (201): New role object with full permission list

9.9 GET /api/roles/:id/permissions/diff — Preview Diff
Query params:

text
?permissions_to_add=<json-encoded>
&permissions_to_remove=<json-encoded>
Or POST with body — recommended:

Request:

json
{
  "permissions_to_add": [
    { "module": "report", "action": "view" }
  ],
  "permissions_to_remove": [
    { "module": "finance", "action": "delete" }
  ]
}
Response:

json
{
  "current_permission_count": 45,
  "new_permission_count": 46,
  "added": [
    { "module": "report", "action": "view", "permission_id": 190 }
  ],
  "removed": [
    { "module": "finance", "action": "delete", "permission_id": 104 }
  ],
  "unchanged_count": 44,
  "warnings": [
    "Removing 'finance.delete' — this role will no longer be able to delete finance records"
  ]
}
Warnings logic (sample):

Removing delete from module that had it → warning

Removing view from module that has other actions → warning

Removing critical action from accountant role (e.g., finance.*) → strong warning

9.10 GET /api/roles/:id/audit — Role Audit Log
Response:

json
{
  "audit_logs": [
    {
      "id": 501,
      "action": "permission_updated",
      "user": { "id": 1, "name": "Super Admin" },
      "created_at": "2026-12-20T10:30:00Z",
      "old_value": {
        "permission_count": 45
      },
      "new_value": {
        "permission_count": 47,
        "added": [
          { "module": "report", "action": "view" },
          { "module": "report", "action": "export" }
        ],
        "removed": [
          { "module": "finance", "action": "delete" }
        ]
      }
    },
    {
      "id": 500,
      "action": "role_created",
      "user": { "id": 1, "name": "Super Admin" },
      "created_at": "2026-12-01T00:00:00Z",
      "old_value": null,
      "new_value": { "name": "Accountant" }
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 12,
    "total_pages": 1
  }
}
9.11 GET /api/permissions/catalog — Full Catalog
Response:

json
{
  "modules": [
    {
      "module": "city",
      "label": "Cities",
      "actions": [
        { "action": "view", "label": "View" },
        { "action": "create", "label": "Create" },
        { "action": "update", "label": "Update" },
        { "action": "delete", "label": "Delete" },
        { "action": "assign", "label": "Assign" }
      ]
    },
    {
      "module": "lead",
      "label": "Leads",
      "actions": [
        { "action": "view", "label": "View" },
        { "action": "create", "label": "Create" },
        { "action": "update", "label": "Update" },
        { "action": "delete", "label": "Delete" },
        { "action": "assign", "label": "Assign" },
        { "action": "export", "label": "Export" }
      ]
    }
    // ... all 25 modules (incl. invoice, expense, gst, tds, bank_reconciliation, journal_entry)
  ]
}
Note: Used by frontend to render permission matrix grid.

9.12 GET /api/roles/:id/users — Assigned Users
Query params: ?page=1&limit=20&status=active|inactive|all

Response:

json
{
  "users": [
    {
      "id": 10,
      "employee_code": "EMP0010",
      "name": "Rajesh Kumar",
      "email": "rajesh@company.com",
      "city": { "id": 1, "name": "Jaipur" },
      "status": "active",
      "last_login_at": "2026-12-20T09:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 3,
    "total_pages": 1
  }
}
10. FRONTEND SCREENS
Screen 1: Roles List
URL: /admin/roles

text
┌──────────────────────────────────────────────────────────────┐
│  Roles & Permissions                        [+ Add Role]     │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Category ▾] [Type ▾]                        │
├──────────────────────────────────────────────────────────────┤
│  EXTERNAL ROLES (6)                                           │
│  ┌─────────────────┬────────┬──────┬─────────┬──────┬──────┐│
│  │ Name            │ Type   │ Users│ Perms   │Status│      ││
│  ├─────────────────┼────────┼──────┼─────────┼──────┼──────┤│
│  │ Super Admin 🔒  │ System │  2   │   85    │ 🟢   │ 👁  ││
│  │ City Admin      │ System │  8   │   42    │ 🟢   │[⋮]   ││
│  │ Accountant      │ System │  3   │   45    │ 🟢   │[⋮]   ││
│  │ Marketing       │ System │  4   │   20    │ 🟢   │[⋮]   ││
│  │ HR Manager      │ System │  1   │   18    │ 🟢   │[⋮]   ││
│  │ Finance Manager │ Custom │  0   │   30    │ 🟢   │[⋮]   ││
│  └─────────────────┴────────┴──────┴─────────┴──────┴──────┘│
│                                                               │
│  INTERNAL ROLES (4) — view only                              │
│  ┌─────────────────┬────────┬──────┬─────────┬──────┐       │
│  │ Call Center Mgr │ System │  5   │   20    │ 👁   │       │
│  │ Call Center Exec│ System │ 25   │   15    │ 👁   │       │
│  │ Sales Manager   │ System │  3   │   22    │ 👁   │       │
│  │ Sales Executive │ System │ 30   │   18    │ 👁   │       │
│  └─────────────────┴────────┴──────┴─────────┴──────┘       │
│                                                               │
│  ◀ 1 ▶   Showing 1–10 of 10                                  │
└──────────────────────────────────────────────────────────────┘
Row actions dropdown (external editable roles):

View

Edit

Edit Permissions

Clone Role

Deactivate (if active) / Activate (if inactive)

Delete (if custom + zero users)

Row actions (locked roles: super_admin, system roles):

View only

Row actions (internal roles — view only):

View only

Screen 2: Add Role Modal
text
┌──────────────────────────────────────┐
│  Add New Role                    ✕  │
├──────────────────────────────────────┤
│  Role Name *     [____________]     │
│  Description     [____________]     │
│                  [____________]     │
│  Category        External (fixed)   │
│  Initial         ☐ Copy permissions │
│  Permissions     from existing role │
│                  [Select Role ▾]    │
│                                      │
│  (Or leave empty — configure         │
│   permissions after creation)        │
├──────────────────────────────────────┤
│           [Cancel]  [Create Role]   │
└──────────────────────────────────────┘
Behavior:

On submit → optimistic add to list → API call

On success → redirect to role detail page (permission matrix)

On error → inline error in modal

Screen 3: Role Detail — Permission Matrix
URL: /admin/roles/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Roles   Accountant (External)      [Edit] [Clone] │
├──────────────────────────────────────────────────────────────┤
│  Info: System role · 3 users · 45 permissions                │
│  Description: Finance, invoices, commission, payment records │
├──────────────────────────────────────────────────────────────┤
│  PERMISSION MATRIX                                            │
│                                                               │
│  ┌────────────────────────┬───┬───┬───┬───┬───┬───┬───┬───┐ │
│  │ Module                 │ V │ C │ U │ D │ A │ As│ E │ Cfg││
│  ├────────────────────────┼───┼───┼───┼───┼───┼───┼───┼───┤ │
│  │ Cities                 │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ ││
│  │ Users                  │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ ││
│  │ Builders               │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ ││
│  │ Partners               │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ ││
│  │ Projects               │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ ││
│  │ Leads                  │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☑ │ ☐ ││
│  │ Bookings               │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☑ │ ☐ ││
│  │ Commission Rules       │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☑ ││
│  │ Builder Commission     │ ☑ │ ☑ │ ☑ │ ☐ │ ☐ │ ☐ │ ☑ │ ☐ ││
│  │ Partner Commission     │ ☑ │ ☐ │ ☐ │ ☐ │ ☑ │ ☐ │ ☑ │ ☐ ││
│  │ Partner Payout         │ ☑ │ ☑ │ ☐ │ ☐ │ ☑ │ ☐ │ ☑ │ ☐ ││
│  │ Finance                │ ☑ │ ☑ │ ☑ │ ☐ │ ☑ │ ☐ │ ☑ │ ☑ ││
│  │ Reports                │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☑ │ ☐ ││
│  │ Settings               │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ ││
│  │ Audit Logs             │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ ││
│  │ Communication          │ ☑ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ │ ☐ ││
│  └────────────────────────┴───┴───┴───┴───┴───┴───┴───┴───┘ │
│                                                               │
│  Legend: V=View C=Create U=Update D=Delete A=Approve         │
│          As=Assign E=Export Cfg=Configure                     │
│                                                               │
│  [Bulk: ☑ All View  ☐ Clear All]                              │
│                                                               │
│  Changes preview: 2 added, 1 removed                          │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ + Reports / View                                      │    │
│  │ + Reports / Export                                    │    │
│  │ − Finance / Delete                                    │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│                                    [Cancel] [Save Changes]   │
├──────────────────────────────────────────────────────────────┤
│  ASSIGNED USERS (3)                                           │
│  • Rajesh Kumar · rajesh@company.com · 🟢 Active             │
│  • Sunita Sharma · sunita@company.com · 🟢 Active            │
│  • Vikram Singh · vikram@company.com · 🟢 Active             │
│  [View all users →]                                           │
├──────────────────────────────────────────────────────────────┤
│  RECENT AUDIT LOG                                             │
│  • Dec 20, 10:30 · Super Admin · Permission updated (45→47)  │
│  • Dec 15, 09:00 · Super Admin · Description updated         │
│  [View full audit →]                                          │
└──────────────────────────────────────────────────────────────┘
Permission matrix behavior:

Checkboxes toggleable

"Bulk" controls — assign all / clear all per action column

Changes tracked in memory — diff shown below

"Save Changes" → calls /permissions/diff first → if warnings shown → confirm → then save

Optimistic UI on save

Locked states:

super_admin role → all checkboxes disabled (with lock icon)

Internal roles → all checkboxes disabled + banner "This role is managed by City Admin"

Screen 4: Edit Role Modal
text
┌──────────────────────────────────────┐
│  Edit Role                       ✕  │
├──────────────────────────────────────┤
│  Role Name *     [Accountant__]     │
│  Description     [____________]     │
│                  [____________]     │
│  Category        External (locked)  │
│  Type            System (locked)    │
├──────────────────────────────────────┤
│           [Cancel]  [Save Changes]  │
└──────────────────────────────────────┘
Screen 5: Clone Role Modal
text
┌──────────────────────────────────────┐
│  Clone Role — Accountant         ✕  │
├──────────────────────────────────────┤
│  This will create a new role with    │
│  the same permissions as Accountant  │
│  (45 permissions)                    │
│                                      │
│  New Role Name * [____________]     │
│  Description     [____________]     │
├──────────────────────────────────────┤
│           [Cancel]  [Clone Role]    │
└──────────────────────────────────────┘
Screen 6: Delete Confirmation Modal
Case A — Zero users:

text
┌──────────────────────────────────────┐
│  Delete "Finance Manager"?       ✕  │
├──────────────────────────────────────┤
│  This role has no assigned users.    │
│  It will be permanently deleted.     │
│                                      │
│           [Cancel]  [Delete]         │
└──────────────────────────────────────┘
Case B — Users assigned (blocked):

text
┌──────────────────────────────────────┐
│  Cannot Delete "Finance Manager" ✕  │
├──────────────────────────────────────┤
│  ⚠️ This role has 2 assigned users.  │
│                                      │
│  Reassign or remove these users      │
│  before deleting the role.           │
│                                      │
│  • Rajesh Kumar                      │
│  • Sunita Sharma                     │
│                                      │
│  [View Users]      [Understood]      │
└──────────────────────────────────────┘
11. BUSINESS RULES
#	Rule	Enforcement
BR-1	External roles only — Super Admin creates/edits	Backend validation on role_category
BR-2	Internal roles — Super Admin view only	Backend rejects edit/delete
BR-3	super_admin role permissions locked	Backend rejects edit
BR-4	System roles cannot be deleted	is_system = true block
BR-5	Custom role delete only if zero users	Validation
BR-6	Role name unique (per category, per creator)	DB constraint + validation
BR-7	Slug auto-generated, global unique	Backend generates
BR-8	Cannot remove super_admin role from last Super Admin	Validation on user update
BR-9	Permission change → audit log	Always logged
BR-10	Permission change → session cache invalidation	App-level
BR-11	Inactive role cannot be assigned to new users	Validation on user create/update
BR-12	Inactive role users retain permissions (existing users)	No change to existing sessions
BR-13	Clone role → new role with same permissions	Backend copies
BR-14	Cannot clone super_admin role	Backend rejects
BR-15	Diff preview before save	UI mandatory step
BR-16	Bulk assign / clear per action column	UI bulk controls
BR-17	Removing critical permission → warning shown	Diff preview warnings
BR-18	Audit log immutable	DB trigger / no delete
BR-19	All writes audit logged	audit_logs table
BR-20	Timezone = IST	Display
Warnings logic (diff preview):

Removing delete from any module → warning

Removing view from any module → warning

Removing all actions from a module → strong warning

Removing critical permissions (e.g., finance.* from accountant) → confirmation required

12. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Role created (custom)	role	create	name, slug, description, permission_count
Role updated (name / description)	role	update	old vs new
Role permissions updated	role	permission_update	old_count, new_count, added[], removed[]
Role deleted	role	delete	name, slug
Role deactivated	role	deactivate	is_active → false
Role reactivated	role	activate	is_active → true
Role cloned	role	clone	source_role_id, new_role_id
Role viewed	❌	—	Not logged
List viewed	❌	—	Not logged
Permission diff previewed	❌	—	Not logged
13. UI STATES
Loading states
Roles list skeleton

Role detail skeleton (matrix grid placeholder)

Save button loading

Diff preview loading

Empty states
State	Display
No roles (never happens — 9 seeded)	"No roles yet"
No search results	"No roles found matching filters" + "Clear Filters"
No assigned users	"No users assigned to this role"
No audit logs	"No audit history yet"
Error states
API error → toast

Optimistic failure → rollback + toast

Permission diff error → inline error

Success states
Role created → toast + redirect to detail

Role updated → toast

Permissions updated → toast + "Changes applied. Users' next API call will use new permissions."

Role deleted → toast + redirect to list

Role cloned → toast + redirect to new role detail

Role deactivated → toast

14. ACCEPTANCE CRITERIA
□ Roles list loads with all roles (external + internal)
□ Filter by category (external / internal / all)
□ Filter by type (system / custom / all)
□ Search by role name works
□ super_admin role shown with lock icon (cannot edit)
□ Internal roles shown with eye icon (view only)
□ Create custom external role works
□ Custom role slug auto-generated
□ Edit external role works (name, description)
□ Edit permissions works — matrix toggleable
□ Bulk assign / clear per action column works
□ Diff preview shown before save
□ Warnings shown for critical permission removals
□ Save changes → audit log entry
□ Clone role works — copies permissions
□ Cannot clone super_admin role
□ Delete custom role works if zero users
□ Delete blocked if users assigned (with list shown)
□ Cannot delete system role
□ Deactivate / reactivate custom role works
□ Cannot deactivate super_admin or system role
□ Internal role detail page shows view-only banner
□ Internal role checkboxes disabled
□ Assigned users list per role works (paginated)
□ Audit log per role works (paginated)
□ Permission catalog API returns all 25 modules × actions (116 permissions, incl. #17–#20)
□ Permission change invalidates user session cache (next API call uses new permissions)
□ All writes audit logged
□ Super Admin role permissions locked (403 on edit attempt)
□ Internal role edit blocked (403)
□ Responsive (desktop + tablet)
□ Empty states shown
□ Error states + retry
□ Loading skeletons
15. IMPLEMENTATION CHECKLIST
Backend
□ Add is_active column to roles table (if not present):
sql
ALTER TABLE roles ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;
□ Seed permission catalog (116 permissions across 25 modules — incl. #17, #18, #19, #20)
□ Seed default role_permissions for 9 system roles
□ GET /api/roles — list with filters + pagination
□ GET /api/roles/:id — detail with permissions + users count
□ POST /api/roles — create custom external role
□ PATCH /api/roles/:id — update name/description
□ PATCH /api/roles/:id/permissions — update permissions (diff-based + replace mode)
□ DELETE /api/roles/:id — delete custom role (if zero users)
□ PATCH /api/roles/:id/status — deactivate / reactivate
□ POST /api/roles/:id/clone — clone role
□ GET /api/roles/:id/permissions/diff — preview diff
□ GET /api/roles/:id/audit — role audit log
□ GET /api/permissions/catalog — module × action catalog
□ GET /api/roles/:id/users — assigned users (paginated)
□ Role editability validation (Super Admin lock, internal view-only)
□ Slug generation helper
□ Permission diff calculator
□ Warning generator for critical permission removals
□ Cache invalidation on permission change
□ Audit log integration for all writes
□ Transaction for clone (copy permissions)
Frontend
□ Roles list page (table + filters + pagination)
□ External / Internal role sectioning
□ Lock icons for locked roles
□ Eye icons for view-only roles
□ Add Role modal
□ Edit Role modal
□ Role Detail page with permission matrix grid
□ Matrix legend (V/C/U/D/A/As/E/Cfg)
□ Bulk assign / clear per action column
□ Diff preview component
□ Warnings display
□ Save Changes flow (diff → confirm → save)
□ Clone Role modal
□ Delete confirmation modal (case A + case B blocked)
□ Deactivate/Reactivate toggle
□ Assigned users section (paginated list)
□ Audit log section (paginated list)
□ Optimistic UI updates
□ Toast notifications
□ Loading skeletons
□ Empty states
□ Error states + retry
□ URL persistence (filters)
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #4

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-04-Roles-Permissions.md` naam se save karo
3. Coding agent ko de do

---

## ✅ Is File Mein Kya Covered Hai

| Section | Contents |
|---|---|
| Overview | Purpose + core principle |
| Prerequisites | Base tables + seeded data |
| Confirmed Decisions | All 13 decisions |
| Scope | IN + OUT |
| Role Ownership Matrix | Who can create/edit/delete what |
| Permission Catalog | 25 modules × actions (116 permissions, incl. #17–#20) + Role Matrix |
| DB Schema | Existing tables + `is_active` column |
| API Endpoints | 12 endpoints |
| API Details | Request/response examples for each |
| Frontend Screens | 6 screens with wireframes |
| Business Rules | 20 rules |
| Audit Events | All write actions |
| UI States | Loading, empty, error, success |
| Acceptance Criteria | 36 checklist items |
| Implementation Checklist | Backend + frontend tasks |

---
