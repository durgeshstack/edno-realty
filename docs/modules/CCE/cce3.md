# RESPONSIBILITY-CCE-03 — Account (Call Center Executive)

**Sequence:** CCE-03 (Call Center Executive #3 — Last Module)  
**Role:** Call Center Executive (internal — created by City Admin under CC Manager)  
**Depends on:** #1 Auth, CA-02 Employee Management (City Admin creates CC Executive), CCE-01 Dashboard, CCE-02 My Leads  
**Blocks:** CC Executive's own account management — profile, security, notifications

---

## 1. OVERVIEW

Call Center Executive ka **account module** — combining **Profile + Security + Notifications** in one place. Self-manage only. Ye internal user hai (City Admin creates — CA-02), so kuch fields locked hain.

**Core principle:**
- **Auto-scoped to own account** (`users.id = currentUser.id`)
- **Self-manage only** — no admin actions
- **Editable:** name, email (OTP), mobile (OTP via email)
- **Locked:** employee_code, role, city, manager (City Admin — CA-02)
- **2FA optional** for CC Executive (not in `twofa_enforced_roles` — from settings)
- **Password change** — revokes other sessions
- **Sessions** — view own, logout individual/all
- **Notifications** — standard bell + notification center
- **Profile picture** — Phase 2
- **Delete account** — ❌ Not allowed

**What CC Executive does:**
- View own profile (name, email, mobile, locked fields)
- Edit name (direct)
- Change email (OTP re-verify)
- Change mobile (OTP re-verify via email)
- Change password (current + new + confirm)
- Enable/disable 2FA (optional)
- Regenerate backup codes (if 2FA enabled)
- View active sessions
- Logout specific session
- Logout all other sessions
- View notifications (center + bell)
- Mark notifications read/unread
- Mark all read

**What CC Executive does NOT do:**
- Edit employee_code, role, city, manager
- Deactivate/delete own account
- View other users' profile
- Access admin security settings
- Change password policy (Super Admin only)
- Change session timeout (Super Admin only)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — CC Executive login
- [ ] CA-02 Employee Management complete — CC Executive user created under CC Manager
- [ ] CCE-01 Dashboard complete
- [ ] CCE-02 My Leads complete
- [ ] Phase 1 base tables: `users`, `user_sessions`, `user_backup_codes`, `notifications`, `otp_verifications`, `login_history`, `audit_logs`
- [ ] `users` has: `employee_code`, `first_name`, `last_name`, `email`, `mobile`, `password_hash`, `twofa_enabled`, `twofa_secret`, `password_changed_at`, `last_login_at`, `last_login_ip`, `manager_id`, `role_slug = 'call_center_executive'`
- [ ] `user_sessions` exists (from #1)
- [ ] `user_backup_codes` exists (from #1)
- [ ] `notifications` exists with `user_type = 'user'` + `user_id = currentUser.id`
- [ ] Settings: `system.password_min_length` (8), `system.password_require_upper`, `system.password_require_lower`, `system.password_require_number`, `system.password_require_special`, `system.session_timeout_minutes` (60), `system.refresh_token_days` (7), `system.remember_me_days` (30), `system.twofa_enforced_roles` = `["super_admin","city_admin","accountant"]` (CC Executive NOT in list)
- [ ] Email OTP infra configured

---

## 3. CONFIRMED DECISIONS

### Profile

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Own account** (`users.id = currentUser.id`) |
| D-2 | Name edit | **Direct save** (no re-verify) |
| D-3 | Email change | **OTP re-verify** (new email OTP) |
| D-4 | Mobile change | **OTP re-verify** (via current email) |
| D-5 | Employee code | **🔒 Locked** (City Admin — CA-02) |
| D-6 | Role | **🔒 Locked** |
| D-7 | City | **🔒 Locked** |
| D-8 | Manager | **🔒 Locked** |
| D-9 | Profile picture | **❌ Phase 2** |
| D-10 | Delete account | **❌ Not allowed** |

### Security

| # | Decision | Value |
|---|---|---|
| D-11 | Password change | **Allowed** — current + new + confirm |
| D-12 | Password change revokes other sessions | **✅ Yes** |
| D-13 | 2FA | **Optional** for CC Executive (not enforced) |
| D-14 | 2FA enable/disable | **Allowed** — with verification |
| D-15 | Backup codes | **10 codes** — shown once |
| D-16 | Sessions | **Own only** — logout individual/all |
| D-17 | Login history | **Own only** (success + fail) |
| D-18 | Password policy | **From settings** (min 8, upper/lower/digit/special) |

### Notifications

| # | Decision | Value |
|---|---|---|
| D-19 | Data scope | **Own notifications** (`user_type = 'user'`, `user_id = currentUser.id`) |
| D-20 | Notification types | **8 types** (Section 8) |
| D-21 | Read state | **Tracked** — bell badge |
| D-22 | Mark individual | **Read/unread toggle** |
| D-23 | Mark all | **Bulk read all** |
| D-24 | Filters | Type, category, read status, date range |
| D-25 | Pagination | **20/page**, newest first |
| D-26 | Auto-expire | **90 days** |
| D-27 | Bell icon | **Header** — unread count badge (99+ cap) |
| D-28 | Click | **Mark read + navigate** |

### Common

| # | Decision | Value |
|---|---|---|
| D-29 | Audit log | Security changes logged |
| D-30 | Export | **❌ Not available** |
| D-31 | Cross-user access | **Blocked (403)** |
| D-32 | Views not logged | ✅ |
| D-33 | Module layout | **Tabs** — Profile / Security / Notifications |

---

## 4. SCOPE

### ✅ IN SCOPE

#### Profile
- View own profile (name, email, mobile, employee_code, role, city, manager)
- Edit name (direct save)
- Change email (OTP re-verify)
- Change mobile (OTP re-verify via email)

#### Security
- Change password
- View 2FA status
- Enable 2FA (QR + verify + backup codes) — optional
- Disable 2FA (password + TOTP/backup code)
- Regenerate backup codes (if 2FA enabled)
- View active sessions
- Logout specific session
- Logout all other sessions
- View login history (own)

#### Notifications
- Notification center (list + filters + pagination)
- Header bell icon with unread badge
- Bell dropdown (5 recent + View All)
- Mark individual read/unread
- Mark all read

### ❌ OUT OF SCOPE

- Edit employee_code, role, city, manager — City Admin (CA-02)
- Deactivate/delete account — not allowed
- View other users' profiles — blocked
- Admin security settings — Super Admin
- Change password policy / session timeout — Super Admin
- Export — no
- Profile picture — Phase 2
- Notification preferences — Phase 2
- Saved reports/filters — Phase 2

---

## 5. MODULE LAYOUT
┌──────────────────────────────────────────────────────────────────────┐
│ My Account · Amit Kumar · EMP0025 │
├──────────────────────────────────────────────────────────────────────┤
│ [👤 Profile] [🔐 Security] [🔔 Notifications] │
├──────────────────────────────────────────────────────────────────────┤
│ │
│ (tab content) │
│ │
└──────────────────────────────────────────────────────────────────────┘

text

**Tabs:**
1. **Profile** — personal info + edit
2. **Security** — password, 2FA, sessions, login history
3. **Notifications** — notification center

**Header bell icon** visible across all tabs (and rest of app).

---

## 6. PROFILE TAB

### 6.1 Profile Display

| Field | Type | Editable | Notes |
|---|---|---|---|
| Employee Code | Text | 🔒 Locked | `EMP0025` — system-generated |
| Role | Badge | 🔒 Locked | "Call Center Executive" |
| City | Text | 🔒 Locked | "Jaipur (RJ)" |
| Manager | Text | 🔒 Locked | CC Manager name (Suresh Kumar) |
| First Name | Text | ✅ Editable | 2–100 chars |
| Last Name | Text | ✅ Editable | 2–100 chars |
| Email | Email | ⚠️ OTP re-verify | Unique globally |
| Mobile | Text | ⚠️ OTP re-verify | 10 digits, unique globally |
| Email Verified | Badge | 🔒 Read-only | ✅ / ⚠️ |
| Mobile Verified | Badge | 🔒 Read-only | ✅ / ⚠️ |
| Last Login | Timestamp | 🔒 Read-only | — |
| Joined | Timestamp | 🔒 Read-only | — |

### 6.2 Edit Name Flow
Click "Edit Name" → modal opens

Update first_name / last_name

Click "Save"

PATCH /api/crm/cc-executive/account/profile/basic

Success → toast "Profile updated"

Audit log

text

### 6.3 Change Email Flow (OTP re-verify)
Click "Change Email" → modal opens

Enter new email

Click "Send OTP" → POST /api/crm/cc-executive/account/profile/email/send-otp

Sends 6-digit OTP to new email

Enter OTP → click "Verify & Change"

POST /api/crm/cc-executive/account/profile/email/verify-otp

Success → email updated, email_verified = true → toast

Audit log

text

**Validation:**
- New email unique globally (excluding current)
- OTP expires 10 min
- Max 3 attempts
- Resend cooldown 60s
- Rate limit: 5 OTP sends per hour

### 6.4 Change Mobile Flow (OTP via email)
Click "Change Mobile" → modal opens

Enter new mobile

Click "Send OTP" → POST /api/crm/cc-executive/account/profile/mobile/send-otp

OTP sent to current email (no SMS gateway Phase 1)

Enter OTP → click "Verify & Change"

POST /api/crm/cc-executive/account/profile/mobile/verify-otp

Success → mobile updated, mobile_verified = true → toast

Audit log

text

---

## 7. SECURITY TAB

### 7.1 Password Section
┌──────────────────────────────────────────────────────┐
│ PASSWORD │
│ Last changed: Dec 1, 2026 · 24 days ago │
│ [Change Password] │
└──────────────────────────────────────────────────────┘

text

**Change Password Flow:**
- Current password + new password + confirm password
- Password policy: min 8 chars, 1 upper, 1 lower, 1 digit, 1 special
- Strength indicator
- Submit → validates current password
- Success → other sessions revoked, audit log

### 7.2 2FA Section

**Not enabled:**
┌──────────────────────────────────────────────────────┐
│ TWO-FACTOR AUTHENTICATION │
│ Status: ⚪ Not Enabled │
│ Add extra security to your account. │
│ [Enable 2FA] │
└──────────────────────────────────────────────────────┘

text

**Enabled:**
┌──────────────────────────────────────────────────────┐
│ TWO-FACTOR AUTHENTICATION │
│ Status: ✅ Enabled │
│ Enabled at: Dec 1, 2026 │
│ Backup codes remaining: 8/10 │
│ [Regenerate Backup Codes] [Disable 2FA] │
└──────────────────────────────────────────────────────┘

text

**Enable 2FA — 2-step flow:**
1. QR + manual key + 6-digit code input (Step 1)
2. Backup codes shown once + "I saved" checkbox (Step 2)

**Disable 2FA:** Password + TOTP/backup code verification

### 7.3 Active Sessions
┌──────────────────────────────────────────────┐
│ ACTIVE SESSIONS (2) [Logout All Other]│
│ ┌────────────────────────────────────────┐ │
│ │ 🟢 Current Session │ │
│ │ Chrome on macOS · 1.2.3.4 │ │
│ │ Started: Dec 25, 2026 · 10:00 AM │ │
│ │ Last active: Just now │ │
│ └────────────────────────────────────────┘ │
│ ┌────────────────────────────────────────┐ │
│ │ ⚪ Safari on iPhone · 5.6.7.8 [Logout]│ │
│ │ Started: Dec 20, 2026 · 3:00 PM │ │
│ │ Last active: 2 hours ago │ │
│ └────────────────────────────────────────┘ │
└──────────────────────────────────────────────┘

text

**Features:**
- View active sessions (own only)
- Current session indicator
- Logout individual session (except current)
- Logout all other sessions
- Max 5 active sessions

### 7.4 Login History

**Last 5 shown + "View All" link** to `/crm/cc-executive/account/login-history`

**Columns:** Date/time, status (🟢 success / 🔴 failed), IP, failure reason

**Filters:** Status, date range, IP

**Pagination:** 20/page, newest first

---

## 8. NOTIFICATIONS TAB

### 8.1 Notification Types (8 for CC Executive)

| # | Type | Trigger | Reference | Priority |
|---|---|---|---|---|
| 1 | `lead_assigned` | New lead assigned to this executive | `lead` | 🟢 Normal |
| 2 | `lead_reassigned_in` | Lead reassigned to this executive (from CC Manager) | `lead` | 🟡 Medium |
| 3 | `lead_sla_warning` | SLA at-risk (approaching deadline) | `lead` | 🟡 Medium |
| 4 | `lead_sla_breach` | SLA breached for own lead | `lead` | 🔴 High |
| 5 | `lead_escalation_response` | CC Manager responded to escalation | `lead` | 🟢 Normal |
| 6 | `followup_reminder` | Follow-up due today | `lead` | 🟡 Medium |
| 7 | `account_email_changed` | Account email changed (security) | `user` | 🟡 Medium |
| 8 | `welcome` | Welcome notification | `user` | 🟢 Normal |

**Categories for filter:**
- **Leads** — lead_assigned, lead_reassigned_in, lead_sla_warning, lead_sla_breach, lead_escalation_response
- **Follow-ups** — followup_reminder
- **Account** — account_email_changed, welcome

### 8.2 Notification Center

**URL:** `/crm/cc-executive/account/notifications`

**Features:**
- List with filters (search, category, read status, date range)
- "Mark All Read" button
- Pagination (20/page, newest first)
- Click notification → mark read + navigate to lead/user detail
- Empty state

### 8.3 Bell Icon

- Header bell with unread count badge (99+ cap)
- Click → dropdown (5 recent + View All)
- Real-time update on navigation

---

## 9. DATABASE SCHEMA

### Existing tables (no changes needed)

```sql
-- users (exists)
-- user_sessions (exists)
-- user_backup_codes (exists)
-- notifications (exists)
-- otp_verifications (exists)
-- login_history (exists)
-- audit_logs (exists)
Query: profile
sql
SELECT
    u.id, u.employee_code, u.first_name, u.last_name,
    u.email, u.mobile, u.email_verified_at, u.mobile_verified_at,
    u.role_slug, r.name AS role_name,
    u.city_id, c.name AS city_name, c.state AS state_name,
    u.manager_id, m.first_name || ' ' || m.last_name AS manager_name,
    m.role_slug AS manager_role,
    u.status, u.twofa_enabled, u.password_changed_at,
    u.last_login_at, u.last_login_ip, u.created_at AS joined_at
FROM users u
JOIN roles r ON r.id = u.role_id
LEFT JOIN cities c ON c.id = u.city_id
LEFT JOIN users m ON m.id = u.manager_id
WHERE u.id = :userId;
Query: active sessions
sql
SELECT
    id, ip_address, user_agent, device_type,
    created_at, expires_at
FROM user_sessions
WHERE user_id = :userId
  AND revoked_at IS NULL
  AND expires_at > NOW()
ORDER BY created_at DESC;
Query: login history
sql
SELECT
    id, ip_address, user_agent, status, failure_reason, created_at
FROM login_history
WHERE user_type = 'user'
  AND user_id = :userId
ORDER BY created_at DESC
LIMIT :limit OFFSET :offset;
Query: notifications
sql
SELECT
    id, type, title, message,
    reference_type, reference_id,
    is_read, read_at, created_at
FROM notifications
WHERE user_type = 'user'
  AND user_id = :userId
ORDER BY created_at DESC
LIMIT :limit OFFSET :offset;
10. API ENDPOINTS
10.1 Profile
#	Method	Endpoint	Purpose
1	GET	/api/crm/cc-executive/account/profile	Get profile
2	PATCH	/api/crm/cc-executive/account/profile/basic	Update name
3	POST	/api/crm/cc-executive/account/profile/email/send-otp	Send OTP to new email
4	POST	/api/crm/cc-executive/account/profile/email/verify-otp	Verify + change email
5	POST	/api/crm/cc-executive/account/profile/mobile/send-otp	Send OTP for mobile change
6	POST	/api/crm/cc-executive/account/profile/mobile/verify-otp	Verify + change mobile
10.2 Security
#	Method	Endpoint	Purpose
7	GET	/api/crm/cc-executive/account/security/overview	Security summary
8	POST	/api/crm/cc-executive/account/security/change-password	Change password
9	POST	/api/crm/cc-executive/account/security/2fa/setup	Setup 2FA (QR)
10	POST	/api/crm/cc-executive/account/security/2fa/confirm	Confirm 2FA (verify + enable)
11	POST	/api/crm/cc-executive/account/security/2fa/disable	Disable 2FA
12	POST	/api/crm/cc-executive/account/security/2fa/regenerate-backup-codes	Regenerate backup codes
13	GET	/api/crm/cc-executive/account/security/sessions	Active sessions
14	POST	/api/crm/cc-executive/account/security/sessions/:id/logout	Logout specific
15	POST	/api/crm/cc-executive/account/security/sessions/logout-all	Logout all other
16	GET	/api/crm/cc-executive/account/security/login-history	Login history
10.3 Notifications
#	Method	Endpoint	Purpose
17	GET	/api/crm/cc-executive/account/notifications	List notifications
18	GET	/api/crm/cc-executive/account/notifications/recent	Recent 5 (dropdown)
19	GET	/api/crm/cc-executive/account/notifications/unread-count	Unread count
20	GET	/api/crm/cc-executive/account/notifications/:id	Detail (auto-mark read)
21	PATCH	/api/crm/cc-executive/account/notifications/:id/read	Mark read
22	PATCH	/api/crm/cc-executive/account/notifications/:id/unread	Mark unread
23	POST	/api/crm/cc-executive/account/notifications/mark-all-read	Mark all read
24	GET	/api/crm/cc-executive/account/notifications/filters	Filter options
11. API DETAILS
11.1 GET /api/crm/cc-executive/account/profile
Response:

json
{
  "id": 25,
  "employee_code": "EMP0025",
  "first_name": "Amit",
  "last_name": "Kumar",
  "email": "amit@company.com",
  "mobile": "9876543210",
  "email_verified": true,
  "mobile_verified": true,
  "role": { "id": 5, "slug": "call_center_executive", "name": "Call Center Executive" },
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "manager": { "id": 20, "name": "Suresh Kumar", "role": "Call Center Manager" },
  "status": "active",
  "twofa_enabled": false,
  "last_login_at": "2026-12-25T09:00:00Z",
  "joined_at": "2026-12-01T10:00:00Z",
  "actions_available": {
    "can_edit_name": true,
    "can_change_email": true,
    "can_change_mobile": true,
    "can_edit_employee_code": false,
    "can_edit_role": false,
    "can_edit_city": false,
    "can_edit_manager": false
  }
}
11.2 PATCH /api/crm/cc-executive/account/profile/basic
Request:

json
{
  "first_name": "Amit",
  "last_name": "Kumar Verma"
}
Validation:

first_name — required, 2–100 chars

last_name — optional, max 100 chars

Cannot edit employee_code, role_id, city_id, manager_id

Success (200):

json
{
  "first_name": "Amit",
  "last_name": "Kumar Verma",
  "updated_at": "2026-12-25T10:00:00Z",
  "message": "Profile updated."
}
11.3 POST /api/crm/cc-executive/account/profile/email/send-otp
Request:

json
{
  "new_email": "amit.new@company.com"
}
Validation:

Valid email format

Unique in users (excluding current)

Rate limit: 5/hour

Success (200):

json
{
  "message": "OTP sent to amit.new@company.com",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-25T10:01:00Z"
}
11.4 POST /api/crm/cc-executive/account/profile/email/verify-otp
Request:

json
{
  "new_email": "amit.new@company.com",
  "otp": "123456"
}
Success (200):

json
{
  "email": "amit.new@company.com",
  "email_verified": true,
  "message": "Email updated successfully."
}
11.5 POST /api/crm/cc-executive/account/profile/mobile/send-otp
Request:

json
{
  "new_mobile": "9876543211"
}
Note: OTP sent to current email (no SMS gateway Phase 1).

Success (200):

json
{
  "message": "OTP sent to your current email (amit@company.com)",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-25T10:01:00Z"
}
11.6 POST /api/crm/cc-executive/account/profile/mobile/verify-otp
Request:

json
{
  "new_mobile": "9876543211",
  "otp": "123456"
}
Success (200):

json
{
  "mobile": "9876543211",
  "mobile_verified": true,
  "message": "Mobile updated successfully."
}
11.7 GET /api/crm/cc-executive/account/security/overview
Response:

json
{
  "user_id": 25,
  "twofa": {
    "enabled": false,
    "enabled_at": null,
    "backup_codes_remaining": 0,
    "mandatory": false,
    "can_enable": true,
    "can_disable": false
  },
  "password": {
    "last_changed_at": "2026-12-01T10:00:00Z",
    "days_since_change": 24
  },
  "sessions": {
    "active_count": 2,
    "max_allowed": 5
  },
  "login_summary": {
    "last_login_at": "2026-12-25T09:00:00Z",
    "last_login_ip": "1.2.3.4",
    "failed_attempts_last_7_days": 0
  },
  "password_policy": {
    "min_length": 8,
    "require_upper": true,
    "require_lower": true,
    "require_number": true,
    "require_special": true
  }
}
Note: twofa.mandatory = false for CC Executive (not in twofa_enforced_roles).

11.8 POST /api/crm/cc-executive/account/security/change-password
Request:

json
{
  "current_password": "OldPassword@123",
  "new_password": "NewPassword@456",
  "confirm_password": "NewPassword@456"
}
Success (200):

json
{
  "message": "Password changed successfully. Other sessions logged out.",
  "sessions_revoked": 2,
  "password_changed_at": "2026-12-25T10:00:00Z"
}
Errors:

400 — policy violation / password same as current

401 — current password incorrect

11.9 POST /api/crm/cc-executive/account/security/2fa/setup
Request: empty body

Success (200):

json
{
  "twofa_secret": "JBSWY3DPEHPK3PXP",
  "qr_code_url": "otpauth://totp/ABCRealty:amit%40company.com?secret=JBSWY3DPEHPK3PXP&issuer=ABCRealty",
  "manual_entry_key": "JBSWY3DPEHPK3PXP",
  "instructions": "Scan the QR code with Google Authenticator or Authy. Then enter the 6-digit code below."
}
11.10 POST /api/crm/cc-executive/account/security/2fa/confirm
Request:

json
{
  "code": "123456"
}
Success (200):

json
{
  "status": "enabled",
  "backup_codes": [
    "ABCD-EFGH-1234",
    "..."
  ],
  "message": "2FA enabled. Save these backup codes securely. They will not be shown again."
}
11.11 POST /api/crm/cc-executive/account/security/2fa/disable
Request:

json
{
  "password": "CurrentPassword@123",
  "code": "123456"
}
Success (200):

json
{
  "status": "disabled",
  "message": "2FA has been disabled."
}
11.12 POST /api/crm/cc-executive/account/security/2fa/regenerate-backup-codes
Request:

json
{
  "password": "CurrentPassword@123"
}
Success (200):

json
{
  "backup_codes": ["NEW1-ABCD-1234", "..."],
  "message": "Backup codes regenerated. Save them securely."
}
11.13 GET /api/crm/cc-executive/account/security/sessions
Response:

json
{
  "sessions": [
    {
      "id": 123,
      "ip_address": "1.2.3.4",
      "user_agent": "Chrome on macOS",
      "device_type": "web",
      "created_at": "2026-12-25T10:00:00Z",
      "last_active_at": "2026-12-25T10:30:00Z",
      "expires_at": "2026-12-25T11:30:00Z",
      "is_current": true,
      "actions_available": { "can_logout": false }
    }
  ],
  "total": 2,
  "max_allowed": 5
}
11.14 POST /api/crm/cc-executive/account/security/sessions/:id/logout
Success (200):

json
{
  "message": "Session logged out."
}
11.15 POST /api/crm/cc-executive/account/security/sessions/logout-all
Success (200):

json
{
  "sessions_revoked": 2,
  "message": "All other sessions logged out."
}
11.16 GET /api/crm/cc-executive/account/security/login-history
Query params:

text
?status=success|failed|all
&failure_reason=bad_password|otp_invalid|locked|inactive|2fa_failed|all
&ip_address=1.2.3.4
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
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
      "created_at": "2026-12-25T09:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 45,
    "total_pages": 3
  }
}
11.17 GET /api/crm/cc-executive/account/notifications
Query params:

text
?type=lead_assigned|lead_reassigned_in|lead_sla_warning|lead_sla_breach|lead_escalation_response|followup_reminder|account_email_changed|welcome|all
&category=leads|followups|account|all
&read_status=read|unread|all
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
Response:

json
{
  "data": [
    {
      "id": 5001,
      "type": "lead_sla_warning",
      "type_display": "SLA Warning",
      "title": "⏰ SLA warning: LEAD0500",
      "message": "First call deadline in 15 minutes for Rahul Sharma",
      "reference_type": "lead",
      "reference_id": 500,
      "link": "/crm/cc-executive/leads/500",
      "is_read": false,
      "read_at": null,
      "created_at": "2026-12-25T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 12,
    "total_pages": 1
  }
}
11.18 GET /api/crm/cc-executive/account/notifications/recent
Response:

json
{
  "notifications": [ ... ],
  "unread_count": 3,
  "total": 12
}
11.19 GET /api/crm/cc-executive/account/notifications/unread-count
Response:

json
{
  "unread_count": 3,
  "badge_display": "3"
}
11.20 GET /api/crm/cc-executive/account/notifications/:id
Auto-marks as read.

Response:

json
{
  "id": 5001,
  "type": "lead_sla_warning",
  "type_display": "SLA Warning",
  "title": "⏰ SLA warning: LEAD0500",
  "message": "First call deadline in 15 minutes for Rahul Sharma",
  "reference_type": "lead",
  "reference_id": 500,
  "link": "/crm/cc-executive/leads/500",
  "is_read": true,
  "read_at": "2026-12-25T10:05:00Z",
  "created_at": "2026-12-25T10:00:00Z"
}
11.21 PATCH /api/crm/cc-executive/account/notifications/:id/read
Response:

json
{
  "id": 5001,
  "is_read": true,
  "read_at": "2026-12-25T10:05:00Z",
  "unread_count": 2
}
11.22 PATCH /api/crm/cc-executive/account/notifications/:id/unread
Response:

json
{
  "id": 5001,
  "is_read": false,
  "read_at": null,
  "unread_count": 3
}
11.23 POST /api/crm/cc-executive/account/notifications/mark-all-read
Response:

json
{
  "marked_count": 3,
  "unread_count": 0,
  "message": "All notifications marked as read."
}
11.24 GET /api/crm/cc-executive/account/notifications/filters
Response:

json
{
  "types": [
    { "value": "lead_assigned", "label": "Lead Assigned", "category": "leads" },
    { "value": "lead_reassigned_in", "label": "Lead Reassigned to You", "category": "leads" },
    { "value": "lead_sla_warning", "label": "SLA Warning", "category": "leads" },
    { "value": "lead_sla_breach", "label": "SLA Breach", "category": "leads" },
    { "value": "lead_escalation_response", "label": "Escalation Response", "category": "leads" },
    { "value": "followup_reminder", "label": "Follow-up Reminder", "category": "followups" },
    { "value": "account_email_changed", "label": "Email Changed", "category": "account" },
    { "value": "welcome", "label": "Welcome", "category": "account" }
  ],
  "categories": [
    { "value": "leads", "label": "Leads" },
    { "value": "followups", "label": "Follow-ups" },
    { "value": "account", "label": "Account" }
  ],
  "read_statuses": [
    { "value": "read", "label": "Read" },
    { "value": "unread", "label": "Unread" },
    { "value": "all", "label": "All" }
  ]
}
12. FRONTEND SCREENS
Screen 1: Account — Profile Tab
URL: /crm/cc-executive/account

text
┌──────────────────────────────────────────────────────────────────────┐
│  My Account · Amit Kumar · EMP0025                                   │
├──────────────────────────────────────────────────────────────────────┤
│  [👤 Profile] [🔐 Security] [🔔 Notifications]                       │
├──────────────────────────────────────────────────────────────────────┤
│  PROFILE                                                             │
│  ┌─────────────────────┬────────────────────────────────┐            │
│  │ Employee Code       │ EMP0025 🔒                     │            │
│  │ Role                │ Call Center Executive 🔒       │            │
│  │ City                │ Jaipur (RJ) 🔒                 │            │
│  │ Manager             │ Suresh Kumar (CC Manager) 🔒   │            │
│  │ First Name          │ Amit             [Edit]        │            │
│  │ Last Name           │ Kumar                          │            │
│  │ Email               │ amit@company.com ✅  [Change]  │            │
│  │ Mobile              │ 9876543210 ✅        [Change]  │            │
│  │ Last Login          │ Dec 25, 2026 · 9:00 AM        │            │
│  │ Joined              │ Dec 1, 2026                    │            │
│  └─────────────────────┴────────────────────────────────┘            │
│  [Edit Name]                                                          │
└──────────────────────────────────────────────────────────────────────┘
Screen 2: Edit Name Modal
text
┌──────────────────────────────────────┐
│  Edit Name                       ✕  │
├──────────────────────────────────────┤
│  First Name *                         │
│  [Amit__________________________]    │
│                                       │
│  Last Name                            │
│  [Kumar Verma___________________]    │
│                                       │
│  [Cancel]  [Save Changes]            │
└──────────────────────────────────────┘
Screen 3: Change Email Modal (2-step)
Step 1:

text
┌──────────────────────────────────────┐
│  Change Email                    ✕  │
├──────────────────────────────────────┤
│  Current: amit@company.com           │
│                                       │
│  New Email *                          │
│  [amit.new@company.com____________]  │
│                                       │
│  [Send OTP]                          │
└──────────────────────────────────────┘
Step 2:

text
┌──────────────────────────────────────┐
│  Verify Email                    ✕  │
├──────────────────────────────────────┤
│  OTP sent to: amit.new@company.com   │
│                                       │
│  [ ] [ ] [ ] [ ] [ ] [ ]             │
│                                       │
│  Resend in 45s                       │
│                                       │
│  [Back]  [Verify & Change]           │
└──────────────────────────────────────┘
Screen 4: Account — Security Tab
URL: /crm/cc-executive/account?tab=security

text
┌──────────────────────────────────────────────────────────────────────┐
│  My Account · Amit Kumar · EMP0025                                   │
├──────────────────────────────────────────────────────────────────────┤
│  [👤 Profile] [🔐 Security] [🔔 Notifications]                       │
├──────────────────────────────────────────────────────────────────────┤
│  PASSWORD                                                            │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ Last changed: Dec 1, 2026 · 24 days ago                    │     │
│  │ [Change Password]                                          │     │
│  └────────────────────────────────────────────────────────────┘     │
│                                                                      │
│  TWO-FACTOR AUTHENTICATION                                           │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ Status: ⚪ Not Enabled                                     │     │
│  │ Add extra security to your account.                        │     │
│  │ [Enable 2FA]                                               │     │
│  └────────────────────────────────────────────────────────────┘     │
│                                                                      │
│  ACTIVE SESSIONS (2)                            [Logout All Other]   │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ 🟢 Current Session                                         │     │
│  │ Chrome on macOS · 1.2.3.4                                  │     │
│  │ Started: Dec 25, 2026 · 10:00 AM · Just now                │     │
│  └────────────────────────────────────────────────────────────┘     │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ ⚪ Safari on iPhone · 5.6.7.8                  [Logout]     │     │
│  │ Started: Dec 20, 2026 · 3:00 PM · 2 hours ago              │     │
│  └────────────────────────────────────────────────────────────┘     │
│                                                                      │
│  RECENT LOGIN HISTORY (5)                          [View All →]      │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ 🟢 Dec 25, 9:00 AM · Chrome · 1.2.3.4                      │     │
│  │ 🔴 Dec 24, 8:59 AM · Chrome · 1.2.3.4 (bad password)       │     │
│  │ 🟢 Dec 23, 3:00 PM · Safari · 5.6.7.8                      │     │
│  └────────────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────────┘
Screen 5: Change Password Modal
text
┌──────────────────────────────────────┐
│  Change Password                 ✕  │
├──────────────────────────────────────┤
│  Current Password *                   │
│  [********************]               │
│                                       │
│  New Password *                       │
│  [********************]               │
│  Strength: 🟢 Strong                  │
│                                       │
│  Confirm New Password *               │
│  [********************]               │
│                                       │
│  PASSWORD REQUIREMENTS                │
│  ✅ 8+ characters                     │
│  ✅ 1 uppercase                       │
│  ✅ 1 lowercase                       │
│  ✅ 1 number                          │
│  ✅ 1 special character               │
│                                       │
│  ⚠️ Other sessions will be logged out.│
│                                       │
│  [Cancel]  [Change Password]          │
└──────────────────────────────────────┘
Screen 6: Enable 2FA Modal (2-step)
Step 1 — QR + verify:

text
┌──────────────────────────────────────────────┐
│  Enable 2FA — Step 1 of 2                ✕  │
├──────────────────────────────────────────────┤
│  1. Install Google Authenticator or Authy    │
│  2. Scan this QR code:                       │
│     ┌──────────────────────┐                 │
│     │   [QR CODE IMAGE]    │                 │
│     └──────────────────────┘                 │
│     Or enter key: JBSWY3DPEHPK3PXP [Copy]    │
│  3. Enter the 6-digit code:                  │
│     [ ] [ ] [ ] [ ] [ ] [ ]                  │
│  [Cancel]  [Verify & Continue]               │
└──────────────────────────────────────────────┘
Step 2 — Backup codes:

text
┌──────────────────────────────────────────────┐
│  Enable 2FA — Step 2 of 2                ✕  │
├──────────────────────────────────────────────┤
│  ⚠️ Save these backup codes securely.        │
│  They will NOT be shown again.               │
│                                               │
│  ┌────────────────────────────────────┐      │
│  │ ABCD-EFGH-1234                     │      │
│  │ ... (10 codes)                     │      │
│  └────────────────────────────────────┘      │
│  [Copy All]  [Download TXT]                  │
│  ☐ I have saved these backup codes           │
│  [Complete Setup]                            │
└──────────────────────────────────────────────┘
Screen 7: Account — Notifications Tab
URL: /crm/cc-executive/account?tab=notifications

text
┌──────────────────────────────────────────────────────────────────────┐
│  My Account · Amit Kumar · EMP0025                                   │
├──────────────────────────────────────────────────────────────────────┤
│  [👤 Profile] [🔐 Security] [🔔 Notifications (3)]                   │
├──────────────────────────────────────────────────────────────────────┤
│  [Search______] [Category ▾] [Read Status ▾] [Date Range ▾]         │
│                                          [Mark All Read]             │
├──────────────────────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ 🔵 ⏰ SLA warning: LEAD0500                     2 min ago  │     │
│  │ First call deadline in 15 minutes for Rahul Sharma         │     │
│  │ [View Lead →]                                              │     │
│  ├────────────────────────────────────────────────────────────┤     │
│  │ ⚪ 👤 Lead assigned: LEAD0501                   1 hour ago │     │
│  │ New lead assigned to you                                   │     │
│  │ [View Lead →]                                              │     │
│  └────────────────────────────────────────────────────────────┘     │
│  ◀ 1 ▶   Showing 1–20 of 12        20 per page ▾                 │
└──────────────────────────────────────────────────────────────────────┘
Screen 8: Bell Icon + Dropdown
Bell icon in header (always visible):

Unread count badge (99+ cap)

Click → dropdown with 5 recent notifications + View All

Click notification → mark read + navigate

13. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-scoped to own account	Backend middleware
BR-2	Name editable directly	PATCH /basic
BR-3	Email change requires OTP	OTP flow
BR-4	Mobile change requires OTP (via email)	OTP flow
BR-5	Email unique globally	Validation
BR-6	Mobile unique globally	Validation
BR-7	Employee code, role, city, manager locked	No edit endpoint
BR-8	Password change revokes other sessions	Backend (except current)
BR-9	Password policy from settings	Backend validation
BR-10	New password ≠ current	Backend
BR-11	2FA optional (not enforced for CC Executive)	From twofa_enforced_roles
BR-12	2FA setup — QR + verify + backup codes	Flow enforced
BR-13	Backup codes — 10, shown once, single-use	Backend
BR-14	2FA disable requires password + code	Backend
BR-15	Sessions — own only	Backend scope
BR-16	Cannot logout current session via session endpoint	Backend check
BR-17	Logout all — except current	Backend
BR-18	Session max 5 active	Backend (auto-revoke oldest)
BR-19	Login history — own only	Backend scope
BR-20	Notifications — own only	Backend scope
BR-21	Mark individual read/unread	Backend endpoints
BR-22	Mark all read	Bulk endpoint
BR-23	Notification filters (type, category, read status, date)	Backend
BR-24	Pagination 20/page	Backend
BR-25	Click → mark read + navigate	Backend + frontend
BR-26	Auto-expire notifications after 90 days	Cron
BR-27	Delete notifications — not allowed	No DELETE
BR-28	OTP rate limit: 5/hour	Backend
BR-29	OTP expiry: 10 min	Backend
BR-30	OTP max 3 attempts	Backend
BR-31	Resend cooldown: 60s	Backend
BR-32	All security + profile writes audit logged	audit_logs
BR-33	Views not logged	No log on read
BR-34	No delete account	No DELETE endpoint
BR-35	Cross-user access blocked (403)	Backend scope
BR-36	No export	No export endpoint
BR-37	Badge cap at 99+	Frontend
BR-38	No notification preferences	Phase 2
14. AUDIT LOG EVENTS
Event	entity_type	action
Name updated	user	update
Email changed	user	email_change
Mobile changed	user	mobile_change
Password changed	user	password_change
2FA enabled	user	2fa_enabled
2FA disabled	user	2fa_disabled
Backup codes regenerated	user	backup_codes_regenerated
Session logged out	user_session	logout
All sessions logged out	user_session	logout_all
Notification marked read	❌	Not logged
Profile viewed	❌	Not logged
15. UI STATES
Loading states
Profile skeleton

Security skeleton

Sessions list skeleton

Login history skeleton

Notifications list skeleton

Modal loading

OTP send/verify spinner

Empty states
State	Display
No active sessions	(should never happen)
No login history	"No login attempts recorded yet"
No notifications	"No notifications yet"
No filter results	"No results found matching filters" + "Clear Filters"
No backup codes remaining	"⚠️ All backup codes used. Regenerate now."
Error states
API error → toast + retry

Invalid current password → inline

Password policy violation → inline + list

Invalid OTP → inline

OTP expired → "OTP expired. Request new one."

Rate limit → toast with cooldown

Cross-user → 403

Success states
Profile updated → toast

Email changed → toast

Mobile changed → toast

Password changed → toast "Password changed. Other sessions logged out."

2FA enabled → toast "2FA enabled. Save backup codes."

2FA disabled → toast "2FA disabled."

Backup codes regenerated → modal with codes

Session logged out → toast

All sessions logged out → toast

Mark all read → toast "All notifications marked as read"

16. ACCEPTANCE CRITERIA
Profile Tab
□ Profile loads with all fields
□ Locked fields show 🔒 icon
□ Edit Name modal works
□ Name updated → toast + audit log
□ Change Email flow works (2-step OTP)
□ Email updated → toast + verified badge
□ Change Mobile flow works (2-step OTP via email)
□ Mobile updated → toast + verified badge
□ Unique email/mobile validation
□ Cannot edit locked fields (403)
Security Tab
□ Security overview loads (password, 2FA, sessions)
□ Change password modal works (policy validation)
□ Password changed → other sessions revoked + toast
□ Enable 2FA flow works (QR + verify + backup codes)
□ 2FA enabled → status updates + backup codes shown once
□ Disable 2FA flow works (password + code)
□ Regenerate backup codes works (password required)
□ Sessions list loads (own only)
□ Current session marked (badge)
□ Logout individual works (except current)
□ Logout all works (except current)
□ Login history loads (own only)
□ Login history filters work (status, date, IP)
□ Login history pagination 20/page
Notifications Tab
□ Notification list loads with filters
□ Only own notifications visible
□ Unread indicator shown
□ Filters work (search, category, read status, date)
□ Pagination 20/page
□ Mark individual read/unread works
□ Mark all read works
□ Click notification → mark read + navigate
□ Bell icon shows unread count badge
□ Bell dropdown shows recent 5 + View All
□ Empty state shown when no notifications
Security
□ Cross-user access blocked (403)
□ Cannot edit locked fields
□ Cannot delete account
□ OTP rate limits enforced
□ Password hash never returned
□ 2FA secret never returned after setup
□ Backup codes shown once only
General
□ Data auto-scoped to own account
□ Security changes audit logged
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ No export button
17. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/cc-executive/account/profile
□ PATCH /api/crm/cc-executive/account/profile/basic
□ POST /api/crm/cc-executive/account/profile/email/send-otp
□ POST /api/crm/cc-executive/account/profile/email/verify-otp
□ POST /api/crm/cc-executive/account/profile/mobile/send-otp
□ POST /api/crm/cc-executive/account/profile/mobile/verify-otp
□ GET /api/crm/cc-executive/account/security/overview
□ POST /api/crm/cc-executive/account/security/change-password
□ POST /api/crm/cc-executive/account/security/2fa/setup
□ POST /api/crm/cc-executive/account/security/2fa/confirm
□ POST /api/crm/cc-executive/account/security/2fa/disable
□ POST /api/crm/cc-executive/account/security/2fa/regenerate-backup-codes
□ GET /api/crm/cc-executive/account/security/sessions
□ POST /api/crm/cc-executive/account/security/sessions/:id/logout
□ POST /api/crm/cc-executive/account/security/sessions/logout-all
□ GET /api/crm/cc-executive/account/security/login-history
□ GET /api/crm/cc-executive/account/notifications
□ GET /api/crm/cc-executive/account/notifications/recent
□ GET /api/crm/cc-executive/account/notifications/unread-count
□ GET /api/crm/cc-executive/account/notifications/:id
□ PATCH /api/crm/cc-executive/account/notifications/:id/read
□ PATCH /api/crm/cc-executive/account/notifications/:id/unread
□ POST /api/crm/cc-executive/account/notifications/mark-all-read
□ GET /api/crm/cc-executive/account/notifications/filters
□ Self-scope middleware (own user_id only)
□ Email/mobile uniqueness check
□ OTP generation + validation
□ OTP rate limits (5/hour, 60s cooldown)
□ Password validation (policy from settings)
□ TOTP generation + verification
□ Backup codes generation (10, hashed)
□ 2FA optional for CC Executive (not enforced)
□ Session revocation logic
□ Current session detection (token hash match)
□ Notification auto-expire cron (daily, >90 days)
□ Audit log integration
□ Cross-user block check
Frontend
□ Account page (tabbed: Profile / Security / Notifications)
□ Profile tab (fields + locked indicators + edit buttons)
□ Edit Name modal
□ Change Email flow (2-step)
□ Change Mobile flow (2-step)
□ Security tab (password + 2FA + sessions + login history)
□ Change Password modal (policy + strength)
□ Enable 2FA flow (2-step: QR + backup codes)
□ Disable 2FA modal
□ Regenerate backup codes modal
□ Sessions list + logout actions
□ Login history page (with filters + pagination)
□ Notifications tab (list + filters + pagination)
□ Header bell icon with badge
□ Bell dropdown (5 recent + View All)
□ Mark individual read/unread
□ Mark all read button
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CCE-03

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-CCE-03-CallCenterExecutive-Account.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Own account only |
| **Module layout** | **Tabs** — Profile / Security / Notifications |
| **Name edit** | Direct save |
| **Email change** | OTP re-verify |
| **Mobile change** | OTP re-verify (via email) |
| **Locked fields** | Employee code, role, city, manager |
| **Password change** | Current + new + confirm; revokes other sessions |
| **2FA** | **Optional** (not enforced for CC Executive) |
| **2FA enable/disable** | Allowed with verification |
| **Sessions** | Own only; logout individual/all (except current) |
| **Login history** | Own only |
| **Notifications** | 8 types (leads, follow-ups, account) |
| **Bell icon** | Header with unread badge (99+ cap) |
| **Auto-expire** | Notifications 90 days |
| **Export** | ❌ Not available |
| **Delete account** | ❌ Not allowed |

---

## 🎉 Call Center Executive Phase 1 — COMPLETE!

