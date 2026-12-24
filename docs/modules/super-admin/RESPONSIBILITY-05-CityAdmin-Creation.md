# RESPONSIBILITY #5 — City Admin Creation + Assign (Super Admin)

**Sequence:** #5  
**Role:** Super Admin  
**Depends on:** #1 Auth, #3 Cities setup, #4 Roles & Permissions  
**Blocks:** All city-level operations (leads, bookings, projects, reports)

---

## 1. OVERVIEW

Super Admin naye City Admin users create karta hai — invite-based flow ke through. City Admin apna password khud set karta hai, 2FA setup karta hai, phir account active hota hai. Super Admin:

- City Admin user create karta hai (invite email ke saath)
- City Admin list dekhta hai (filter + pagination)
- City Admin edit / deactivate / delete karta hai
- City Admin ke liye force logout karta hai
- **Impersonation** (secret login) karta hai — as City Admin, for support/debugging
- 1 City Admin = 1 city (strictly — no multi-city)

**Note:** Super Admin cannot directly reset City Admin password. City Admin uses forgot-password flow (from #1 auth). Super Admin uses impersonation for support.

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Super Admin login + session
- [ ] #3 Cities setup complete — cities exist
- [ ] #4 Roles & Permissions complete — `city_admin` role exists with permissions
- [ ] Phase 1 base tables exist: `users`, `roles`, `cities`, `user_sessions`, `audit_logs`
- [ ] New tables created (Section 6): `user_invite_tokens`, `impersonation_sessions`
- [ ] `user_backup_codes` table exists (from #1 auth)
- [ ] Email service configured (SMTP / SES)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | Creation flow | **Invite-based** — user sets own password |
| Q2 | Invite validity | **Configurable**, default **48h** |
| Q3 | Invite single-use | **Single use** (expires after password set) |
| Q4/Q19 | 2FA | **Mandatory** — setup during invite flow |
| Q5 | City assign at creation | **Optional** (can be unassigned, assign later via #3) |
| Q6 | User fields | Standard fields (Section 5) |
| Q7 | Welcome email | Login URL + invite link + **2FA setup instructions** |
| Q8 | Deactivate behavior | **Block if city has active data**; auto-unassign otherwise |
| Q9 | Delete block | **Block if city assigned** (must unassign first) |
| Q10 | Editable fields | Name, email, mobile, status |
| Q11 | Password reset | **Impersonation** (secret login) by Super Admin; City Admin uses forgot-password |
| Q12 | Force logout | **Allowed** |
| Q13 | List filters | Search + City + Status + Show Deleted |
| Q14 | List columns | Standard (Section 9.1) |
| Q15 | Export | **Excel only** (no PDF) |
| Q16 | Audit | All writes logged |
| Q17 | Bulk actions | **No** (Phase 1) |
| Q18/Q21/Q22 | City access | **1 City Admin = 1 city only** — strictly, no multi-city |
| Q20 | Impersonation | Configurable scope per session, password re-enter, 30 min max, banner shown, audit both IDs, silent notification |

---

## 4. SCOPE

### ✅ IN SCOPE

- City Admin list (filter + pagination)
- Create City Admin (invite-based)
- Invite email with login URL + invite link + 2FA instructions
- Public invite flow (set password → 2FA setup → backup codes → complete)
- Edit City Admin (name, email, mobile)
- Deactivate / reactivate City Admin (with block check)
- Delete City Admin (soft delete, with block check)
- Resend invite
- Force logout (revoke all sessions)
- Impersonation (start / end / banner)
- Excel export
- Audit log for all writes

### ❌ OUT OF SCOPE

- Direct password reset by Super Admin — not allowed (City Admin uses forgot-password)
- Multi-city access — dropped (1 city only)
- Bulk actions — Phase 1
- Profile photo upload — Phase 2
- Department / HR fields — HRMS Phase 2
- 2FA backup code regeneration — from #1 auth (profile)
- Internal roles (Call Center, Sales) creation — City Admin's domain

---

## 5. USER FIELDS

### Standard City Admin fields

| Field | Required | Notes |
|---|---|---|
| `first_name` | ✅ | 2–100 chars |
| `last_name` | ❌ | Optional |
| `email` | ✅ | Unique, valid format |
| `mobile` | ✅ | Unique, 10 digits (India) |
| `city_id` | ❌ | Optional — can assign at creation or later |
| `role_id` | ✅ | Auto-set to `city_admin` role |
| `employee_code` | ✅ | Auto-generated (`EMP####`) |
| `twofa_enabled` | ✅ | Set `true` after invite flow completes |
| `twofa_secret` | ✅ | Set during invite flow (encrypted) |
| `status` | ✅ | Default `active` after invite completes; `pending_setup` before |
| `email_verified_at` | — | Set after invite flow completes |
| `last_login_at` | — | Updated on login |
| `created_by` | ✅ | Super Admin |
| `created_at` | ✅ | Auto |

**Status values:**
- `pending_setup` — invite sent, user hasn't completed setup
- `active` — invite completed, user can login
- `inactive` — deactivated by Super Admin
- `suspended` — suspended by Super Admin (optional, distinct from inactive)
- `deleted` — soft deleted (`deleted_at` set)

---

## 6. DATABASE SCHEMA

### New table 1: `user_invite_tokens`

```sql
CREATE TABLE user_invite_tokens (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      VARCHAR(255) NOT NULL,
    purpose         VARCHAR(30) NOT NULL DEFAULT 'account_setup',
    expires_at      TIMESTAMPTZ NOT NULL,
    used_at         TIMESTAMPTZ,
    created_by      BIGINT REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_uit_user       ON user_invite_tokens(user_id);
CREATE INDEX idx_uit_hash       ON user_invite_tokens(token_hash);
CREATE INDEX idx_uit_purpose    ON user_invite_tokens(purpose);
Purposes:

account_setup — initial invite

resend_invite — re-invite after expiry

Note: token_hash stores hashed token (SHA-256). Raw token only sent via email.

New table 2: impersonation_sessions
sql
CREATE TABLE impersonation_sessions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    super_admin_id  BIGINT NOT NULL REFERENCES users(id),
    target_user_id  BIGINT NOT NULL REFERENCES users(id),
    mode            VARCHAR(20) NOT NULL DEFAULT 'read_only',  -- read_only | full_access
    token_hash      VARCHAR(255) NOT NULL,
    ip_address      VARCHAR(45),
    user_agent      TEXT,
    expires_at      TIMESTAMPTZ NOT NULL,  -- 30 min from start
    ended_at        TIMESTAMPTZ,
    ended_reason    VARCHAR(50),  -- manual | expired | error
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_imp_super_admin ON impersonation_sessions(super_admin_id);
CREATE INDEX idx_imp_target      ON impersonation_sessions(target_user_id);
CREATE INDEX idx_imp_active      ON impersonation_sessions(ended_at) WHERE ended_at IS NULL;
Audit log columns (add impersonation tracking)
sql
ALTER TABLE audit_logs
    ADD COLUMN impersonator_id      BIGINT REFERENCES users(id),
    ADD COLUMN impersonated_user_id BIGINT REFERENCES users(id);

CREATE INDEX idx_audit_impersonator ON audit_logs(impersonator_id) WHERE impersonator_id IS NOT NULL;
Note: When Super Admin impersonates and does any action:

user_id = City Admin's ID (impersonated)

impersonator_id = Super Admin's ID

impersonated_user_id = City Admin's ID

users table — no schema change needed
Existing columns cover everything:

status — use pending_setup value

twofa_enabled — boolean

twofa_secret — string

city_id — nullable

7. API ENDPOINTS
7.1 City Admin Management (Super Admin)
#	Method	Endpoint	Purpose
1	GET	/api/users/city-admin	List City Admins (filter + pagination)
2	POST	/api/users/city-admin	Create + send invite
3	GET	/api/users/city-admin/:id	City Admin detail
4	PATCH	/api/users/city-admin/:id	Update (name, email, mobile)
5	PATCH	/api/users/city-admin/:id/status	Deactivate / reactivate / suspend
6	DELETE	/api/users/city-admin/:id	Soft delete
7	POST	/api/users/city-admin/:id/resend-invite	Resend invite
8	POST	/api/users/city-admin/:id/force-logout	Revoke all sessions
9	GET	/api/users/city-admin/export	Excel export
7.2 Impersonation
#	Method	Endpoint	Purpose
10	POST	/api/impersonation/start	Start impersonation (password re-enter)
11	POST	/api/impersonation/end	End impersonation
12	GET	/api/impersonation/active	Check active impersonation
7.3 Public Invite Flow (no auth)
#	Method	Endpoint	Purpose
13	POST	/api/invite/verify	Verify invite token → return user info
14	POST	/api/invite/set-password	Set password → returns 2FA setup data
15	POST	/api/invite/verify-2fa	Verify 6-digit code → returns backup codes
16	POST	/api/invite/complete	Finalize account (activate)
8. API DETAILS
8.1 GET /api/users/city-admin — List
Query params:

text
?search=rahul                    (optional — name, email, mobile)
&city_id=1                       (optional — specific city)
&city_filter=assigned|unassigned (optional)
&status=active|inactive|suspended|pending_setup|all (optional, default all)
&show_deleted=false              (optional, default false)
&page=1                          (optional, default 1)
&limit=20                        (optional, max 100)
&sort_by=name                    (optional — name | created_at | last_login_at)
&sort_order=asc                  (optional — asc | desc)
Response:

json
{
  "data": [
    {
      "id": 10,
      "employee_code": "EMP0010",
      "first_name": "Rahul",
      "last_name": "Sharma",
      "email": "rahul@company.com",
      "mobile": "9876543210",
      "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
      "status": "active",
      "twofa_enabled": true,
      "last_login_at": "2026-12-20T09:00:00Z",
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
    "city_id": null,
    "city_filter": null,
    "status": "all",
    "show_deleted": false
  }
}
8.2 POST /api/users/city-admin — Create + Send Invite
Request:

json
{
  "first_name": "Rahul",
  "last_name": "Sharma",
  "email": "rahul@company.com",
  "mobile": "9876543210",
  "city_id": 1,              // optional — can be null
  "invite_expiry_hours": 48  // optional — default 48
}
Validation:

first_name — required, 2–100 chars

last_name — optional

email — required, valid, unique in users (excluding deleted)

mobile — required, 10 digits, unique in users (excluding deleted)

city_id — optional; if given, must be active city; must not have another city_admin assigned

invite_expiry_hours — optional, default 48 (configurable 24–168)

On success:

Create user with:

role_id = city_admin role ID

status = pending_setup

twofa_enabled = false

password_hash = NULL (will be set via invite)

created_by = current Super Admin

employee_code = auto-generated (EMP####)

If city_id given:

Set users.city_id = city_id

Set cities.city_admin_id = user.id

Generate invite token (raw + hash)

Store hash in user_invite_tokens

expires_at = NOW() + expiry hours

Send invite email (Section 11)

Audit log

Success (201):

json
{
  "id": 10,
  "employee_code": "EMP0010",
  "first_name": "Rahul",
  "last_name": "Sharma",
  "email": "rahul@company.com",
  "mobile": "9876543210",
  "city": { "id": 1, "name": "Jaipur" },
  "status": "pending_setup",
  "invite": {
    "sent_to": "rahul@company.com",
    "expires_at": "2026-12-22T10:00:00Z"
  },
  "created_at": "2026-12-20T10:00:00Z"
}
Errors:

400 — validation error

409 — duplicate email or mobile

409 — city already has a city_admin assigned

8.3 GET /api/users/city-admin/:id — Detail
Response:

json
{
  "id": 10,
  "employee_code": "EMP0010",
  "first_name": "Rahul",
  "last_name": "Sharma",
  "email": "rahul@company.com",
  "mobile": "9876543210",
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "status": "active",
  "twofa_enabled": true,
  "email_verified_at": "2026-12-01T11:00:00Z",
  "last_login_at": "2026-12-20T09:00:00Z",
  "last_login_ip": "1.2.3.4",
  "created_by": { "id": 1, "name": "Super Admin" },
  "created_at": "2026-12-01T10:00:00Z",
  "updated_at": "2026-12-20T09:00:00Z",
  "invite_status": {
    "sent_at": "2026-12-01T10:00:00Z",
    "completed_at": "2026-12-01T11:00:00Z",
    "resends": 0
  },
  "active_sessions": 2
}
8.4 PATCH /api/users/city-admin/:id — Update
Request:

json
{
  "first_name": "Rahul",
  "last_name": "Sharma",
  "email": "rahul.new@company.com",
  "mobile": "9876543211"
}
Validation:

Editable fields only: first_name, last_name, email, mobile

Email unique check (excluding current user)

Mobile unique check (excluding current user)

Response (200): Updated user object

8.5 PATCH /api/users/city-admin/:id/status — Change Status
Request:

json
{
  "status": "inactive",       // active | inactive | suspended
  "reason": "Left company"    // optional
}
Logic for active → inactive or active → suspended:

text
1. Check if user has city assigned
   - If NO → just update status
   - If YES → check active data in that city:
     - active_partners (partner_city_mappings where status='active')
     - active_builders (builder_city_mappings where status='active')
     - active_projects (projects where status='published' and deleted_at IS NULL)
   - If active data > 0 → BLOCK with 409
   - If active data = 0 → auto-unassign city + update status
Logic for inactive → active or suspended → active:

Always allowed (status reactivation)

Block response (409):

json
{
  "error": "active_data_block",
  "message": "Cannot deactivate: city has active data",
  "details": {
    "city_id": 1,
    "city_name": "Jaipur",
    "active_partners": 5,
    "active_builders": 3,
    "active_projects": 12
  }
}
Success (200):

json
{
  "id": 10,
  "status": "inactive",
  "city_unassigned": true,
  "previous_city": { "id": 1, "name": "Jaipur" },
  "updated_at": "2026-12-20T10:00:00Z"
}
8.6 DELETE /api/users/city-admin/:id — Soft Delete
Block check:

If user has city_id assigned → BLOCK (409)

Must unassign city first (via #3 city flow)

On success:

deleted_at = NOW()

deleted_by = current_user.id

status = 'deleted'

Revoke all active sessions (user_sessions.revoked_at = NOW())

Audit log

Success (200):

json
{
  "message": "City admin deleted",
  "id": 10
}
Block response (409):

json
{
  "error": "city_assigned",
  "message": "Cannot delete: city admin is assigned to a city. Unassign city first.",
  "details": {
    "city_id": 1,
    "city_name": "Jaipur"
  }
}
8.7 POST /api/users/city-admin/:id/resend-invite — Resend Invite
Request: empty body

Logic:

Invalidate old invite tokens (used_at = NOW())

Generate new token, send email

Increment resend_count

Audit log

Success (200):

json
{
  "message": "Invite resent",
  "invite": {
    "sent_to": "rahul@company.com",
    "expires_at": "2026-12-22T10:00:00Z"
  }
}
Error (409): if user already active (invite already completed)

8.8 POST /api/users/city-admin/:id/force-logout — Force Logout
Request: empty body

Logic:

Revoke all user_sessions for this user (revoked_at = NOW())

Audit log

Success (200):

json
{
  "message": "All sessions revoked",
  "sessions_revoked": 2
}
8.9 GET /api/users/city-admin/export — Excel Export
Query params: same as list

Response: Excel file download

Filename: CityAdmins_2026-12-20.xlsx

Columns: Employee Code, Name, Email, Mobile, City, Status, 2FA, Last Login, Created At

8.10 POST /api/impersonation/start — Start Impersonation
Request:

json
{
  "target_user_id": 10,
  "super_admin_password": "YourPassword@123",
  "mode": "read_only"           // read_only | full_access
}
Validation:

Current user must be super_admin

super_admin_password must match current user's password

Target must be city_admin role, active, not deleted

Target cannot be super_admin

On success:

Create impersonation_sessions row

Generate impersonation token (JWT with impersonator_id + target_user_id + mode)

expires_at = NOW() + 30 min

Audit log:

entity_type = 'impersonation', action = 'start'

impersonator_id = Super Admin, impersonated_user_id = City Admin

Return token

Success (200):

json
{
  "impersonation_token": "eyJhbGciOiJIUzI1NiIs...",
  "target": {
    "id": 10,
    "name": "Rahul Sharma",
    "role": "City Admin",
    "city": "Jaipur"
  },
  "mode": "read_only",
  "expires_at": "2026-12-20T11:00:00Z"
}
Errors:

400 — invalid password

403 — target not city_admin / not active

429 — too many active impersonation sessions

8.11 POST /api/impersonation/end — End Impersonation
Request: empty body (impersonation token in X-Impersonation-Token header)

Logic:

Find active session by token hash

Set ended_at = NOW(), ended_reason = 'manual'

Audit log

Success (200):

json
{
  "message": "Impersonation ended",
  "duration_seconds": 180
}
8.12 GET /api/impersonation/active — Check Active
Response:

json
{
  "active": true,
  "target": {
    "id": 10,
    "name": "Rahul Sharma"
  },
  "mode": "read_only",
  "started_at": "2026-12-20T10:30:00Z",
  "expires_at": "2026-12-20T11:00:00Z",
  "time_remaining_seconds": 900
}
Or { "active": false } if none.

8.13 POST /api/invite/verify — Verify Invite Token
Request:

json
{
  "token": "raw-invite-token-from-email"
}
Logic:

Hash token, look up in user_invite_tokens

Check: used_at IS NULL AND expires_at > NOW()

Return user info

Success (200):

json
{
  "valid": true,
  "user": {
    "first_name": "Rahul",
    "email": "rahul@company.com",
    "city": { "id": 1, "name": "Jaipur" }
  },
  "setup_step": "password"       // password | 2fa | complete
}
Error (400/410):

json
{
  "valid": false,
  "error": "token_expired",
  "message": "This invite link has expired. Contact your Super Admin."
}
Error codes:

token_not_found

token_expired

token_used

user_inactive

8.14 POST /api/invite/set-password — Set Password
Request:

json
{
  "token": "raw-invite-token",
  "password": "NewPassword@123",
  "confirm_password": "NewPassword@123"
}
Validation:

Token valid (same as above)

Password: min 8 chars, 1 upper, 1 lower, 1 digit, 1 special

Password matches confirm

Password not same as previous (if any)

On success:

Set users.password_hash (bcrypt 12 rounds)

Generate 2FA secret (TOTP) — store in users.twofa_secret (encrypted)

Return 2FA setup data

Success (200):

json
{
  "setup_step": "2fa",
  "twofa": {
    "secret": "JBSWY3DPEHPK3PXP",
    "qr_code_url": "otpauth://totp/Company:rahul@company.com?secret=...",
    "manual_entry_key": "JBSWY3DPEHPK3PXP"
  }
}
8.15 POST /api/invite/verify-2fa — Verify 2FA Setup
Request:

json
{
  "token": "raw-invite-token",
  "code": "123456"
}
Validation:

Token valid

Password already set (checked by token state)

6-digit code matches TOTP

On success:

Set users.twofa_enabled = true

Generate 10 backup codes (random, hashed, stored in user_backup_codes)

Mark invite token as used (used_at = NOW())

Set user status pending_setup → active (or stay until complete)

Return backup codes (shown ONCE)

Success (200):

json
{
  "setup_step": "backup_codes",
  "backup_codes": [
    "ABCD-EFGH-1234",
    "IJKL-MNOP-5678",
    "..."
  ],
  "message": "Account setup complete. Save these backup codes in a safe place. They will not be shown again."
}
8.16 POST /api/invite/complete — Finalize
Request:

json
{
  "token": "raw-invite-token",
  "backup_codes_saved": true
}
Logic:

User confirms they saved backup codes

Mark account active

Audit log

Success (200):

json
{
  "status": "active",
  "message": "Account activated. You can now login.",
  "login_url": "https://app.company.com/login"
}
9. FRONTEND SCREENS
9.1 City Admin List
URL: /admin/users/city-admins

text
┌──────────────────────────────────────────────────────────────┐
│  City Admins                        [Export ▾] [+ Add Admin] │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [City ▾] [Status ▾] [Show 🗑️]              │
├──────────────────────────────────────────────────────────────┤
│  ┌───────────┬─────────────┬────────┬──────┬────┬───────┐   │
│  │Code       │Name         │City    │Status│2FA │Last   │   │
│  ├───────────┼─────────────┼────────┼──────┼────┼───────┤   │
│  │EMP0010    │Rahul Sharma │Jaipur  │ 🟢  │ ✅ │2h ago │   │
│  │EMP0011    │Priya Singh  │Delhi   │ 🟢  │ ✅ │1d ago │   │
│  │EMP0012    │Anil Verma   │—       │ ⏳  │ — │Never  │   │
│  └───────────┴─────────────┴────────┴──────┴────┴───────┘   │
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 8       20 per page ▾          │
└──────────────────────────────────────────────────────────────┘
Row actions dropdown:

View

Edit

Assign City (if unassigned) / Change City (if assigned)

Impersonate

Force Logout

Deactivate / Activate

Resend Invite (if pending_setup)

Delete

Status badges:

🟢 Active

⏳ Pending Setup (invite sent)

🔴 Inactive

⚠️ Suspended

9.2 Add City Admin Modal
text
┌──────────────────────────────────────┐
│  Add City Admin                  ✕  │
├──────────────────────────────────────┤
│  First Name *    [____________]     │
│  Last Name       [____________]     │
│  Email *         [____________]     │
│  Mobile *        [____________]     │
│  City            [Dropdown ▾]       │
│                  (Optional)         │
│                                      │
│  ℹ️ An invite email will be sent to   │
│  this email address. The user will   │
│  set password + 2FA during setup.    │
├──────────────────────────────────────┤
│           [Cancel]  [Send Invite]   │
└──────────────────────────────────────┘
City dropdown:

Shows cities WITHOUT a city_admin assigned

Plus "None" option (unassigned)

On submit:

Optimistic add to list (status = pending_setup)

API call → on success → toast "Invite sent to email"

On error → inline error in modal

9.3 City Admin Detail
URL: /admin/users/city-admins/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Rahul Sharma · City Admin        [Edit] [⋮]       │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Employee Code       │ EMP0010                        │    │
│  │ Email               │ rahul@company.com              │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ City                │ Jaipur (RJ)                    │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ 2FA                 │ ✅ Enabled                      │    │
│  │ Last Login          │ 2 hours ago · 1.2.3.4         │    │
│  │ Created             │ Dec 1, 2026 · by Super Admin  │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  INVITE HISTORY                                               │
│  • Invite sent: Dec 1, 2026 · Completed: Dec 1, 2026         │
│  • Resends: 0                                                 │
│                                                               │
│  ACTIVE SESSIONS (2)                                          │
│  • Chrome on macOS · 1.2.3.4 · Last active 2 min ago         │
│  • Safari on iPhone · 5.6.7.8 · Last active 1 hour ago       │
│  [Force Logout All]                                           │
│                                                               │
│  RECENT AUDIT LOG                                             │
│  • Dec 20, 10:00 · Super Admin · Updated mobile              │
│  • Dec 1, 11:00 · Rahul · Completed 2FA setup                │
│  [View full audit →]                                          │
└──────────────────────────────────────────────────────────────┘
9.4 Impersonation Flow (Super Admin)
Step 1 — Confirmation modal:

text
┌──────────────────────────────────────┐
│  Impersonate Rahul Sharma        ✕  │
├──────────────────────────────────────┤
│  You are about to impersonate:       │
│  👤 Rahul Sharma (City Admin, Jaipur)│
│                                      │
│  This action is logged. All actions  │
│  will be attributed to you (Super    │
│  Admin) as impersonator.             │
│                                      │
│  Mode: ⦿ Read-only  ○ Full access   │
│                                      │
│  Re-enter your password *            │
│  [____________]                      │
│                                      │
│  Session will expire in 30 min.      │
├──────────────────────────────────────┤
│      [Cancel]  [Start Impersonation] │
└──────────────────────────────────────┘
Step 2 — Active impersonation:

Persistent banner at top of screen:

text
┌────────────────────────────────────────────────────────────┐
│  👁 You are impersonating Rahul Sharma (City Admin, Jaipur)│
│  Mode: Read-only                    [End Impersonation]  ⏱ 28:15
└────────────────────────────────────────────────────────────┘
User sees City Admin panel (as-if logged in as City Admin)

All API calls include X-Impersonation-Token header

Read-only mode: no create/update/delete actions enabled

Full access mode: all actions enabled (but logged with both IDs)

Timer shows remaining time (auto-expire at 30 min)

"End Impersonation" button → returns to Super Admin session

9.5 Public Invite Flow — Set Up Account
URL: /invite/:token

Screen 1 — Landing / Verify:

text
┌──────────────────────────────────────┐
│  🏢 Company Name                     │
│                                      │
│  Welcome, Rahul!                     │
│                                      │
│  Your City Admin account is ready.   │
│  Let's set it up.                    │
│                                      │
│  You will:                           │
│  1. Set your password                │
│  2. Set up 2FA                       │
│  3. Save backup codes                │
│                                      │
│  [Continue]                          │
└──────────────────────────────────────┘
Screen 2 — Set Password:

text
┌──────────────────────────────────────┐
│  Step 1 of 3: Set Password           │
├──────────────────────────────────────┤
│  New Password *     [____________]   │
│  Confirm Password * [____________]   │
│                                      │
│  Password requirements:              │
│  ✅ 8+ characters                    │
│  ✅ 1 uppercase, 1 lowercase         │
│  ✅ 1 number, 1 special              │
│                                      │
│  [Set Password]                      │
└──────────────────────────────────────┘
Screen 3 — 2FA Setup:

text
┌──────────────────────────────────────┐
│  Step 2 of 3: Set up 2FA              │
├──────────────────────────────────────┤
│  1. Install Google Authenticator     │
│     or Authy on your phone           │
│                                      │
│  2. Scan this QR code:               │
│     [QR CODE]                        │
│                                      │
│     Or enter key manually:           │
│     JBSWY3DPEHPK3PXP                 │
│                                      │
│  3. Enter the 6-digit code:          │
│     [___]                            │
│                                      │
│  [Verify]                            │
└──────────────────────────────────────┘
Screen 4 — Backup Codes:

text
┌──────────────────────────────────────┐
│  Step 3 of 3: Save Backup Codes      │
├──────────────────────────────────────┤
│  ⚠️ Save these codes in a safe place.│
│  They will NOT be shown again.       │
│                                      │
│  ┌────────────────────────────┐     │
│  │ ABCD-EFGH-1234             │     │
│  │ IJKL-MNOP-5678             │     │
│  │ QRST-UVWX-9012             │     │
│  │ ...                        │     │
│  └────────────────────────────┘     │
│                                      │
│  [Copy] [Download]                   │
│                                      │
│  ☐ I have saved these codes          │
│                                      │
│  [Complete Setup]                    │
└──────────────────────────────────────┘
Screen 5 — Success:

text
┌──────────────────────────────────────┐
│  ✅ Account Set Up Complete          │
│                                      │
│  You can now login at:               │
│  https://app.company.com/login       │
│                                      │
│  [Go to Login]                       │
└──────────────────────────────────────┘
Error state (expired token):

text
┌──────────────────────────────────────┐
│  ⚠️ Invite Link Expired             │
│                                      │
│  This invite link has expired or     │
│  has already been used.              │
│                                      │
│  Contact your Super Admin to resend  │
│  the invite.                         │
└──────────────────────────────────────┘
10. IMPERSONATION FLOW (Detailed)
Start
text
1. Super Admin clicks "Impersonate" on City Admin detail
2. Modal opens → enters password + selects mode
3. POST /api/impersonation/start
4. Backend validates → creates session → returns impersonation_token
5. Frontend stores impersonation_token
6. Frontend fetches GET /api/auth/me (with impersonation token) → gets City Admin's info
7. UI switches to City Admin's panel + banner shown
During Impersonation
Every API request includes:

text
Authorization: Bearer <super_admin_session_token>
X-Impersonation-Token: <impersonation_token>
Backend middleware:

Verifies both tokens

Context: acting_as = City Admin (for permission check + data scope)

Context: real_user = Super Admin (for audit)

If mode = read_only and request is POST/PATCH/DELETE → 403 "Read-only mode"

All audit logs written with both IDs

End
text
1. User clicks "End Impersonation" → POST /api/impersonation/end
2. Backend marks session ended
3. Frontend clears impersonation_token
4. UI returns to Super Admin panel
Auto-expire
Backend middleware checks impersonation_sessions.expires_at

If expired → return 401 "Impersonation expired" → frontend clears token → redirect to Super Admin panel

Also set ended_reason = 'expired' in DB

Audit during impersonation
Any action during impersonation logs:

sql
INSERT INTO audit_logs (
    user_type, user_id, entity_type, entity_id, action,
    old_value, new_value, ip_address, user_agent,
    impersonator_id, impersonated_user_id
) VALUES (
    'user', :city_admin_id, :entity_type, :entity_id, :action,
    :old, :new, :ip, :ua,
    :super_admin_id, :city_admin_id
);
Query to find all impersonation actions:

sql
SELECT * FROM audit_logs WHERE impersonator_id IS NOT NULL;
11. EMAIL TEMPLATES
Invite Email
text
Subject: Welcome to [Company] — Set up your City Admin account

Hi [First Name],

Your City Admin account has been created. You have been assigned as City Admin for [City Name].

To set up your account, click the link below:
[Invite Link]

This link expires on [Expiry Date/Time] and can only be used once.

During account setup, you will:
1. Set your password
2. Set up 2FA (scan QR code with Google Authenticator or Authy)
3. Save your backup codes

For 2FA setup, you will need:
- A smartphone with Google Authenticator or Authy installed

Need help? Contact your Super Admin.

Thanks,
[Company Name]
Invite Expired Notification (optional — if email re-sent)
Not needed for Phase 1 (Super Admin manually resends).

Impersonation Notification
Not sent — silent per Q20 decision. Audit log only.

12. BUSINESS RULES
#	Rule	Enforcement
BR-1	City Admin creation — invite-based only	No direct password set by Super Admin
BR-2	Invite token — single use, expires after TTL	user_invite_tokens.used_at + expires_at check
BR-3	Invite default validity — 48h (configurable 24–168)	Backend
BR-4	2FA mandatory — setup during invite flow	Flow enforced — cannot complete without 2FA
BR-5	User status — pending_setup until invite completed	Status transitions
BR-6	City assignment — optional at create	city_id nullable
BR-7	1 City Admin = 1 city (strictly)	Unique index cities.city_admin_id
BR-8	City Admin role locked — cannot change	Backend — no role_id update endpoint
BR-9	Email unique in users (excluding deleted)	DB + validation
BR-10	Mobile unique in users (excluding deleted)	DB + validation
BR-11	Deactivate — block if city has active data; auto-unassign otherwise	Pre-check
BR-12	Delete — always block if city assigned	Pre-check
BR-13	Impersonation requires password re-enter	Backend validation
BR-14	Impersonation — 30 min max session	expires_at
BR-15	Impersonation — read-only default	Mode flag
BR-16	Impersonation — audit both IDs	audit_logs.impersonator_id
BR-17	Impersonation — silent (no notification to City Admin)	No email/notification
BR-18	Force logout — revoke all sessions	user_sessions.revoked_at
BR-19	Cannot impersonate another Super Admin	Backend validation
BR-20	Resend invite — only for pending_setup users	Backend validation
BR-21	Invite email — sent only to verified email	Email format validated
BR-22	Password policy — min 8 chars, 1 upper/lower/digit/special	Validation
BR-23	2FA setup — 10 backup codes generated	Auto
BR-24	All writes audit logged	audit_logs table
Active data definition (BR-11):

Active partners (partner_city_mappings where status='active')

Active builders (builder_city_mappings where status='active')

Active projects (projects where status='published' AND deleted_at IS NULL)

13. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
City Admin created	user	create	name, email, mobile, city_id
Invite sent	user	invite_sent	email, expires_at
Invite resent	user	invite_resent	email, expires_at, resend_count
Invite completed	user	invite_completed	completed_at
City Admin updated	user	update	old vs new
Status changed	user	status_change	old status, new status, reason
City auto-unassigned	city	unassign_admin	city_id, user_id
City Admin deleted	user	delete	id, email
Force logout	user	force_logout	sessions_revoked
Impersonation started	impersonation	start	target_user_id, mode, expires_at
Impersonation ended	impersonation	end	duration, reason
Action during impersonation	varies	varies	impersonator_id + impersonated_user_id set
View/list	❌	—	Not logged
14. UI STATES
Loading states
List skeleton

Detail skeleton

Button loading states

Impersonation start spinner

Empty states
State	Display
No City Admins yet	"No City Admins yet" + "Add City Admin" CTA
No filter results	"No City Admins found matching filters" + "Clear Filters"
No cities available for assign	"No unassigned cities. Create a city first." + link to /admin/cities
No active sessions	"No active sessions"
No audit log	"No audit history"
Error states
API error → toast

Optimistic failure → rollback + toast

Block error (409) → modal with details

Impersonation password error → inline error

Success states
Created → toast "Invite sent to email" + optimistic add

Updated → toast

Status changed → toast

Deleted → toast + row removed

Invite resent → toast

Force logout → toast

Impersonation started → banner shown

Impersonation ended → toast + return to Super Admin panel

15. ACCEPTANCE CRITERIA
□ City Admin list loads with filters + pagination
□ Filter by search (name, email, mobile)
□ Filter by city, status, show deleted
□ Create City Admin — invite email sent
□ Invite email contains: login URL + invite link + 2FA instructions
□ Invite link opens public setup page
□ Set password flow works (policy enforced)
□ 2FA setup flow — QR shown, 6-digit code verifies
□ Backup codes generated (10) — shown once
□ Account becomes active after complete
□ After setup → can login with email + password + 2FA
□ Invite expires after 48h (configurable)
□ Invite single-use (second use → error)
□ Resend invite — old token invalidated, new sent
□ City assignment optional at create
□ 1 City Admin = 1 city — duplicate block enforced
□ Edit — name, email, mobile editable
□ Deactivate — blocked if city has active data (with details)
□ Deactivate — auto-unassign city if no active data
□ Delete — blocked if city assigned
□ Delete — allowed if no city assigned (soft delete)
□ Force logout — all sessions revoked
□ Impersonation — password re-enter required
□ Impersonation — read-only vs full-access mode
□ Impersonation — 30 min auto-expire
□ Impersonation — banner shown
□ Impersonation — audit both IDs
□ Impersonation — end button works
□ Impersonation — cannot impersonate another Super Admin
□ Excel export works (filtered)
□ All writes audit logged
□ Empty states shown
□ Error states + retry
□ Loading skeletons
□ Responsive (desktop + tablet)
□ Public invite flow works end-to-end
□ Invite expired → proper error page
□ 2FA mandatory — cannot complete without 2FA
16. IMPLEMENTATION CHECKLIST
Backend
□ Create user_invite_tokens table
□ Create impersonation_sessions table
□ Add impersonator_id, impersonated_user_id to audit_logs
□ GET /api/users/city-admin — list + filters + pagination
□ POST /api/users/city-admin — create + invite
□ GET /api/users/city-admin/:id — detail
□ PATCH /api/users/city-admin/:id — update
□ PATCH /api/users/city-admin/:id/status — status change + block check
□ DELETE /api/users/city-admin/:id — soft delete + block check
□ POST /api/users/city-admin/:id/resend-invite
□ POST /api/users/city-admin/:id/force-logout
□ GET /api/users/city-admin/export — Excel
□ POST /api/impersonation/start
□ POST /api/impersonation/end
□ GET /api/impersonation/active
□ POST /api/invite/verify
□ POST /api/invite/set-password
□ POST /api/invite/verify-2fa
□ POST /api/invite/complete
□ Impersonation middleware (X-Impersonation-Token)
□ Active data check helper (for deactivate)
□ Invite token generation + email sending
□ Email template: invite email
□ Password policy validator
□ 2FA TOTP generation + verification
□ Backup codes generator (hashed storage)
□ Audit log integration for all writes
□ Transaction for city admin creation (user + city + invite)
Frontend — Super Admin
□ City Admin list page
□ Filter bar (search + city + status + show deleted)
□ Pagination
□ Add City Admin modal
□ City Admin detail page
□ Edit modal
□ Deactivate confirmation (case A + case B blocked)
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
Frontend — Public Invite Flow
□ Invite landing page (/invite/:token)
□ Token verification + error states
□ Set password screen
□ 2FA setup screen (QR + verify)
□ Backup codes display screen
□ Success screen
□ Expired/invalid token screen
□ Mobile responsive (invite flow must work on mobile)
Middleware
□ Impersonation middleware
□ Read-only mode enforcement
□ Auto-expire impersonation
17. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #5

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-05-CityAdmin-Creation.md` naam se save karo
3. Coding agent ko de do

---

## ✅ Is File Mein Kya Covered Hai

| Section | Contents |
|---|---|
| Overview | Purpose + scope |
| Prerequisites | Tables + auth + email |
| Confirmed Decisions | All 22 decisions |
| Scope | IN + OUT |
| User Fields | Standard fields + statuses |
| DB Schema | 2 new tables + audit columns |
| API Endpoints | 16 endpoints (3 categories) |
| API Details | Request/response examples |
| Frontend Screens | 7 screens (Super Admin + invite flow) |
| Impersonation Flow | Detailed flow + audit + middleware |
| Email Templates | Invite email template |
| Business Rules | 24 rules |
| Audit Events | All write actions |
| UI States | Loading, empty, error, success |
| Acceptance Criteria | 42 checklist items |
| Implementation Checklist | Backend + frontend + middleware |

---

## 🎯 Next: RESPONSIBILITY #6 — External Users (Accountant, Marketing, HR Manager)

Ab #6 pe move karein? Ya #5 mein koi change chahiye?
This response is AI-generated, for reference only.
