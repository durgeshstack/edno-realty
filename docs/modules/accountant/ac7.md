RESPONSIBILITY-AC-07 — Account, Notifications & Auth (Accountant)
Sequence: AC-07 (Accountant #7)
Role: Accountant (central — created by Super Admin)
Depends on: #1 Auth, #4 Roles & Permissions, AC-01 to AC-06
Blocks: Accountant self-service — profile, security, notifications, logout

1. OVERVIEW
Accountant ka account self-service module — sidebar ke ADMIN section ke according. Isme Accountant apna profile manage karta hai, security settings (password, 2FA), notifications dekhta hai, aur logout karta hai.

Core principle:

Self-service only — Accountant sirf apna account manage karta hai

No user management — dusre users ka profile nahi dekh sakta

2FA mandatory — Accountant role ke liye 2FA required (from #4)

Notification center — in-app notifications (builder commission, payout, clawback, invoice, expense)

No role/permission edit — Super Admin only

No password reset for others — only self

Audit log — security events (password change, 2FA enable/disable, login)

What Accountant does:

View own profile

Edit own profile (name, email, mobile, photo — limited fields)

Change password (self)

Enable / disable 2FA (mandatory — can re-setup)

View active sessions

Logout (current session / all sessions)

View notifications (in-app)

Mark notification read / unread

Mark all read

Filter notifications (type, read/unread, date)

View notification detail (drill-down to entity)

What Accountant does NOT do:

Create / edit / delete other users

Assign roles / permissions

Reset password for others

View audit logs of others (only finance audit — from AC-05)

Change role

Change city assignment (Accountant is central)

Delete own account

Bulk actions — Phase 1

2. PREREQUISITES
□ #1 Auth complete — login, session management
□ #4 Roles & Permissions complete — roles, permissions, role_permissions, twofa_enforced_roles
□ AC-01 to AC-06 complete — notification triggers
□ Phase 1 base tables: users, user_sessions, notifications, audit_logs, user_2fa, password_history
□ users has: name, email, mobile, password_hash, role_id, profile_photo_url, status, twofa_enabled, last_login_at
□ user_sessions has: user_id, session_token, ip_address, user_agent, device_info, created_at, expires_at, revoked_at
□ notifications has: user_id, type, title, message, reference_type, reference_id, link, is_read, read_at, created_at
□ user_2fa has: user_id, secret, enabled, backup_codes, enabled_at
□ password_history has: user_id, password_hash, changed_at
□ Settings: security.password_min_length (8), security.password_expiry_days (90), security.session_timeout_minutes (30), security.max_sessions (5)
□ Redis cache configured
3. CONFIRMED DECISIONS
#	Decision	Value
D-1	Data scope	Own account only
D-2	Profile edit	Allowed — name, email, mobile, photo
D-3	Email edit	Allowed — with OTP verification
D-4	Mobile edit	Allowed — with OTP verification
D-5	Password change	Allowed — self, requires current password
D-6	Password policy	Min 8 chars, 1 upper, 1 lower, 1 number, 1 special
D-7	Password history	Last 5 passwords — cannot reuse
D-8	Password expiry	90 days — forced change
D-9	2FA	Mandatory — cannot disable (can re-setup)
D-10	2FA method	TOTP (Google Authenticator / Authy)
D-11	Backup codes	10 codes — generated on 2FA setup
D-12	Active sessions	Viewable — up to 5 sessions
D-13	Session revoke	Allowed — revoke individual or all
D-14	Logout	Current session or all sessions
D-15	Notifications	In-app — last 50
D-16	Notification types	Builder commission, payout, clawback, invoice, expense, system
D-17	Mark read	Single or all
D-18	Notification filter	Type, read/unread, date
D-19	Notification detail	Drill-down to entity
D-20	Delete account	❌ Not allowed
D-21	View other users	❌ Not allowed
D-22	Role change	❌ Not allowed
D-23	Audit log	Security events logged
D-24	Bulk actions	❌ Phase 1
D-25	Export	❌ Not available
D-26	Pagination	20/page for notifications
D-27	Cache TTL	60s for notifications
D-28	Refresh	Manual
4. SCOPE
✅ IN SCOPE
Profile — view, edit (name, email, mobile, photo)

Email / mobile change — OTP verification

Password change — self, with current password

2FA — view status, re-setup, backup codes

Active sessions — view, revoke individual, revoke all

Logout — current session / all sessions

Notifications — list, filter, mark read, mark all read, detail

Notification drill-down — to entity (builder commission, payout, clawback, invoice, expense)

Audit log — security events

❌ OUT OF SCOPE
User management (Super Admin)

Role / permission management (Super Admin)

Password reset for others (Super Admin)

View other users' profiles

Delete account

Bulk actions — Phase 1

Export

Notification preferences (email/SMS toggle) — Phase 2

Push notifications — Phase 2

5. ACCOUNT SECTION LAYOUT
Main URL: /finance/account

text
┌──────────────────────────────────────────────────────────────────────┐
│  Account · Rajesh Kumar                                              │
├──────────────────────────────────────────────────────────────────────┤
│  TABS                                                                │
│  [Profile] [Security] [Notifications]                                │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  PROFILE TAB                                                         │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  PROFILE PHOTO                                                │   │
│  │  ┌────────┐                                                   │   │
│  │  │  📷    │  [Upload Photo]                                   │   │
│  │  └────────┘                                                   │   │
│  │                                                               │   │
│  │  BASIC INFO                                                   │   │
│  │  Name *          [Rajesh Kumar_____________]                  │   │
│  │  Email *         [rajesh@abc.com___________] [Verified ✓]     │   │
│  │  Mobile *        [9876543210_______________] [Verified ✓]     │   │
│  │  Employee Code   EMP0040 (read-only)                          │   │
│  │  Role            Accountant (read-only)                       │   │
│  │  Department      Finance (read-only)                          │   │
│  │  Joined Date     Jan 1, 2026 (read-only)                      │   │
│  │                                                               │   │
│  │  [Save Changes]                                               │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
6. SECURITY TAB
URL: /finance/account/security

text
┌──────────────────────────────────────────────────────────────────────┐
│  Account · Security                                                  │
├──────────────────────────────────────────────────────────────────────┤
│  PASSWORD                                                            │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  Last changed: 45 days ago                                   │   │
│  │  Expires in: 45 days                                         │   │
│  │  [Change Password]                                           │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
│  TWO-FACTOR AUTHENTICATION (2FA) — MANDATORY                         │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  Status: ✅ Enabled (TOTP)                                   │   │
│  │  Enabled at: Jan 1, 2026                                     │   │
│  │  Backup codes: 8 remaining                                   │   │
│  │  [View Backup Codes] [Re-setup 2FA]                          │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
│  ACTIVE SESSIONS                                                     │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │  ┌────────────────────────────────────────────────────────┐ │   │
│  │  │ 🟢 Current Session                                     │ │   │
│  │  │ Chrome on Windows · 192.168.1.1 · Jaipur              │ │   │
│  │  │ Last active: 2 min ago                                 │ │   │
│  │  └────────────────────────────────────────────────────────┘ │   │
│  │  ┌────────────────────────────────────────────────────────┐ │   │
│  │  │ 🟢 Firefox on macOS · 192.168.1.2 · Jaipur            │ │   │
│  │  │ Last active: 1 hr ago                                  │ │   │
│  │  │ [Revoke]                                              │ │   │
│  │  └────────────────────────────────────────────────────────┘ │   │
│  │  [Revoke All Other Sessions]                                 │   │
│  └──────────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────────┘
7. NOTIFICATIONS TAB
URL: /finance/account/notifications

text
┌──────────────────────────────────────────────────────────────────────┐
│  Account · Notifications                                             │
├──────────────────────────────────────────────────────────────────────┤
│  [All (12)] [Unread (5)] [Builder Comm.] [Payout] [Clawback]        │
│  [Invoice] [Expense] [System]                                        │
│  [Mark All as Read]                                                  │
├──────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │ 🔔 Builder commission received                               │   │
│  │    ABC Developers · BOOK-2026-0001 · ₹1,78,000               │   │
│  │    2 min ago                                    [Mark Read]   │   │
│  ├──────────────────────────────────────────────────────────────┤   │
│  │ 🔔 Partner payout pending approval                           │   │
│  │    Sharma Properties · PAYOUT-2026-001 · ₹65,625             │   │
│  │    5 min ago                                    [Mark Read]   │   │
│  ├──────────────────────────────────────────────────────────────┤   │
│  │ 🔔 Clawback created                                          │   │
│  │    BOOK-2026-0003 · ₹65,625                                  │   │
│  │    10 min ago                                   [Mark Read]   │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
│  ◀ 1 ▶   Showing 1–20 of 12        20 per page ▾                    │
└──────────────────────────────────────────────────────────────────────┘
Notification types:

Type	Trigger	Link
builder_commission_received	Builder commission status = received	/finance/builder-commissions/:id
partner_payout_pending	Partner payout requested	/finance/partner-payouts/:id
partner_payout_processed	Partner payout processed	/finance/partner-payouts/:id
clawback_created	Clawback auto-created	/finance/clawbacks/:id
clawback_applied	Clawback applied to payout	/finance/clawbacks/:id
invoice_due	Invoice due within 3 days	/finance/erp/invoices/:id
invoice_overdue	Invoice overdue	/finance/erp/invoices/:id
expense_pending_approval	Expense submitted for approval	/finance/erp/expenses/:id
tds_deposit_due	TDS deposit due within 7 days	/finance/erp/tds-deposits
gst_filing_due	GST filing due within 7 days	/finance/erp/gst
system	System announcements	—
8. CHANGE PASSWORD FLOW
text
┌──────────────────────────────────────────────────┐
│  Change Password                             ✕  │
├──────────────────────────────────────────────────┤
│  Current Password *  [••••••••••••••]            │
│  New Password *      [••••••••••••••]            │
│  Confirm Password *  [••••••••••••••]            │
│                                                   │
│  Password must:                                   │
│  ☑ Min 8 characters                               │
│  ☑ 1 uppercase, 1 lowercase                       │
│  ☑ 1 number, 1 special character                  │
│  ☑ Not in last 5 passwords                        │
│                                                   │
│  [Cancel]  [Change Password]                      │
└──────────────────────────────────────────────────┘
On success:

Password updated

Password history updated

All other sessions revoked

Audit log

Toast: "Password changed. Other sessions revoked."

9. 2FA RE-SETUP FLOW
text
┌──────────────────────────────────────────────────┐
│  Re-setup 2FA                                ✕  │
├──────────────────────────────────────────────────┤
│  Step 1: Scan QR Code                             │
│  ┌──────────────────────────────────────────┐    │
│  │          [QR CODE]                       │    │
│  └──────────────────────────────────────────┘    │
│  Or enter secret: ABCDEF123456                    │
│                                                   │
│  Step 2: Enter 6-digit code from app              │
│  [______]                                         │
│                                                   │
│  [Cancel]  [Verify & Enable]                      │
└──────────────────────────────────────────────────┘
On success:

New TOTP secret saved

10 new backup codes generated

Audit log

Toast: "2FA re-setup complete. Save your backup codes."

10. DATABASE SCHEMA
Existing tables (no changes needed)
sql
-- users (exists)
-- user_sessions (exists)
-- notifications (exists)
-- audit_logs (exists)
-- user_2fa (exists)
-- password_history (exists)
users — key columns
sql
-- id, name, email, mobile, password_hash, role_id,
-- profile_photo_url, status, twofa_enabled, last_login_at,
-- created_at, updated_at
user_sessions — key columns
sql
-- id, user_id, session_token, ip_address, user_agent,
-- device_info, created_at, expires_at, revoked_at
notifications — key columns
sql
-- id, user_id, type, title, message,
-- reference_type, reference_id, link,
-- is_read, read_at, created_at
user_2fa — key columns
sql
-- user_id, secret, enabled, backup_codes (JSONB),
-- enabled_at, updated_at
password_history — key columns
sql
-- id, user_id, password_hash, changed_at
Query: notifications list
sql
SELECT
    n.id, n.type, n.title, n.message,
    n.reference_type, n.reference_id, n.link,
    n.is_read, n.read_at, n.created_at
FROM notifications n
WHERE n.user_id = :userId
ORDER BY n.created_at DESC
LIMIT :limit OFFSET :offset;
Query: unread count
sql
SELECT COUNT(*) FROM notifications
WHERE user_id = :userId AND is_read = FALSE;
Query: active sessions
sql
SELECT
    id, session_token, ip_address, user_agent,
    device_info, created_at, expires_at
FROM user_sessions
WHERE user_id = :userId
  AND revoked_at IS NULL
  AND expires_at > NOW()
ORDER BY created_at DESC;
11. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/account/profile	Get own profile
2	PATCH	/api/account/profile	Update own profile
3	POST	/api/account/profile/photo	Upload profile photo
4	POST	/api/account/change-email	Request email change (OTP)
5	POST	/api/account/verify-email	Verify email OTP
6	POST	/api/account/change-mobile	Request mobile change (OTP)
7	POST	/api/account/verify-mobile	Verify mobile OTP
8	POST	/api/account/change-password	Change password
9	GET	/api/account/2fa	Get 2FA status
10	POST	/api/account/2fa/setup	Start 2FA setup
11	POST	/api/account/2fa/verify	Verify 2FA setup
12	GET	/api/account/2fa/backup-codes	View backup codes
13	POST	/api/account/2fa/backup-codes/regenerate	Regenerate backup codes
14	GET	/api/account/sessions	List active sessions
15	DELETE	/api/account/sessions/:id	Revoke session
16	DELETE	/api/account/sessions	Revoke all other sessions
17	POST	/api/account/logout	Logout current session
18	POST	/api/account/logout-all	Logout all sessions
19	GET	/api/account/notifications	List notifications
20	GET	/api/account/notifications/unread-count	Unread count
21	POST	/api/account/notifications/:id/read	Mark read
22	POST	/api/account/notifications/:id/unread	Mark unread
23	POST	/api/account/notifications/mark-all-read	Mark all read
12. API DETAILS
12.1 GET /api/account/profile
Response:

json
{
  "id": 40,
  "employee_code": "EMP0040",
  "name": "Rajesh Kumar",
  "email": "rajesh@abc.com",
  "email_verified": true,
  "mobile": "9876543210",
  "mobile_verified": true,
  "role": { "id": 5, "name": "Accountant", "slug": "accountant" },
  "department": "Finance",
  "profile_photo_url": "https://cdn.abc.com/photos/40.jpg",
  "status": "active",
  "twofa_enabled": true,
  "joined_at": "2026-01-01T00:00:00Z",
  "last_login_at": "2026-12-25T09:00:00Z"
}
12.2 PATCH /api/account/profile
Request:

json
{
  "name": "Rajesh Kumar",
  "email": "rajesh.new@abc.com",
  "mobile": "9876543211"
}
Validation:

name — required, 2–100 chars

email — valid email format; if changed → OTP required

mobile — 10 digits; if changed → OTP required

Cannot change role_id, employee_code, status

On success:

Profile updated

If email/mobile changed → OTP sent

Audit log

Response:

json
{
  "id": 40,
  "name": "Rajesh Kumar",
  "email": "rajesh.new@abc.com",
  "email_verified": false,
  "email_otp_sent": true,
  "mobile": "9876543211",
  "mobile_verified": false,
  "mobile_otp_sent": true,
  "message": "Profile updated. Please verify email and mobile with OTP."
}
12.3 POST /api/account/change-password
Request:

json
{
  "current_password": "OldPass@123",
  "new_password": "NewPass@456",
  "confirm_password": "NewPass@456"
}
Validation:

current_password — must match current

new_password — min 8 chars, 1 upper, 1 lower, 1 number, 1 special

confirm_password — must match

new_password ≠ current_password

Not in last 5 passwords

On success:

Password updated

Password history updated

All other sessions revoked

Audit log

Response:

json
{
  "message": "Password changed. Other sessions revoked.",
  "sessions_revoked": 2
}
12.4 GET /api/account/2fa
Response:

json
{
  "enabled": true,
  "method": "totp",
  "enabled_at": "2026-01-01T00:00:00Z",
  "backup_codes_remaining": 8
}
12.5 POST /api/account/2fa/setup
Response:

json
{
  "secret": "ABCDEF123456",
  "qr_code_url": "otpauth://totp/ABCRealty:rajesh@abc.com?secret=ABCDEF123456&issuer=ABCRealty",
  "backup_codes": ["1234-5678", "2345-6789", "..."]
}
12.6 POST /api/account/2fa/verify
Request:

json
{
  "code": "123456"
}
Response:

json
{
  "enabled": true,
  "message": "2FA enabled."
}
12.7 GET /api/account/sessions
Response:

json
{
  "sessions": [
    {
      "id": 1,
      "session_token": "****",
      "ip_address": "192.168.1.1",
      "user_agent": "Chrome on Windows",
      "device_info": "Desktop",
      "created_at": "2026-12-25T09:00:00Z",
      "expires_at": "2026-12-25T09:30:00Z",
      "is_current": true
    },
    {
      "id": 2,
      "session_token": "****",
      "ip_address": "192.168.1.2",
      "user_agent": "Firefox on macOS",
      "device_info": "Desktop",
      "created_at": "2026-12-25T08:00:00Z",
      "expires_at": "2026-12-25T08:30:00Z",
      "is_current": false
    }
  ],
  "total": 2
}
12.8 DELETE /api/account/sessions/:id
Response:

json
{
  "message": "Session revoked."
}
12.9 DELETE /api/account/sessions
Response:

json
{
  "message": "All other sessions revoked.",
  "sessions_revoked": 1
}
12.10 GET /api/account/notifications
Query params:

text
?type=builder_commission_received|partner_payout_pending|clawback_created|invoice_due|expense_pending_approval|system|all
&read_status=read|unread|all
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
Response:

json
{
  "data": [
    {
      "id": 100,
      "type": "builder_commission_received",
      "title": "Builder commission received",
      "message": "ABC Developers · BOOK-2026-0001 · ₹1,78,000",
      "reference_type": "builder_commission",
      "reference_id": 50,
      "link": "/finance/builder-commissions/50",
      "is_read": false,
      "created_at": "2026-12-25T09:58:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 12,
    "total_pages": 1
  },
  "unread_count": 5
}
12.11 GET /api/account/notifications/unread-count
Response:

json
{
  "unread_count": 5
}
12.12 POST /api/account/notifications/:id/read
Response:

json
{
  "id": 100,
  "is_read": true,
  "read_at": "2026-12-25T10:00:00Z"
}
12.13 POST /api/account/notifications/mark-all-read
Response:

json
{
  "marked_count": 5,
  "message": "All notifications marked as read."
}
13. FRONTEND SCREENS
Screen 1: Account Page (Tabs)
URL: /finance/account

Features:

Tabs: Profile, Security, Notifications

Profile tab: photo, basic info, save

Security tab: password, 2FA, sessions

Notifications tab: list, filters, mark read

Screen 2: Change Password Modal
Current password

New password

Confirm password

Password policy checklist

Screen 3: 2FA Setup Modal
QR code

Secret

6-digit code input

Backup codes

Screen 4: Backup Codes Modal
List of 10 codes

Copy all

Download

Screen 5: Active Sessions
List of sessions

Revoke individual

Revoke all

Screen 6: Notifications List
Filter tabs (All, Unread, types)

List with mark read

Mark all read

Pagination

Drill-down to entity

14. BUSINESS RULES
#	Rule	Enforcement
BR-1	Own account only	Backend (user_id = currentUser.id)
BR-2	Email change requires OTP	Backend
BR-3	Mobile change requires OTP	Backend
BR-4	Password policy enforced	Validation
BR-5	Password history — last 5	Validation
BR-6	Password expiry — 90 days	Backend (forced change)
BR-7	2FA mandatory — cannot disable	Backend (409)
BR-8	2FA re-setup requires verify	Backend
BR-9	Backup codes — 10 generated	Backend
BR-10	Max 5 active sessions	Backend (oldest revoked)
BR-11	Session timeout — 30 min	Backend
BR-12	Password change revokes other sessions	Backend
BR-13	Notifications — last 50	Backend
BR-14	Mark read — own notifications only	Backend
BR-15	Notification drill-down — entity access check	Backend
BR-16	Delete account — not allowed	No endpoint
BR-17	Role change — not allowed	No endpoint
BR-18	View other users — not allowed	No endpoint
BR-19	Bulk actions — Phase 1	No endpoint
BR-20	Export — not available	No endpoint
BR-21	Audit log security events	audit_logs
BR-22	Views not logged	No audit on read
15. AUDIT LOG EVENTS
Event	entity_type	action
Profile updated	user	profile_update
Email changed	user	email_change
Mobile changed	user	mobile_change
Password changed	user	password_change
2FA enabled	user	2fa_enable
2FA re-setup	user	2fa_resetup
Backup codes regenerated	user	2fa_backup_regenerate
Session revoked	user_session	revoke
All sessions revoked	user_session	revoke_all
Logout	user	logout
Logout all	user	logout_all
Notification marked read	notification	read
All notifications marked read	notification	mark_all_read
16. UI STATES
Loading States
Profile skeleton

Security skeleton

Notifications skeleton

Modal loading

OTP sending spinner

Password change spinner

Empty States
State	Display
No notifications	"No notifications yet."
No unread	"No unread notifications. 🎉"
No active sessions (other)	"No other active sessions."
No backup codes	"No backup codes. Regenerate to get new codes."
Error States
API error → toast + retry

400 (validation) → inline

409 (2FA cannot disable) → modal with message

401 (session expired) → redirect to login

403 → "You don't have access"

404 → not found

Success States
Profile updated → toast "Profile updated."

Email changed → toast "Email updated. Verify with OTP."

Mobile changed → toast "Mobile updated. Verify with OTP."

Password changed → toast "Password changed. Other sessions revoked."

2FA enabled → toast "2FA enabled. Save your backup codes."

2FA re-setup → toast "2FA re-setup complete."

Session revoked → toast "Session revoked."

All sessions revoked → toast "All other sessions revoked."

Notification marked read → toast "Marked as read."

All notifications marked read → toast "All notifications marked as read."

17. ACCEPTANCE CRITERIA
Profile
☐ Profile page loads

☐ Name, email, mobile editable

☐ Photo upload works

☐ Email change → OTP verification flow

☐ Mobile change → OTP verification flow

☐ Employee code, role, department read-only

☐ Save changes works

☐ Audit log created

Security
☐ Password change modal opens

☐ Password policy enforced

☐ Password history enforced

☐ Password change revokes other sessions

☐ 2FA status shown

☐ 2FA cannot be disabled

☐ 2FA re-setup works

☐ Backup codes viewable

☐ Backup codes regenerate works

☐ Active sessions list shown

☐ Session revoke works

☐ Revoke all other sessions works

☐ Logout works

☐ Logout all works

Notifications
☐ Notifications list loads

☐ Filter by type works

☐ Filter by read/unread works

☐ Filter by date works

☐ Mark read works

☐ Mark all read works

☐ Unread count shown

☐ Drill-down to entity works

☐ Pagination 20/page

Security
☐ Own account only

☐ No user management

☐ No role change

☐ No delete account

☐ Audit log on security events

General
☐ Empty / error / loading states

☐ Responsive (desktop + tablet)

☐ Currency INR, timezone IST

18. IMPLEMENTATION CHECKLIST
Backend
☐ GET /api/account/profile

☐ PATCH /api/account/profile

☐ POST /api/account/profile/photo

☐ POST /api/account/change-email

☐ POST /api/account/verify-email

☐ POST /api/account/change-mobile

☐ POST /api/account/verify-mobile

☐ POST /api/account/change-password

☐ GET /api/account/2fa

☐ POST /api/account/2fa/setup

☐ POST /api/account/2fa/verify

☐ GET /api/account/2fa/backup-codes

☐ POST /api/account/2fa/backup-codes/regenerate

☐ GET /api/account/sessions

☐ DELETE /api/account/sessions/:id

☐ DELETE /api/account/sessions

☐ POST /api/account/logout

☐ POST /api/account/logout-all

☐ GET /api/account/notifications

☐ GET /api/account/notifications/unread-count

☐ POST /api/account/notifications/:id/read

☐ POST /api/account/notifications/:id/unread

☐ POST /api/account/notifications/mark-all-read

☐ Password policy validation

☐ Password history validation

☐ 2FA TOTP setup + verify

☐ Backup codes generation

☐ Session management (max 5, timeout 30 min)

☐ Notification creation (from AC-01 to AC-06 triggers)

☐ Audit log integration

☐ Redis cache (notifications 60s)

Frontend
☐ Account page (tabs)

☐ Profile tab

☐ Security tab

☐ Notifications tab

☐ Change password modal

☐ 2FA setup modal

☐ Backup codes modal

☐ Active sessions list

☐ Notifications list

☐ Filters

☐ Mark read actions

☐ Drill-down links

☐ Loading skeletons

☐ Empty states

☐ Error states + retry

☐ Toast notifications

☐ Responsive layout

19. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-AC-07

📥 Save Instructions
Upar code block copy karo

docs/modules/RESPONSIBILITY-AC-07-AccountNotifications.md naam se save karo

Coding agent ko de do

🔑 Key Points Summary
Aspect	Value
Data scope	Own account only
Profile edit	Name, email, mobile, photo
Email / mobile change	OTP verification
Password change	Self, with current password
Password policy	Min 8 chars, 1 upper, 1 lower, 1 number, 1 special
Password history	Last 5 passwords
Password expiry	90 days
2FA	Mandatory — cannot disable (TOTP)
Backup codes	10 codes
Active sessions	View, revoke individual, revoke all
Session timeout	30 min
Max sessions	5
Notifications	In-app, last 50
Notification types	Builder commission, payout, clawback, invoice, expense, system
Mark read	Single / all
Drill-down	Allowed — entity access check
Delete account	❌ Not allowed
View other users	❌ Not allowed
Role change	❌ Not allowed
Bulk actions	❌ Phase 1
Export	❌ Not available
Pagination	20/page (notifications)
Cache TTL	60s (notifications)
AC-07 ready. Ye Accountant ke sabhi 7 modules complete hain:

AC-01 — Dashboard

AC-02 — Builder Commission

AC-03 — Partner Commission & Payouts

AC-04 — Clawbacks

AC-05 — Finance ERP

AC-06 — Reports Center

AC-07 — Account, Notifications & Auth

