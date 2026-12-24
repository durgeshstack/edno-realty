RESPONSIBILITY #6 — External Users (Accountant, Marketing)

**Sequence:** #6  
**Role:** Super Admin  
**Depends on:** #1 Auth, #4 Roles & Permissions, #5 City Admin Creation (invite flow infrastructure)  
**Blocks:** Finance ERP operations (Accountant), Marketing reports (Marketing)

---

## 1. OVERVIEW

Super Admin central external users (Accountant, Marketing) create aur manage karta hai — invite-based flow ke through. Ye users **central roles** hain — **koi city assignment nahi**.

**Effective Phase 1 UI scope (confirmed):**
- ✅ **Accountant** — invite flow, 2FA mandatory
- ✅ **Marketing** — invite flow, 2FA optional
- ❌ **HR Manager** — Phase 2 (HRMS module defer)
- ❌ **Super Admin** — **seed data only** — no UI creation

**Key differences from #5 (City Admin):**
- No city assignment
- No active-data block on deactivate/delete
- Only 2 role tabs (Accountant, Marketing)
- 2FA differs per role (Accountant mandatory, Marketing optional)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #4 Roles & Permissions complete — `accountant`, `marketing` roles exist with permissions
- [ ] #5 City Admin Creation complete — invite flow infrastructure exists:
  - `user_invite_tokens` table
  - `impersonation_sessions` table
  - `user_backup_codes` table
  - Email service (SMTP/SES)
  - Public invite flow endpoints (`/api/invite/*`)
- [ ] Super Admin seeded via migration (not via UI)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | UI scope | **Accountant + Marketing** only |
| Q2 | UI structure | **Unified External Users screen with role tabs** |
| Q3 | 2FA policy | **Accountant: mandatory**; **Marketing: optional** (can enable from profile) |
| Q4 | HR Manager | **Phase 2** — defer |
| Q5 | City assignment | **Never** — strictly central |
| Q6 | Super Admin creation | **Seed data only** — no UI |
| Q7 | Creation flow | **Same as #5** — invite-based |
| Q8 | Deactivate / Delete | **Allowed anytime** — sessions revoked on delete; no active-data block |
| Q9 | Impersonation | **Allowed for Accountant + Marketing** (not Super Admin) |
| Q10 | Password reset | **Same as #5** — forgot-password + impersonation |
| Q11 | List filters / columns | **Same as #5** minus City column |
| Q12 | Export | **Excel only** |
| Q13 | Bulk actions | **No** |
| Q14 | Audit | All writes logged |
| Q15 | Super Admin extra confirmation | N/A |

---

## 4. SCOPE

### ✅ IN SCOPE

- Unified External Users screen — tabs: [Accountants] [Marketing]
- List per tab (search + status + show deleted filter)
- Create Accountant / Marketing (invite-based)
- Invite email with login URL + invite link + 2FA instructions (Accountant) / standard invite (Marketing)
- Public invite flow (shared with #5 — password + optional 2FA setup + backup codes)
- Edit user (name, email, mobile)
- Deactivate / reactivate
- Delete (soft)
- Resend invite
- Force logout
- Impersonation (Accountant + Marketing)
- Excel export
- Audit log for all writes

### ❌ OUT OF SCOPE

- **HR Manager** — Phase 2 (HRMS module defer)
- **Super Admin creation** — seed data only (not via UI)
- **City assignment** — never (central roles)
- Direct password reset — not allowed (forgot-password + impersonation)
- Bulk actions — Phase 1 no
- Profile photo, department, HR fields — Phase 2
- Multi-role assignment — each user has exactly 1 role

---

## 5. USER FIELDS

### Standard fields (same as #5 minus city)

| Field | Required | Notes |
|---|---|---|
| `first_name` | ✅ | 2–100 chars |
| `last_name` | ❌ | Optional |
| `email` | ✅ | Unique, valid format |
| `mobile` | ✅ | Unique, 10 digits (India) |
| `role_id` | ✅ | `accountant` OR `marketing` |
| `employee_code` | ✅ | Auto-generated (`EMP####`) |
| `twofa_enabled` | — | Accountant: `true` after invite; Marketing: `false` default (optional) |
| `twofa_secret` | — | Set if 2FA enabled |
| `status` | ✅ | `pending_setup` → `active` → `inactive` / `suspended` |
| `email_verified_at` | — | Set after invite completes |
| `created_by` | ✅ | Super Admin |
| `city_id` | ❌ | Always `NULL` |

**Status values:**
- `pending_setup` — invite sent, not completed
- `active` — invite completed
- `inactive` — deactivated
- `suspended` — suspended
- `deleted` — soft deleted

---

## 6. DATABASE SCHEMA

**No new tables needed.** All required tables created in #5:
- `user_invite_tokens` — shared for invite flow
- `impersonation_sessions` — shared for impersonation
- `user_backup_codes` — from #1 auth
- `audit_logs` — with `impersonator_id` + `impersonated_user_id`

**`users` table — no change.** Existing columns cover everything:
- `city_id` = `NULL` for these roles
- `twofa_enabled` = true for Accountant (after setup), false default for Marketing
- `role_slug` = `accountant` or `marketing`

### Super Admin seed (reference — already done in Phase 1 bootstrap)

```sql
-- Seed: first Super Admin user (not via UI)
INSERT INTO users (employee_code, first_name, email, mobile, password_hash, role_id, role_slug, role_category, status, twofa_enabled)
VALUES (
    'EMP0001', 'Super', 'super@company.com', '9999999999',
    '<bcrypt-hash>',
    (SELECT id FROM roles WHERE slug = 'super_admin'),
    'super_admin', 'external', 'active', true
);
7. API ENDPOINTS
7.1 User Management (Super Admin)
#	Method	Endpoint	Purpose
1	GET	/api/users/external	List Accountant + Marketing (with role filter)
2	POST	/api/users/external	Create + send invite
3	GET	/api/users/external/:id	Detail
4	PATCH	/api/users/external/:id	Update (name, email, mobile)
5	PATCH	/api/users/external/:id/status	Deactivate / reactivate / suspend
6	DELETE	/api/users/external/:id	Soft delete
7	POST	/api/users/external/:id/resend-invite	Resend invite
8	POST	/api/users/external/:id/force-logout	Revoke all sessions
9	GET	/api/users/external/export	Excel export
7.2 Impersonation (reused from #5)
#	Method	Endpoint	Purpose
10	POST	/api/impersonation/start	Same as #5 — target can be accountant/marketing
11	POST	/api/impersonation/end	Same as #5
12	GET	/api/impersonation/active	Same as #5
7.3 Public Invite Flow (reused from #5)
#	Method	Endpoint	Purpose
13	POST	/api/invite/verify	Same — role-aware
14	POST	/api/invite/set-password	Same — returns 2FA setup if role requires
15	POST	/api/invite/verify-2fa	Same — 2FA step (only if role requires)
16	POST	/api/invite/complete	Same — role-aware finalize
Role-aware invite flow:

text
- Accountant: password → 2FA setup → backup codes → complete
- Marketing: password → (2FA setup OPTIONAL — show skip button) → complete
8. API DETAILS
8.1 GET /api/users/external — List
Query params:

text
?role=accountant|marketing|all       (optional, default all)
&search=rajesh                       (optional — name, email, mobile)
&status=active|inactive|suspended|pending_setup|all (optional, default all)
&show_deleted=false                  (optional, default false)
&page=1                              (optional, default 1)
&limit=20                            (optional, max 100)
&sort_by=name                        (optional — name | created_at | last_login_at)
&sort_order=asc                      (optional)
Response:

json
{
  "data": [
    {
      "id": 20,
      "employee_code": "EMP0020",
      "first_name": "Rajesh",
      "last_name": "Kumar",
      "email": "rajesh@company.com",
      "mobile": "9876543210",
      "role": { "id": 3, "slug": "accountant", "name": "Accountant" },
      "status": "active",
      "twofa_enabled": true,
      "last_login_at": "2026-12-20T09:00:00Z",
      "created_at": "2026-12-01T10:00:00Z"
    },
    {
      "id": 21,
      "employee_code": "EMP0021",
      "first_name": "Sunita",
      "last_name": "Sharma",
      "email": "sunita@company.com",
      "mobile": "9876543211",
      "role": { "id": 4, "slug": "marketing", "name": "Marketing" },
      "status": "active",
      "twofa_enabled": false,
      "last_login_at": "2026-12-19T15:00:00Z",
      "created_at": "2026-12-02T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 5,
    "total_pages": 1
  },
  "filters": {
    "role": "all",
    "search": null,
    "status": "all",
    "show_deleted": false
  }
}
8.2 POST /api/users/external — Create + Send Invite
Request:

json
{
  "first_name": "Rajesh",
  "last_name": "Kumar",
  "email": "rajesh@company.com",
  "mobile": "9876543210",
  "role": "accountant",              // accountant | marketing
  "invite_expiry_hours": 48          // optional, default 48
}
Validation:

first_name — required, 2–100 chars

last_name — optional

email — required, valid, unique in users (excluding deleted)

mobile — required, 10 digits, unique in users (excluding deleted)

role — must be accountant or marketing (NOT city_admin, super_admin, hr_manager, internal roles)

invite_expiry_hours — optional, 24–168, default 48

On success:

Create user with:

role_id = accountant OR marketing role ID

role_slug = accountant or marketing

role_category = external

city_id = NULL (always central)

status = pending_setup

twofa_enabled = false

password_hash = NULL

created_by = current Super Admin

employee_code = auto-generated

Generate invite token (raw + hash)

Send invite email (role-aware — includes 2FA instructions for Accountant, optional for Marketing)

Audit log

Success (201):

json
{
  "id": 20,
  "employee_code": "EMP0020",
  "first_name": "Rajesh",
  "last_name": "Kumar",
  "email": "rajesh@company.com",
  "mobile": "9876543210",
  "role": { "id": 3, "slug": "accountant", "name": "Accountant" },
  "status": "pending_setup",
  "invite": {
    "sent_to": "rajesh@company.com",
    "expires_at": "2026-12-22T10:00:00Z"
  },
  "created_at": "2026-12-20T10:00:00Z"
}
Errors:

400 — validation error

403 — invalid role (not accountant/marketing)

409 — duplicate email or mobile

8.3 GET /api/users/external/:id — Detail
Response:

json
{
  "id": 20,
  "employee_code": "EMP0020",
  "first_name": "Rajesh",
  "last_name": "Kumar",
  "email": "rajesh@company.com",
  "mobile": "9876543210",
  "role": { "id": 3, "slug": "accountant", "name": "Accountant" },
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
8.4 PATCH /api/users/external/:id — Update
Request:

json
{
  "first_name": "Rajesh",
  "last_name": "Kumar",
  "email": "rajesh.new@company.com",
  "mobile": "9876543211"
}
Editable fields: first_name, last_name, email, mobile only
Not editable: role, city_id (always NULL)

Response (200): Updated user object

8.5 PATCH /api/users/external/:id/status — Change Status
Request:

json
{
  "status": "inactive",         // active | inactive | suspended
  "reason": "Left company"      // optional
}
Logic (NO active-data block — unlike City Admin):

text
1. Update status
2. If transitioning to inactive/suspended → revoke all active sessions
3. Audit log
Always allowed — no city data to block (central roles).

Success (200):

json
{
  "id": 20,
  "status": "inactive",
  "sessions_revoked": 2,
  "updated_at": "2026-12-20T10:00:00Z"
}
8.6 DELETE /api/users/external/:id — Soft Delete
Logic (NO active-data block):

text
1. Soft delete: deleted_at = NOW(), deleted_by = current_user, status = 'deleted'
2. Revoke all active sessions
3. Audit log
Always allowed — no city assigned, no block condition.

Success (200):

json
{
  "message": "User deleted",
  "id": 20,
  "sessions_revoked": 2
}
8.7 POST /api/users/external/:id/resend-invite
Same as #5 — invalidate old tokens, send new invite email.

Error (409): if user already active (invite already completed).

8.8 POST /api/users/external/:id/force-logout
Same as #5 — revoke all sessions.

Success (200):

json
{
  "message": "All sessions revoked",
  "sessions_revoked": 2
}
8.9 GET /api/users/external/export — Excel Export
Query params: same as list

Response: Excel file download
Filename: ExternalUsers_2026-12-20.xlsx

Columns: Employee Code, Name, Email, Mobile, Role, Status, 2FA, Last Login, Created At

8.10 Impersonation (reuse #5 endpoints)
POST /api/impersonation/start — same body, target can be accountant or marketing (not super_admin).

Extra validation for #6:

Target must be accountant or marketing (or city_admin from #5)

Target cannot be super_admin (always blocked)

Same rules: password re-enter, 30 min max, read_only/full_access mode, banner, audit both IDs

8.11 Public Invite Flow (reuse #5 — role-aware)
Key difference — 2FA step:

Role	Invite flow
Accountant	password → 2FA setup (mandatory) → backup codes → complete
Marketing	password → 2FA setup (optional — skip button) → complete
/api/invite/verify response — role-aware:

json
{
  "valid": true,
  "user": {
    "first_name": "Sunita",
    "email": "sunita@company.com",
    "role": "marketing"
  },
  "setup_step": "password",
  "twofa_required": false      // false for Marketing, true for Accountant
}
/api/invite/set-password response:

Accountant → { "setup_step": "2fa", "twofa_required": true, "twofa": { ... } }

Marketing → { "setup_step": "complete", "twofa_required": false } (skip 2FA, go to backup codes / complete)

/api/invite/complete:

Accountant → after 2FA verification

Marketing → directly after password (2FA optional — can be enabled later from profile)

9. FRONTEND SCREENS
9.1 External Users List (Tabs)
URL: /admin/users/external

text
┌──────────────────────────────────────────────────────────────┐
│  External Users                     [Export ▾] [+ Add User] │
├──────────────────────────────────────────────────────────────┤
│  [Accountants (3)] [Marketing (2)]                            │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Status ▾] [Show 🗑️]                       │
├──────────────────────────────────────────────────────────────┤
│  ┌───────────┬─────────────┬──────┬──────┬────┬──────────┐  │
│  │Code       │Name         │Email │Status│2FA │Last Login│  │
│  ├───────────┼─────────────┼──────┼──────┼────┼──────────┤  │
│  │EMP0020    │Rajesh Kumar │r@co  │ 🟢  │ ✅ │2h ago    │  │
│  │EMP0021    │Sunita Sharma│s@co  │ 🟢  │ — │1d ago    │  │
│  │EMP0022    │Anil Verma   │a@co  │ ⏳  │ — │Never     │  │
│  └───────────┴─────────────┴──────┴──────┴────┴──────────┘  │
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 3       20 per page ▾          │
└──────────────────────────────────────────────────────────────┘
Tabs:

Accountants — filters role=accountant

Marketing — filters role=marketing

Tab badge shows count

Click tab → re-fetch with role filter

Row actions dropdown:

View

Edit

Impersonate

Force Logout

Deactivate / Activate

Resend Invite (if pending_setup)

Delete

Status badges:

🟢 Active

⏳ Pending Setup

🔴 Inactive

⚠️ Suspended

9.2 Add External User Modal
text
┌──────────────────────────────────────┐
│  Add External User               ✕  │
├──────────────────────────────────────┤
│  Role *          [Dropdown ▾]       │
│                  Accountant /       │
│                  Marketing          │
│  First Name *    [____________]     │
│  Last Name       [____________]     │
│  Email *         [____________]     │
│  Mobile *        [____________]     │
│                                      │
│  ℹ️ An invite email will be sent.     │
│  Accountant: 2FA mandatory during    │
│  setup.                              │
│  Marketing: 2FA optional.            │
├──────────────────────────────────────┤
│           [Cancel]  [Send Invite]   │
└──────────────────────────────────────┘
Behavior:

Role dropdown: only accountant, marketing

On submit → optimistic add to active tab

API call → on success → toast "Invite sent to email"

On error → inline error

9.3 External User Detail
URL: /admin/users/external/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Rajesh Kumar · Accountant        [Edit] [⋮]       │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Employee Code       │ EMP0020                        │    │
│  │ Email               │ rajesh@company.com             │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Role                │ Accountant                     │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ 2FA                 │ ✅ Enabled (mandatory)          │    │
│  │ Last Login          │ 2 hours ago · 1.2.3.4         │    │
│  │ Created             │ Dec 1, 2026 · by Super Admin  │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  INVITE HISTORY                                               │
│  • Invite sent: Dec 1, 2026 · Completed: Dec 1, 2026         │
│  • Resends: 0                                                 │
│                                                               │
│  ACTIVE SESSIONS (2)                                          │
│  [Force Logout All]                                           │
│                                                               │
│  RECENT AUDIT LOG                                             │
│  [View full audit →]                                          │
└──────────────────────────────────────────────────────────────┘
Note: No "City" field (central roles).

9.4 Public Invite Flow (role-aware)
Same as #5 with 2FA step variance:

Marketing user — 2FA optional:

text
┌──────────────────────────────────────┐
│  Step 2: 2FA Setup (Optional)         │
├──────────────────────────────────────┤
│  2FA adds an extra layer of security. │
│  You can enable it now or later from  │
│  your profile settings.               │
│                                      │
│  [Set up 2FA]  [Skip for now]        │
└──────────────────────────────────────┘
Accountant — 2FA mandatory: Same as #5 (no skip button).

10. EMAIL TEMPLATES
Accountant Invite Email
text
Subject: Welcome to [Company] — Set up your Accountant account

Hi [First Name],

Your Accountant account has been created.

To set up your account, click the link below:
[Invite Link]

This link expires on [Expiry Date/Time] and can only be used once.

During account setup, you will:
1. Set your password
2. Set up 2FA (mandatory) — scan QR with Google Authenticator or Authy
3. Save your backup codes

For 2FA setup, you will need:
- A smartphone with Google Authenticator or Authy installed

Need help? Contact your Super Admin.

Thanks,
[Company Name]
Marketing Invite Email
text
Subject: Welcome to [Company] — Set up your Marketing account

Hi [First Name],

Your Marketing account has been created.

To set up your account, click the link below:
[Invite Link]

This link expires on [Expiry Date/Time] and can only be used once.

During account setup, you will:
1. Set your password
2. (Optional) Set up 2FA — recommended for security
3. Save your backup codes

Need help? Contact your Super Admin.

Thanks,
[Company Name]
11. BUSINESS RULES
#	Rule	Enforcement
BR-1	Invite-based creation only	No direct password by Super Admin
BR-2	Invite single-use, expires after TTL (48h default)	user_invite_tokens
BR-3	Accountant — 2FA mandatory	Invite flow forces 2FA step
BR-4	Marketing — 2FA optional	Invite flow allows skip; can enable from profile
BR-5	No city assignment — central roles	city_id always NULL
BR-6	Role locked — cannot change after creation	Backend — no role_id update endpoint
BR-7	Email unique (excluding deleted)	DB + validation
BR-8	Mobile unique (excluding deleted)	DB + validation
BR-9	Deactivate — allowed anytime, auto-revoke sessions	No active-data block
BR-10	Delete — allowed anytime, soft delete, revoke sessions	No block condition
BR-11	Impersonation — allowed for Accountant + Marketing	Not Super Admin
BR-12	Impersonation — same rules as #5 (password re-enter, 30 min, banner, audit both)	Reused middleware
BR-13	Force logout — revoke all sessions	user_sessions
BR-14	Resend invite — only for pending_setup users	Validation
BR-15	Password policy — min 8 chars, 1 upper/lower/digit/special	Validation
BR-16	All writes audit logged	audit_logs
BR-17	HR Manager — Phase 2	Not in UI scope
BR-18	Super Admin — seed only	No UI creation
BR-19	Only 2 role options in UI — accountant, marketing	Backend validates role
BR-20	Bulk actions — none	Phase 1 no
12. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
External user created	user	create	name, email, mobile, role
Invite sent	user	invite_sent	email, expires_at
Invite resent	user	invite_resent	email, expires_at
Invite completed	user	invite_completed	completed_at
User updated	user	update	old vs new
Status changed	user	status_change	old status, new status, reason
User deleted	user	delete	id, email
Force logout	user	force_logout	sessions_revoked
Impersonation start/end	impersonation	start/end	target_user_id, mode, duration
Action during impersonation	varies	varies	impersonator_id + impersonated_user_id
View/list	❌	—	Not logged
13. UI STATES
Loading states
List skeleton (tab content)

Detail skeleton

Button loading states

Tab switch loading

Empty states
State	Display
No Accountants yet	"No Accountants yet" + "Add Accountant" CTA
No Marketing users yet	"No Marketing users yet" + "Add Marketing user" CTA
No filter results	"No users found matching filters" + "Clear Filters"
No active sessions	"No active sessions"
Error states
API error → toast

Optimistic failure → rollback + toast

Impersonation password error → inline

Success states
Created → toast "Invite sent to email"

Updated → toast

Status changed → toast

Deleted → toast + row removed

Impersonation started → banner shown

14. ACCEPTANCE CRITERIA
□ External Users screen loads with 2 tabs (Accountants, Marketing)
□ Tab badge shows count per role
□ Tab switch re-fetches with role filter
□ Search filter works (name, email, mobile)
□ Status filter works
□ Show deleted toggle works
□ Create Accountant — invite email sent with 2FA instructions (mandatory)
□ Create Marketing — invite email sent with 2FA optional instructions
□ Accountant invite flow: password → 2FA setup (mandatory, no skip) → backup codes → complete
□ Marketing invite flow: password → 2FA setup (optional, skip button) → complete
□ After complete → login with email + password (+ 2FA for Accountant)
□ Invite expires after 48h
□ Invite single-use
□ Resend invite invalidates old token
□ Edit — name, email, mobile editable; role locked
□ Deactivate — allowed anytime, sessions revoked
□ Delete — allowed anytime, soft delete, sessions revoked
□ Force logout — all sessions revoked
□ Impersonate Accountant works (password re-enter, 30 min, banner)
□ Impersonate Marketing works
□ Cannot impersonate Super Admin (403)
□ Excel export works (filtered)
□ All writes audit logged
□ Empty states shown
□ Error states + retry
□ Loading skeletons
□ Responsive (desktop + tablet)
□ Accountant 2FA mandatory — cannot complete without 2FA
□ Marketing 2FA optional — can complete without 2FA
□ Marketing can enable 2FA later from profile
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/users/external — list + filters + role filter
□ POST /api/users/external — create + invite (role-aware)
□ GET /api/users/external/:id — detail
□ PATCH /api/users/external/:id — update (name, email, mobile)
□ PATCH /api/users/external/:id/status — status change (no block)
□ DELETE /api/users/external/:id — soft delete (no block)
□ POST /api/users/external/:id/resend-invite
□ POST /api/users/external/:id/force-logout
□ GET /api/users/external/export — Excel
□ Reuse /api/impersonation/* from #5 (add validation: target can be accountant/marketing)
□ Reuse /api/invite/* from #5 (role-aware: 2FA required vs optional)
□ Role validation — only accountant/marketing allowed
□ Active sessions revoke on deactivate/delete
□ Email templates: Accountant invite, Marketing invite
□ Audit log integration for all writes
□ Confirm Super Admin seed exists (not via UI)
Frontend — Super Admin
□ External Users screen with tabs
□ Tab badge counts
□ Filter bar (search + status + show deleted)
□ Pagination
□ Add External User modal (role dropdown: accountant/marketing only)
□ Detail page
□ Edit modal
□ Deactivate confirmation
□ Delete confirmation
□ Resend invite confirmation
□ Force logout confirmation
□ Impersonation modal (reused from #5)
□ Impersonation banner (reused from #5)
□ Export dropdown (Excel only)
□ Optimistic UI handlers
□ Toast notifications
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Responsive layout
Frontend — Public Invite Flow (reused from #5)
□ Role-aware 2FA step (mandatory for Accountant, optional for Marketing)
□ Marketing "Skip for now" button
□ Rest of flow same as #5
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #6

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-06-External-Users.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | #5 City Admin | #6 External Users |
|---|---|---|
| Roles | City Admin | Accountant, Marketing |
| City | Mandatory 1 city | **Never** |
| 2FA | Mandatory | Accountant: mandatory; Marketing: optional |
| Deactivate block | If city has active data | **Never** (always allowed) |
| Delete block | If city assigned | **Never** |
| Impersonation | Allowed | Allowed (Accountant + Marketing) |
| HR Manager | N/A | **Phase 2** (deferred) |
| Super Admin | N/A | **Seed data only** |
| Tabs | N/A | Accountants \| Marketing |

---


