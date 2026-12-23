 RESPONSIBILITY-CA-14 — Settings View (City Admin)

**Sequence:** CA-14 (City Admin #14 — Last Module)  
**Role:** City Admin (view-only for platform settings; own profile editable)  
**Depends on:** #1 Auth, #3 Cities, #16 Settings (Super Admin), CA-02 Employee Management  
**Blocks:** City-level config visibility + own profile management

---

## 1. OVERVIEW

City Admin apne city ke **settings ko view** kar sakta hai — read-only. Platform-level settings (company, tax, business rules, integrations) ko **dekh sakta hai** but **modify nahi kar sakta**. Ye Super Admin (#16) ke domain hain.

**Exception:** City Admin apna **own profile** edit kar sakta hai — name, password, 2FA, sessions.

**Core principle:**
- **Read-only** for all platform settings
- **City-scoped view** — only own city relevant settings
- **No edit endpoints** for platform settings
- **Own profile editable** — name, password, 2FA
- **Info banner** explaining what's editable vs not

**What City Admin does:**
- View city info (own city — name, state, status, admin)
- View business rules that affect own city (SLA thresholds, attribution lock, clawback window)
- View company profile (read-only)
- View notification templates (read-only, preview)
- View integration status (read-only — connected/not)
- **Edit own profile** — name, password, 2FA, sessions
- Change own password
- Enable/disable own 2FA
- View own active sessions
- Logout other sessions

**What City Admin does NOT do:**
- Edit any platform settings (company, tax, business rules, numbering, templates, integrations, features)
- Edit city settings (Super Admin only)
- Edit notification templates
- Configure integrations
- Edit other users' profiles
- View other cities' settings

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] #16 Settings (Super Admin) complete — settings infra + endpoints
- [ ] CA-02 Employee Management complete — own profile management
- [ ] Phase 1 base tables: `settings`, `notification_templates`, `cities`, `users`, `user_sessions`
- [ ] **NEW:** `city_settings` table (optional — for city-specific settings view)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Platform settings access | **View only** — no edit |
| D-2 | City-scoped view | **Own city relevant settings only** |
| D-3 | Own profile edit | **✅ Allowed** — name, password, 2FA |
| D-4 | Own profile fields | Name, password, 2FA, sessions |
| D-5 | Company profile | **View only** |
| D-6 | Tax settings | **View only** (CA review note visible) |
| D-7 | Business rules | **View only** — own city relevant |
| D-8 | Numbering settings | **View only** |
| D-9 | Notification templates | **View only** + preview |
| D-10 | Integration status | **View only** — connected/not |
| D-11 | Feature flags | **View only** |
| D-12 | Password change | **Allowed** — own account |
| D-13 | 2FA enable/disable | **Allowed** — own account |
| D-14 | Session management | **Allowed** — own sessions |
| D-15 | Info banners | Shown — "managed by Super Admin" |
| D-16 | Export | **❌ Not needed** (view only) |
| D-17 | Audit log | Profile changes logged |

---

## 4. SCOPE

### ✅ IN SCOPE

#### City Info View
- Own city info (name, state, status, admin, created date)

#### Platform Settings View (Read-Only)
- Company profile (name, address, GSTIN, PAN, logo)
- Tax settings (GST rate, TDS rates — with CA review note)
- Business rules (own city relevant — SLA, attribution lock, clawback window)
- Numbering prefixes (booking, partner, etc.)
- Notification templates (list + preview)
- Integration status (email, SMS — connected/not)
- Feature flags (which are enabled)

#### Own Profile (Editable)
- View own profile
- Edit name (first_name, last_name)
- Edit email/mobile (with re-verify — OTP)
- Change password
- Enable/disable 2FA
- View active sessions
- Logout other sessions
- Logout all sessions

### ❌ OUT OF SCOPE

- Edit platform settings (Super Admin only)
- Edit city settings (Super Admin only)
- Edit tax settings (Super Admin only)
- Edit business rules (Super Admin only)
- Edit notification templates (Super Admin only)
- Edit integration config (Super Admin only)
- Edit feature flags (Super Admin only)
- Edit other users' profiles (own city employees — handled in CA-02, but City Admin **cannot edit own profile through CA-02** — own profile is separate)
- Impersonation settings (Super Admin only)
- Delete own account
- View other cities' settings

---

## 5. DATABASE SCHEMA

### Existing tables (from #16 — no changes needed)

```sql
-- settings (already exists from #16)
-- notification_templates (already exists from #16)
-- cities (already exists from #3)
-- users (already exists)
-- user_sessions (already exists from #1)
-- user_backup_codes (already exists from #1)
-- audit_logs (already exists)
settings — confirm categories relevant to City Admin
Category	City Admin Access
company	Read-only (company info)
tax	Read-only (with CA review note)
lead	Read-only (own city relevant — SLA, attribution lock)
booking	Read-only (builder_action_days, clawback_window_days)
commission	Read-only (defaults)
numbering	Read-only (prefixes)
system	Partial view — password policy only (not session timeout, not 2FA enforcement roles)
integrations	Read-only (status only — not credentials)
features	Read-only (which enabled)
Note: City Admin sees city-relevant settings only. Session timeout, 2FA role enforcement, cache TTL, etc. — not visible (Super Admin global config).

city_settings — Optional (Phase 2)
Currently, city-level settings come from global settings (e.g., SLA thresholds are global — apply to all cities). City Admin sees them.

Future (Phase 2): city_settings table — per-city overrides (e.g., different SLA for Jaipur vs Delhi). Phase 1: global settings only.

6. API ENDPOINTS
6.1 Settings View (Read-Only)
#	Method	Endpoint	Purpose
1	GET	/api/city/settings	Get all city-relevant settings (read-only)
2	GET	/api/city/settings/:category	Get settings for a category
3	GET	/api/city/settings/company	Company profile (read-only)
4	GET	/api/city/settings/tax	Tax settings (read-only)
5	GET	/api/city/settings/business-rules	Business rules (city-relevant)
6	GET	/api/city/settings/numbering	Numbering prefixes (read-only)
7	GET	/api/city/settings/integrations-status	Integration status (connected/not)
8	GET	/api/city/settings/features	Feature flags (read-only)
6.2 Notification Templates View
#	Method	Endpoint	Purpose
9	GET	/api/city/notification-templates	List templates (read-only)
10	GET	/api/city/notification-templates/:id	Template detail (read-only)
11	POST	/api/city/notification-templates/:id/preview	Preview template with sample data
6.3 City Info
#	Method	Endpoint	Purpose
12	GET	/api/city/info	Own city info
6.4 Own Profile (Editable)
#	Method	Endpoint	Purpose
13	GET	/api/city/profile	Own profile
14	PATCH	/api/city/profile	Update own profile (name, email, mobile)
15	POST	/api/city/profile/change-password	Change own password
16	POST	/api/city/profile/2fa/enable	Enable 2FA (setup)
17	POST	/api/city/profile/2fa/disable	Disable 2FA
18	GET	/api/city/profile/sessions	List own active sessions
19	DELETE	/api/city/profile/sessions/:id	Logout specific session
20	POST	/api/city/profile/logout-all	Logout all other sessions
Note: Profile endpoints reuse from #1 Auth (same as Super Admin profile). City Admin profile = users table row.

7. API DETAILS
7.1 GET /api/city/settings — All City-Relevant Settings (Read-Only)
Response:

json
{
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "read_only": true,
  "categories": {
    "company": {
      "company.name": "ABC Realty",
      "company.logo_url": "https://s3.../logo.png",
      "company.gstin": "08AAACA1234A1Z5",
      "company.pan": "AAACA1234A",
      "company.registered_address": "123, MG Road, Jaipur",
      "company.contact_email": "info@abcrealty.com",
      "company.contact_mobile": "9876543210",
      "company.website": "https://abcrealty.com"
    },
    "tax": {
      "tax.gst_enabled": true,
      "tax.gst_rate_percent": 18.00,
      "tax.builder_tds_enabled": true,
      "tax.builder_tds_rate_percent": 2.00,
      "tax.partner_tds_enabled": true,
      "tax.partner_tds_rate_percent": 2.00,
      "tax.tds_threshold_amount": 15000
    },
    "lead": {
      "lead.duplicate_check_rule": "mobile+project",
      "lead.attribution_lock_days": 90,
      "lead.sla_first_call_minutes": 15,
      "lead.sla_followup_hours": 24,
      "lead.sla_manager_action_minutes": 60,
      "lead.max_per_executive": 50
    },
    "booking": {
      "booking.builder_action_days": 7,
      "booking.reminder_frequency_hours": 24,
      "booking.clawback_window_days": 30,
      "booking.min_payout_amount": 1000
    },
    "commission": {
      "commission.default_evaluation_period": "monthly",
      "commission.default_base_type": "agreement_value",
      "commission.default_slab_calc_type": "all_units",
      "commission.true_up_window_days": 5,
      "commission.quarter_definition": "calendar"
    },
    "numbering": {
      "numbering.employee_prefix": "EMP",
      "numbering.booking_prefix": "BOOK",
      "numbering.transaction_prefix": "TXN"
    }
  },
  "warnings": [
    "Tax configuration — CA review required for changes. Contact Super Admin."
  ],
  "metadata": {
    "last_updated_at": "2026-12-20T10:00:00Z",
    "managed_by": "Super Admin"
  }
}
Note:

Sensitive settings NOT included: integrations.* credentials, system.session_timeout, system.twofa_enforced_roles, etc.

tax.* shown with CA warning

All values read-only (no PATCH endpoint)

7.2 GET /api/city/settings/company — Company Profile (Read-Only)
Response:

json
{
  "read_only": true,
  "data": {
    "company.name": "ABC Realty",
    "company.trade_name": null,
    "company.logo_url": "https://s3.../logo.png",
    "company.gstin": "08AAACA1234A1Z5",
    "company.pan": "AAACA1234A",
    "company.cin": null,
    "company.registered_address": "123, MG Road, Jaipur",
    "company.contact_email": "info@abcrealty.com",
    "company.contact_mobile": "9876543210",
    "company.website": "https://abcrealty.com",
    "company.bank_account_name": "ABC Realty",
    "company.bank_account_number": "XXXX7890",
    "company.bank_ifsc": "HDFC0001234",
    "company.bank_name": "HDFC Bank",
    "company.invoice_prefix": "INV"
  },
  "metadata": {
    "last_updated_at": "2026-12-20T10:00:00Z",
    "managed_by": "Super Admin"
  }
}
Note: Bank account masked (XXXX7890). City Admin doesn't need full bank details.

7.3 GET /api/city/settings/tax — Tax Settings (Read-Only)
Response:

json
{
  "read_only": true,
  "data": {
    "tax.gst_enabled": true,
    "tax.gst_rate_percent": 18.00,
    "tax.builder_tds_enabled": true,
    "tax.builder_tds_rate_percent": 2.00,
    "tax.partner_tds_enabled": true,
    "tax.partner_tds_rate_percent": 2.00,
    "tax.tds_threshold_amount": 15000,
    "tax.tds_applicable_from": "2026-04-01"
  },
  "warnings": [
    "Tax configuration changes require CA review.",
    "Contact Super Admin for any tax-related updates."
  ],
  "metadata": {
    "last_updated_at": "2026-12-20T10:00:00Z",
    "managed_by": "Super Admin"
  }
}
7.4 GET /api/city/settings/business-rules — Business Rules (City-Relevant)
Response:

json
{
  "read_only": true,
  "data": {
    "lead": {
      "duplicate_check_rule": "mobile+project",
      "attribution_lock_days": 90,
      "sla_first_call_minutes": 15,
      "sla_followup_hours": 24,
      "sla_manager_action_minutes": 60,
      "max_per_executive": 50
    },
    "booking": {
      "builder_action_days": 7,
      "reminder_frequency_hours": 24,
      "clawback_window_days": 30,
      "min_payout_amount": 1000
    },
    "commission": {
      "default_evaluation_period": "monthly",
      "default_base_type": "agreement_value",
      "default_slab_calc_type": "all_units",
      "true_up_window_days": 5,
      "quarter_definition": "calendar"
    }
  },
  "metadata": {
    "last_updated_at": "2026-12-20T10:00:00Z",
    "managed_by": "Super Admin"
  }
}
7.5 GET /api/city/settings/integrations-status — Integration Status
Purpose: Show which integrations are connected (no credentials)

Response:

json
{
  "read_only": true,
  "integrations": {
    "email": {
      "provider": "smtp",
      "status": "connected",
      "from_email": "noreply@abcrealty.com",
      "from_name": "ABC Realty",
      "last_tested_at": "2026-12-15T10:00:00Z",
      "last_test_status": "success"
    },
    "sms": {
      "provider": "MSG91",
      "status": "connected",
      "sender_id": "ABCRLT",
      "last_tested_at": "2026-12-15T10:00:00Z",
      "last_test_status": "success"
    },
    "whatsapp": {
      "enabled": false,
      "status": "not_configured"
    },
    "cloud_calling": {
      "enabled": false,
      "status": "not_configured"
    }
  },
  "metadata": {
    "managed_by": "Super Admin"
  }
}
Note: No credentials shown (API keys, passwords masked/omitted). Status only.

7.6 GET /api/city/notification-templates — Templates List (Read-Only)
Response:

json
{
  "read_only": true,
  "data": [
    {
      "id": 1,
      "code": "user_invite",
      "channel": "email",
      "subject": "Welcome to {{company_name}} — Set up your account",
      "is_active": true,
      "is_system": false,
      "updated_at": "2026-12-01T10:00:00Z"
    },
    {
      "id": 5,
      "code": "booking_confirmed",
      "channel": "email",
      "subject": "Booking confirmed — {{booking_code}}",
      "is_active": true,
      "is_system": false,
      "updated_at": "2026-12-01T10:00:00Z"
    },
    {
      "id": 20,
      "code": "otp_email",
      "channel": "email",
      "subject": "Your verification code",
      "is_active": true,
      "is_system": true,
      "updated_at": "2026-12-01T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 25,
    "total_pages": 2
  },
  "metadata": {
    "managed_by": "Super Admin"
  }
}
7.7 GET /api/city/notification-templates/:id — Template Detail (Read-Only)
Response:

json
{
  "read_only": true,
  "id": 1,
  "code": "user_invite",
  "channel": "email",
  "subject": "Welcome to {{company_name}} — Set up your account",
  "body": "Hi {{user_name}},\n\nYour account has been created...\n\nLogin: {{login_url}}",
  "variables": ["company_name", "user_name", "login_url"],
  "is_active": true,
  "is_system": false,
  "updated_by": { "id": 1, "name": "Super Admin" },
  "updated_at": "2026-12-01T10:00:00Z",
  "actions_available": {
    "can_edit": false,
    "can_reset": false,
    "can_preview": true
  }
}
7.8 POST /api/city/notification-templates/:id/preview — Preview Template
Request:

json
{
  "sample_data": {
    "user_name": "Amit Kumar",
    "login_url": "https://app.company.com/setup/abc"
  }
}
Response:

json
{
  "subject": "Welcome to ABC Realty — Set up your account",
  "body": "<html>Hi Amit Kumar, ...</html>",
  "variables_used": ["company_name", "user_name", "login_url"]
}
7.9 GET /api/city/info — Own City Info
Response:

json
{
  "id": 1,
  "name": "Jaipur",
  "state": { "id": 1, "name": "Rajasthan", "code": "RJ" },
  "status": "active",
  "city_admin": {
    "id": 5,
    "name": "Rahul Sharma",
    "email": "rahul@company.com",
    "mobile": "9876543210"
  },
  "created_at": "2026-12-01T10:00:00Z"
}
7.10 GET /api/city/profile — Own Profile
Response:

json
{
  "id": 5,
  "employee_code": "EMP0005",
  "first_name": "Rahul",
  "last_name": "Sharma",
  "email": "rahul@company.com",
  "mobile": "9876543210",
  "role": { "id": 2, "slug": "city_admin", "name": "City Admin" },
  "city": { "id": 1, "name": "Jaipur" },
  "twofa_enabled": true,
  "last_login_at": "2026-12-23T09:00:00Z",
  "created_at": "2026-12-01T10:00:00Z",
  "actions_available": {
    "can_edit_name": true,
    "can_change_password": true,
    "can_toggle_2fa": true,
    "can_manage_sessions": true,
    "can_edit_role": false,
    "can_edit_city": false
  }
}
7.11 PATCH /api/city/profile — Update Own Profile
Request:

json
{
  "first_name": "Rahul",
  "last_name": "Sharma"
}
Editable fields:

first_name, last_name

Note: Email/mobile change — separate flow with OTP re-verify. Not included in basic profile edit.

Locked fields:

employee_code, role, city

On success:

Update users row

Audit log

Success (200):

json
{
  "id": 5,
  "first_name": "Rahul",
  "last_name": "Sharma",
  "updated_at": "2026-12-23T10:00:00Z",
  "message": "Profile updated."
}
7.12 POST /api/city/profile/change-password — Change Password
Request:

json
{
  "current_password": "OldPassword@123",
  "new_password": "NewPassword@456",
  "confirm_password": "NewPassword@456"
}
Validation:

Current password must match

New password meets policy (from settings — password_min_length, require_upper, etc.)

Passwords match

New password ≠ current password

On success:

Update users.password_hash

Revoke all other sessions (except current)

password_changed_at = NOW()

Audit log

Success (200):

json
{
  "message": "Password changed. Other sessions logged out.",
  "sessions_revoked": 2
}
7.13 POST /api/city/profile/2fa/enable — Enable 2FA
Flow: (reuse from #1 Auth)

Generate TOTP secret

Return QR + manual key

User verifies 6-digit code

Confirm enable

Two-step endpoints:

POST /api/city/profile/2fa/setup — generate QR + secret

POST /api/city/profile/2fa/confirm — verify code + enable

Note: City Admin 2FA is optional for own account (from earlier decisions). But if enabled, must verify.

Success:

json
{
  "status": "enabled",
  "backup_codes": ["ABCD-EFGH-1234", "..."],
  "message": "2FA enabled. Save backup codes securely."
}
7.14 POST /api/city/profile/2fa/disable — Disable 2FA
Request:

json
{
  "password": "CurrentPassword@123",
  "totp_code": "123456"  // or backup code
}
Validation:

Password matches

2FA code valid (TOTP or backup code)

On success:

twofa_enabled = false

Clear twofa_secret

Audit log

7.15 GET /api/city/profile/sessions — Own Sessions
Response:

json
{
  "sessions": [
    {
      "id": 123,
      "ip_address": "1.2.3.4",
      "user_agent": "Chrome on macOS",
      "device_type": "web",
      "created_at": "2026-12-23T09:00:00Z",
      "last_active_at": "2026-12-23T10:00:00Z",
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
      "is_current": false,
      "actions_available": {
        "can_logout": true
      }
    }
  ],
  "total": 2
}
7.16 DELETE /api/city/profile/sessions/:id — Logout Session
Success (200):

json
{
  "message": "Session logged out."
}
Error (403): Cannot logout current session (use logout endpoint for that)

7.17 POST /api/city/profile/logout-all — Logout All Other Sessions
Response:

json
{
  "sessions_revoked": 2,
  "message": "All other sessions logged out."
}
8. FRONTEND SCREENS
8.1 Settings Landing (Read-Only)
URL: /admin/settings

text
┌──────────────────────────────────────────────────────────────┐
│  Settings · Jaipur                                           │
├──────────────────────────────────────────────────────────────┤
│  ℹ️ Settings are managed by Super Admin. You can view        │
│  city-relevant settings below.                                │
├──────────────────────────────────────────────────────────────┤
│  [Search settings...]                                         │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────────────────────────────────────────────┐      │
│  │  🏢 COMPANY PROFILE (Read-Only)                    │      │
│  │  ABC Realty · GSTIN: 08AAACA1234A1Z5              │      │
│  │  123, MG Road, Jaipur                             │      │
│  │  [View Details →]                                 │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  ┌────────────────────────────────────────────────────┐      │
│  │  💰 TAX CONFIGURATION (Read-Only)                  │      │
│  │  GST: 18% · TDS (Builder): 2% · TDS (Partner): 2%  │      │
│  │  ⚠️ CA review required for changes                 │      │
│  │  [View Details →]                                 │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  ┌────────────────────────────────────────────────────┐      │
│  │  ⚙️ BUSINESS RULES (Read-Only)                     │      │
│  │  Attribution lock: 90 days · SLA: 15 min          │      │
│  │  Clawback window: 30 days                         │      │
│  │  [View Details →]                                 │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  ┌────────────────────────────────────────────────────┐      │
│  │  📧 NOTIFICATION TEMPLATES (Read-Only)             │      │
│  │  25 templates                                      │      │
│  │  [View Templates →]                               │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  ┌────────────────────────────────────────────────────┐      │
│  │  🔌 INTEGRATION STATUS                             │      │
│  │  ✅ Email · ✅ SMS · ⚪ WhatsApp · ⚪ Calling      │      │
│  │  [View Details →]                                 │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  ┌────────────────────────────────────────────────────┐      │
│  │  🚩 FEATURE FLAGS                                  │      │
│  │  [View Details →]                                 │      │
│  └────────────────────────────────────────────────────┘      │
└──────────────────────────────────────────────────────────────┘
Sidebar:

Profile (own — editable)

Company Profile

Tax Configuration

Business Rules

Numbering

Notification Templates

Integration Status

Feature Flags

City Info

8.2 Company Profile (Read-Only)
URL: /admin/settings/company

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Company Profile (Read-Only)                        │
├──────────────────────────────────────────────────────────────┤
│  ℹ️ Company profile is managed by Super Admin.               │
├──────────────────────────────────────────────────────────────┤
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Company Name        │ ABC Realty                     │    │
│  │ Logo                │ [Logo image]                   │    │
│  │ GSTIN               │ 08AAACA1234A1Z5                │    │
│  │ PAN                 │ AAACA1234A                     │    │
│  │ Registered Address  │ 123, MG Road, Jaipur           │    │
│  │ Contact Email       │ info@abcrealty.com             │    │
│  │ Contact Mobile      │ 9876543210                     │    │
│  │ Website             │ https://abcrealty.com          │    │
│  │ Bank Account        │ XXXX7890 · HDFC Bank           │    │
│  │ IFSC                │ HDFC0001234                    │    │
│  │ Invoice Prefix      │ INV                            │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  Last updated: Dec 20, 2026 · by Super Admin                 │
└──────────────────────────────────────────────────────────────┘
8.3 Tax Configuration (Read-Only)
URL: /admin/settings/tax

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Tax Configuration (Read-Only)                      │
├──────────────────────────────────────────────────────────────┤
│  ⚠️ Tax configuration changes require CA review.             │
│  Contact Super Admin for any updates.                         │
├──────────────────────────────────────────────────────────────┤
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ GST Enabled         │ ✅ Yes                          │    │
│  │ GST Rate            │ 18.00%                         │    │
│  │ Builder TDS Enabled │ ✅ Yes                          │    │
│  │ Builder TDS Rate    │ 2.00%                          │    │
│  │ Partner TDS Enabled │ ✅ Yes                          │    │
│  │ Partner TDS Rate    │ 2.00%                          │    │
│  │ TDS Threshold       │ ₹15,000                        │    │
│  │ TDS Applicable From │ Apr 1, 2026                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  Last updated: Dec 20, 2026 · by Super Admin                 │
└──────────────────────────────────────────────────────────────┘
8.4 Business Rules (Read-Only)
URL: /admin/settings/business-rules

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Business Rules (Read-Only)                         │
├──────────────────────────────────────────────────────────────┤
│  LEAD RULES                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Duplicate Check     │ Mobile + Project               │    │
│  │ Attribution Lock    │ 90 days                        │    │
│  │ SLA — First Call    │ 15 minutes                     │    │
│  │ SLA — Follow-up     │ 24 hours                       │    │
│  │ SLA — Manager       │ 60 minutes                     │    │
│  │ Max Leads/Executive │ 50                             │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BOOKING RULES                                                │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Builder Action Days │ 7 days                         │    │
│  │ Reminder Frequency  │ 24 hours                       │    │
│  │ Clawback Window     │ 30 days                        │    │
│  │ Min Payout Amount   │ ₹1,000                         │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  COMMISSION DEFAULTS                                          │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Default Period      │ Monthly                        │    │
│  │ Default Base        │ Agreement Value                │    │
│  │ Default Calc        │ All Units                      │    │
│  │ True-up Window      │ 5 days                         │    │
│  │ Quarter Definition  │ Calendar                       │    │
│  └─────────────────────┴────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
8.5 Notification Templates (Read-Only)
URL: /admin/settings/notification-templates

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Notification Templates (Read-Only)                 │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Channel ▾] [Status ▾]                       │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────────────┬──────────┬──────────┬──────┬────────┐│
│  │Template            │Channel   │Category  │Active│Action  ││
│  ├────────────────────┼──────────┼──────────┼──────┼────────┤│
│  │User Invite         │Email     │Auth      │ 🟢  │[View]  ││
│  │Partner Approved    │Email     │Partner   │ 🟢  │[View]  ││
│  │Booking Confirmed   │Email     │Booking   │ 🟢  │[View]  ││
│  │OTP (Email) 🔒       │Email    │Auth      │ 🟢  │[View]  ││
│  └────────────────────┴──────────┴──────────┴──────┴────────┘│
└──────────────────────────────────────────────────────────────┘
Template detail (read-only):

Subject + body shown

Variables shown

Preview button (opens preview modal with sample data)

No edit button

8.6 Integration Status (Read-Only)
URL: /admin/settings/integrations

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Integration Status (Read-Only)                     │
├──────────────────────────────────────────────────────────────┤
│  ℹ️ Integration configuration is managed by Super Admin.     │
├──────────────────────────────────────────────────────────────┤
│  📧 EMAIL                                                     │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Provider            │ SMTP                           │    │
│  │ Status              │ ✅ Connected                   │    │
│  │ From Email          │ noreply@abcrealty.com          │    │
│  │ Last Tested         │ Dec 15, 2026 · Success         │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  📱 SMS                                                       │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Provider            │ MSG91                          │    │
│  │ Status              │ ✅ Connected                   │    │
│  │ Sender ID           │ ABCRLT                         │    │
│  │ Last Tested         │ Dec 15, 2026 · Success         │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  💬 WHATSAPP                                                  │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Status              │ ⚪ Not configured              │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  📞 CLOUD CALLING                                             │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Status              │ ⚪ Not configured              │    │
│  └─────────────────────┴────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
8.7 Feature Flags (Read-Only)
URL: /admin/settings/features

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Feature Flags (Read-Only)                          │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────┬──────────┐                 │
│  │ Feature                      │ Status   │                 │
│  ├──────────────────────────────┼──────────┤                 │
│  │ WhatsApp Integration         │ ⚪ Off   │                 │
│  │ AI Chatbot                   │ ⚪ Off   │                 │
│  │ Scheduled Reports            │ ⚪ Off   │                 │
│  │ Multi-City Comparison        │ 🟢 On    │                 │
│  │ Builder API Sync             │ ⚪ Off   │                 │
│  │ Referrals                    │ ⚪ Off   │                 │
│  └──────────────────────────────┴──────────┘                 │
└──────────────────────────────────────────────────────────────┘
8.8 Own Profile (Editable)
URL: /admin/profile

text
┌──────────────────────────────────────────────────────────────┐
│  My Profile                                                   │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Employee Code       │ EMP0005                        │    │
│  │ Role                │ City Admin                     │    │
│  │ City                │ Jaipur                         │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  EDITABLE FIELDS                                              │
│  First Name *     [Rahul____________]                        │
│  Last Name        [Sharma___________]                        │
│  [Save Changes]                                               │
│                                                               │
│  SECURITY                                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 2FA: ✅ Enabled                    [Disable 2FA]     │    │
│  │ Last changed: Dec 1, 2026                            │    │
│  │                                                       │    │
│  │ [Change Password]                                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  ACTIVE SESSIONS (2)                          [Logout All]   │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 🟢 Chrome on macOS · 1.2.3.4 · This device          │    │
│  │     Last active: just now                             │    │
│  │                                                       │    │
│  │ ⚪ Safari on iPhone · 5.6.7.8               [Logout] │    │
│  │     Last active: 2 hours ago                          │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Note: Email/mobile change — separate flow (with OTP). Not in basic profile edit.

8.9 Change Password Modal
text
┌──────────────────────────────────────┐
│  Change Password                 ✕  │
├──────────────────────────────────────┤
│  Current Password *                   │
│  [**************]                     │
│                                      │
│  New Password *                       │
│  [**************]                     │
│                                      │
│  Confirm Password *                   │
│  [**************]                     │
│                                      │
│  Password requirements:               │
│  ✅ 8+ characters                     │
│  ✅ 1 uppercase, 1 lowercase          │
│  ✅ 1 number, 1 special               │
│                                      │
│  ⚠️ Other sessions will be logged out.│
│                                      │
│  [Cancel]  [Change Password]         │
└──────────────────────────────────────┘
9. BUSINESS RULES
#	Rule	Enforcement
BR-1	Platform settings — read-only for City Admin	No PATCH/POST endpoints
BR-2	City-scoped view — own city relevant settings only	Backend filter
BR-3	Sensitive settings not visible (integrations credentials, session timeout, 2FA roles)	Backend filter
BR-4	Tax settings — CA review warning shown	Frontend + backend
BR-5	Bank account masked in company profile view	Backend response
BR-6	Notification templates — read-only + preview allowed	No edit endpoint
BR-7	Integration status — status only (no credentials)	Backend response
BR-8	Own profile — editable (name, password, 2FA)	Backend endpoints
BR-9	Own profile — email/mobile change requires OTP re-verify	Separate flow
BR-10	Own profile — role, city, employee_code locked	Backend validation
BR-11	Password change — revokes other sessions	Backend
BR-12	2FA toggle — own account only	Backend
BR-13	Sessions — view own; logout other sessions allowed	Backend
BR-14	Cannot logout current session via session endpoint	Backend validation
BR-15	Profile changes audit logged	audit_logs
BR-16	Settings views not logged	No log on read
BR-17	Cross-city settings blocked (403)	Backend scope
BR-18	Info banner shown on read-only pages	Frontend
BR-19	No export for settings view	No export endpoint
10. AUDIT LOG EVENTS
Event	entity_type	action
Profile updated	user	update
Password changed	user	password_change
2FA enabled	user	2fa_enabled
2FA disabled	user	2fa_disabled
Session logged out	user_session	logout
All sessions logged out	user_session	logout_all
Settings viewed	❌	Not logged
Templates viewed	❌	Not logged
11. UI STATES
Loading states
Settings page skeleton

Template list skeleton

Profile loading spinner

Session list loading

Empty states
State	Display
No notification templates	"No templates available"
No active sessions	"No active sessions"
No integrations configured	"No integrations configured yet"
Error states
API error → toast + retry

Forbidden (403) → "You don't have access"

Validation error → inline

Success states
Profile updated → toast "Profile updated"

Password changed → toast "Password changed. Other sessions logged out."

2FA enabled → toast "2FA enabled. Save backup codes."

2FA disabled → toast "2FA disabled."

Session logged out → toast "Session logged out"

All sessions logged out → toast "All other sessions logged out"

Template preview → modal

12. ACCEPTANCE CRITERIA
Settings Landing
□ Settings landing loads with read-only banner
□ All category cards shown (Company, Tax, Business, Templates, Integrations, Features)
□ Click category → detail view
□ Search settings works
□ No edit buttons anywhere (except profile)
□ Info banner shown on every read-only page
Company Profile
□ Company info displayed correctly
□ Bank account masked
□ No edit button
□ Last updated info shown
Tax Settings
□ All tax fields displayed
□ CA review warning shown
□ No edit button
□ Last updated info shown
Business Rules
□ Lead rules shown
□ Booking rules shown
□ Commission defaults shown
□ No edit buttons
Notification Templates
□ Templates list loads
□ Search + channel filter works
□ Template detail loads (read-only)
□ Preview button works (modal with sample data)
□ No edit buttons
□ System templates marked (🔒)
Integration Status
□ Email status shown (connected/not)
□ SMS status shown
□ WhatsApp status shown
□ Calling status shown
□ No credentials visible
□ No test connection button (Super Admin only)
Feature Flags
□ All feature flags shown (on/off)
□ No edit buttons
Own Profile
□ Profile page loads
□ Name editable (first_name, last_name)
□ Role, city, employee_code locked
□ Password change works (revokes other sessions)
□ 2FA enable/disable works
□ Sessions list loads
□ Logout session works
□ Logout all works
□ Current session cannot be logged out individually
Security
□ Cross-city settings blocked (403)
□ Sensitive settings not leaked (integrations credentials, session timeout)
□ No write endpoints accessible (except profile)
□ Bank account masked
General
□ Views not logged; profile changes logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ No edit actions anywhere except own profile
13. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/city/settings — all city-relevant settings (read-only)
□ GET /api/city/settings/:category — category settings
□ GET /api/city/settings/company — company profile (masked bank)
□ GET /api/city/settings/tax — tax (with CA warning)
□ GET /api/city/settings/business-rules — business rules
□ GET /api/city/settings/numbering — numbering prefixes
□ GET /api/city/settings/integrations-status — integration status (no credentials)
□ GET /api/city/settings/features — feature flags
□ GET /api/city/notification-templates — templates list
□ GET /api/city/notification-templates/:id — template detail
□ POST /api/city/notification-templates/:id/preview — template preview
□ GET /api/city/info — own city info
□ GET /api/city/profile — own profile
□ PATCH /api/city/profile — update name
□ POST /api/city/profile/change-password — change password
□ POST /api/city/profile/2fa/setup — 2FA setup
□ POST /api/city/profile/2fa/confirm — 2FA confirm
□ POST /api/city/profile/2fa/disable — 2FA disable
□ GET /api/city/profile/sessions — own sessions
□ DELETE /api/city/profile/sessions/:id — logout session
□ POST /api/city/profile/logout-all — logout all
□ Settings filter helper (city-relevant subset)
□ Sensitive data masking (bank, credentials)
□ Audit log for profile changes
Frontend
□ Settings landing page (read-only banner)
□ Category cards + navigation
□ Search settings
□ Company profile view (read-only)
□ Tax configuration view (read-only + CA warning)
□ Business rules view (read-only)
□ Numbering view (read-only)
□ Notification templates list
□ Template detail (read-only)
□ Template preview modal
□ Integration status view (read-only)
□ Feature flags view (read-only)
□ Own profile page (editable)
□ Profile edit form (name)
□ Change password modal
□ 2FA toggle (enable/disable)
□ Sessions list + logout buttons
□ Info banners
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
14. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-14

🎉 City Admin Phase 1 — COMPLETE!
All 14 CA modules documented:

#	Module	Status
CA-01	Dashboard	✅
CA-02	Employee Management	✅
CA-03	Leads Management	✅
CA-04	Site Visits	✅
CA-05	Booking Verification	✅
CA-06	Customers Management	✅
CA-07	Project Approval	✅
CA-08	Inventory Verification	✅
CA-09	External Views (Builders + Partners)	✅
CA-10	Commission View	✅
CA-11	Communication Log	✅
CA-12	Reports Center	✅
CA-13	Audit Logs	✅
CA-14	Settings View	✅
City Admin Phase 1 = 14 MD files complete.

Next role options:

Call Center (Manager + Executive) — daily lead operations

Sales (Manager + Executive) — site visits + booking coordination

Accountant CRM — finance operations

Marketing Team — lead source + reports

Partner Portal — external lead submission

Builder Portal — project + inventory management

Customer Portal — enquiry + site visit request

Batao — kaunsa role next?

text

---

## 🎯 City Admin Phase 1 — Complete Summary

**14 modules documented — full scope:**

| Layer | Modules |
|---|---|
| **Dashboard** | CA-01 — City KPIs, team performance, pending actions |
| **Team** | CA-02 — Create/manage CC + Sales teams |
| **Operations** | CA-03 (Leads), CA-04 (Site Visits), CA-05 (Bookings), CA-06 (Customers) |
| **Project/Inventory** | CA-07 (Approval), CA-08 (Verification) |
| **External (view)** | CA-09 (Builders, Partners), CA-10 (Commission view) |
| **Compliance** | CA-11 (Communications), CA-13 (Audit Logs) |
| **Analytics** | CA-12 (Reports Center) |
| **Config (view)** | CA-14 (Settings View) |

**Total: 14 MD files**

**Key principles across all CA modules:**
- ✅ Auto-scoped to own city
- ✅ View-only for external entities + platform config
- ✅ Editable for own city operations (employees, leads, bookings, approvals)
- ✅ Own profile editable (name, password, 2FA)
- ✅ Audit logged for all writes
- ✅ No cross-city access

---


