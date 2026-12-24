# RESPONSIBILITY #7 — Builder Onboarding (Super Admin)

**Sequence:** #7  
**Role:** Super Admin  
**Depends on:** #1 Auth, #3 Cities setup, #4 Roles & Permissions  
**Blocks:** #9 Project Approval, #10 Inventory Verification, all downstream builder-dependent modules

---

## 1. OVERVIEW

Super Admin external **builder companies** ko onboard karta hai — invite-based flow ke through. Builder Owner apna password khud set karta hai, 2FA setup karta hai, phir Builder Portal access milta hai.

**Key architectural principle:** Builder is **NOT a user** in `users` table. Builder is a **separate entity** in `builders` table. Builder has **single login** (Owner only per D-02) — own portal access. No role-based permissions (unlike internal users).

Super Admin:
- Builder company onboard karta hai (invite-based)
- Agreement document upload/update karta hai (optional)
- Builder ko multiple cities se map karta hai
- Builder list filter/manage karta hai
- Deactivate/delete (with block rules)
- Impersonate (support/debugging)
- Excel export

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #3 Cities setup complete — at least 1 city active
- [ ] #5 City Admin Creation complete — `user_invite_tokens`, `user_backup_codes`, `impersonation_sessions` tables exist
- [ ] Phase 1 base tables: `builders`, `builder_city_mappings`, `projects`, `units`, `bookings`, `audit_logs`
- [ ] New tables created (Section 6): `builder_invite_tokens`, `builder_backup_codes`, `builder_impersonation_sessions`
- [ ] Email service (SMTP/SES) configured
- [ ] S3 / file storage configured (for agreement document)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | Creation flow | **Invite-based** — Builder Owner sets own password |
| Q2 | Invite validity | **Configurable**, default **48h**, single-use |
| Q3 | City mapping | **D — Multiple cities**; optional at create, add/remove later |
| Q4 | 2FA | **Mandatory** — via invite flow (high-value single login) |
| Q5a | Agreement doc at create | **Optional** — can add/update later |
| Q5b | Login email vs contact email | **Separate fields**; user can enter same email in both (no cross-field uniqueness) |
| Q6 | RERA verification | **C — Store only** — no verification flow (RERA formats vary state-wise) |
| Q7 | Impersonation | **A — Allowed** — same rules as #5/#6 |
| Q8 | Password reset | **A — Forgot-password flow** (Builder Portal) — no Super Admin direct reset |
| Q9a | Deactivate → projects | **A — Auto-archive** published projects; existing bookings unaffected |
| Q10 | Delete block rules | Block if: **any published project** OR **any active booking** |
| Q11 | Agreement document | **B — Upload optional at create**, can add/update later (S3 storage) |
| Q12 | List filters / columns | As specified (Section 9.1) |
| Q13 | Export | **Excel only** |
| Q14 | Bulk onboarding | **No** — one-by-one only |
| Q15 | Audit | **All writes logged** |
| Q16 | City mapping flow | **C — Optional at create**, manage from detail page |
| Q17 | Status → active flow | **A — Auto-activate** after invite completes |
| Q18 | Login email vs contact email | **Separate** — but user can enter same email in both (no cross-field uniqueness) |

---

## 4. SCOPE

### ✅ IN SCOPE

- Builder list (filter + pagination)
- Create Builder (invite-based) — full company details
- Invite email with login URL + invite link + 2FA setup instructions
- Public builder invite flow (set password → 2FA setup → backup codes → complete)
- Edit Builder (name, type, GSTIN, PAN, RERA, contacts, login email)
- City mapping — add/remove cities (multiple)
- Agreement document — upload / update (S3)
- Deactivate / reactivate (auto-archive projects)
- Delete (soft, with block check)
- Resend invite
- Force logout (revoke Builder Portal sessions)
- Impersonation (Super Admin as Builder)
- Excel export
- Audit log for all writes

### ❌ OUT OF SCOPE

- Bulk onboarding — Phase 1 no
- RERA verification flow — store only
- Builder Portal — separate portal (Phase 2 or parallel work)
- Project creation — Responsibility #9 (Builder creates draft, Super Admin approves)
- Inventory management — Responsibility #10
- Booking confirmation — Responsibility #11 (builder confirms in own portal)
- HR / employee management for builder — not in scope (builder is single login)
- Multiple builder users — single login only (D-02)

---

## 5. BUILDER FIELDS

### Standard fields

| Field | Required | Notes |
|---|---|---|
| `builder_code` | ✅ | Auto-generated (`BLD0001`) |
| `name` | ✅ | Company name, 2–200 chars |
| `type` | ✅ | `national` \| `regional` \| `local` |
| `gstin` | ✅ | 15 chars, India format |
| `pan` | ✅ | 10 chars, India format |
| `rera_number` | ❌ | Optional — state-wise varies; no verification |
| `authorized_contact` | ✅ | Name — 2–100 chars |
| `contact_mobile` | ✅ | 10 digits |
| `contact_email` | ✅ | Valid format; **not unique** (can match login email) |
| `login_email` | ✅ | **Unique globally**; Builder Portal username |
| `password_hash` | — | `NULL` until invite completes |
| `twofa_enabled` | — | `true` after invite completes |
| `twofa_secret` | — | Set during invite flow (encrypted) |
| `agreement_document_url` | ❌ | Optional — S3 URL; can add later |
| `agreement_signed_at` | ❌ | Optional — set when agreement uploaded |
| `status` | ✅ | `pending_setup` → `active` → `suspended` \| `deactivated` \| `deleted` |
| `email_verified_at` | — | Set after invite completes |
| `onboarded_by` | ✅ | Super Admin |
| `created_by` | ✅ | Super Admin |
| `deleted_by` | — | Set on soft delete |

### GSTIN validation (lightweight)
Pattern: ^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$
Length: 15 chars

text

### PAN validation (lightweight)
Pattern: ^[A-Z]{5}[0-9]{4}[A-Z]{1}$
Length: 10 chars

text

### Email uniqueness rules

- `login_email` — **unique globally** across `builders` (excluding deleted)
- `contact_email` — **not unique** (informational); may equal `login_email`
- No cross-field validation between them

---

## 6. DATABASE SCHEMA

### ALTER `builders` table (for invite flow + 2FA)

```sql
-- Existing Phase 1 schema modifications
ALTER TABLE builders
    ALTER COLUMN password_hash DROP NOT NULL,           -- null until invite completes
    ALTER COLUMN status SET DEFAULT 'pending_setup',    -- new default
    ADD COLUMN twofa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN twofa_secret VARCHAR(255),
    ADD COLUMN deleted_by BIGINT REFERENCES users(id);

CREATE INDEX idx_builders_status   ON builders(status);
CREATE INDEX idx_builders_deleted  ON builders(deleted_at);
New table 1: builder_invite_tokens
sql
CREATE TABLE builder_invite_tokens (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    builder_id      BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
    token_hash      VARCHAR(255) NOT NULL,
    purpose         VARCHAR(30) NOT NULL DEFAULT 'account_setup',
    expires_at      TIMESTAMPTZ NOT NULL,
    used_at         TIMESTAMPTZ,
    created_by      BIGINT REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bit_builder    ON builder_invite_tokens(builder_id);
CREATE INDEX idx_bit_hash       ON builder_invite_tokens(token_hash);
CREATE INDEX idx_bit_purpose    ON builder_invite_tokens(purpose);
New table 2: builder_backup_codes
sql
CREATE TABLE builder_backup_codes (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    builder_id      BIGINT NOT NULL REFERENCES builders(id) ON DELETE CASCADE,
    code_hash       VARCHAR(255) NOT NULL,
    used_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bbc_builder   ON builder_backup_codes(builder_id);
CREATE INDEX idx_bbc_unused    ON builder_backup_codes(builder_id) WHERE used_at IS NULL;
New table 3: builder_impersonation_sessions
sql
CREATE TABLE builder_impersonation_sessions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    super_admin_id  BIGINT NOT NULL REFERENCES users(id),
    builder_id      BIGINT NOT NULL REFERENCES builders(id),
    mode            VARCHAR(20) NOT NULL DEFAULT 'read_only',  -- read_only | full_access
    token_hash      VARCHAR(255) NOT NULL,
    ip_address      VARCHAR(45),
    user_agent      TEXT,
    expires_at      TIMESTAMPTZ NOT NULL,  -- 30 min from start
    ended_at        TIMESTAMPTZ,
    ended_reason    VARCHAR(50),  -- manual | expired | error
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bis_super_admin ON builder_impersonation_sessions(super_admin_id);
CREATE INDEX idx_bis_builder     ON builder_impersonation_sessions(builder_id);
CREATE INDEX idx_bis_active      ON builder_impersonation_sessions(ended_at) WHERE ended_at IS NULL;
Audit log — reuse existing columns
audit_logs already has impersonator_id and impersonated_user_id from #5. For builder impersonation:

impersonator_id = Super Admin user ID

impersonated_user_id = NULL (builder is not a user)

Add a new column impersonated_builder_id for clarity:

sql
ALTER TABLE audit_logs
    ADD COLUMN impersonated_builder_id BIGINT REFERENCES builders(id);

CREATE INDEX idx_audit_imp_builder ON audit_logs(impersonated_builder_id) WHERE impersonated_builder_id IS NOT NULL;
builder_city_mappings — existing (from Phase 1)
No schema change. Used for multi-city mapping:

sql
-- Already exists
-- builder_id, city_id, status (active/suspended), created_by
CREATE INDEX idx_bcm_builder ON builder_city_mappings(builder_id);
CREATE INDEX idx_bcm_city    ON builder_city_mappings(city_id);
7. API ENDPOINTS
7.1 Builder Management (Super Admin)
#	Method	Endpoint	Purpose
1	GET	/api/builders	List (filter + pagination)
2	POST	/api/builders	Create + send invite
3	GET	/api/builders/:id	Detail
4	PATCH	/api/builders/:id	Update fields
5	PATCH	/api/builders/:id/status	Deactivate / reactivate / suspend
6	DELETE	/api/builders/:id	Soft delete
7	POST	/api/builders/:id/resend-invite	Resend invite
8	POST	/api/builders/:id/force-logout	Revoke all sessions
9	GET	/api/builders/export	Excel export
7.2 City Mapping
#	Method	Endpoint	Purpose
10	POST	/api/builders/:id/cities	Add city(ies) to builder
11	DELETE	/api/builders/:id/cities/:cityId	Remove city mapping
12	GET	/api/builders/:id/cities	List mapped cities
7.3 Agreement Document
#	Method	Endpoint	Purpose
13	POST	/api/builders/:id/agreement	Upload agreement (multipart)
14	DELETE	/api/builders/:id/agreement	Remove agreement
15	GET	/api/builders/:id/agreement	Get signed URL (download)
7.4 Impersonation
#	Method	Endpoint	Purpose
16	POST	/api/builder-impersonation/start	Start impersonation
17	POST	/api/builder-impersonation/end	End impersonation
18	GET	/api/builder-impersonation/active	Check active
7.5 Public Builder Invite Flow (no auth)
#	Method	Endpoint	Purpose
19	POST	/api/builder-invite/verify	Verify invite token
20	POST	/api/builder-invite/set-password	Set password → 2FA setup data
21	POST	/api/builder-invite/verify-2fa	Verify code → backup codes
22	POST	/api/builder-invite/complete	Finalize account
8. API DETAILS
8.1 GET /api/builders — List
Query params:

text
?search=abc                       (name, login_email, contact_email, contact_mobile)
&type=national|regional|local|all (optional, default all)
&city_id=1                        (optional — mapped builders)
&city_filter=mapped|unmapped|all  (optional)
&status=active|pending_setup|suspended|deactivated|all (default all)
&show_deleted=false               (default false)
&page=1                           (default 1)
&limit=20                         (default 20, max 100)
&sort_by=name                     (name | created_at | last_login_at)
&sort_order=asc
Response:

json
{
  "data": [
    {
      "id": 1,
      "builder_code": "BLD0001",
      "name": "ABC Developers",
      "type": "national",
      "gstin": "08AAACA1234A1Z5",
      "pan": "AAACA1234A",
      "rera_number": "RJ/RERA/2026/001",
      "authorized_contact": "Mr. Sharma",
      "contact_mobile": "9876543210",
      "contact_email": "info@abcdev.com",
      "login_email": "sharma@abcdev.com",
      "agreement_document_url": "https://s3.../agreement.pdf",
      "cities": [
        { "id": 1, "name": "Jaipur", "status": "active" },
        { "id": 2, "name": "Delhi", "status": "active" }
      ],
      "status": "active",
      "twofa_enabled": true,
      "projects_count": 3,
      "last_login_at": "2026-12-20T09:00:00Z",
      "created_at": "2026-12-01T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 12,
    "total_pages": 1
  },
  "filters": {
    "search": null,
    "type": "all",
    "city_id": null,
    "status": "all",
    "show_deleted": false
  }
}
8.2 POST /api/builders — Create + Send Invite
Request:

json
{
  "name": "ABC Developers",
  "type": "national",
  "gstin": "08AAACA1234A1Z5",
  "pan": "AAACA1234A",
  "rera_number": "RJ/RERA/2026/001",
  "authorized_contact": "Mr. Sharma",
  "contact_mobile": "9876543210",
  "contact_email": "info@abcdev.com",
  "login_email": "sharma@abcdev.com",
  "city_ids": [1, 2],               // optional — multiple cities
  "invite_expiry_hours": 48          // optional — default 48
}
Validation:

name — required, 2–200 chars

type — required, one of national, regional, local

gstin — required, 15 chars, GSTIN format

pan — required, 10 chars, PAN format

rera_number — optional (no verification)

authorized_contact — required, 2–100 chars

contact_mobile — required, 10 digits

contact_email — required, valid format (not unique)

login_email — required, valid format, unique in builders (excluding deleted)

city_ids — optional array of valid active city IDs; if provided, at least 1

invite_expiry_hours — optional, 24–168, default 48

On success:

Create builders row:

builder_code auto-generated (BLD####)

status = 'pending_setup'

password_hash = NULL

twofa_enabled = false

onboarded_by = current Super Admin

Create builder_city_mappings for each city_id (status = 'active')

Generate invite token (raw + hash) → builder_invite_tokens

Send invite email (Section 10)

Audit log

Success (201):

json
{
  "id": 1,
  "builder_code": "BLD0001",
  "name": "ABC Developers",
  "type": "national",
  "login_email": "sharma@abcdev.com",
  "status": "pending_setup",
  "cities": [
    { "id": 1, "name": "Jaipur" },
    { "id": 2, "name": "Delhi" }
  ],
  "invite": {
    "sent_to": "sharma@abcdev.com",
    "expires_at": "2026-12-22T10:00:00Z"
  },
  "created_at": "2026-12-20T10:00:00Z"
}
Errors:

400 — validation error

409 — duplicate login_email

400 — invalid city_id(s)

400 — invalid GSTIN / PAN format

8.3 GET /api/builders/:id — Detail
Response:

json
{
  "id": 1,
  "builder_code": "BLD0001",
  "name": "ABC Developers",
  "type": "national",
  "gstin": "08AAACA1234A1Z5",
  "pan": "AAACA1234A",
  "rera_number": "RJ/RERA/2026/001",
  "authorized_contact": "Mr. Sharma",
  "contact_mobile": "9876543210",
  "contact_email": "info@abcdev.com",
  "login_email": "sharma@abcdev.com",
  "agreement_document_url": "https://s3.../agreement.pdf",
  "agreement_signed_at": "2026-12-05T10:00:00Z",
  "cities": [
    { "id": 1, "name": "Jaipur", "state_code": "RJ", "status": "active" },
    { "id": 2, "name": "Delhi", "state_code": "DL", "status": "active" }
  ],
  "status": "active",
  "twofa_enabled": true,
  "email_verified_at": "2026-12-01T11:00:00Z",
  "last_login_at": "2026-12-20T09:00:00Z",
  "last_login_ip": "1.2.3.4",
  "projects_count": 3,
  "published_projects_count": 2,
  "onboarded_by": { "id": 1, "name": "Super Admin" },
  "created_at": "2026-12-01T10:00:00Z",
  "updated_at": "2026-12-20T09:00:00Z",
  "invite_status": {
    "sent_at": "2026-12-01T10:00:00Z",
    "completed_at": "2026-12-01T11:00:00Z",
    "resends": 0
  },
  "active_sessions": 1
}
8.4 PATCH /api/builders/:id — Update
Request:

json
{
  "name": "ABC Developers Pvt Ltd",
  "type": "national",
  "gstin": "08AAACA1234A1Z5",
  "pan": "AAACA1234A",
  "rera_number": "RJ/RERA/2026/001",
  "authorized_contact": "Mr. Sharma",
  "contact_mobile": "9876543210",
  "contact_email": "info@abcdev.com",
  "login_email": "sharma@abcdev.com"
}
Editable fields:

name, type, gstin, pan, rera_number, authorized_contact, contact_mobile, contact_email, login_email

If login_email changes → uniqueness check (excluding current builder)

Cannot change: builder_code, status (via separate endpoint)

Response (200): Updated builder object

8.5 PATCH /api/builders/:id/status — Change Status
Request:

json
{
  "status": "deactivated",       // active | inactive | suspended | deactivated
  "reason": "Agreement ended"    // optional
}
Status transition rules:

text
active → deactivated:
  - Auto-archive all published projects (projects.status = 'archived')
  - Revoke all builder sessions
  - Existing bookings unaffected (historical)

active → suspended:
  - Same as deactivate (auto-archive projects, revoke sessions)

active → inactive:
  - Same as deactivate (auto-archive projects, revoke sessions)

inactive/suspended/deactivated → active:
  - Always allowed (manual re-publish projects needed — not auto)

pending_setup → deactivated:
  - Allowed (if needed)
Block check for active → deactivate:

None — deactivate always allowed (projects auto-archive)

Success (200):

json
{
  "id": 1,
  "status": "deactivated",
  "projects_archived": 2,
  "sessions_revoked": 1,
  "updated_at": "2026-12-20T10:00:00Z"
}
8.6 DELETE /api/builders/:id — Soft Delete
Block check:

javascript
// Block if published projects exist
const publishedProjects = await countPublishedProjects(builderId);
if (publishedProjects > 0) {
  return 409 "Cannot delete: builder has published projects. Archive them first.";
}

// Block if active bookings exist
const activeBookings = await countActiveBookings(builderId);
if (activeBookings > 0) {
  return 409 "Cannot delete: builder has active bookings. Complete or cancel them first.";
}
Active booking definition:

bookings where project_id IN (SELECT id FROM projects WHERE builder_id = :builderId)

AND status IN ('pending', 'builder_confirmed', 'crm_verified', 'confirmed')

On success:

deleted_at = NOW(), deleted_by = current_user

status = 'deleted'

Revoke all sessions

Audit log

Success (200):

json
{
  "message": "Builder deleted",
  "id": 1,
  "sessions_revoked": 1
}
Block responses:

json
// Blocked — published projects
{
  "error": "published_projects_exist",
  "message": "Cannot delete: builder has 2 published projects",
  "details": { "published_projects_count": 2 }
}

// Blocked — active bookings
{
  "error": "active_bookings_exist",
  "message": "Cannot delete: builder has 3 active bookings",
  "details": { "active_bookings_count": 3 }
}
8.7 POST /api/builders/:id/resend-invite
Same as #5 — invalidate old tokens, send new invite.

Error (409): if builder already active.

8.8 POST /api/builders/:id/force-logout
Same as #5 — revoke all builder_sessions.

Success (200):

json
{
  "message": "All sessions revoked",
  "sessions_revoked": 1
}
8.9 GET /api/builders/export — Excel Export
Query params: same as list
Response: Excel file download
Filename: Builders_2026-12-20.xlsx

Columns: Builder Code, Name, Type, GSTIN, PAN, RERA, Contact Person, Contact Mobile, Contact Email, Login Email, Cities, Status, 2FA, Projects Count, Last Login, Created At

8.10 POST /api/builders/:id/cities — Add Cities
Request:

json
{
  "city_ids": [3, 4]
}
Logic:

Validate city_ids exist and active

Insert into builder_city_mappings (skip existing)

Audit log

Response (201):

json
{
  "added": [
    { "id": 3, "name": "Mumbai" },
    { "id": 4, "name": "Pune" }
  ],
  "skipped": []
}
8.11 DELETE /api/builders/:id/cities/:cityId — Remove City
Block check:

If city has published projects for this builder → block ("Archive projects in this city first")

On success:

Delete builder_city_mappings row

Audit log

Success (200):

json
{
  "message": "City removed",
  "city_id": 2
}
Block (409):

json
{
  "error": "city_has_published_projects",
  "message": "Cannot remove city: builder has 1 published project in this city",
  "details": { "city_id": 2, "published_projects": 1 }
}
8.12 POST /api/builders/:id/agreement — Upload Agreement
Request: multipart/form-data with file (PDF, max 10 MB)

Logic:

Validate file (PDF, size)

Upload to S3

Save agreement_document_url + agreement_signed_at = NOW()

Audit log

Success (200):

json
{
  "agreement_document_url": "https://s3.../agreement.pdf",
  "agreement_signed_at": "2026-12-20T10:00:00Z"
}
8.13 DELETE /api/builders/:id/agreement
Clear agreement_document_url and agreement_signed_at. Optional file delete from S3 (recommended: keep for audit).

8.14 GET /api/builders/:id/agreement — Download
Returns a signed URL (S3 presigned, expires in 5 min).

json
{
  "signed_url": "https://s3.../agreement.pdf?X-Amz-Signature=...",
  "expires_in": 300
}
8.15 POST /api/builder-impersonation/start
Request:

json
{
  "builder_id": 1,
  "super_admin_password": "YourPassword@123",
  "mode": "read_only"           // read_only | full_access
}
Validation:

Current user = super_admin

Password match

Builder exists, status = 'active' (or pending_setup? — recommend only active)

Not deleted

On success:

Create builder_impersonation_sessions row

Generate impersonation token (JWT with impersonator_id, builder_id, mode)

expires_at = NOW() + 30 min

Audit log:

entity_type = 'impersonation', action = 'start'

impersonator_id = Super Admin

impersonated_builder_id = Builder ID

Return token

Success (200):

json
{
  "impersonation_token": "eyJhbGciOiJIUzI1NiIs...",
  "target": {
    "id": 1,
    "name": "ABC Developers",
    "type": "national",
    "cities": ["Jaipur", "Delhi"]
  },
  "mode": "read_only",
  "expires_at": "2026-12-20T11:00:00Z"
}
8.16 POST /api/builder-impersonation/end
Same as #5 — marks session ended, audit log.

8.17 GET /api/builder-impersonation/active
Same as #5 — returns active impersonation info or { "active": false }.

8.18 POST /api/builder-invite/verify
Request:

json
{
  "token": "raw-invite-token-from-email"
}
Success (200):

json
{
  "valid": true,
  "builder": {
    "name": "ABC Developers",
    "login_email": "sharma@abcdev.com"
  },
  "setup_step": "password"
}
Errors (400/410): same codes as #5 — token_not_found, token_expired, token_used, builder_inactive.

8.19 POST /api/builder-invite/set-password
Request:

json
{
  "token": "raw-invite-token",
  "password": "NewPassword@123",
  "confirm_password": "NewPassword@123"
}
On success:

Set builders.password_hash (bcrypt 12 rounds)

Generate 2FA secret (TOTP) — store in builders.twofa_secret (encrypted)

Return 2FA setup data (same as #5)

Success (200):

json
{
  "setup_step": "2fa",
  "twofa": {
    "secret": "JBSWY3DPEHPK3PXP",
    "qr_code_url": "otpauth://totp/ABCDev:sharma@abcdev.com?secret=...",
    "manual_entry_key": "JBSWY3DPEHPK3PXP"
  }
}
Note: 2FA mandatory for builder (Q4 = A) — no skip option.

8.20 POST /api/builder-invite/verify-2fa
Request:

json
{
  "token": "raw-invite-token",
  "code": "123456"
}
On success:

Set builders.twofa_enabled = true

Generate 10 backup codes (hashed → builder_backup_codes)

Mark invite token used

Return backup codes (shown once)

Success (200):

json
{
  "setup_step": "backup_codes",
  "backup_codes": [
    "ABCD-EFGH-1234",
    "..."
  ],
  "message": "Account setup complete. Save these backup codes securely."
}
8.21 POST /api/builder-invite/complete
Request:

json
{
  "token": "raw-invite-token",
  "backup_codes_saved": true
}
On success:

Set builders.status = 'active'

Set email_verified_at = NOW()

Mark invite token used

Audit log (builder onboarded)

Success (200):

json
{
  "status": "active",
  "message": "Account activated. You can now login to Builder Portal.",
  "login_url": "https://builder.company.com/login"
}
9. FRONTEND SCREENS
9.1 Builders List
URL: /admin/builders

text
┌──────────────────────────────────────────────────────────────┐
│  Builders                           [Export ▾] [+ Add Builder]│
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Type ▾] [City ▾] [Status ▾] [Show 🗑️]    │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────┬────────┬───────┬──────┬──────┬───────┐│
│  │Code  │Name          │Type    │Cities │RERA  │Status│Projects│
│  ├──────┼──────────────┼────────┼───────┼──────┼──────┼───────┤│
│  │BLD001│ABC Developers│National│ Jaipur│RJ/.. │ 🟢  │   3   ││
│  │      │              │        │ Delhi │      │      │       ││
│  │BLD002│XYZ Builders  │Regional│Jaipur │RJ/.. │ ⏳  │   0   ││
│  └──────┴──────────────┴────────┴───────┴──────┴──────┴───────┘│
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 12       20 per page ▾          │
└──────────────────────────────────────────────────────────────┘
Row actions dropdown:

View

Edit

Manage Cities

Upload Agreement (if missing) / View Agreement (if present)

Impersonate

Force Logout

Resend Invite (if pending_setup)

Deactivate / Activate

Delete

9.2 Add Builder Modal
text
┌────────────────────────────────────────────┐
│  Add Builder                           ✕   │
├────────────────────────────────────────────┤
│  Name *              [____________]         │
│  Type *              [Dropdown ▾]           │
│  GSTIN *             [____________]         │
│  PAN *               [____________]         │
│  RERA Number         [____________]         │
│                      (optional)             │
│  Authorized Contact* [____________]         │
│  Contact Mobile *    [____________]         │
│  Contact Email *     [____________]         │
│  Login Email *       [____________]         │
│  Cities              [Multi-select ▾]       │
│                      (optional — add later) │
│  Invite Expiry       [48h ▾]                │
│                                            │
│  ℹ️ Invite email will be sent to login      │
│  email. Builder will set password + 2FA.   │
├────────────────────────────────────────────┤
│           [Cancel]  [Send Invite]          │
└────────────────────────────────────────────┘
Behavior:

City dropdown — multi-select from active cities

On submit → optimistic add to list (status = pending_setup)

API call → on success → toast "Invite sent to email"

On error → inline error

9.3 Builder Detail Page
URL: /admin/builders/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   ABC Developers · BLD0001        [Edit] [⋮]       │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Builder Code        │ BLD0001                        │    │
│  │ Type                │ National                       │    │
│  │ GSTIN               │ 08AAACA1234A1Z5                │    │
│  │ PAN                 │ AAACA1234A                     │    │
│  │ RERA Number         │ RJ/RERA/2026/001               │    │
│  │ Contact Person      │ Mr. Sharma                     │    │
│  │ Contact Mobile      │ 9876543210                     │    │
│  │ Contact Email       │ info@abcdev.com                │    │
│  │ Login Email         │ sharma@abcdev.com              │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ 2FA                 │ ✅ Enabled                      │    │
│  │ Last Login          │ 2h ago · 1.2.3.4              │    │
│  │ Onboarded           │ Dec 1, 2026 · Super Admin     │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  AGREEMENT DOCUMENT                                           │
│  ┌────────────────────────────────────────────────────┐      │
│  │ 📄 agreement.pdf                                    │      │
│  │ Signed: Dec 5, 2026                                 │      │
│  │ [Download] [Replace] [Remove]                      │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  CITIES (2)                              [+ Add Cities]      │
│  ┌────────────────────────────────────────────────────┐      │
│  │ Jaipur (RJ) · Active        [Remove]               │      │
│  │ Delhi (DL) · Active          [Remove]               │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  PROJECTS (3)                                                 │
│  • Green Valley Residency · Published                         │
│  • Skyline Towers · Published                                 │
│  • Sunrise Villas · Draft                                     │
│  [View All Projects →]                                        │
│                                                               │
│  RECENT AUDIT LOG                                             │
│  • Dec 20, 10:00 · Super Admin · Agreement uploaded          │
│  • Dec 1, 11:00 · Builder · Completed 2FA setup              │
│  [View full audit →]                                          │
└──────────────────────────────────────────────────────────────┘
9.4 Impersonation Flow (Super Admin → Builder)
Same pattern as #5 but for builder:

Step 1 — Confirmation modal:

text
┌──────────────────────────────────────┐
│  Impersonate ABC Developers       ✕  │
├──────────────────────────────────────┤
│  You are about to impersonate:        │
│  🏗️ ABC Developers (National Builder) │
│                                      │
│  Mode: ⦿ Read-only  ○ Full access    │
│                                      │
│  Re-enter your password *             │
│  [____________]                       │
│                                      │
│  Session will expire in 30 min.       │
├──────────────────────────────────────┤
│   [Cancel]  [Start Impersonation]     │
└──────────────────────────────────────┘
Step 2 — Active impersonation banner:

text
┌────────────────────────────────────────────────────────────┐
│ 👁 You are impersonating ABC Developers (Builder)          │
│ Mode: Read-only          [End Impersonation] ⏱ 28:15      │
└────────────────────────────────────────────────────────────┘
UI switches to Builder Portal view

All API calls include X-Builder-Impersonation-Token header

Read-only mode: create/update/delete blocked

Full access: all actions enabled (logged with both IDs)

9.5 Public Builder Invite Flow
URL: /builder-invite/:token

Same pattern as #5 — 4 steps (verify → set password → 2FA → backup codes → complete).

Differences from #5:

Branding: "Builder Portal account setup" (instead of City Admin)

No skip 2FA (2FA mandatory — Q4)

Landing shows builder company name (not user name)

Screens:

Landing:

text
┌──────────────────────────────────────┐
│  🏗️ ABC Developers                   │
│                                      │
│  Welcome to Builder Portal!          │
│                                      │
│  Let's set up your account:          │
│  1. Set your password                │
│  2. Set up 2FA                       │
│  3. Save backup codes                │
│                                      │
│  [Continue]                          │
└──────────────────────────────────────┘
Set Password → 2FA Setup → Backup Codes → Success — same as #5 with role-appropriate branding.

10. EMAIL TEMPLATES
Builder Invite Email
text
Subject: Welcome to [Company] Builder Portal — Set up your account

Hi [Authorized Contact Name],

Your Builder Portal account for [Builder Name] has been created.

To set up your account, click the link below:
[Invite Link]

This link expires on [Expiry Date/Time] and can only be used once.

During account setup, you will:
1. Set your password
2. Set up 2FA (mandatory) — scan QR with Google Authenticator or Authy
3. Save your backup codes

For 2FA setup, you will need:
- A smartphone with Google Authenticator or Authy installed

Login Email: [Login Email]

Need help? Contact your Super Admin.

Thanks,
[Company Name]
11. BUSINESS RULES
#	Rule	Enforcement
BR-1	Builder = separate entity (builders table) — not a users row	Schema
BR-2	Single login only (Builder Owner)	No multi-user support
BR-3	Invite-based creation	No direct password by Super Admin
BR-4	Invite single-use, expires after TTL (48h default)	builder_invite_tokens
BR-5	2FA mandatory	Invite flow enforced
BR-6	Login email unique globally	DB + validation
BR-7	Contact email not unique (can match login email)	Validation
BR-8	City mapping — multiple cities, optional at create	builder_city_mappings
BR-9	Auto-activate after invite completes	Backend
BR-10	Deactivate → auto-archive published projects	Backend
BR-11	Delete blocked if published projects OR active bookings	Pre-check
BR-12	Remove city blocked if published projects in that city	Pre-check
BR-13	Impersonation — password re-enter, 30 min, banner, audit	Middleware
BR-14	Force logout — revoke all sessions	builder_sessions
BR-15	RERA — store only, no verification	No verification field
BR-16	GSTIN / PAN — format validation	Backend
BR-17	Agreement — optional, S3 upload	Backend
BR-18	Forgot-password flow for Builder Portal	Reuse #1 auth infrastructure
BR-19	All writes audit logged	audit_logs
BR-20	No bulk onboarding	Phase 1
BR-21	Builder status values — pending_setup, active, suspended, deactivated, deleted	Enum
BR-22	Builder code auto-generated (BLD####)	Backend
12. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Builder created	builder	create	name, type, login_email, city_ids
Invite sent	builder	invite_sent	email, expires_at
Invite resent	builder	invite_resent	email, expires_at
Invite completed	builder	invite_completed	completed_at
Builder updated	builder	update	old vs new
Status changed	builder	status_change	old, new, reason, projects_archived
City added	builder	city_added	city_id
City removed	builder	city_removed	city_id
Agreement uploaded	builder	agreement_uploaded	url
Agreement removed	builder	agreement_removed	old url
Builder deleted	builder	delete	id, name
Force logout	builder	force_logout	sessions_revoked
Impersonation start	impersonation	start	builder_id, mode
Impersonation end	impersonation	end	duration, reason
Action during impersonation	varies	varies	impersonator_id + impersonated_builder_id
13. UI STATES
Loading states
List skeleton

Detail skeleton

Button loading states

Empty states
State	Display
No builders yet	"No builders yet" + "Add Builder" CTA
No filter results	"No builders found matching filters" + "Clear Filters"
No cities available	"No active cities. Add a city first." + link to /admin/cities
No agreement	"No agreement uploaded yet" + "Upload Agreement" CTA
No projects	"No projects yet — builder will create from Builder Portal"
No audit log	"No audit history"
Error states
API error → toast

Optimistic failure → rollback + toast

Block error (409) → modal with details

Validation error → inline error

Success states
Created → toast "Invite sent to email"

Updated → toast

Status changed → toast + "X projects archived" if applicable

Deleted → toast + row removed

City added/removed → toast

Agreement uploaded → toast

Impersonation started → banner shown

14. ACCEPTANCE CRITERIA
□ Builders list loads with filters + pagination
□ Filter by search, type, city, status, show deleted
□ Create Builder — invite email sent to login email
□ Invite email contains: login URL + invite link + 2FA instructions
□ Invite link opens public builder invite page
□ Set password flow works (policy enforced)
□ 2FA setup — QR shown, 6-digit code verifies
□ Backup codes generated (10) — shown once
□ Account becomes active after complete
□ Invite expires after 48h
□ Invite single-use
□ Resend invite invalidates old token
□ City mapping — multiple cities at create
□ City mapping — add/remove later from detail page
□ Remove city blocked if published projects in that city
□ Agreement upload (PDF, max 10 MB) → S3
□ Agreement download (signed URL, 5 min expiry)
□ Agreement replace/remove works
□ Edit — all fields editable except builder_code
□ Login email uniqueness enforced
□ Contact email can equal login email (no cross-field uniqueness)
□ Deactivate — auto-archives published projects
□ Deactivate — revokes all sessions
□ Delete — blocked if published projects
□ Delete — blocked if active bookings
□ Delete — allowed otherwise (soft delete)
□ Force logout — all sessions revoked
□ Impersonate Builder — password re-enter, 30 min, banner, audit
□ Impersonation read-only vs full access mode
□ Cannot impersonate deleted builder
□ Excel export works (filtered)
□ All writes audit logged
□ RERA — store only, no verification badge
□ GSTIN / PAN format validation works
□ Empty states shown
□ Error states + retry
□ Loading skeletons
□ Responsive (desktop + tablet)
□ Public builder invite flow works end-to-end
15. IMPLEMENTATION CHECKLIST
Backend
□ ALTER builders table (password_hash nullable, status default, 2FA fields, deleted_by)
□ Create builder_invite_tokens table
□ Create builder_backup_codes table
□ Create builder_impersonation_sessions table
□ Add impersonated_builder_id to audit_logs
□ GET /api/builders — list + filters
□ POST /api/builders — create + invite + city mappings
□ GET /api/builders/:id — detail
□ PATCH /api/builders/:id — update
□ PATCH /api/builders/:id/status — status change (auto-archive projects)
□ DELETE /api/builders/:id — soft delete (block check)
□ POST /api/builders/:id/resend-invite
□ POST /api/builders/:id/force-logout
□ GET /api/builders/export — Excel
□ POST /api/builders/:id/cities — add cities
□ DELETE /api/builders/:id/cities/:cityId — remove city (block check)
□ GET /api/builders/:id/cities
□ POST /api/builders/:id/agreement — upload
□ DELETE /api/builders/:id/agreement
□ GET /api/builders/:id/agreement — signed URL
□ POST /api/builder-impersonation/start
□ POST /api/builder-impersonation/end
□ GET /api/builder-impersonation/active
□ POST /api/builder-invite/verify
□ POST /api/builder-invite/set-password
□ POST /api/builder-invite/verify-2fa
□ POST /api/builder-invite/complete
□ Builder impersonation middleware
□ Builder code generator (BLD####)
□ GSTIN / PAN validation helpers
□ Active booking check helper
□ Email template: builder invite
□ S3 upload + signed URL helper
□ Audit log integration for all writes
□ Transaction for builder create (builder + cities + invite)
Frontend — Super Admin
□ Builders list page
□ Filter bar (search + type + city + status + show deleted)
□ Pagination
□ Add Builder modal
□ Builder detail page
□ Edit modal
□ City mapping — add modal + remove confirmation
□ Agreement upload + view + remove
□ Deactivate confirmation (warning about auto-archive)
□ Delete confirmation (case A + case B blocked)
□ Resend invite confirmation
□ Force logout confirmation
□ Impersonation modal (password + mode)
□ Impersonation banner (persistent)
□ End impersonation button
□ Export dropdown (Excel)
□ Optimistic UI handlers
□ Toast notifications
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Responsive layout
Frontend — Public Builder Invite Flow
□ Builder invite landing page (/builder-invite/:token)
□ Token verification + error states
□ Set password screen
□ 2FA setup screen (QR + verify)
□ Backup codes display screen
□ Success screen
□ Expired/invalid token screen
□ Mobile responsive (invite flow must work on mobile)
Middleware
□ Builder impersonation middleware
□ Read-only mode enforcement
□ Auto-expire impersonation
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #7

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-07-Builder-Onboarding.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| Entity | `builders` table (NOT users) |
| Login | Single login (Owner) — D-02 |
| 2FA | Mandatory (via invite flow) |
| Cities | Multiple, optional at create, add/remove later |
| RERA | Store only, no verification |
| Login email | Unique globally |
| Contact email | Not unique (can equal login email) |
| Deactivate | Auto-archives published projects |
| Delete block | Published projects OR active bookings |
| Impersonation | Allowed (30 min, password re-enter, audit) |
| Export | Excel only |
| Bulk | No (one-by-one) |

---


