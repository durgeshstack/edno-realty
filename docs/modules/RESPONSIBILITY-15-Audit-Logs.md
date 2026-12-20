 RESPONSIBILITY #15 — Audit Logs (Phase 1 — Minimal)

**Sequence:** #15  
**Role:** Super Admin (full) + City Admin (own city read) + Accountant (finance read)  
**Purpose:** Immutable record of critical actions — dispute resolution, compliance, security

**⚠️ Phase 1 Scope:** Minimal viable audit. Basic write logging + simple viewer + masking + immutability. Advanced features (retention, archival, alerts, compliance reports) → Phase 2.

---

## 1. OVERVIEW

Audit log ka core purpose **evidence hai** — kab kya hua, kisne kiya, kya change hua. Commission disputes, attribution disputes, GST/TDS compliance, security — sab ke liye required.

**Phase 1 mein:**
- Basic write logging (~20 critical events)
- Login history (already separate table)
- Export history (already separate table)
- Simple viewer (list + filters + detail modal)
- Sensitive data masking
- DB-level immutability
- Excel export

**Phase 2 mein add hoga:**
- Retention policy + archival (7 years)
- Monthly partitions
- Suspicious activity alerts
- Compliance reports
- Entity trail timeline
- Full-text search
- Diff highlights

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #4 Roles & Permissions complete — `audit.view`, `audit.export` permissions
- [ ] #2–#14 all modules complete (data sources for audit)
- [ ] `audit_logs` table exists (Phase 1 base table)
- [ ] `login_history` table exists (from #1)
- [ ] `report_export_history` table exists (from #14)
- [ ] `impersonation_sessions` + builder + partner impersonation tables exist (from #5–#8)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | Events logged | **All writes + exports** |
| Q1a | Sensitive reads | **Log KYC docs + bank details view** |
| Q2 | Access | **RBAC** (`audit.view`, `audit.export`) |
| Q3 | Retention | **Phase 2** (7 years policy) |
| Q4 | Filters | Standard (date, user, entity, action, IP) |
| Q4a | Full-text search | **Phase 2** |
| Q5 | Diff view | **Field-by-field old vs new** (simple) |
| Q5a | Sensitive masking | **Mask** (password, bank, PAN) |
| Q6 | Export | **Excel only** (Phase 1); PDF Phase 2 |
| Q7 | Suspicious alerts | **Phase 2** |
| Q8 | Login history | **Separate view** (own table) |
| Q9 | Impersonation audit | **Separate report** (Phase 2); basic logging Phase 1 |
| Q10 | Entity trail | **Phase 2** (simple filter Phase 1) |
| Q11 | Viewer UI | **Table + detail modal** |
| Q12 | Immutability | **DB trigger + app validation** |
| Q13 | Volume optimization | **Phase 2** (no partitions yet) |
| Q14 | Compliance reports | **Phase 2** |
| Q15 | Sensitive masking | **Standard rules** (Section 6) |
| Q16 | API | **Main + helpers** |
| Q17 | Related tables | **Hybrid** — main audit + separate views |
| Q18 | Pagination | **50/page, newest first** |
| Q19 | Bulk actions | **No** (read-only + standard export) |
| Q20 | Dashboard widget | **Phase 2** |

---

## 4. SCOPE

### ✅ IN SCOPE (Phase 1)

- **`audit_logs` table** — logging engine
- **~20 critical event types** logged (Section 5)
- **App-level logging helper** — `logAudit()` function
- **DB-level immutability** — no UPDATE/DELETE from app
- **Sensitive data masking** — password, bank, PAN, tokens
- **Audit Logs viewer** — list + filters + pagination
- **Detail modal** — old vs new field-by-field view
- **Login History viewer** — separate page
- **Export History viewer** — separate page
- **Excel export** — filtered audit logs
- **Entity trail filter** — filter by entity_type + entity_id
- **User trail filter** — filter by user
- **Impersonation logging** — via `impersonator_id` field
- **RBAC permissions** — `audit.view`, `audit.export`

### ❌ OUT OF SCOPE (Phase 2)

- Retention policy + archival (7 years)
- Monthly partitions
- Suspicious activity alerts (email + in-app)
- Compliance reports (6 types)
- Entity trail timeline (visual)
- Full-text search
- Diff highlights (color-coded)
- Impersonation dedicated report
- Dashboard widgets
- PDF export
- Bulk export
- Custom retention config

---

## 5. EVENTS LOGGED (Phase 1 — ~20 Critical Events)

### Auth Events
| Event | entity_type | action |
|---|---|---|
| Login success | `auth` | `login_success` |
| Login failed | `auth` | `login_failed` |
| Logout | `auth` | `logout` |
| Password change | `user` | `password_change` |
| Password reset | `user` | `password_reset` |

### User Management
| Event | entity_type | action |
|---|---|---|
| User created | `user` | `create` |
| User updated | `user` | `update` |
| User status changed | `user` | `status_change` |
| User deleted | `user` | `delete` |
| Force logout | `user` | `force_logout` |
| Invite sent | `user` | `invite_sent` |
| Invite completed | `user` | `invite_completed` |

### City Management
| Event | entity_type | action |
|---|---|---|
| City created | `city` | `create` |
| City updated | `city` | `update` |
| City deleted | `city` | `delete` |
| City admin assigned | `city` | `assign_admin` |
| City admin reassigned | `city` | `reassign_admin` |

### Builder
| Event | entity_type | action |
|---|---|---|
| Builder onboarded | `builder` | `create` |
| Builder updated | `builder` | `update` |
| Builder status changed | `builder` | `status_change` |
| Builder deleted | `builder` | `delete` |
| Agreement uploaded | `builder` | `agreement_uploaded` |
| City mapping added/removed | `builder` | `city_added` / `city_removed` |

### Partner
| Event | entity_type | action |
|---|---|---|
| Partner registered | `partner` | `register` |
| Partner approved | `partner` | `approve` |
| Partner rejected | `partner` | `reject` |
| Partner updated | `partner` | `update` |
| Partner status changed | `partner` | `status_change` |
| Partner deleted | `partner` | `delete` |
| City mapping added/removed | `partner` | `city_added` / `city_removed` |
| Referral code changed | `partner` | `referral_code_change` |

### Project
| Event | entity_type | action |
|---|---|---|
| Project submitted | `project` | `submit` |
| Project approved | `project` | `approve` |
| Project rejected | `project` | `reject` |
| Project unpublished | `project` | `unpublish` |
| Project archived | `project` | `archive` |

### Unit / Inventory
| Event | entity_type | action |
|---|---|---|
| Unit verified | `unit` | `verify` |
| Unit rejected | `unit` | `reject` |
| Unit price changed | `unit` | `price_change` |
| Unit status changed | `unit` | `status_change` |
| Unit created (via verify) | `unit` | `create` |
| Unit removed | `unit` | `delete` |

### Booking
| Event | entity_type | action |
|---|---|---|
| Booking created | `booking` | `create` |
| Booking edited | `booking` | `update` |
| Builder confirmed | `booking` | `builder_confirm` |
| Builder rejected | `booking` | `builder_reject` |
| CRM verified | `booking` | `crm_verify` |
| CRM rejected | `booking` | `crm_reject` |
| Booking confirmed | `booking` | `confirm` |
| Booking cancelled | `booking` | `cancel` |
| Booking auto-cancelled | `booking` | `auto_cancel` |

### Commission
| Event | entity_type | action |
|---|---|---|
| Commission rule created | `commission_rule` | `create` |
| Commission rule updated | `commission_rule` | `update` |
| Commission rule deactivated | `commission_rule` | `deactivate` |
| Commission rule cloned | `commission_rule` | `clone` |
| Campaign bonus created | `campaign_bonus` | `create` |
| Campaign bonus updated | `campaign_bonus` | `update` |
| Campaign bonus deactivated | `campaign_bonus` | `deactivate` |
| Partner commission calculated | `partner_commission` | `create` |
| Quarterly true-up calculated | `quarterly_true_up` | `create` |

### Financial
| Event | entity_type | action |
|---|---|---|
| Builder commission created | `builder_commission` | `create` |
| Builder commission received | `builder_commission` | `receive` |
| Builder commission reversed | `builder_commission` | `reverse` |
| Partner payout requested | `partner_payout` | `request` |
| Partner payout approved | `partner_payout` | `approve` |
| Partner payout paid | `partner_payout` | `pay` |
| Partner payout cancelled | `partner_payout` | `cancel` |
| Clawback created | `commission_clawback` | `create` |
| Clawback applied | `commission_clawback` | `apply` |
| Transaction posted | `transaction` | `create` |
| Transaction reversed | `transaction` | `reverse` |

### Settings & Config
| Event | entity_type | action |
|---|---|---|
| Settings updated | `setting` | `update` |
| Role created | `role` | `create` |
| Role updated | `role` | `update` |
| Role permissions changed | `role` | `permission_update` |
| Role deleted | `role` | `delete` |

### Impersonation
| Event | entity_type | action |
|---|---|---|
| Impersonation started | `impersonation` | `start` |
| Impersonation ended | `impersonation` | `end` |
| Action during impersonation | varies | varies (with `impersonator_id` set) |

### Exports
| Event | entity_type | action |
|---|---|---|
| Report exported | `report_export` | `export` |
| Audit log exported | `audit_log` | `export` |

### Sensitive Data Views (Q1a)
| Event | entity_type | action |
|---|---|---|
| KYC documents viewed | `partner` / `builder` | `kyc_viewed` |
| Bank details viewed | `partner` / `builder` | `bank_details_viewed` |

**Note:** Sensitive reads logged only for KYC docs + bank details. Other reads (lead view, booking view) NOT logged (would be too heavy).

---

## 6. DATABASE SCHEMA

### 6.1 `audit_logs` (already exists — confirm schema)

```sql
CREATE TABLE audit_logs (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_type       VARCHAR(30) NOT NULL,           -- user | builder | partner | customer | system
    user_id         BIGINT,                          -- FK to respective table
    entity_type     VARCHAR(50) NOT NULL,           -- booking | lead | user | city | ...
    entity_id       BIGINT NOT NULL,
    action          VARCHAR(50) NOT NULL,           -- create | update | delete | approve | ...
    old_value       JSONB,                          -- previous state (masked)
    new_value       JSONB,                          -- new state (masked)
    ip_address      VARCHAR(45),
    user_agent      TEXT,
    impersonator_id BIGINT REFERENCES users(id),    -- who impersonated (if action during impersonation)
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes (essential for Phase 1)
CREATE INDEX idx_audit_created  ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_entity   ON audit_logs(entity_type, entity_id);
CREATE INDEX idx_audit_user     ON audit_logs(user_type, user_id);
CREATE INDEX idx_audit_action   ON audit_logs(action);
CREATE INDEX idx_audit_impersonator ON audit_logs(impersonator_id) WHERE impersonator_id IS NOT NULL;
No schema changes needed — table exists from Phase 1.

6.2 Immutability — DB Level
sql
-- Prevent UPDATE/DELETE from app user
REVOKE UPDATE, DELETE ON audit_logs FROM app_user;

-- Or via trigger (if using superuser)
CREATE OR REPLACE FUNCTION prevent_audit_modification()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'audit_logs is immutable. Cannot % %.', TG_OP, TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();
Result: No one (including app) can modify audit logs. Corrections = new audit entries.

6.3 login_history (from #1 — confirm)
sql
CREATE TABLE login_history (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_type       VARCHAR(30) NOT NULL,           -- user | builder | partner | customer
    user_id         BIGINT NOT NULL,
    ip_address      VARCHAR(45),
    user_agent      TEXT,
    status          VARCHAR(20) NOT NULL,           -- success | failed
    failure_reason  VARCHAR(100),                   -- bad_password | otp_invalid | locked | inactive
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_login_user ON login_history(user_type, user_id, created_at DESC);
CREATE INDEX idx_login_status ON login_history(status);
No changes needed.

6.4 report_export_history (from #14 — confirm)
Already exists. No changes needed.

7. LOGGING HELPER (App-Level)
Centralized logAudit() Function
typescript
// utils/auditLogger.ts
interface AuditLogParams {
  user_type: 'user' | 'builder' | 'partner' | 'customer' | 'system';
  user_id?: number;
  entity_type: string;
  entity_id: number;
  action: string;
  old_value?: object | null;
  new_value?: object | null;
  ip_address?: string;
  user_agent?: string;
  impersonator_id?: number;
}

async function logAudit(params: AuditLogParams): Promise<void> {
  try {
    const masked_old = params.old_value ? maskSensitiveData(params.old_value) : null;
    const masked_new = params.new_value ? maskSensitiveData(params.new_value) : null;
    
    await db.insert('audit_logs', {
      user_type: params.user_type,
      user_id: params.user_id,
      entity_type: params.entity_type,
      entity_id: params.entity_id,
      action: params.action,
      old_value: masked_old,
      new_value: masked_new,
      ip_address: params.ip_address,
      user_agent: params.user_agent,
      impersonator_id: params.impersonator_id,
    });
  } catch (error) {
    // Don't break main flow if audit fails
    logger.error('Audit log failed', { error, params });
  }
}
Usage in Every Controller
typescript
// Example: bookingController.confirm
async function confirmBooking(req, res) {
  const booking = await bookingService.confirm(req.params.id, req.user.id);
  
  await logAudit({
    user_type: 'user',
    user_id: req.user.id,
    entity_type: 'booking',
    entity_id: booking.id,
    action: 'confirm',
    old_value: { status: 'builder_confirmed' },
    new_value: { status: 'confirmed' },
    ip_address: req.ip,
    user_agent: req.headers['user-agent'],
    impersonator_id: req.impersonatorId,  // from impersonation middleware
  });
  
  res.json(booking);
}
Middleware Helper — Auto-inject from request
typescript
// middleware/auditHelper.ts
export function extractAuditContext(req): Partial<AuditLogParams> {
  return {
    ip_address: req.ip,
    user_agent: req.headers['user-agent'],
    user_type: 'user',
    user_id: req.user?.id,
    impersonator_id: req.impersonatorId,
  };
}
8. SENSITIVE DATA MASKING
Masking Rules
Field	Masking	Example
password_hash	***REDACTED***	—
twofa_secret	***REDACTED***	—
token_hash	***REDACTED***	—
otp_hash	***REDACTED***	—
api_key	***REDACTED***	—
bank_account_number	Last 4 only	XXXX1234
aadhaar_number	Last 4 only	XXXX1234
pan	Partial	XXXCE1234X
gstin	Partial	XXAXXXXX123X
mobile	Full (not sensitive)	9876543210
email	Full (not sensitive)	rahul@example.com
maskSensitiveData() Function
typescript
// utils/maskSensitiveData.ts
const REDACTED_FIELDS = [
  'password_hash', 'twofa_secret', 'token_hash', 'otp_hash', 'api_key',
];

const PARTIAL_MASK_FIELDS = [
  'bank_account_number', 'aadhaar_number',
];

const PARTIAL_MASK_MIDDLE_FIELDS = [
  'pan', 'gstin',
];

function maskSensitiveData(obj: object): object {
  if (!obj || typeof obj !== 'object') return obj;
  
  const masked: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (REDACTED_FIELDS.includes(key)) {
      masked[key] = '***REDACTED***';
    } else if (PARTIAL_MASK_FIELDS.includes(key) && typeof value === 'string' && value.length >= 4) {
      masked[key] = 'X'.repeat(value.length - 4) + value.slice(-4);
    } else if (PARTIAL_MASK_MIDDLE_FIELDS.includes(key) && typeof value === 'string' && value.length >= 4) {
      // Show first 3 + last 3, mask middle
      masked[key] = value.slice(0, 3) + 'X'.repeat(value.length - 6) + value.slice(-3);
    } else if (typeof value === 'object' && value !== null) {
      masked[key] = maskSensitiveData(value);  // Recursive
    } else {
      masked[key] = value;
    }
  }
  
  return masked;
}
Example — What's Stored in Audit Log
User created with password:

json
{
  "old_value": null,
  "new_value": {
    "id": 10,
    "first_name": "Rajesh",
    "email": "rajesh@company.com",
    "password_hash": "***REDACTED***",
    "mobile": "9876543210"
  }
}
Partner bank details updated:

json
{
  "old_value": {
    "bank_account_number": "XXXX1234",
    "bank_ifsc": "HDFC0001234"
  },
  "new_value": {
    "bank_account_number": "XXXX5678",
    "bank_ifsc": "HDFC0001234"
  }
}
9. API ENDPOINTS
9.1 Audit Logs (Main)
#	Method	Endpoint	Purpose
1	GET	/api/audit-logs	List with filters + pagination
2	GET	/api/audit-logs/:id	Detail (old vs new)
3	GET	/api/audit-logs/export	Excel export
9.2 Helper Endpoints
#	Method	Endpoint	Purpose
4	GET	/api/audit-logs/entity/:entityType/:entityId	Entity trail
5	GET	/api/audit-logs/user/:userType/:userId	User trail
9.3 Login History
#	Method	Endpoint	Purpose
6	GET	/api/login-history	List (filtered)
7	GET	/api/login-history/export	Excel export
9.4 Export History
#	Method	Endpoint	Purpose
8	GET	/api/report-export-history	List (from #14)
9	GET	/api/report-export-history/export	Excel export
10. API DETAILS
10.1 GET /api/audit-logs — List
Query params:

text
?search=BOOK-2026-0001              (optional — entity description, entity_id, user name)
&date_from=2026-12-01               (optional — default: last 7 days)
&date_to=2026-12-31                 (optional — default: today)
&user_type=user|builder|partner|customer|system|all
&user_id=8                          (optional)
&entity_type=booking|lead|user|city|builder|partner|project|unit|...
&entity_id=500                      (optional)
&action=create|update|delete|approve|cancel|...
&ip_address=1.2.3.4                 (optional)
&impersonation_only=false           (optional — show only actions with impersonator_id)
&page=1                             (default 1)
&limit=50                           (default 50, max 100)
&sort_by=created_at                 (created_at | action)
&sort_order=desc                    (default desc — newest first)
Role scoping:

Super Admin: All logs

City Admin: Logs where entity belongs to own city (auto-filter)

Accountant: Finance-related logs only (entity_type IN ('booking','partner_commission','builder_commission','partner_payout','transaction','commission_clawback','quarterly_true_up'))

Response:

json
{
  "data": [
    {
      "id": 5001,
      "user_type": "user",
      "user": { "id": 8, "name": "Amit Kumar" },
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
      "user": { "id": 1, "name": "Super Admin" },
      "entity_type": "booking",
      "entity_id": 100,
      "entity_label": "BOOK-2026-0001",
      "action": "crm_verify",
      "ip_address": "1.2.3.4",
      "impersonator": { "id": 1, "name": "Super Admin" },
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
    "date_from": "2026-12-14",
    "date_to": "2026-12-20",
    "user_type": "all",
    "entity_type": null,
    "action": null
  }
}
10.2 GET /api/audit-logs/:id — Detail
Response:

json
{
  "id": 5001,
  "user_type": "user",
  "user": {
    "id": 8,
    "employee_code": "EMP0008",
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
  "user_link": "/admin/users/8"
}
Notes:

diff array computed server-side — field-by-field changes

entity_link and user_link — drill-down navigation

Masked sensitive data in old_value / new_value

10.3 GET /api/audit-logs/entity/:entityType/:entityId
Purpose: All actions on a specific entity (e.g., all booking BOOK-2026-0001 actions)

Response:

json
{
  "entity_type": "booking",
  "entity_id": 100,
  "entity_label": "BOOK-2026-0001",
  "total_actions": 8,
  "entries": [
    {
      "id": 5001,
      "action": "confirm",
      "user": { "id": 8, "name": "Amit Kumar" },
      "created_at": "2026-12-20T16:00:00Z",
      "summary": "Status: builder_confirmed → confirmed"
    },
    {
      "id": 5000,
      "action": "crm_verify",
      "user": { "id": 1, "name": "Super Admin" },
      "created_at": "2026-12-20T15:00:00Z",
      "summary": "CRM verified booking"
    },
    {
      "id": 4999,
      "action": "builder_confirm",
      "user_type": "builder",
      "user": { "id": 1, "name": "ABC Developers" },
      "created_at": "2026-12-20T14:00:00Z",
      "summary": "Builder confirmed booking"
    }
    // ... earlier entries
  ]
}
Note: Chronological (oldest → newest) for entity trail view. Limited to 100 entries (no pagination for entity trail — Phase 1).

10.4 GET /api/audit-logs/user/:userType/:userId
Purpose: All actions by a specific user

Response:

json
{
  "user_type": "user",
  "user_id": 8,
  "user_name": "Amit Kumar",
  "total_actions": 156,
  "entries": [
    {
      "id": 5001,
      "entity_type": "booking",
      "entity_id": 100,
      "action": "confirm",
      "created_at": "2026-12-20T16:00:00Z"
    }
    // ... paginated
  ],
  "pagination": { "current_page": 1, "per_page": 50, "total": 156, "total_pages": 4 }
}
10.5 GET /api/audit-logs/export
Query params: same as list + format=excel (Phase 1 only Excel)

Response:

Excel file download

Filename: AuditLogs_2026-12-20.xlsx

Sheet 1: Metadata (filters applied, generated at)

Sheet 2: Data (all matching rows, paginated up to 100k)

Columns: ID, Date/Time, User Type, User, Entity Type, Entity, Action, IP, Impersonator, Summary

Limit: 100,000 rows max (consistent with #14)

10.6 GET /api/login-history
Query params:

text
?search=rajesh                        (user name, email)
&user_type=user|builder|partner|customer|all
&user_id=8
&status=success|failed|all
&failure_reason=bad_password|otp_invalid|locked|inactive
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=50
Role scoping: Super Admin sees all; others see own only.

Response:

json
{
  "data": [
    {
      "id": 1000,
      "user_type": "user",
      "user": { "id": 8, "name": "Amit Kumar", "email": "amit@company.com" },
      "ip_address": "1.2.3.4",
      "user_agent": "Chrome on macOS",
      "status": "success",
      "failure_reason": null,
      "created_at": "2026-12-20T09:00:00Z"
    },
    {
      "id": 999,
      "user_type": "user",
      "user": { "id": 8, "name": "Amit Kumar" },
      "ip_address": "1.2.3.4",
      "status": "failed",
      "failure_reason": "bad_password",
      "created_at": "2026-12-20T08:59:30Z"
    }
  ],
  "pagination": { ... }
}
10.7 GET /api/report-export-history
(Already defined in #14 — same endpoint)

11. FRONTEND SCREENS
11.1 Audit Logs Page
URL: /admin/audit-logs

text
┌──────────────────────────────────────────────────────────────┐
│  Audit Logs                                    [Export ▾]    │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Date Range ▾] [User Type ▾] [Entity ▾]     │
│  [Action ▾] [IP] [Impersonation ☐]                           │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────┬─────────────┬────────────┬────────┬──────┐│
│  │Date/Time     │User         │Entity      │Action  │IP    ││
│  ├──────────────┼─────────────┼────────────┼────────┼──────┤│
│  │Dec 20 16:00  │Amit Kumar   │BOOK-0001   │confirm │1.2.3 ││
│  │Dec 20 15:00  │Super Admin 👁│BOOK-0001  │crm_ver │1.2.3 ││
│  │Dec 20 14:00  │ABC Dev(Bld) │BOOK-0001   │bld_cnf │1.2.3 ││
│  │Dec 20 10:00  │Rahul (CA)   │Jaipur      │update  │1.2.3 ││
│  └──────────────┴─────────────┴────────────┴────────┴──────┘│
│                                                              │
│  ◀ 1 2 3 4 5 ▶   Showing 1–50 of 234    50 per page ▾     │
└──────────────────────────────────────────────────────────────┘
Row click → Detail modal

Features:

Filters: search, date range, user type, entity type, entity ID, action, IP

Impersonation filter (checkbox — show only impersonated actions)

Pagination (50 per page)

Export button (Excel)

Special indicators:

👁 icon for impersonated actions

Builder/Partner badge for external actors

11.2 Audit Detail Modal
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
│  [View Booking →]  [View User →]  [Entity Trail]│
└──────────────────────────────────────────────────┘
Features:

Field-by-field diff table

Related links (view entity, view user)

"Entity Trail" button → opens entity trail view

11.3 Entity Trail View
URL: /admin/audit-logs/entity/booking/100

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Entity Trail · BOOK-2026-0001                      │
├──────────────────────────────────────────────────────────────┤
│  BOOKING: Rahul Sharma · Green Valley · A-101                │
│  Total actions: 8                                             │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────────┐      │
│  │ Dec 12 · 10:00 · Amit Kumar · create                │      │
│  │ Created booking (amount ₹2L)                         │      │
│  ├────────────────────────────────────────────────────┤      │
│  │ Dec 12 · 10:15 · Amit Kumar · update                │      │
│  │ Updated booking_amount: 2L → 2.5L                    │      │
│  ├────────────────────────────────────────────────────┤      │
│  │ Dec 13 · 14:00 · ABC Developers · builder_confirm   │      │
│  │ Builder confirmed booking                           │      │
│  ├────────────────────────────────────────────────────┤      │
│  │ Dec 14 · 16:00 · Super Admin 👁 · crm_verify       │      │
│  │ CRM verified booking (impersonated)                 │      │
│  └────────────────────────────────────────────────────┘      │
└──────────────────────────────────────────────────────────────┘
Features:

Chronological list (oldest first)

Compact view — one line per event

Summary text auto-generated

Click entry → detail modal

11.4 Login History Page
URL: /admin/login-history

text
┌──────────────────────────────────────────────────────────────┐
│  Login History                                 [Export ▾]    │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [User Type ▾] [Status ▾] [Date Range ▾]     │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────┬─────────────┬──────┬──────────┬──────────┐│
│  │Date/Time     │User         │Status│IP        │Reason    ││
│  ├──────────────┼─────────────┼──────┼──────────┼──────────┤│
│  │Dec 20 09:00  │Amit Kumar   │ 🟢   │1.2.3.4   │—         ││
│  │Dec 20 08:59  │Amit Kumar   │ 🔴   │1.2.3.4   │bad_pass  ││
│  │Dec 19 15:00  │Rajesh (Acc) │ 🟢   │1.2.3.5   │—         ││
│  └──────────────┴─────────────┴──────┴──────────┴──────────┘│
└──────────────────────────────────────────────────────────────┘
11.5 Export History Page
(From #14 — same page)

URL: /admin/export-history

12. BUSINESS RULES
#	Rule	Enforcement
BR-1	Audit logs immutable — no UPDATE/DELETE	DB trigger + REVOKE
BR-2	All critical writes logged	logAudit() in controllers
BR-3	Exports logged	report_export_history + audit
BR-4	Sensitive data masked before storage	maskSensitiveData()
BR-5	Password hashes never in audit log	***REDACTED***
BR-6	Bank account partial mask	XXXX1234
BR-7	PAN/GSTIN partial mask	XXXCE1234X
BR-8	Login attempts logged (success/fail)	login_history
BR-9	Impersonated actions get impersonator_id	Middleware
BR-10	RBAC enforced (audit.view, audit.export)	Backend
BR-11	City Admin — own city logs only	Backend scope filter
BR-12	Accountant — finance logs only	Backend scope filter
BR-13	Date range default: last 7 days	Backend
BR-14	Pagination: 50/page default, max 100	Validation
BR-15	Sort: newest first (DESC)	Backend
BR-16	Export: Excel only (Phase 1)	Backend
BR-17	Export limit: 100,000 rows	Validation
BR-18	Entity trail: chronological (oldest → newest)	Backend
BR-19	Entity trail: max 100 entries	Backend
BR-20	Sensitive read logging (KYC, bank)	Backend
BR-21	Audit log failures don't break main flow	Try/catch + logger
BR-22	Search supports entity_id, description	Query builder
BR-23	Impersonation filter works	impersonator_id IS NOT NULL
BR-24	Currency: INR (₹)	Format
BR-25	Timezone: IST	Display
13. AUDIT LOG EVENTS (Meta)
For audit log exports:

Event	entity_type	action
Audit log exported	audit_log	export
Login history exported	login_history	export
Export history exported	report_export_history	export
14. UI STATES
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
Error states
API error → toast + retry

Forbidden (403) → "You don't have access to this audit log"

Export limit exceeded → modal with message

Success states
Export started → toast "Exporting..."

Export complete → auto-download + toast

15. ACCEPTANCE CRITERIA
Audit Logs
□ Audit logs list loads with filters + pagination
□ Filters work: search, date range, user type, entity, action, IP
□ Impersonation filter works (shows only impersonated actions)
□ Pagination: 50/page, newest first
□ Role scoping: Super Admin sees all; City Admin own city; Accountant finance only
□ Click row → detail modal opens
□ Detail modal shows: user, entity, action, old/new diff, IP, user agent
□ Diff table field-by-field — correct old/new values
□ Sensitive data masked in old/new
□ Related links work (view entity, view user, entity trail)
□ Entity trail view works (chronological)
□ User trail view works (paginated)
□ Impersonated actions show 👁 icon
□ Export to Excel works (100k limit)
□ Export logged to report_export_history
Login History
□ Login history page loads
□ Filters work (user, status, date, reason)
□ Shows success/fail with reason
□ Role scoping (own only unless admin)
□ Export works
Export History
□ Export history page loads (from #14)
□ All exports from #14 visible
□ Filters work
Logging (Write Side)
□ Critical writes trigger logAudit()
□ Booking confirm logged
□ Partner approve logged
□ City create logged
□ Project approve logged
□ Payout paid logged
□ Impersonation actions get impersonator_id
□ Login success/fail logged to login_history
□ Export logged to report_export_history
□ KYC/bank details view logged (sensitive read)
Immutability
□ DB trigger prevents UPDATE/DELETE
□ App has no edit/delete endpoint
□ Attempting UPDATE/DELETE → error
Masking
□ password_hash → ***REDACTED***
□ bank_account_number → XXXX1234
□ pan → XXXCE1234X
□ twofa_secret → ***REDACTED***
□ Recursive masking for nested objects
General
□ RBAC enforced on all endpoints
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
16. IMPLEMENTATION CHECKLIST
Backend
□ Verify audit_logs table exists (Phase 1)
□ Add DB trigger for immutability
□ Add REVOKE UPDATE, DELETE for app user
□ Create logAudit() helper function
□ Create maskSensitiveData() helper
□ Integrate logAudit() in all critical controllers (~20 events)
□ Add audit context extraction middleware
□ GET /api/audit-logs — list + filters
□ GET /api/audit-logs/:id — detail with diff
□ GET /api/audit-logs/export — Excel
□ GET /api/audit-logs/entity/:type/:id — entity trail
□ GET /api/audit-logs/user/:type/:id — user trail
□ GET /api/login-history — list + filters
□ GET /api/login-history/export — Excel
□ GET /api/report-export-history/export — Excel (from #14)
□ Role scoping middleware (city/accountant filters)
□ Diff calculator (old vs new)
□ Entity label resolver (BOOK-2026-0001, etc.)
□ Search query builder (description, entity_id)
□ Sensitive read logging (KYC/bank view)
Frontend
□ Audit Logs page
□ Filter bar (search, date, user type, entity, action, IP)
□ Impersonation toggle
□ Table (50/page)
□ Pagination
□ Detail modal (with diff table)
□ Related links (entity, user, trail)
□ Entity trail page
□ User trail page
□ Login History page
□ Login History filters
□ Export dropdown (Excel)
□ Impersonation 👁 indicator
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
Middleware
□ Audit context injection (ip, user agent, impersonator)
□ Role scope filter (city/accountant)
17. PHASE 2 — FUTURE
Ye Phase 1 mein skip — Phase 2 mein add hoga:

Feature	When to Add
Retention policy (7 years)	After 1 year of data
Monthly partitions	When audit_logs > 1M rows
Archive table (2-7 years)	After 2 years
S3 Glacier archive (7+)	After 7 years
Suspicious activity alerts	When team grows / manual monitoring hard
Compliance reports (6 types)	When CA asks
Entity trail timeline (visual)	Nice-to-have
Full-text search	When volume is high
Diff highlights (color)	Nice-to-have
Impersonation dedicated report	When audit requests
PDF export	For formal compliance reports
Bulk export (select rows)	Nice-to-have
Dashboard widget	For exec visibility
18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #15

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-15-Audit-Logs.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Phase 1 | Phase 2 |
|---|---|---|
| **Events logged** | ~20 critical + exports | More granular |
| **Immutability** | DB trigger + REVOKE | — |
| **Masking** | Password, bank, PAN | — |
| **Viewer** | List + filters + modal | + Timeline, highlights |
| **Search** | Basic (entity, user, action) | + Full-text |
| **Export** | Excel only | + PDF |
| **Retention** | — | 7 years + archive |
| **Partitions** | — | Monthly |
| **Alerts** | — | Suspicious activity |
| **Compliance reports** | — | 6 types |
| **Entity trail** | Chronological list | Visual timeline |
| **Impersonation** | Basic logging | Dedicated report |
| **Dashboard widget** | — | Exec summary |

**Effort: ~3-4 days**

---

