# RESPONSIBILITY-PP-08 — Security (Partner Portal)

**Sequence:** PP-08 (Partner Portal #8)  
**Role:** Partner  
**Depends on:** #1 Auth, #8 Partner Approval, PP-07 My Profile  
**Blocks:** Partner account security — password, 2FA, sessions

---

## 1. OVERVIEW

Partner apne **account security** ko manage karta hai — password change, 2FA enable/disable, active sessions, login history. Sab auto-scoped to own partner account.

**Core principle:**
- **Auto-scoped to own partner** (`partner_id = currentUser.partner_id`)
- **Self-manage only** — no admin actions
- **2FA optional** for partners (from #8 — D-4)
- **Password change revokes other sessions**
- **Session management** — view + logout individual/all
- **Login history** — own logins only (success + fail)
- **Password policy** enforced from settings
- **Backup codes** for 2FA (when enabled)

**What Partner does:**
- Change password (current + new + confirm)
- Enable 2FA (setup + verify + backup codes)
- Disable 2FA (password + TOTP/backup code)
- View active sessions
- Logout specific session
- Logout all other sessions
- View login history (own)
- View password policy requirements
- View last password change
- Forgot password (via login page — separate flow)

**What Partner does NOT do:**
- Change password for other partners
- View other partners' sessions
- View other partners' login history
- Disable 2FA for other partners
- Access admin security settings
- Change password policy (Super Admin only)
- Change session timeout (Super Admin only)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login
- [ ] #8 Partner Approval complete — partner approved + password set
- [ ] PP-07 My Profile complete — profile management
- [ ] Phase 1 base tables: `partners`, `partner_sessions`, `partner_backup_codes`, `login_history`, `audit_logs`
- [ ] `partners` table has: `password_hash`, `twofa_enabled`, `twofa_secret`, `password_changed_at`, `last_login_at`, `last_login_ip`, `failed_login_attempts`, `locked_until`
- [ ] `partner_sessions` exists (from #8)
- [ ] `partner_backup_codes` exists (from #8)
- [ ] `login_history` exists (from #1) with `user_type = 'partner'`
- [ ] Settings: `system.password_min_length`, `system.password_require_upper`, `system.password_require_lower`, `system.password_require_number`, `system.password_require_special`, `system.session_timeout_minutes`, `system.refresh_token_days`, `system.remember_me_days`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-scoped to own partner** |
| D-2 | Password change | **Allowed** — current + new + confirm |
| D-3 | Password change revokes other sessions | **✅ Yes** (except current) |
| D-4 | 2FA | **Optional** — partner can enable/disable |
| D-5 | 2FA setup | **QR + manual key + 6-digit verify + backup codes** |
| D-6 | 2FA disable | **Requires password + TOTP/backup code** |
| D-7 | Backup codes | **10 codes** — shown once, hashed storage |
| D-8 | Sessions view | **Own sessions only** |
| D-9 | Logout specific session | **✅ Allowed** (except current) |
| D-10 | Logout all other sessions | **✅ Allowed** |
| D-11 | Login history | **Own logins only** (success + fail) |
| D-12 | Login history pagination | **20/page**, newest first |
| D-13 | Password policy | **From settings** (min 8, upper/lower/digit/special) |
| D-14 | Password same as current | **❌ Blocked** — must be different |
| D-15 | Forgot password | **Via login page** — email OTP + reset link (from #1) |
| D-16 | Session timeout | **From settings** (default 60 min) |
| D-17 | Remember me | **From settings** (default 30 days) |
| D-18 | Export | **❌ Not available** |
| D-19 | Audit log | Security changes logged |
| D-20 | Failed login attempts | **Visible in login history** |

---

## 4. SCOPE

### ✅ IN SCOPE

#### Password Management
- Change password (current + new + confirm)
- Password policy display
- Last password change timestamp
- Password strength indicator (frontend)
- Forgot password (link to login page flow)

#### 2FA Management
- View 2FA status (enabled/disabled)
- Enable 2FA (setup flow — QR + verify + backup codes)
- Disable 2FA (password + TOTP/backup code)
- Regenerate backup codes (if 2FA enabled)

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

- Change password policy — Super Admin only
- Change session timeout — Super Admin only
- Change 2FA enforcement — Super Admin only
- View other partners' sessions/history — blocked
- Admin impersonation logging — separate (from #5-#8)
- Export login history — Phase 1 no
- IP whitelisting — Phase 2
- Device management — Phase 2
- Activity log (all actions) — separate (PP-01 activity feed)

---

## 5. DATABASE SCHEMA

### Existing tables (no changes needed)

```sql
-- partners (exists from #8)
-- partner_sessions (exists from #8)
-- partner_backup_codes (exists from #8)
-- login_history (exists from #1)
-- audit_logs (exists from #15)
partners — security-related columns
sql
-- password_hash VARCHAR(255) NOT NULL
-- twofa_enabled BOOLEAN NOT NULL DEFAULT FALSE
-- twofa_secret VARCHAR(255)
-- password_changed_at TIMESTAMPTZ
-- last_login_at TIMESTAMPTZ
-- last_login_ip VARCHAR(45)
-- failed_login_attempts INT NOT NULL DEFAULT 0
-- locked_until TIMESTAMPTZ
partner_sessions — from #8
sql
-- id, partner_id, token_hash, ip_address, user_agent, device_type,
-- expires_at, revoked_at, created_at
partner_backup_codes — from #8
sql
-- id, partner_id, code_hash, used_at, created_at
login_history — from #1 (polymorphic)
sql
-- id, user_type ('partner'), user_id, ip_address, user_agent,
-- status ('success' | 'failed'), failure_reason, created_at
No schema changes needed.

6. PASSWORD MANAGEMENT
6.1 Change Password Flow
text
1. Partner clicks "Change Password" button (PP-08 page)
2. Modal opens with form:
   - Current Password *
   - New Password *
   - Confirm Password *
   - Password strength indicator
   - Password policy requirements list
3. Partner fills form
4. Client-side validation:
   - Password meets policy (from settings)
   - New ≠ current
   - New == confirm
5. Submit → POST /api/partner/security/change-password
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
Live validation — checklist items turn green as partner types.

6.3 Password Strength Indicator
Strength	Indicator	Criteria
Weak	🔴 Red	< 8 chars or missing 3+ requirements
Medium	🟡 Yellow	8+ chars, missing 1-2 requirements
Strong	🟢 Green	8+ chars + all requirements
6.4 Password Change Validation
Server-side checks:

current_password — required, must match existing password hash

new_password — required, meets policy (from settings)

confirm_password — required, must match new_password

new_password !== current_password — must be different

new_password !== previous passwords — check last 3 passwords (from password_history if implemented)

Policy checks (from settings):

min_length (default 8)

require_upper (default true)

require_lower (default true)

require_number (default true)

require_special (default true)

6.5 Forgot Password Flow
From login page — not from PP-08:

Partner clicks "Forgot Password?" on login page

Enters email

System sends password reset email with link (valid 15 min)

Partner clicks link → reset password page

Sets new password (meeting policy)

System updates password + revokes all sessions

Partner can login with new password

From PP-08: Link/button "Forgot Password?" → navigates to /partner/login (login page)

7. 2FA MANAGEMENT
7.1 2FA Status Display
Two states:

Not enabled:

text
┌──────────────────────────────────────────┐
│  TWO-FACTOR AUTHENTICATION                │
│                                           │
│  Status: ⚪ Not Enabled                   │
│                                           │
│  Add an extra layer of security to your   │
│  account. You'll need a 6-digit code from │
│  your authenticator app when logging in.  │
│                                           │
│  [Enable 2FA]                             │
└──────────────────────────────────────────┘
Enabled:

text
┌──────────────────────────────────────────┐
│  TWO-FACTOR AUTHENTICATION                │
│                                           │
│  Status: ✅ Enabled                       │
│  Enabled at: Dec 1, 2026                  │
│  Backup codes remaining: 8                │
│                                           │
│  [Regenerate Backup Codes]                │
│  [Disable 2FA]                            │
└──────────────────────────────────────────┘
7.2 Enable 2FA Flow
3-step flow:

Step 1 — Setup:

text
1. Click "Enable 2FA"
2. POST /api/partner/security/2fa/setup
3. Server generates TOTP secret
4. Returns:
   - qr_code_url (otpauth:// URI)
   - manual_entry_key (secret)
   - backup_codes_preview (not yet final)
5. Modal opens showing:
   - QR code
   - Manual entry key
   - Instructions for Google Authenticator / Authy
   - 6-digit code input
   - "Verify & Enable" button
Step 2 — Verify:

text
1. Partner scans QR or enters manual key in authenticator app
2. Partner enters 6-digit code
3. POST /api/partner/security/2fa/confirm
4. Server validates code against secret
5. If valid:
   - twofa_enabled = true
   - twofa_secret saved (encrypted)
   - Generate 10 backup codes
   - Show backup codes (once)
   - Audit log
6. If invalid → error, retry
Step 3 — Backup Codes:

text
1. Show 10 backup codes (one-time display)
2. Copy button
3. Download button (TXT)
4. "I have saved these codes" checkbox
5. "Complete Setup" button
6. On complete → modal closes, status = Enabled
7.3 Disable 2FA Flow
Requires verification:

text
1. Click "Disable 2FA"
2. Modal opens:
   - Current Password *
   - TOTP code OR Backup code *
3. POST /api/partner/security/2fa/disable
4. Server validates:
   - Password matches
   - TOTP or backup code valid
5. On success:
   - twofa_enabled = false
   - twofa_secret = null (cleared)
   - Backup codes deleted
   - Audit log
6. Toast: "2FA disabled."
7.4 Regenerate Backup Codes
Only if 2FA is enabled:

text
1. Click "Regenerate Backup Codes"
2. Modal opens:
   - Current Password *
3. POST /api/partner/security/2fa/regenerate-backup-codes
4. Server validates password
5. Delete old backup codes (mark as used)
6. Generate 10 new backup codes
7. Show new backup codes (once)
8. Audit log
7.5 Backup Codes Format
text
ABCD-EFGH-1234
IJKL-MNOP-5678
QRST-UVWX-9012
...
10 codes

Alphanumeric + dashes

Single-use each

Hashed storage in partner_backup_codes

Shown once at generation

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
Last Active	last_active_at (updated on requests)
Expires	expires_at
Current	Badge (based on current token)
Actions	Logout (for non-current sessions)
8.3 Logout Session
Individual session logout:

text
1. Click "Logout" on session row
2. Confirm dialog: "Logout this session?"
3. POST /api/partner/security/sessions/:id/logout
4. Server validates:
   - Session belongs to partner
   - Session is not current
5. On success:
   - Session revoked (revoked_at = NOW())
   - Audit log
6. Toast: "Session logged out."
Cannot logout current session — use "Logout" button in header (which is separate auth logout endpoint).

Logout all other sessions:

text
1. Click "Logout All Other Sessions"
2. Confirm dialog: "Logout all other sessions? Your current session will remain active."
3. POST /api/partner/security/sessions/logout-all
4. Server revokes all sessions except current
5. Audit log
6. Toast: "All other sessions logged out (2 revoked)."
8.4 Session Limit
Max 5 active sessions per partner (from #1 auth decision). If partner tries to create 6th session:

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
│  │Dec 22 14:00  │🟢 Success│5.6.7 │—        │ │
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
Device (optional)	Parsed from user_agent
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
Logout	❌ (not in login_history — separate audit log)
Password change	❌ (in audit log — PP-08)
2FA enabled/disabled	❌ (in audit log — PP-08)
Note: Only login attempts (success/fail) in login_history. Other security events in audit_logs.

10. DATABASE QUERIES
Query for active sessions
sql
SELECT
    id, ip_address, user_agent, device_type,
    created_at, last_active_at, expires_at
FROM partner_sessions
WHERE partner_id = :partnerId
  AND revoked_at IS NULL
  AND expires_at > NOW()
ORDER BY created_at DESC;
Query for login history
sql
SELECT
    id, ip_address, user_agent, status, failure_reason, created_at
FROM login_history
WHERE user_type = 'partner'
  AND user_id = :partnerId
ORDER BY created_at DESC
LIMIT :limit OFFSET :offset;
Query for backup codes count
sql
SELECT COUNT(*) AS remaining
FROM partner_backup_codes
WHERE partner_id = :partnerId
  AND used_at IS NULL;
11. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/partner/security/overview	Security overview (2FA status, last password change, session count)
2	POST	/api/partner/security/change-password	Change password
3	POST	/api/partner/security/2fa/setup	Generate 2FA secret + QR
4	POST	/api/partner/security/2fa/confirm	Verify + enable 2FA
5	POST	/api/partner/security/2fa/disable	Disable 2FA (password + code)
6	POST	/api/partner/security/2fa/regenerate-backup-codes	Regenerate backup codes
7	GET	/api/partner/security/backup-codes/count	Remaining backup codes count
8	GET	/api/partner/security/sessions	List active sessions
9	POST	/api/partner/security/sessions/:id/logout	Logout specific session
10	POST	/api/partner/security/sessions/logout-all	Logout all other sessions
11	GET	/api/partner/security/login-history	Login history (filters + pagination)
12. API DETAILS
12.1 GET /api/partner/security/overview
Response:

json
{
  "partner_id": 10,
  "twofa": {
    "enabled": true,
    "enabled_at": "2026-12-01T10:00:00Z",
    "backup_codes_remaining": 8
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
12.2 POST /api/partner/security/change-password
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

Not in last 3 passwords (if password history tracked)

On success:

Update password_hash (bcrypt 12 rounds)

password_changed_at = NOW()

Revoke all partner_sessions except current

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
12.3 POST /api/partner/security/2fa/setup
Request: empty body

Validation:

Partner authenticated

2FA not already enabled

On success:

Generate TOTP secret (32 chars base32)

Generate QR code (otpauth URI)

Store secret temporarily (in session or partner_2fa_pending table) — OR return and confirm immediately

Return secret + QR

Success (200):

json
{
  "twofa_secret": "JBSWY3DPEHPK3PXP",
  "qr_code_url": "otpauth://totp/ABCRealty:Rajesh%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=ABCRealty",
  "manual_entry_key": "JBSWY3DPEHPK3PXP",
  "instructions": "Scan the QR code with Google Authenticator or Authy. Then enter the 6-digit code below."
}
Errors:

409 — 2FA already enabled (must disable first to re-setup)

12.4 POST /api/partner/security/2fa/confirm
Request:

json
{
  "code": "123456"
}
Validation:

Pending 2FA setup exists

6-digit code matches TOTP secret (±30 sec window)

Max 3 attempts

On success:

twofa_enabled = true

twofa_secret saved (encrypted)

Generate 10 backup codes

Store hashed in partner_backup_codes

Clear pending setup

Audit log

Return backup codes (shown once)

Success (200):

json
{
  "status": "enabled",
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
  "message": "2FA enabled. Save these backup codes in a safe place. They will not be shown again."
}
Errors:

400 — invalid code

404 — no pending setup

429 — too many attempts

12.5 POST /api/partner/security/2fa/disable
Request:

json
{
  "password": "CurrentPassword@123",
  "code": "123456"
}
Validation:

Password matches

code — either TOTP code (6 digits) OR backup code (with dashes)

2FA must be currently enabled

On success:

twofa_enabled = false

twofa_secret = null

Delete all backup codes

Audit log

Success (200):

json
{
  "status": "disabled",
  "message": "2FA has been disabled."
}
Errors:

401 — invalid password

400 — invalid code

409 — 2FA not enabled

12.6 POST /api/partner/security/2fa/regenerate-backup-codes
Request:

json
{
  "password": "CurrentPassword@123"
}
Validation:

Password matches

2FA must be enabled

On success:

Delete old backup codes (set used_at = NOW() or delete)

Generate 10 new backup codes

Store hashed

Audit log

Return new codes (shown once)

Success (200):

json
{
  "backup_codes": [ "NEW1-ABCD-1234", ... ],
  "message": "Backup codes regenerated. Save them securely."
}
12.7 GET /api/partner/security/backup-codes/count
Response:

json
{
  "remaining": 8,
  "total_generated": 10,
  "used": 2
}
12.8 GET /api/partner/security/sessions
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
Note: is_current determined by matching current token hash.

12.9 POST /api/partner/security/sessions/:id/logout
Validation:

Session exists

Session belongs to current partner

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

403 — cross-partner or current session

404 — session not found

12.10 POST /api/partner/security/sessions/logout-all
Request: empty body

On success:

Revoke all partner_sessions for current partner except current

Audit log

Success (200):

json
{
  "sessions_revoked": 2,
  "message": "All other sessions logged out."
}
12.11 GET /api/partner/security/login-history
Query params:

text
?status=success|failed|all
&failure_reason=bad_password|otp_invalid|locked|inactive|2fa_failed|all
&ip_address=1.2.3.4
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_order=desc
Role scoping: Middleware auto-filters user_type = 'partner' AND user_id = currentUser.partner_id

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
URL: /partner/security

text
┌──────────────────────────────────────────────────────────────┐
│  Security · Sharma Properties                                │
├──────────────────────────────────────────────────────────────┤
│  PASSWORD                                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Last changed: Dec 1, 2026 · 23 days ago               │    │
│  │ [Change Password]                                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  TWO-FACTOR AUTHENTICATION                                    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Status: ✅ Enabled                                   │    │
│  │ Enabled at: Dec 1, 2026                               │    │
│  │ Backup codes remaining: 8/10                          │    │
│  │                                                       │    │
│  │ [Regenerate Backup Codes]  [Disable 2FA]              │    │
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
│  │ 🟢 Dec 22, 2:00 PM · Safari · 5.6.7.8                 │    │
│  │ 🔴 Dec 21, 11:00 AM · Chrome · 1.2.3.4 (2FA failed)   │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Features:

Password section (last changed + change button)

2FA section (status + actions)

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
Screen 3: Enable 2FA — Step 1 (QR + Verify)
text
┌──────────────────────────────────────────────┐
│  Enable 2FA — Step 1 of 2                ✕  │
├──────────────────────────────────────────────┤
│  1. Install Google Authenticator or Authy    │
│                                              │
│  2. Scan this QR code:                       │
│                                              │
│     ┌──────────────────────┐                 │
│     │                      │                 │
│     │   [QR CODE IMAGE]    │                 │
│     │                      │                 │
│     └──────────────────────┘                 │
│                                              │
│     Or enter key manually:                   │
│     JBSWY3DPEHPK3PXP                         │
│     [Copy]                                   │
│                                              │
│  3. Enter the 6-digit code:                  │
│     [ ] [ ] [ ] [ ] [ ] [ ]                  │
│                                              │
│  [Cancel]  [Verify & Continue]               │
└──────────────────────────────────────────────┘
Screen 4: Enable 2FA — Step 2 (Backup Codes)
text
┌──────────────────────────────────────────────┐
│  Enable 2FA — Step 2 of 2                ✕  │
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
│  [Cancel]  [Complete Setup]                  │
└──────────────────────────────────────────────┘
Screen 5: Disable 2FA Modal
text
┌──────────────────────────────────────────┐
│  Disable 2FA                         ✕  │
├──────────────────────────────────────────┤
│  ⚠️ Disabling 2FA will reduce the         │
│  security of your account.                │
│                                           │
│  Current Password *                       │
│  [********************]                   │
│                                           │
│  Verification Code *                      │
│  [123456]                                 │
│  Or backup code: [XXXX-XXXX-XXXX]         │
│                                           │
│  [Cancel]  [Disable 2FA]                  │
└──────────────────────────────────────────┘
Screen 6: Regenerate Backup Codes Modal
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
│  [Cancel]  [Regenerate]                   │
└──────────────────────────────────────────┘
Screen 7: Login History Page
URL: /partner/security/login-history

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
BR-1	All data auto-scoped to own partner	Backend middleware
BR-2	Password change — current + new + confirm	Validation
BR-3	Password change revokes other sessions	Backend (except current)
BR-4	Password policy from settings	Backend validation
BR-5	New password ≠ current	Backend
BR-6	New password ≠ last 3 passwords (if history tracked)	Backend (optional)
BR-7	2FA optional for partners	Not enforced
BR-8	2FA setup — QR + verify + backup codes	Flow enforced
BR-9	Backup codes — 10 generated, shown once	Backend
BR-10	Backup codes — single-use each	used_at check
BR-11	2FA disable requires password + code	Backend
BR-12	Cannot disable 2FA without verification	Backend
BR-13	Session list — own only	Backend scope
BR-14	Cannot logout current session via session endpoint	Backend check
BR-15	Logout all — except current	Backend
BR-16	Login history — own only	Backend scope
BR-17	Login history pagination 20/page	Backend
BR-18	Cross-partner access blocked (403)	Backend scope
BR-19	Session max 5 active	Backend (auto-revoke oldest)
BR-20	OTP rate limit: 5/hour	Backend
BR-21	2FA setup rate limit: 10/hour	Backend
BR-22	Backup code regeneration rate limit: 3/day	Backend
BR-23	All security changes audit logged	audit_logs
BR-24	Views not logged (except security overview)	No log on read
BR-25	Password hash never returned in response	Backend filter
BR-26	2FA secret never returned after setup	Backend filter
BR-27	No export	No export endpoint
BR-28	Forgot password → login page flow	Redirect
15. AUDIT LOG EVENTS
Event	entity_type	action
Password changed	partner	password_change
2FA enabled	partner	2fa_enabled
2FA disabled	partner	2fa_disabled
Backup codes regenerated	partner	backup_codes_regenerated
Session logged out	partner_session	logout
All sessions logged out	partner_session	logout_all
Security overview viewed	❌	Not logged
Login history viewed	❌	Not logged
16. UI STATES
Loading states
Security overview skeleton

Sessions list skeleton

Login history skeleton

Modal loading

QR generation spinner

Password change spinner

Empty states
State	Display
No active sessions	(should never happen — current is always there)
No login history	"No login attempts recorded yet"
No backup codes remaining	"⚠️ All backup codes used. Regenerate now." warning shown
2FA not enabled	"2FA not enabled. Enable for extra security."
Error states
API error → toast + retry

Invalid current password → inline

Password policy violation → inline + list

Invalid TOTP code → inline

Invalid backup code → inline

OTP/code expired → inline

Rate limit → toast with cooldown

Cross-partner access → 403

Success states
Password changed → toast "Password changed. Other sessions logged out."

2FA enabled → toast "2FA enabled. Save backup codes."

2FA disabled → toast "2FA disabled."

Backup codes regenerated → toast "New backup codes generated."

Session logged out → toast "Session logged out."

All sessions logged out → toast "All other sessions logged out."

17. ACCEPTANCE CRITERIA
Security Overview
□ Page loads with all sections
□ Password section shows last change date
□ 2FA section shows status + actions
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
2FA Enable
□ Modal opens with QR + manual key
□ QR code scannable
□ Manual key copyable
□ 6-digit code input works
□ Invalid code → error
□ Valid code → backup codes shown (step 2)
□ 10 backup codes displayed
□ Copy + download buttons work
□ "I have saved" checkbox required
□ Complete → 2FA enabled
□ Status updated to "Enabled"
2FA Disable
□ Modal opens with password + code fields
□ Password + TOTP OR backup code accepted
□ Invalid → error
□ Valid → 2FA disabled
□ Backup codes cleared
□ Status updated to "Not Enabled"
Backup Codes
□ Remaining count shown
□ Regenerate modal opens
□ Password required
□ New codes shown once
□ Old codes invalidated
□ 10 new codes generated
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
□ Cross-partner access blocked (403)
□ Cannot logout current session via session endpoint
□ Password hash never returned
□ 2FA secret never returned after setup
□ Backup codes shown once only
□ OTP rate limits enforced
General
□ Data auto-scoped to own partner
□ Security changes audit logged
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ No export button
18. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/partner/security/overview — security summary
□ POST /api/partner/security/change-password — password change
□ POST /api/partner/security/2fa/setup — generate QR + secret
□ POST /api/partner/security/2fa/confirm — verify + enable
□ POST /api/partner/security/2fa/disable — disable
□ POST /api/partner/security/2fa/regenerate-backup-codes — regenerate
□ GET /api/partner/security/backup-codes/count — remaining count
□ GET /api/partner/security/sessions — list active sessions
□ POST /api/partner/security/sessions/:id/logout — logout specific
□ POST /api/partner/security/sessions/logout-all — logout all other
□ GET /api/partner/security/login-history — login history
□ Partner scope middleware
□ Password validation (policy from settings)
□ Password hash comparison (bcrypt)
□ TOTP generation + verification (±30 sec window)
□ Backup codes generation (10, hashed)
□ Backup code single-use check
□ Session revocation logic
□ Rate limits (OTP, 2FA setup, backup code regen)
□ Audit log integration
□ Cross-partner block check
□ Current session detection (token hash match)
□ device_type parsing from user_agent
Frontend
□ Security page (overview)
□ Password section + change modal
□ Password strength indicator
□ Password policy checklist (live)
□ 2FA section (status + actions)
□ Enable 2FA modal (2-step: QR + backup codes)
□ Disable 2FA modal
□ Regenerate backup codes modal
□ Backup codes display + copy + download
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

END OF RESPONSIBILITY-PP-08

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-08-Partner-Security.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-scoped to own partner |
| **Password change** | Current + new + confirm; revokes other sessions |
| **Password policy** | From settings (min 8, upper/lower/digit/special) |
| **2FA** | Optional — partner can enable/disable |
| **2FA setup** | QR + verify + 10 backup codes |
| **2FA disable** | Password + TOTP/backup code |
| **Backup codes** | 10, single-use, shown once |
| **Backup code regen** | Password required, rate-limited |
| **Sessions** | Own only; logout individual/all (except current) |
| **Session limit** | Max 5 active |
| **Login history** | Own only (success + fail + reasons) |
| **Pagination** | 20/page, newest first |
| **Export** | ❌ Not available |
| **Audit log** | Security changes logged |

---


