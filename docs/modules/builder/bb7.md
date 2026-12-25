# RESPONSIBILITY-BB-07 — Security (Builder Portal)

**Sequence:** BB-07 (Builder Portal #7)  
**Role:** Builder (external — single login)  
**Depends on:** #1 Auth, #7 Builder Onboarding, BB-06 Profile  
**Blocks:** Builder account security — password, 2FA (mandatory), sessions

---

## 1. OVERVIEW

Builder apne **account security** ko manage karta hai — password change, 2FA (mandatory — enabled from onboarding), backup codes regeneration, active sessions, login history.

**Core principle:**
- **Auto-scoped to own builder** (`builder_id = currentUser.builder_id`)
- **Self-manage only** — no admin actions
- **2FA mandatory** — always enabled (cannot disable — from #7 D-04)
- **Password change revokes other sessions**
- **Session management** — view + logout individual/all
- **Login history** — own logins only (success + fail)
- **Backup codes** — regenerate only (2FA cannot be disabled)
- **Single login** — Builder Owner only (no team)

**Key difference from Partner Portal (PP-08):**
- Builder 2FA **mandatory** — cannot be disabled
- Builder cannot re-setup 2FA (already enabled from onboarding)
- Builder can only **regenerate backup codes**

**What Builder does:**
- Change password (current + new + confirm)
- View 2FA status (always enabled — read-only)
- Regenerate backup codes (password required)
- View active sessions
- Logout specific session
- Logout all other sessions
- View login history (own)
- View password policy requirements
- View last password change

**What Builder does NOT do:**
- Disable 2FA (mandatory — cannot disable)
- Re-setup 2FA (already enabled from onboarding)
- Change password for other builders
- View other builders' sessions
- View other builders' login history
- Access admin security settings
- Change password policy (Super Admin only)
- Change session timeout (Super Admin only)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Builder login (with 2FA)
- [ ] #7 Builder Onboarding complete — builder active + 2FA enabled + backup codes generated
- [ ] BB-06 Profile complete — profile management
- [ ] Phase 1 base tables: `builders`, `builder_sessions`, `builder_backup_codes`, `login_history`, `audit_logs`
- [ ] `builders` table has: `password_hash`, `twofa_enabled`, `twofa_secret`, `password_changed_at`, `last_login_at`, `last_login_ip`, `failed_login_attempts`, `locked_until`
- [ ] `builder_sessions` exists (from #7)
- [ ] `builder_backup_codes` exists (from #7)
- [ ] `login_history` exists (from #1) with `user_type = 'builder'`
- [ ] Settings: `system.password_min_length`, `system.password_require_upper`, `system.password_require_lower`, `system.password_require_number`, `system.password_require_special`, `system.session_timeout_minutes`, `system.refresh_token_days`, `system.remember_me_days`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-scoped to own builder** |
| D-2 | Password change | **Allowed** — current + new + confirm |
| D-3 | Password change revokes other sessions | **✅ Yes** (except current) |
| D-4 | 2FA | **🔒 Mandatory** — always enabled |
| D-5 | 2FA disable | **❌ Not allowed** (mandatory) |
| D-6 | 2FA re-setup | **❌ Not allowed** (already enabled) |
| D-7 | Backup codes regenerate | **✅ Allowed** (password required) |
| D-8 | Backup codes | **10 codes** — shown once, hashed storage |
| D-9 | Sessions view | **Own sessions only** |
| D-10 | Logout specific session | **✅ Allowed** (except current) |
| D-11 | Logout all other sessions | **✅ Allowed** |
| D-12 | Login history | **Own logins only** (success + fail) |
| D-13 | Login history pagination | **20/page**, newest first |
| D-14 | Password policy | **From settings** (min 8, upper/lower/digit/special) |
| D-15 | Password same as current | **❌ Blocked** — must be different |
| D-16 | Forgot password | **Via login page** — email OTP + reset link (from #1) |
| D-17 | Session timeout | **From settings** (default 60 min) |
| D-18 | Remember me | **From settings** (default 30 days) |
| D-19 | Export | **❌ Not available** |
| D-20 | Audit log | Security changes logged |
| D-21 | Backup codes regen rate limit | **3/day** |
| D-22 | Cross-builder access | **Blocked (403)** |

---

## 4. SCOPE

### ✅ IN SCOPE

#### Password Management
- Change password (current + new + confirm)
- Password policy display
- Last password change timestamp
- Password strength indicator (frontend)
- Forgot password (link to login page flow)

#### 2FA Management (Read + Backup Codes)
- View 2FA status (always enabled — read-only)
- View backup codes remaining count
- Regenerate backup codes (password required)
- **No disable option** (mandatory)
- **No re-setup option** (already enabled)

#### Session Management
- View active sessions (list with device + IP + last active)
- Logout specific session
- Logout all other sessions
- Current session indicator

#### Login History
- View own login history (success + fail)
- Filters (status, date range, IP)
- Pagination
- Failed login reasons visible

### ❌ OUT OF SCOPE

- Disable 2FA — not allowed (mandatory)
- Re-setup 2FA — not allowed
- Change password policy — Super Admin only
- Change session timeout — Super Admin only
- View other builders' sessions/history — blocked
- Admin impersonation logging — separate (from #7)
- Export login history — Phase 1 no
- IP whitelisting — Phase 2
- Device management — Phase 2

---

## 5. DATABASE SCHEMA

### Existing tables (no changes needed)

```sql
-- builders (exists from #7)
-- builder_sessions (exists from #7)
-- builder_backup_codes (exists from #7)
-- login_history (exists from #1)
-- audit_logs (exists from #15)
builders — security-related columns
sql
-- password_hash VARCHAR(255) NOT NULL
-- twofa_enabled BOOLEAN NOT NULL DEFAULT TRUE   -- mandatory for builders
-- twofa_secret VARCHAR(255) NOT NULL
-- password_changed_at TIMESTAMPTZ
-- last_login_at TIMESTAMPTZ
-- last_login_ip VARCHAR(45)
-- failed_login_attempts INT NOT NULL DEFAULT 0
-- locked_until TIMESTAMPTZ
builder_sessions — from #7
sql
-- id, builder_id, token_hash, ip_address, user_agent, device_type,
-- expires_at, revoked_at, created_at
builder_backup_codes — from #7
sql
-- id, builder_id, code_hash, used_at, created_at
login_history — from #1 (polymorphic)
sql
-- id, user_type ('builder'), user_id, ip_address, user_agent,
-- status ('success' | 'failed'), failure_reason, created_at
No schema changes needed.

6. PASSWORD MANAGEMENT
6.1 Change Password Flow
text
1. Builder clicks "Change Password" button (BB-07 page)
2. Modal opens with form:
   - Current Password *
   - New Password *
   - Confirm Password *
   - Password strength indicator
   - Password policy requirements list
3. Builder fills form
4. Client-side validation:
   - Password meets policy (from settings)
   - New ≠ current
   - New == confirm
5. Submit → POST /api/builder/security/change-password
6. Server validation:
   - Current password matches (bcrypt compare)
   - New password meets policy
   - New ≠ current
7. On success:
   - Update password_hash
   - password_changed_at = NOW()
   - Revoke all other sessions (except current)
   - Audit log
8. Response: success + sessions_revoked count
9. Toast: "Password changed. Other sessions logged out."
6.2 Password Policy Display
From settings:

text
┌──────────────────────────────────────────┐
│  PASSWORD REQUIREMENTS                    │
│  ✅ Minimum 8 characters                  │
│  ✅ At least 1 uppercase letter           │
│  ✅ At least 1 lowercase letter           │
│  ✅ At least 1 number                     │
│  ✅ At least 1 special character (!@#$...)│
└──────────────────────────────────────────┘
Live validation — checklist items turn green as builder types.

6.3 Password Strength Indicator
Strength	Indicator	Criteria
Weak	🔴 Red	< 8 chars or missing 3+ requirements
Medium	🟡 Yellow	8+ chars, missing 1-2 requirements
Strong	🟢 Green	8+ chars + all requirements
6.4 Forgot Password Flow
From login page — not from BB-07:

Builder clicks "Forgot Password?" on login page

Enters login email

System sends password reset email with link (valid 15 min)

Builder clicks link → reset password page

Sets new password (meeting policy)

System updates password + revokes all sessions

Builder can login with new password (2FA still required)

From BB-07: Link/button "Forgot Password?" → navigates to /builder/login

7. 2FA MANAGEMENT (MANDATORY — READ-ONLY + BACKUP CODES)
7.1 2FA Status Display
2FA is always enabled for builders (mandatory from #7):

text
┌──────────────────────────────────────────┐
│  TWO-FACTOR AUTHENTICATION                │
│                                           │
│  Status: ✅ Enabled (Mandatory)           │
│  Enabled at: Dec 1, 2026                  │
│  Backup codes remaining: 8/10             │
│                                           │
│  2FA is mandatory for builder accounts   │
│  and cannot be disabled.                  │
│                                           │
│  [Regenerate Backup Codes]                │
└──────────────────────────────────────────┘
Note: No "Disable 2FA" button. No "Enable 2FA" button (already enabled). Only "Regenerate Backup Codes" action.

7.2 Backup Codes Regeneration
Allowed anytime (with password re-verify):

text
1. Click "Regenerate Backup Codes"
2. Modal opens:
   - Warning: "Old backup codes will be invalidated"
   - Current Password *
3. POST /api/builder/security/2fa/regenerate-backup-codes
4. Server validates:
   - Password matches
   - Rate limit: max 3/day
5. On success:
   - Delete old backup codes (set used_at = NOW() or delete)
   - Generate 10 new backup codes
   - Store hashed in `builder_backup_codes`
   - Audit log
6. Show new backup codes (once) — modal:
   - 10 codes displayed
   - Copy All button
   - Download TXT button
   - "I have saved these codes" checkbox
   - "Complete" button
Rate limit: Max 3 regenerations per day (per builder). If exceeded → 429 "Daily limit reached. Try again tomorrow."

7.3 Backup Codes Format
text
ABCD-EFGH-1234
IJKL-MNOP-5678
QRST-UVWX-9012
...
10 codes

Alphanumeric + dashes

Single-use each

Hashed storage in builder_backup_codes

Shown once at generation

7.4 Backup Codes Usage (Login)
Not a security page action — happens at login:

Builder login → enters email + password

2FA screen appears

Builder enters 6-digit TOTP code OR backup code

If backup code used → marked as used (used_at = NOW())

Login proceeds

Note: Backup code usage is a login flow action (#1 Auth). Not part of BB-07.

8. SESSION MANAGEMENT
8.1 Session List Display
text
┌──────────────────────────────────────────────┐
│  ACTIVE SESSIONS (2)              [Logout All Other]│
├──────────────────────────────────────────────┤
│  ┌────────────────────────────────────────┐ │
│  │ 🟢 Current Session                     │ │
│  │ Chrome on macOS · 1.2.3.4              │ │
│  │ Started: Dec 24, 2026 · 10:00 AM       │ │
│  │ Last active: Just now                  │ │
│  └────────────────────────────────────────┘ │
│                                              │
│  ┌────────────────────────────────────────┐ │
│  │ ⚪ Other Session                       │ │
│  │ Safari on iPhone · 5.6.7.8             │ │
│  │ Started: Dec 20, 2026 · 3:00 PM        │ │
│  │ Last active: 2 hours ago               │ │
│  │                          [Logout]      │ │
│  └────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘
8.2 Session Data
Field	Details
Device	Browser + OS parsed from user_agent
IP Address	From session record
Started	created_at
Last Active	last_active_at
Expires	expires_at
Current	Badge (based on current token)
Actions	Logout (for non-current sessions)
8.3 Logout Session
Individual session logout:

text
1. Click "Logout" on session row
2. Confirm dialog: "Logout this session?"
3. POST /api/builder/security/sessions/:id/logout
4. Server validates:
   - Session belongs to builder
   - Session is not current
5. On success:
   - Session revoked (revoked_at = NOW())
   - Audit log
6. Toast: "Session logged out."
Cannot logout current session — use "Logout" button in header.

Logout all other sessions:

text
1. Click "Logout All Other Sessions"
2. Confirm dialog: "Logout all other sessions? Your current session will remain active."
3. POST /api/builder/security/sessions/logout-all
4. Server revokes all sessions except current
5. Audit log
6. Toast: "All other sessions logged out (2 revoked)."
8.4 Session Limit
Max 5 active sessions per builder (from #1 auth decision). If builder tries to create 6th session:

Oldest non-current session is auto-revoked

Or login blocked with "Too many active sessions"

Recommendation: auto-revoke oldest

9. LOGIN HISTORY
9.1 Login History List
text
┌──────────────────────────────────────────────┐
│  Login History                                │
├──────────────────────────────────────────────┤
│  [Status ▾] [Date Range ▾]                   │
├──────────────────────────────────────────────┤
│  ┌──────────────┬─────────┬──────┬─────────┐ │
│  │Date/Time     │Status   │IP    │Reason   │ │
│  ├──────────────┼─────────┼──────┼─────────┤ │
│  │Dec 24 10:00  │🟢 Success│1.2.3 │—        │ │
│  │Dec 24 09:59  │🔴 Failed │1.2.3 │bad_pass │ │
│  │Dec 23 15:00  │🟢 Success│5.6.7 │—        │ │
│  │Dec 22 14:00  │🔴 Failed │5.6.7 │2fa_fail │ │
│  └──────────────┴─────────┴──────┴─────────┘ │
│                                              │
│  ◀ 1 2 3 ▶   Showing 1–20 of 45  20/page  │
└──────────────────────────────────────────────┘
9.2 Login History Fields
Field	Details
Date/Time	created_at
Status	🟢 Success / 🔴 Failed
IP Address	ip_address
Failure Reason	bad_password / otp_invalid / locked / inactive / 2fa_failed
9.3 Login History Filters
Filter	Type	Default
Status	Dropdown	All
Date Range	Preset + custom	Last 30 days
IP Address	Text	—
Max date range: 2 years

Pagination: 20/page, newest first

9.4 What's Tracked
Event	Logged?
Successful login	✅
Failed login (bad password)	✅
Failed login (2FA failed)	✅
Failed login (account locked)	✅
Failed login (account inactive)	✅
Failed login (OTP invalid)	✅
Logout	❌ (not in login_history)
Password change	❌ (in audit log)
2FA backup code used	❌ (in audit log)
Backup codes regenerated	❌ (in audit log)
Note: Only login attempts (success/fail) in login_history. Other security events in audit_logs.

10. DATABASE QUERIES
Query for active sessions
sql
SELECT
    id, ip_address, user_agent, device_type,
    created_at, last_active_at, expires_at
FROM builder_sessions
WHERE builder_id = :builderId
  AND revoked_at IS NULL
  AND expires_at > NOW()
ORDER BY created_at DESC;
Query for login history
sql
SELECT
    id, ip_address, user_agent, status, failure_reason, created_at
FROM login_history
WHERE user_type = 'builder'
  AND user_id = :builderId
ORDER BY created_at DESC
LIMIT :limit OFFSET :offset;
Query for backup codes count
sql
SELECT COUNT(*) AS remaining
FROM builder_backup_codes
WHERE builder_id = :builderId
  AND used_at IS NULL;
11. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/builder/security/overview	Security overview (2FA status, last password change, session count)
2	POST	/api/builder/security/change-password	Change password
3	POST	/api/builder/security/2fa/regenerate-backup-codes	Regenerate backup codes
4	GET	/api/builder/security/backup-codes/count	Remaining backup codes count
5	GET	/api/builder/security/sessions	List active sessions
6	POST	/api/builder/security/sessions/:id/logout	Logout specific session
7	POST	/api/builder/security/sessions/logout-all	Logout all other sessions
8	GET	/api/builder/security/login-history	Login history (filters + pagination)
Note: No 2FA setup/disable/confirm endpoints — 2FA mandatory, already enabled from onboarding.

12. API DETAILS
12.1 GET /api/builder/security/overview
Response:

json
{
  "builder_id": 1,
  "twofa": {
    "enabled": true,
    "mandatory": true,
    "enabled_at": "2026-12-01T10:00:00Z",
    "backup_codes_remaining": 8,
    "can_disable": false,
    "can_regenerate_backup_codes": true
  },
  "password": {
    "last_changed_at": "2026-12-01T10:00:00Z",
    "days_since_change": 23
  },
  "sessions": {
    "active_count": 2,
    "max_allowed": 5
  },
  "login_summary": {
    "last_login_at": "2026-12-24T10:00:00Z",
    "last_login_ip": "1.2.3.4",
    "failed_attempts_last_7_days": 1
  },
  "password_policy": {
    "min_length": 8,
    "require_upper": true,
    "require_lower": true,
    "require_number": true,
    "require_special": true
  }
}
12.2 POST /api/builder/security/change-password
Request:

json
{
  "current_password": "OldPassword@123",
  "new_password": "NewPassword@456",
  "confirm_password": "NewPassword@456"
}
Validation:

current_password — required, must match existing password hash

new_password — required, meets policy

confirm_password — required, must match new_password

new_password !== current_password

On success:

Update password_hash (bcrypt 12 rounds)

password_changed_at = NOW()

Revoke all builder_sessions except current

Audit log

Response

Success (200):

json
{
  "message": "Password changed successfully. Other sessions logged out.",
  "sessions_revoked": 2,
  "password_changed_at": "2026-12-24T10:00:00Z"
}
Errors:

400 — validation error / password doesn't meet policy

401 — current password incorrect

400 — new password same as current

Error (401):

json
{
  "error": "invalid_current_password",
  "message": "Current password is incorrect."
}
Error (400) — policy violation:

json
{
  "error": "password_policy_violation",
  "message": "Password must meet all requirements.",
  "violations": [
    "must_contain_uppercase",
    "must_contain_special_character"
  ]
}
12.3 POST /api/builder/security/2fa/regenerate-backup-codes
Request:

json
{
  "password": "CurrentPassword@123"
}
Validation:

Password matches

2FA must be enabled (always true for builders)

Rate limit: max 3 per day

On success:

Delete old backup codes (set used_at = NOW() or delete)

Generate 10 new backup codes

Store hashed in builder_backup_codes

Audit log

Return new codes (shown once)

Success (200):

json
{
  "backup_codes": [
    "ABCD-EFGH-1234",
    "IJKL-MNOP-5678",
    "QRST-UVWX-9012",
    "YZAB-CDEF-3456",
    "GHIJ-KLMN-7890",
    "OPQR-STUV-1234",
    "WXYZ-ABCD-5678",
    "EFGH-IJKL-9012",
    "MNOP-QRST-3456",
    "UVWX-YZAB-7890"
  ],
  "remaining_after_generation": 10,
  "message": "Backup codes regenerated. Save them securely. They will not be shown again."
}
Errors:

401 — invalid password

429 — daily limit reached:

json
{
  "error": "rate_limit_exceeded",
  "message": "Backup codes can only be regenerated 3 times per day. Try again tomorrow.",
  "max_per_day": 3
}
12.4 GET /api/builder/security/backup-codes/count
Response:

json
{
  "remaining": 8,
  "total_generated": 10,
  "used": 2
}
12.5 GET /api/builder/security/sessions
Response:

json
{
  "sessions": [
    {
      "id": 123,
      "ip_address": "1.2.3.4",
      "user_agent": "Chrome on macOS",
      "device_type": "web",
      "created_at": "2026-12-24T10:00:00Z",
      "last_active_at": "2026-12-24T10:30:00Z",
      "expires_at": "2026-12-24T11:30:00Z",
      "is_current": true,
      "actions_available": {
        "can_logout": false
      }
    },
    {
      "id": 122,
      "ip_address": "5.6.7.8",
      "user_agent": "Safari on iPhone",
      "device_type": "mobile",
      "created_at": "2026-12-20T15:00:00Z",
      "last_active_at": "2026-12-22T10:00:00Z",
      "expires_at": "2026-12-27T15:00:00Z",
      "is_current": false,
      "actions_available": {
        "can_logout": true
      }
    }
  ],
  "total": 2,
  "max_allowed": 5
}
12.6 POST /api/builder/security/sessions/:id/logout
Validation:

Session exists

Session belongs to current builder

Session is not current session

On success:

revoked_at = NOW()

Audit log

Success (200):

json
{
  "message": "Session logged out."
}
Errors:

403 — cross-builder or current session

404 — session not found

12.7 POST /api/builder/security/sessions/logout-all
Request: empty body

On success:

Revoke all builder_sessions for current builder except current

Audit log

Success (200):

json
{
  "sessions_revoked": 2,
  "message": "All other sessions logged out."
}
12.8 GET /api/builder/security/login-history
Query params:

text
?status=success|failed|all
&failure_reason=bad_password|otp_invalid|locked|inactive|2fa_failed|all
&ip_address=1.2.3.4
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_order=desc
Role scoping: Middleware auto-filters user_type = 'builder' AND user_id = currentUser.builder_id

Response:

json
{
  "data": [
    {
      "id": 1000,
      "status": "success",
      "ip_address": "1.2.3.4",
      "user_agent": "Chrome on macOS",
      "failure_reason": null,
      "created_at": "2026-12-24T10:00:00Z"
    },
    {
      "id": 999,
      "status": "failed",
      "ip_address": "1.2.3.4",
      "user_agent": "Chrome on macOS",
      "failure_reason": "bad_password",
      "created_at": "2026-12-24T09:59:30Z"
    },
    {
      "id": 998,
      "status": "failed",
      "ip_address": "5.6.7.8",
      "user_agent": "Safari on iPhone",
      "failure_reason": "2fa_failed",
      "created_at": "2026-12-23T15:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 45,
    "total_pages": 3
  }
}
13. FRONTEND SCREENS
Screen 1: Security Page (Main)
URL: /builder/security

text
┌──────────────────────────────────────────────────────────────┐
│  Security · ABC Developers                                   │
├──────────────────────────────────────────────────────────────┤
│  PASSWORD                                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Last changed: Dec 1, 2026 · 23 days ago               │    │
│  │ [Change Password]                                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  TWO-FACTOR AUTHENTICATION (Mandatory)                        │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Status: ✅ Enabled (Mandatory)                       │    │
│  │ Enabled at: Dec 1, 2026                               │    │
│  │ Backup codes remaining: 8/10                          │    │
│  │                                                       │    │
│  │ 2FA is mandatory for builder accounts and cannot     │    │
│  │ be disabled.                                          │    │
│  │                                                       │    │
│  │ [Regenerate Backup Codes]                             │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  ACTIVE SESSIONS (2)                       [Logout All Other]│
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 🟢 Current Session                                    │    │
│  │ Chrome on macOS · 1.2.3.4                             │    │
│  │ Started: Dec 24, 2026 · 10:00 AM                      │    │
│  │ Last active: Just now                                 │    │
│  └──────────────────────────────────────────────────────┘    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ ⚪ Safari on iPhone · 5.6.7.8               [Logout] │    │
│  │ Started: Dec 20, 2026 · 3:00 PM                       │    │
│  │ Last active: 2 hours ago                              │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  RECENT LOGIN HISTORY (5)              [View All →]          │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 🟢 Dec 24, 10:00 AM · Chrome · 1.2.3.4                │    │
│  │ 🔴 Dec 24, 9:59 AM · Chrome · 1.2.3.4 (bad password)  │    │
│  │ 🟢 Dec 23, 3:00 PM · Safari · 5.6.7.8                 │    │
│  │ 🔴 Dec 22, 2:00 PM · Safari · 5.6.7.8 (2FA failed)    │    │
│  │ 🟢 Dec 21, 11:00 AM · Chrome · 1.2.3.4                │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Features:

Password section (last changed + change button)

2FA section (status + backup codes + regenerate — no disable button)

Active sessions (list + logout individual + logout all)

Recent login history (5 most recent + view all link)

Screen 2: Change Password Modal
text
┌──────────────────────────────────────────┐
│  Change Password                     ✕  │
├──────────────────────────────────────────┤
│  Current Password *                       │
│  [********************]                   │
│                                           │
│  New Password *                           │
│  [********************]                   │
│  Strength: 🟢 Strong                      │
│                                           │
│  Confirm New Password *                   │
│  [********************]                   │
│                                           │
│  PASSWORD REQUIREMENTS                    │
│  ✅ 8+ characters                         │
│  ✅ 1 uppercase                           │
│  ✅ 1 lowercase                           │
│  ✅ 1 number                              │
│  ✅ 1 special character                   │
│                                           │
│  ⚠️ Other sessions will be logged out.   │
│                                           │
│  [Cancel]  [Change Password]              │
└──────────────────────────────────────────┘
Screen 3: Regenerate Backup Codes Modal
text
┌──────────────────────────────────────────┐
│  Regenerate Backup Codes             ✕  │
├──────────────────────────────────────────┤
│  ⚠️ Old backup codes will be invalidated. │
│  New codes will be shown once.            │
│                                           │
│  Current Password *                       │
│  [********************]                   │
│                                           │
│  Note: You can regenerate up to 3 times   │
│  per day.                                 │
│                                           │
│  [Cancel]  [Regenerate]                   │
└──────────────────────────────────────────┘
Screen 4: New Backup Codes Display Modal
text
┌──────────────────────────────────────────────┐
│  New Backup Codes                        ✕  │
├──────────────────────────────────────────────┤
│  ⚠️ Save these backup codes in a safe place.  │
│  They will NOT be shown again.               │
│                                              │
│  ┌────────────────────────────────────┐      │
│  │ ABCD-EFGH-1234                     │      │
│  │ IJKL-MNOP-5678                     │      │
│  │ QRST-UVWX-9012                     │      │
│  │ YZAB-CDEF-3456                     │      │
│  │ GHIJ-KLMN-7890                     │      │
│  │ OPQR-STUV-1234                     │      │
│  │ WXYZ-ABCD-5678                     │      │
│  │ EFGH-IJKL-9012                     │      │
│  │ MNOP-QRST-3456                     │      │
│  │ UVWX-YZAB-7890                     │      │
│  └────────────────────────────────────┘      │
│                                              │
│  [Copy All]  [Download TXT]                  │
│                                              │
│  ☐ I have saved these backup codes           │
│                                              │
│  [Complete]                                  │
└──────────────────────────────────────────────┘
Screen 5: Login History Page
URL: /builder/security/login-history

text
┌──────────────────────────────────────────────┐
│  ← Back to Security   Login History           │
├──────────────────────────────────────────────┤
│  [Status ▾] [Date Range ▾] [IP]              │
├──────────────────────────────────────────────┤
│  ┌──────────────┬─────────┬──────┬─────────┐ │
│  │Date/Time     │Status   │IP    │Reason   │ │
│  ├──────────────┼─────────┼──────┼─────────┤ │
│  │Dec 24 10:00  │🟢 Success│1.2.3 │—        │ │
│  │Dec 24 09:59  │🔴 Failed │1.2.3 │bad_pass │ │
│  │Dec 23 15:00  │🟢 Success│5.6.7 │—        │ │
│  └──────────────┴─────────┴──────┴─────────┘ │
│                                              │
│  ◀ 1 2 3 ▶   Showing 1–20 of 45  20/page  │
└──────────────────────────────────────────────┘
14. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-scoped to own builder	Backend middleware
BR-2	Password change — current + new + confirm	Validation
BR-3	Password change revokes other sessions	Backend (except current)
BR-4	Password policy from settings	Backend validation
BR-5	New password ≠ current	Backend
BR-6	2FA mandatory — cannot be disabled	No disable endpoint
BR-7	2FA cannot be re-setup	No setup endpoint
BR-8	Backup codes regeneration — password required	Backend validation
BR-9	Backup codes — 10 generated, shown once	Backend
BR-10	Backup codes — single-use each	used_at check
BR-11	Backup codes regen rate limit: 3/day	Backend
BR-12	Session list — own only	Backend scope
BR-13	Cannot logout current session via session endpoint	Backend check
BR-14	Logout all — except current	Backend
BR-15	Login history — own only	Backend scope
BR-16	Login history pagination 20/page	Backend
BR-17	Cross-builder access blocked (403)	Backend scope
BR-18	Session max 5 active	Backend (auto-revoke oldest)
BR-19	All security changes audit logged	audit_logs
BR-20	Views not logged	No log on read
BR-21	Password hash never returned in response	Backend filter
BR-22	2FA secret never returned (after setup)	Backend filter
BR-23	No export	No export endpoint
BR-24	Forgot password → login page flow	Redirect
BR-25	Failed login attempts visible in login history	Backend
BR-26	OTP rate limits (from #1) — for password reset	Reused
15. AUDIT LOG EVENTS
Event	entity_type	action
Password changed	builder	password_change
Backup codes regenerated	builder	backup_codes_regenerated
Backup code used (login)	builder	backup_code_used
Session logged out	builder_session	logout
All sessions logged out	builder_session	logout_all
Security overview viewed	❌	Not logged
Login history viewed	❌	Not logged
16. UI STATES
Loading states
Security overview skeleton

Sessions list skeleton

Login history skeleton

Modal loading

Password change spinner

Backup codes generation spinner

Empty states
State	Display
No active sessions	(should never happen — current is always there)
No login history	"No login attempts recorded yet"
No backup codes remaining	"⚠️ All backup codes used. Regenerate now." warning shown
Error states
API error → toast + retry

Invalid current password → inline

Password policy violation → inline + list

Invalid backup code → inline

OTP/code expired → inline

Rate limit → toast with cooldown

Cross-builder access → 403

Success states
Password changed → toast "Password changed. Other sessions logged out."

Backup codes regenerated → modal shows new codes + toast

Session logged out → toast "Session logged out."

All sessions logged out → toast "All other sessions logged out."

17. ACCEPTANCE CRITERIA
Security Overview
□ Page loads with all sections
□ Password section shows last change date
□ 2FA section shows "Enabled (Mandatory)" status
□ 2FA section has NO disable button
□ 2FA section has regenerate backup codes button
□ Backup codes remaining count shown
□ Sessions list shown (own only)
□ Recent login history shown (5 most recent)
□ View all login history link works
Password Change
□ Modal opens on "Change Password" click
□ Current + new + confirm fields
□ Password strength indicator works
□ Policy requirements shown + live validation
□ Submit → validates current password
□ Submit → validates policy
□ Success → other sessions revoked
□ Toast shown
□ Audit log created
Backup Codes Regeneration
□ Regenerate button opens modal
□ Password required
□ Rate limit 3/day enforced
□ New codes shown once (modal)
□ 10 codes displayed
□ Copy All button works
□ Download TXT button works
□ "I have saved" checkbox required
□ Complete → modal closes
□ Remaining count updates to 10
Sessions
□ List loads with own sessions only
□ Current session marked (badge)
□ Logout button on non-current sessions
□ Logout → session revoked
□ Logout all → all except current revoked
□ Session limit (5) enforced
Login History
□ List loads (own only)
□ Filters work (status, date range, IP)
□ Success + fail both visible
□ Failure reasons shown
□ Pagination 20/page
□ Newest first
Security
□ Cross-builder access blocked (403)
□ Cannot logout current session via session endpoint
□ Password hash never returned
□ 2FA cannot be disabled (no endpoint)
□ 2FA cannot be re-setup (no endpoint)
□ Backup codes shown once only
General
□ Data auto-scoped to own builder
□ Security changes audit logged
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ No export button
18. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/builder/security/overview — security summary
□ POST /api/builder/security/change-password — password change
□ POST /api/builder/security/2fa/regenerate-backup-codes — regenerate
□ GET /api/builder/security/backup-codes/count — remaining count
□ GET /api/builder/security/sessions — list active sessions
□ POST /api/builder/security/sessions/:id/logout — logout specific
□ POST /api/builder/security/sessions/logout-all — logout all other
□ GET /api/builder/security/login-history — login history
□ Builder scope middleware
□ Password validation (policy from settings)
□ Password hash comparison (bcrypt)
□ Backup codes generation (10, hashed)
□ Backup code rate limit (3/day)
□ Session revocation logic
□ Audit log integration
□ Cross-builder block check
□ Current session detection (token hash match)
□ device_type parsing from user_agent
□ Verify 2FA mandatory — no disable/setup endpoints
Frontend
□ Security page (overview)
□ Password section + change modal
□ Password strength indicator
□ Password policy checklist (live)
□ 2FA section (status + backup codes remaining + regenerate button — NO disable button)
□ Regenerate backup codes modal (password)
□ New backup codes display modal (copy + download + checkbox)
□ Sessions list
□ Logout individual session
□ Logout all sessions
□ Recent login history section
□ Full login history page (with filters + pagination)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
19. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-BB-07

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-BB-07-Builder-Security.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-scoped to own builder |
| **Password change** | Current + new + confirm; revokes other sessions |
| **Password policy** | From settings (min 8, upper/lower/digit/special) |
| **2FA** | **🔒 Mandatory** — cannot be disabled |
| **2FA re-setup** | ❌ Not allowed (already enabled from onboarding) |
| **Backup codes regenerate** | ✅ Password required, rate limit 3/day |
| **Backup codes** | 10, single-use, shown once |
| **Sessions** | Own only; logout individual/all (except current) |
| **Session limit** | Max 5 active |
| **Login history** | Own only (success + fail + reasons) |
| **Pagination** | 20/page, newest first |
| **Export** | ❌ Not available |
| **Audit log** | Security changes logged |

**Key difference from Partner Portal (PP-08):**
- Partner 2FA optional (can enable/disable) → **Builder 2FA mandatory** (cannot disable)
- Partner 2FA setup flow → **Builder no setup** (already enabled from onboarding)
- Partner can disable 2FA → **Builder cannot**

---


