RESPONSIBILITY #16 — Settings & Configuration (Super Admin)

**Sequence:** #16  
**Role:** Super Admin (full control) + Accountant (view-only for finance settings)  
**Depends on:** #1 Auth, #4 Roles & Permissions, all modules (#2-#15)  
**Blocks:** Platform-wide behavior — tax, business rules, notifications, integrations

---

## 1. OVERVIEW

Centralized settings hub — company profile, tax rates, business rules, numbering sequences, notification templates, system configuration, integrations, feature flags. Single source of truth for all configurable values.

**Core principle:**
- **Super Admin only** — edit access
- **Accountant** — view-only for finance-related settings
- **Categorized tabs** — 8 categories with sidebar nav
- **Redis cached** — fast access, invalidate on update
- **Audit logged** — every change tracked
- **Critical settings** — confirmation modal before save
- **Encrypted credentials** — API keys, tokens
- **Per-setting reset** — reset to default option

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #4 Roles & Permissions complete — `settings.view`, `settings.update` permissions
- [ ] `settings` table exists (Phase 1 base table)
- [ ] `notification_templates` table exists (Phase 1)
- [ ] Redis cache configured
- [ ] `.env` file configured (DB, Redis, AWS credentials)
- [ ] Encryption service ready (AES-256 for credentials)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | Settings structure | **C — Categorized + search** |
| Q2 | Company profile fields | Standard fields; **single address** |
| Q3 | GST config | **Single rate** (configurable); **no GST on partner payout** |
| Q4 | TDS config | **Configurable rates** + **threshold** + **auto-calc** |
| Q5 | Lead config | **Configurable global** + **email escalation** |
| Q6 | Booking config | **All configurable** |
| Q7 | Commission defaults | **Configurable** + **quarter definition configurable** |
| Q8 | Numbering | **Prefix configurable**; **yearly reset** |
| Q9 | Notification templates | **Templates + variables**; all except OTP |
| Q10 | System config | **Configurable** + **audit log** |
| Q11 | Integrations | **Provider + test button**; **encrypted credentials** |
| Q12 | Feature flags | **Basic flags** |
| Q13 | Update flow | **Direct save** + **confirmation for critical** |
| Q14 | API structure | **Per-category endpoints** |
| Q15 | Caching | **Redis cache** (invalidate on update) |
| Q16 | Role access | **Super Admin full**; **Accountant view for finance** |
| Q17 | Reset to default | **Per-setting reset** |
| Q18 | Export/import | **Export only** (JSON) |
| Q19 | Environment | **`.env` overrides DB** |
| Q20 | UI layout | **Sidebar tabs** |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Settings landing** — categorized sidebar + content area
- **8 categories** with full CRUD
- **Search** across all settings
- **Per-setting reset to default**
- **Critical settings confirmation modal**
- **Encrypted credential storage** (AES-256)
- **Redis cache** with invalidation
- **Audit logging** for all changes
- **Export settings** (JSON download)
- **Test connection** buttons for integrations
- **Notification template editor** with variables
- **Feature flags** (basic)
- **RBAC** — Super Admin edit, Accountant view (finance settings)

### ❌ OUT OF SCOPE

- Multi-address / branch management — Phase 2
- Settings import — Phase 2
- Version history for settings — audit log sufficient
- Custom field builder — Phase 2
- Per-city settings override — Phase 2
- Advanced feature flags (per-city, per-builder) — Phase 2
- Settings approval workflow — Super Admin is authority

---

## 5. SETTINGS CATEGORIES (8)

### Category 1: Company Profile

| Setting Key | Type | Default | Editable |
|---|---|---|---|
| `company.name` | string | "" | ✅ |
| `company.trade_name` | string | "" | ✅ |
| `company.logo_url` | string | null | ✅ |
| `company.gstin` | string | "" | ✅ |
| `company.pan` | string | "" | ✅ |
| `company.cin` | string | "" | ✅ |
| `company.registered_address` | text | "" | ✅ |
| `company.contact_email` | string | "" | ✅ |
| `company.contact_mobile` | string | "" | ✅ |
| `company.website` | string | "" | ✅ |
| `company.bank_account_name` | string | "" | ✅ |
| `company.bank_account_number` | string | "" | ✅ |
| `company.bank_ifsc` | string | "" | ✅ |
| `company.bank_name` | string | "" | ✅ |
| `company.invoice_prefix` | string | "INV" | ✅ |

**Logo upload:** S3, max 2 MB, PNG/JPG.

---

### Category 2: Tax Configuration

| Setting Key | Type | Default | Critical |
|---|---|---|---|
| `tax.gst_enabled` | boolean | true | ✅ |
| `tax.gst_rate_percent` | decimal | 18.00 | ✅ |
| `tax.gst_applicable_from` | date | null | ✅ |
| `tax.builder_tds_enabled` | boolean | true | ✅ |
| `tax.builder_tds_rate_percent` | decimal | 2.00 | ✅ |
| `tax.partner_tds_enabled` | boolean | true | ✅ |
| `tax.partner_tds_rate_percent` | decimal | 2.00 | ✅ |
| `tax.tds_threshold_amount` | decimal | 15000 | ✅ |
| `tax.tds_applicable_from` | date | null | ✅ |

**Notes:**
- GST rate — service tax on commission income
- TDS — deducted by builder (on company) and by company (on partner)
- Threshold — TDS not deducted below this amount
- **CA review warning** shown on this category

---

### Category 3: Business Rules

#### 3.1 Lead Configuration

| Setting Key | Type | Default |
|---|---|---|
| `lead.duplicate_check_rule` | enum | `mobile+project` |
| `lead.attribution_lock_days` | int | 90 |
| `lead.sla_first_call_minutes` | int | 15 |
| `lead.sla_followup_hours` | int | 24 |
| `lead.sla_manager_action_minutes` | int | 60 |
| `lead.max_per_executive` | int | 50 |
| `lead.sla_escalation_email_enabled` | boolean | true |

#### 3.2 Booking Configuration

| Setting Key | Type | Default | Critical |
|---|---|---|---|
| `booking.builder_action_days` | int | 7 | ✅ |
| `booking.reminder_frequency_hours` | int | 24 | |
| `booking.clawback_window_days` | int | 30 | ✅ |
| `booking.min_payout_amount` | decimal | 1000 | |
| `booking.auto_cancel_enabled` | boolean | true | ✅ |

#### 3.3 Commission Configuration

| Setting Key | Type | Default |
|---|---|---|
| `commission.default_evaluation_period` | enum | `monthly` |
| `commission.default_base_type` | enum | `agreement_value` |
| `commission.default_slab_calc_type` | enum | `all_units` |
| `commission.auto_calculate_on_confirm` | boolean | true |
| `commission.true_up_window_days` | int | 5 |
| `commission.quarter_definition` | enum | `calendar` (or `financial_year`) |

**Quarter definition options:**
- `calendar`: Q1 Jan-Mar, Q2 Apr-Jun, Q3 Jul-Sep, Q4 Oct-Dec
- `financial_year`: Q1 Apr-Jun, Q2 Jul-Sep, Q3 Oct-Dec, Q4 Jan-Mar (Indian FY)

---

### Category 4: Numbering & Sequences

| Setting Key | Type | Default | Notes |
|---|---|---|---|
| `numbering.employee_prefix` | string | `EMP` | Format: `EMP####` |
| `numbering.partner_prefix` | string | `PART` | `PART####` |
| `numbering.builder_prefix` | string | `BLD` | `BLD####` |
| `numbering.booking_prefix` | string | `BOOK` | `BOOK-YYYY-XXXX` |
| `numbering.transaction_prefix` | string | `TXN` | `TXN-YYYY-XXXXX` |
| `numbering.payout_prefix` | string | `PAYOUT` | `PAYOUT-YYYY-XXX` |
| `numbering.commission_rule_prefix` | string | `CR` | `CR-YYYY-XXX` |
| `numbering.campaign_bonus_prefix` | string | `CMP` | `CMP-YYYY-XXX` |
| `numbering.lead_prefix` | string | `LEAD` | `LEAD####` |
| `numbering.customer_prefix` | string | `CUST` | `CUST####` |
| `numbering.project_prefix` | string | `PRJ` | `PRJ####` |
| `numbering.invoice_prefix` | string | `INV` | `INV-YYYY-XXXX` |

**Sequence behavior:**
- Yearly reset for `YYYY` formats (booking, transaction, payout, commission_rule, campaign_bonus, invoice)
- Non-yearly reset for `####` formats (employee, partner, builder, lead, customer, project)
- Sequence stored in `sequences` table (per entity per year)

---

### Category 5: Notification Templates

| Template Code | Channel | Configurable |
|---|---|---|
| `user_invite` | email | ✅ |
| `user_password_reset` | email | ✅ |
| `builder_invite` | email | ✅ |
| `partner_registration_submitted` | email | ✅ |
| `partner_approved` | email | ✅ |
| `partner_rejected` | email | ✅ |
| `project_approved` | email | ✅ |
| `project_rejected` | email | ✅ |
| `project_unpublished` | email | ✅ |
| `booking_created_builder` | email | ✅ |
| `booking_confirmed` | email | ✅ |
| `booking_cancelled` | email | ✅ |
| `booking_auto_cancelled` | email | ✅ |
| `partner_payout_requested` | email | ✅ |
| `partner_payout_approved` | email | ✅ |
| `partner_payout_paid` | email | ✅ |
| `clawback_created` | email | ✅ |
| `report_export_ready` | email | ✅ |
| `otp_email` | email | ❌ (system) |
| `otp_sms` | SMS | ❌ (system) |
| `partner_registration_otp` | email | ❌ (system) |

**Template editor fields:**
- `subject` (email only)
- `body` (HTML for email, plain text for SMS)
- `variables` (JSON — placeholders like `{{user_name}}`)
- `is_active`

**Available variables per template** (shown in editor as chips):
- `{{company_name}}`, `{{user_name}}`, `{{user_email}}`, `{{employee_code}}`, `{{login_url}}`, `{{booking_code}}`, `{{partner_name}}`, `{{payout_amount}}`, etc.

**Editor features:**
- WYSIWYG for email body
- Variable picker (click to insert)
- Preview with sample data
- Reset to default button

---

### Category 6: System Configuration

#### 6.1 Security

| Setting Key | Type | Default | Critical |
|---|---|---|---|
| `system.session_timeout_minutes` | int | 60 | ✅ |
| `system.refresh_token_days` | int | 7 | ✅ |
| `system.remember_me_days` | int | 30 | |
| `system.password_min_length` | int | 8 | ✅ |
| `system.password_require_upper` | boolean | true | ✅ |
| `system.password_require_lower` | boolean | true | ✅ |
| `system.password_require_number` | boolean | true | ✅ |
| `system.password_require_special` | boolean | true | ✅ |
| `system.login_attempts_limit` | int | 5 | ✅ |
| `system.lockout_duration_minutes` | int | 15 | ✅ |
| `system.twofa_enforced_roles` | string[] | `["super_admin","city_admin","accountant"]` | ✅ |
| `system.otp_expiry_minutes` | int | 10 | |
| `system.invite_expiry_hours` | int | 48 | |

#### 6.2 Cache

| Setting Key | Type | Default |
|---|---|---|
| `system.dashboard_cache_ttl_seconds` | int | 60 |
| `system.report_cache_ttl_seconds` | int | 300 |
| `system.materialized_view_refresh_minutes` | int | 15 |

---

### Category 7: Integrations

#### 7.1 Email (SMTP or AWS SES)

**Provider selection:**
| Setting Key | Type | Default |
|---|---|---|
| `integrations.email_provider` | enum | `smtp` (or `ses`) |

**SMTP fields:**
| Setting Key | Type | Encrypted |
|---|---|---|
| `integrations.smtp_host` | string | ❌ |
| `integrations.smtp_port` | int | ❌ |
| `integrations.smtp_username` | string | ❌ |
| `integrations.smtp_password` | string | ✅ |
| `integrations.smtp_from_email` | string | ❌ |
| `integrations.smtp_from_name` | string | ❌ |
| `integrations.smtp_secure` | boolean | ❌ |

**SES fields:**
| Setting Key | Type | Encrypted |
|---|---|---|
| `integrations.ses_region` | string | ❌ |
| `integrations.ses_access_key` | string | ✅ |
| `integrations.ses_secret_key` | string | ✅ |
| `integrations.ses_from_email` | string | ❌ |

#### 7.2 SMS Gateway

| Setting Key | Type | Encrypted |
|---|---|---|
| `integrations.sms_provider` | enum | ❌ |
| `integrations.sms_api_key` | string | ✅ |
| `integrations.sms_sender_id` | string | ❌ |
| `integrations.sms_template_id` | string | ❌ |
| `integrations.sms_enabled` | boolean | ❌ |

#### 7.3 WhatsApp (Phase 2 — flags only)

| Setting Key | Type | Default |
|---|---|---|
| `integrations.whatsapp_enabled` | boolean | false |
| `integrations.whatsapp_provider` | string | null |
| `integrations.whatsapp_api_token` | string (encrypted) | null |
| `integrations.whatsapp_phone_number_id` | string | null |

#### 7.4 Cloud Calling (Phase 2 — flags only)

| Setting Key | Type | Default |
|---|---|---|
| `integrations.calling_enabled` | boolean | false |
| `integrations.calling_provider` | string | null |
| `integrations.calling_api_key` | string (encrypted) | null |
| `integrations.calling_caller_id` | string | null |

**Test connection button:**
- Each provider (SMTP, SMS, WhatsApp) has "Test Connection" button
- Sends test email/SMS
- Shows success/failure result

---

### Category 8: Feature Flags

| Setting Key | Type | Default |
|---|---|---|
| `features.whatsapp_enabled` | boolean | false |
| `features.ai_chatbot_enabled` | boolean | false |
| `features.scheduled_reports_enabled` | boolean | false |
| `features.multi_city_comparison_enabled` | boolean | true |
| `features.builder_api_sync_enabled` | boolean | false |
| `features.referrals_enabled` | boolean | false |

---

## 6. DATABASE SCHEMA

### 6.1 `settings` Table (Phase 1 — confirm)

```sql
CREATE TABLE settings (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category        VARCHAR(50) NOT NULL,
    key             VARCHAR(100) NOT NULL UNIQUE,
    value           JSONB NOT NULL,
    value_type      VARCHAR(20) NOT NULL,               -- string | number | boolean | array | object | encrypted
    is_encrypted    BOOLEAN NOT NULL DEFAULT FALSE,     -- true for credentials
    is_critical     BOOLEAN NOT NULL DEFAULT FALSE,     -- requires confirmation
    default_value   JSONB,                              -- for reset
    description     TEXT,
    updated_by      BIGINT REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_settings_category ON settings(category);
CREATE INDEX idx_settings_key      ON settings(key);
6.2 sequences Table (NEW)
sql
CREATE TABLE sequences (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entity_type     VARCHAR(50) NOT NULL,               -- booking | transaction | payout | employee | ...
    period          VARCHAR(10) NOT NULL,               -- 'YYYY' or 'GLOBAL'
    current_value   BIGINT NOT NULL DEFAULT 0,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (entity_type, period)
);

CREATE INDEX idx_sequences_entity ON sequences(entity_type);
6.3 notification_templates Table (Phase 1 — confirm)
sql
CREATE TABLE notification_templates (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code            VARCHAR(50) NOT NULL UNIQUE,
    channel         VARCHAR(20) NOT NULL,               -- email | sms | whatsapp
    subject         VARCHAR(200),                       -- email only
    body            TEXT NOT NULL,
    variables       JSONB,                              -- available placeholders
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    is_system       BOOLEAN NOT NULL DEFAULT FALSE,     -- OTP templates
    updated_by      BIGINT REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
6.4 settings_history Table (NEW — audit support)
sql
CREATE TABLE settings_history (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    setting_id      BIGINT NOT NULL REFERENCES settings(id),
    setting_key     VARCHAR(100) NOT NULL,
    old_value       JSONB,
    new_value       JSONB,
    changed_by      BIGINT REFERENCES users(id),
    ip_address      VARCHAR(45),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sh_setting ON settings_history(setting_key);
CREATE INDEX idx_sh_changed ON settings_history(changed_by);
CREATE INDEX idx_sh_created ON settings_history(created_at DESC);
7. SEED DATA
7.1 Settings Seed (all default values)
sql
-- Company Profile
INSERT INTO settings (category, key, value, value_type, default_value) VALUES
    ('company', 'company.name', '""', 'string', '""'),
    ('company', 'company.trade_name', '""', 'string', '""'),
    ('company', 'company.logo_url', 'null', 'string', 'null'),
    ('company', 'company.gstin', '""', 'string', '""'),
    ('company', 'company.pan', '""', 'string', '""'),
    ('company', 'company.cin', '""', 'string', '""'),
    ('company', 'company.registered_address', '""', 'string', '""'),
    ('company', 'company.contact_email', '""', 'string', '""'),
    ('company', 'company.contact_mobile', '""', 'string', '""'),
    ('company', 'company.website', '""', 'string', '""'),
    ('company', 'company.bank_account_name', '""', 'string', '""'),
    ('company', 'company.bank_account_number', '""', 'string', '""'),
    ('company', 'company.bank_ifsc', '""', 'string', '""'),
    ('company', 'company.bank_name', '""', 'string', '""'),
    ('company', 'company.invoice_prefix', '"INV"', 'string', '"INV"');

-- Tax Configuration (critical)
INSERT INTO settings (category, key, value, value_type, is_critical, default_value) VALUES
    ('tax', 'tax.gst_enabled', 'true', 'boolean', true, 'true'),
    ('tax', 'tax.gst_rate_percent', '18.00', 'number', true, '18.00'),
    ('tax', 'tax.gst_applicable_from', 'null', 'string', true, 'null'),
    ('tax', 'tax.builder_tds_enabled', 'true', 'boolean', true, 'true'),
    ('tax', 'tax.builder_tds_rate_percent', '2.00', 'number', true, '2.00'),
    ('tax', 'tax.partner_tds_enabled', 'true', 'boolean', true, 'true'),
    ('tax', 'tax.partner_tds_rate_percent', '2.00', 'number', true, '2.00'),
    ('tax', 'tax.tds_threshold_amount', '15000', 'number', true, '15000'),
    ('tax', 'tax.tds_applicable_from', 'null', 'string', true, 'null');

-- Lead Config
INSERT INTO settings (category, key, value, value_type, default_value) VALUES
    ('lead', 'lead.duplicate_check_rule', '"mobile+project"', 'string', '"mobile+project"'),
    ('lead', 'lead.attribution_lock_days', '90', 'number', '90'),
    ('lead', 'lead.sla_first_call_minutes', '15', 'number', '15'),
    ('lead', 'lead.sla_followup_hours', '24', 'number', '24'),
    ('lead', 'lead.sla_manager_action_minutes', '60', 'number', '60'),
    ('lead', 'lead.max_per_executive', '50', 'number', '50'),
    ('lead', 'lead.sla_escalation_email_enabled', 'true', 'boolean', 'true');

-- Booking Config
INSERT INTO settings (category, key, value, value_type, is_critical, default_value) VALUES
    ('booking', 'booking.builder_action_days', '7', 'number', true, '7'),
    ('booking', 'booking.reminder_frequency_hours', '24', 'number', false, '24'),
    ('booking', 'booking.clawback_window_days', '30', 'number', true, '30'),
    ('booking', 'booking.min_payout_amount', '1000', 'number', false, '1000'),
    ('booking', 'booking.auto_cancel_enabled', 'true', 'boolean', true, 'true');

-- Commission Config
INSERT INTO settings (category, key, value, value_type, default_value) VALUES
    ('commission', 'commission.default_evaluation_period', '"monthly"', 'string', '"monthly"'),
    ('commission', 'commission.default_base_type', '"agreement_value"', 'string', '"agreement_value"'),
    ('commission', 'commission.default_slab_calc_type', '"all_units"', 'string', '"all_units"'),
    ('commission', 'commission.auto_calculate_on_confirm', 'true', 'boolean', 'true'),
    ('commission', 'commission.true_up_window_days', '5', 'number', '5'),
    ('commission', 'commission.quarter_definition', '"calendar"', 'string', '"calendar"');

-- System Config (critical)
INSERT INTO settings (category, key, value, value_type, is_critical, default_value) VALUES
    ('system', 'system.session_timeout_minutes', '60', 'number', true, '60'),
    ('system', 'system.refresh_token_days', '7', 'number', true, '7'),
    ('system', 'system.remember_me_days', '30', 'number', false, '30'),
    ('system', 'system.password_min_length', '8', 'number', true, '8'),
    ('system', 'system.password_require_upper', 'true', 'boolean', true, 'true'),
    ('system', 'system.password_require_lower', 'true', 'boolean', true, 'true'),
    ('system', 'system.password_require_number', 'true', 'boolean', true, 'true'),
    ('system', 'system.password_require_special', 'true', 'boolean', true, 'true'),
    ('system', 'system.login_attempts_limit', '5', 'number', true, '5'),
    ('system', 'system.lockout_duration_minutes', '15', 'number', true, '15'),
    ('system', 'system.twofa_enforced_roles', '["super_admin","city_admin","accountant"]', 'array', true, '["super_admin","city_admin","accountant"]'),
    ('system', 'system.otp_expiry_minutes', '10', 'number', false, '10'),
    ('system', 'system.invite_expiry_hours', '48', 'number', false, '48');

-- Cache Config
INSERT INTO settings (category, key, value, value_type, default_value) VALUES
    ('system', 'system.dashboard_cache_ttl_seconds', '60', 'number', '60'),
    ('system', 'system.report_cache_ttl_seconds', '300', 'number', '300'),
    ('system', 'system.materialized_view_refresh_minutes', '15', 'number', '15');

-- Feature Flags
INSERT INTO settings (category, key, value, value_type, default_value) VALUES
    ('features', 'features.whatsapp_enabled', 'false', 'boolean', 'false'),
    ('features', 'features.ai_chatbot_enabled', 'false', 'boolean', 'false'),
    ('features', 'features.scheduled_reports_enabled', 'false', 'boolean', 'false'),
    ('features', 'features.multi_city_comparison_enabled', 'true', 'boolean', 'true'),
    ('features', 'features.builder_api_sync_enabled', 'false', 'boolean', 'false'),
    ('features', 'features.referrals_enabled', 'false', 'boolean', 'false');

-- Numbering
INSERT INTO settings (category, key, value, value_type, default_value) VALUES
    ('numbering', 'numbering.employee_prefix', '"EMP"', 'string', '"EMP"'),
    ('numbering', 'numbering.partner_prefix', '"PART"', 'string', '"PART"'),
    ('numbering', 'numbering.builder_prefix', '"BLD"', 'string', '"BLD"'),
    ('numbering', 'numbering.booking_prefix', '"BOOK"', 'string', '"BOOK"'),
    ('numbering', 'numbering.transaction_prefix', '"TXN"', 'string', '"TXN"'),
    ('numbering', 'numbering.payout_prefix', '"PAYOUT"', 'string', '"PAYOUT"'),
    ('numbering', 'numbering.commission_rule_prefix', '"CR"', 'string', '"CR"'),
    ('numbering', 'numbering.campaign_bonus_prefix', '"CMP"', 'string', '"CMP"'),
    ('numbering', 'numbering.lead_prefix', '"LEAD"', 'string', '"LEAD"'),
    ('numbering', 'numbering.customer_prefix', '"CUST"', 'string', '"CUST"'),
    ('numbering', 'numbering.project_prefix', '"PRJ"', 'string', '"PRJ"'),
    ('numbering', 'numbering.invoice_prefix', '"INV"', 'string', '"INV"');
7.2 Notification Templates Seed
sql
INSERT INTO notification_templates (code, channel, subject, body, variables, is_system) VALUES
    ('user_invite', 'email', 'Welcome to {{company_name}} — Set up your account',
     'Hi {{user_name}},\n\nYour account has been created...\n\nLogin: {{login_url}}',
     '["company_name","user_name","login_url"]', false),
    ('partner_approved', 'email', 'Partner account approved — Set up password',
     'Hi {{partner_name}},\n\nYour partner account is approved...',
     '["partner_name","partner_code","referral_code","login_url"]', false),
    -- ... all templates
    ('otp_email', 'email', 'Your verification code',
     'Your verification code is {{otp}}. Valid for {{expiry_minutes}} minutes.',
     '["otp","expiry_minutes"]', true),  -- system
    ('otp_sms', 'sms', null,
     'Your OTP is {{otp}}. Valid for {{expiry_minutes}} minutes.',
     '["otp","expiry_minutes"]', true);  -- system
8. API ENDPOINTS
8.1 Settings — Read
#	Method	Endpoint	Purpose
1	GET	/api/settings	Get all settings (categorized)
2	GET	/api/settings/:category	Get settings for category
3	GET	/api/settings/search	Search settings across categories
4	GET	/api/settings/export	Export settings as JSON
8.2 Settings — Update
#	Method	Endpoint	Purpose
5	PATCH	/api/settings/:category	Update category settings (bulk)
6	PATCH	/api/settings/:key	Update single setting
7	POST	/api/settings/:key/reset	Reset to default
8.3 Notification Templates
#	Method	Endpoint	Purpose
8	GET	/api/notification-templates	List all templates
9	GET	/api/notification-templates/:id	Template detail
10	PATCH	/api/notification-templates/:id	Update template
11	POST	/api/notification-templates/:id/reset	Reset to default
12	POST	/api/notification-templates/:id/preview	Preview with sample data
8.4 Integrations
#	Method	Endpoint	Purpose
13	POST	/api/settings/integrations/test-email	Test email connection
14	POST	/api/settings/integrations/test-sms	Test SMS connection
15	POST	/api/settings/integrations/test-whatsapp	Test WhatsApp connection
8.5 Settings History
#	Method	Endpoint	Purpose
16	GET	/api/settings/history	Settings change history (paginated)
17	GET	/api/settings/history/:key	History for specific setting
9. API DETAILS
9.1 GET /api/settings — All Settings
Response:

json
{
  "categories": {
    "company": {
      "company.name": "ABC Realty",
      "company.trade_name": "",
      "company.logo_url": "https://s3.../logo.png",
      "company.gstin": "08AAACA1234A1Z5",
      "company.pan": "AAACA1234A",
      "company.cin": "",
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
    "tax": {
      "tax.gst_enabled": true,
      "tax.gst_rate_percent": 18.00,
      "tax.gst_applicable_from": "2026-04-01",
      "tax.builder_tds_enabled": true,
      "tax.builder_tds_rate_percent": 2.00,
      "tax.partner_tds_enabled": true,
      "tax.partner_tds_rate_percent": 2.00,
      "tax.tds_threshold_amount": 15000,
      "tax.tds_applicable_from": "2026-04-01"
    },
    "lead": { ... },
    "booking": { ... },
    "commission": { ... },
    "numbering": { ... },
    "system": { ... },
    "integrations": { ... },
    "features": { ... }
  },
  "metadata": {
    "last_updated_at": "2026-12-20T10:00:00Z",
    "last_updated_by": { "id": 1, "name": "Super Admin" }
  }
}
Note: Encrypted values shown as ***ENCRYPTED*** in response.

9.2 GET /api/settings/:category — Category Settings
Response:

json
{
  "category": "tax",
  "settings": [
    {
      "key": "tax.gst_enabled",
      "value": true,
      "value_type": "boolean",
      "is_encrypted": false,
      "is_critical": true,
      "default_value": true,
      "description": "Enable GST on commission income"
    },
    {
      "key": "tax.gst_rate_percent",
      "value": 18.00,
      "value_type": "number",
      "is_encrypted": false,
      "is_critical": true,
      "default_value": 18.00,
      "description": "GST rate (%)"
    }
    // ... more settings
  ],
  "metadata": {
    "last_updated_at": "2026-12-20T10:00:00Z",
    "last_updated_by": { "id": 1, "name": "Super Admin" }
  },
  "warnings": [
    "Tax configuration changes affect future transactions. Ensure CA review."
  ]
}
9.3 PATCH /api/settings/:category — Update Category
Request:

json
{
  "settings": {
    "tax.gst_enabled": true,
    "tax.gst_rate_percent": 18.00
  },
  "confirmed": true  // required if any setting is critical
}
Validation:

All setting keys valid for category

confirmed = true if any setting is critical

Value type matches expected

Password policy validation (if changed)

Range validation (e.g., rate 0-50)

If password policy weakened → warning + confirm

On success:

Update settings values

Invalidate Redis cache for category

Log to settings_history

Log to audit_logs

Return updated settings

Success (200):

json
{
  "category": "tax",
  "updated": ["tax.gst_enabled", "tax.gst_rate_percent"],
  "updated_at": "2026-12-20T10:00:00Z",
  "message": "Settings updated. Changes apply to future transactions."
}
Error (400) — critical without confirmation:

json
{
  "error": "confirmation_required",
  "message": "This category has critical settings. Set 'confirmed: true' to proceed.",
  "critical_settings": ["tax.gst_rate_percent", "tax.tds_threshold_amount"]
}
9.4 PATCH /api/settings/:key — Single Setting Update
Request:

json
{
  "value": 20.00,
  "confirmed": true
}
Same validation as category update but for one key.

9.5 POST /api/settings/:key/reset — Reset to Default
Request: empty body

On success:

Set value = default_value

Invalidate cache

Log history

Audit log

Success (200):

json
{
  "key": "tax.gst_rate_percent",
  "value": 18.00,
  "reset_at": "2026-12-20T10:00:00Z"
}
9.6 GET /api/settings/export — Export JSON
Response: JSON file download

json
{
  "exported_at": "2026-12-20T10:00:00Z",
  "exported_by": "Super Admin",
  "settings": {
    "company": { ... },
    "tax": { ... },
    ...
  }
}
Filename: settings_backup_2026-12-20.json

Note: Encrypted values NOT exported (shown as ***ENCRYPTED***).

9.7 Notification Template — Preview
Request:

json
{
  "template_id": 5,
  "sample_data": {
    "user_name": "Rajesh Kumar",
    "partner_code": "PART0001",
    "login_url": "https://app.company.com/setup/abc"
  }
}
Response:

json
{
  "subject": "Partner account approved — Set up password",
  "body": "<html>...</html>",
  "variables_used": ["user_name", "partner_code", "login_url"]
}
9.8 Integration Test Connection
POST /api/settings/integrations/test-email

Request:

json
{
  "to_email": "test@example.com"
}
On success:

json
{
  "success": true,
  "message": "Test email sent to test@example.com",
  "provider": "smtp"
}
Error:

json
{
  "success": false,
  "error": "smtp_auth_failed",
  "message": "Invalid SMTP credentials"
}
POST /api/settings/integrations/test-sms — similar, sends test SMS

10. FRONTEND SCREENS
10.1 Settings Landing
URL: /admin/settings

text
┌──────────────────────────────────────────────────────────────┐
│  Settings                                     [Search...]    │
├───────────────┬──────────────────────────────────────────────┤
│               │                                               │
│  Company      │  TAX CONFIGURATION                            │
│  Tax          │  ┌──────────────────────────────────────┐    │
│  Business     │  │ GST Enabled          [✓]             │    │
│  Numbering    │  │ GST Rate (%)         [18.00]         │    │
│  Notifications│  │ GST Applicable From  [2026-04-01]    │    │
│  System       │  │ Builder TDS Enabled  [✓]             │    │
│  Integrations │  │ Builder TDS Rate (%) [2.00]          │    │
│  Features     │  │ Partner TDS Enabled  [✓]             │    │
│               │  │ Partner TDS Rate (%) [2.00]          │    │
│               │  │ TDS Threshold (₹)    [15000]         │    │
│               │  │ TDS Applicable From  [2026-04-01]    │    │
│               │  └──────────────────────────────────────┘    │
│               │                                               │
│               │  ⚠️ Tax configuration changes affect future   │
│               │     transactions. Ensure CA review.           │
│               │                                               │
│               │  [Reset Category]  [Cancel]  [Save Changes]  │
└───────────────┴──────────────────────────────────────────────┘
Features:

Left sidebar with 8 categories

Search across all settings

Category content area

Reset/save buttons

Last updated info

Warnings for critical categories

10.2 Notification Templates List
URL: /admin/settings/notifications

text
┌──────────────────────────────────────────────────────────────┐
│  Notification Templates                                       │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Channel ▾] [Status ▾]                       │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────────────┬──────────┬──────────┬──────┬──────┐│
│  │Template            │Channel   │Category  │Active│Action││
│  ├────────────────────┼──────────┼──────────┼──────┼──────┤│
│  │User Invite         │Email     │Auth      │ 🟢  │[Edit]││
│  │Partner Approved    │Email     │Partner   │ 🟢  │[Edit]││
│  │Booking Confirmed   │Email     │Booking   │ 🟢  │[Edit]││
│  │OTP (Email) 🔒       │Email    │Auth      │ 🟢  │[View]││
│  └────────────────────┴──────────┴──────────┴──────┴──────┘│
└──────────────────────────────────────────────────────────────┘
10.3 Template Editor
URL: /admin/settings/notifications/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Edit Template: Partner Approved                    │
├──────────────────────────────────────────────────────────────┤
│  TEMPLATE DETAILS                                             │
│  Code:     partner_approved                                   │
│  Channel:  Email                                              │
│  Status:   🟢 Active                                          │
│                                                               │
│  SUBJECT                                                      │
│  [Partner account approved — Set up password____________]    │
│                                                               │
│  BODY                                                         │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Hi {{partner_name}},                                   │    │
│  │                                                        │    │
│  │ Your partner account is approved.                     │    │
│  │                                                        │    │
│  │ Partner Code: {{partner_code}}                        │    │
│  │ Referral Code: {{referral_code}}                      │    │
│  │                                                        │    │
│  │ Login: {{login_url}}                                  │    │
│  │                                                        │    │
│  │ Thanks,                                                │    │
│  │ {{company_name}}                                       │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  AVAILABLE VARIABLES                                          │
│  [{{partner_name}}] [{{partner_code}}] [{{referral_code}}]   │
│  [{{login_url}}] [{{company_name}}]                           │
│                                                               │
│  [Preview]  [Reset to Default]  [Cancel]  [Save]             │
└──────────────────────────────────────────────────────────────┘
Features:

WYSIWYG editor for email body

Variable chips (click to insert)

Preview button (modal with sample data)

Reset to default

Save

For system templates (OTP): read-only view

10.4 Integration Settings
URL: /admin/settings/integrations

text
┌──────────────────────────────────────────────────────────────┐
│  INTEGRATIONS                                                 │
├──────────────────────────────────────────────────────────────┤
│  EMAIL                                                        │
│  Provider: ⦿ SMTP  ○ AWS SES                                 │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ SMTP Host *        [smtp.gmail.com________]          │    │
│  │ SMTP Port *        [587________________]             │    │
│  │ SMTP Username *    [noreply@company.com___]          │    │
│  │ SMTP Password *    [****************_______]         │    │
│  │ From Email *       [noreply@company.com___]          │    │
│  │ From Name *        [ABC Realty____________]          │    │
│  │ Use TLS            [✓]                                │    │
│  │ [Test Connection]                                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  SMS                                                          │
│  Provider: [MSG91 ▾]                                          │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ API Key *          [****************_______]         │    │
│  │ Sender ID *        [ABCRLT________________]          │    │
│  │ Template ID *      [_____________________]          │    │
│  │ [Test Connection]                                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  WHATSAPP (Phase 2 — disabled)                                │
│  [Enable WhatsApp] — coming soon                              │
│                                                               │
│  [Cancel]  [Save Changes]                                    │
└──────────────────────────────────────────────────────────────┘
10.5 Settings History
URL: /admin/settings/history

text
┌──────────────────────────────────────────────────────────────┐
│  Settings Change History                                      │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Category ▾] [User ▾] [Date Range ▾]        │
├──────────────────────────────────────────────────────────────┤
│  ┌────────────┬──────────────┬───────────┬──────┬─────────┐ │
│  │Date/Time   │Setting       │Changed By │Old   │New      │ │
│  ├────────────┼──────────────┼───────────┼──────┼─────────┤ │
│  │Dec 20 10:00│tax.gst_rate  │Super Admin│18.00 │20.00    │ │
│  │Dec 19 15:00│company.name  │Super Admin│ABC   │ABC Realty││
│  └────────────┴──────────────┴───────────┴──────┴─────────┘ │
└──────────────────────────────────────────────────────────────┘
11. BUSINESS RULES
#	Rule	Enforcement
BR-1	Settings editable by Super Admin only	RBAC (settings.update)
BR-2	Accountant view-only for finance settings	RBAC (settings.view)
BR-3	Critical settings require confirmed: true	Backend validation
BR-4	Settings cached in Redis	Cache service
BR-5	Cache invalidated on update	On PATCH
BR-6	All changes logged to settings_history	On every update
BR-7	All changes logged to audit_logs	On every update
BR-8	Encrypted values stored with AES-256	Encryption service
BR-9	Encrypted values returned as ***ENCRYPTED***	API response filter
BR-10	Password policy validation — cannot weaken without confirmation	Backend validation
BR-11	Tax settings require CA review warning	UI warning
BR-12	Numbering prefix change → applies to new records only	Runtime
BR-13	Sequence yearly reset for year-format codes	Sequence service
BR-14	Template variables must be valid for template	Validation
BR-15	OTP templates cannot be edited	is_system = true check
BR-16	Test connection required before enabling integration	UI workflow
BR-17	twofa_enforced_roles change → takes effect for new logins	Runtime
BR-18	.env overrides DB for sensitive infra config	Config loader
BR-19	Export settings JSON — no encrypted values	Export filter
BR-20	Reset to default → value = default_value	Backend
BR-21	Settings change → no retroactive impact on existing data	Documented
BR-22	Quarter definition change → future quarters only	Documented
BR-23	Feature flag changes → immediate effect	Runtime
BR-24	All writes audit logged	audit_logs
BR-25	Timezone: IST	Display
12. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Setting updated	setting	update	key, old value, new value
Setting reset	setting	reset	key, old value, default value
Category updated	setting	bulk_update	category, keys changed
Template updated	notification_template	update	code, old vs new
Template reset	notification_template	reset	code
Integration tested	setting	test_connection	provider, success/fail
Settings exported	setting	export	exported_at
Settings history viewed	❌	—	Not logged
13. UI STATES
Loading states
Settings page skeleton

Category loading spinner

Save button loading

Test connection spinner

Empty states
State	Display
No search results	"No settings found matching search"
No history	"No changes recorded yet"
No templates	"No templates available"
Error states
Validation error → inline + toast

Critical confirmation missing → modal asking to confirm

Test connection failed → inline error

API error → toast

Success states
Settings saved → toast "Settings updated"

Template saved → toast "Template updated"

Reset to default → toast "Reset to default"

Test connection success → toast "Connection successful"

Export → auto-download

14. ACCEPTANCE CRITERIA
Settings
□ Settings landing loads with 8 categories
□ Sidebar nav works
□ Search across categories works
□ Each category loads with settings
□ Encrypted values shown as ***ENCRYPTED***
□ Critical settings require confirmation
□ Validation works (password policy, ranges)
□ Save → updates + cache invalidation + audit log
□ Reset to default works (per setting)
□ Settings history page loads with filters
□ Export JSON works (no encrypted values)
□ Accountant view-only for finance settings
□ Super Admin full access
Notification Templates
□ Template list loads with filters
□ Template editor opens
□ Variables shown as clickable chips
□ Preview with sample data works
□ Save updates template
□ Reset to default works
□ System templates (OTP) read-only
□ Active/inactive toggle works
Integrations
□ Email provider selection (SMTP/SES)
□ SMTP form fields work
□ SES form fields work
□ Test connection button works
□ SMS form fields work
□ Encrypted fields masked in UI
□ Save updates settings
General
□ RBAC enforced
□ Redis cache works
□ Audit log integration
□ Settings history tracked
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
15. IMPLEMENTATION CHECKLIST
Backend
□ Verify settings table schema
□ Create sequences table
□ Create settings_history table
□ Seed all settings (categories + defaults)
□ Seed notification templates
□ GET /api/settings — all settings
□ GET /api/settings/:category — category settings
□ GET /api/settings/search — search
□ PATCH /api/settings/:category — bulk update
□ PATCH /api/settings/:key — single update
□ POST /api/settings/:key/reset — reset
□ GET /api/settings/export — JSON export
□ Notification templates CRUD (5 endpoints)
□ Integration test endpoints (3)
□ Settings history endpoints (2)
□ Redis cache service (get + set + invalidate)
□ Encryption service (AES-256)
□ Critical settings validation
□ Password policy validation
□ Settings change audit logging
□ Template variable validation
□ Sequence generator service (yearly reset)
Frontend
□ Settings landing page (sidebar + content)
□ Category nav
□ Search box
□ Setting field components (text, number, boolean, dropdown, date)
□ Critical confirmation modal
□ Reset to default buttons
□ Save button + optimistic update
□ Last updated info
□ Warnings display
□ Notification templates list
□ Template editor (WYSIWYG)
□ Variable picker
□ Preview modal
□ Integration settings form
□ Test connection button
□ Settings history page
□ Export JSON download
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
Middleware / Services
□ Settings cache middleware
□ Config loader (.env overrides DB)
□ Encryption/decryption helpers
□ Sequence generation helper
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #16

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-16-Settings-Configuration.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Categories** | 8 (Company, Tax, Business, Numbering, Notifications, System, Integrations, Features) |
| **Access** | Super Admin full; Accountant view-only (finance) |
| **Critical settings** | Require confirmation (`confirmed: true`) |
| **Encrypted** | AES-256 for credentials |
| **Cache** | Redis + invalidate on update |
| **History** | `settings_history` table |
| **Templates** | Editable with variables (except OTP) |
| **Integrations** | SMTP/SES + SMS (test connection) |
| **Sequences** | Yearly reset for year-format codes |
| **Feature flags** | 6 basic flags |
| **Export** | JSON download (no encrypted) |
| **Reset** | Per-setting reset to default |
| **`.env` override** | Infrastructure settings via `.env` |

---

## 🎯 All 16 Responsibilities Complete!

Ab tak complete ho chuke hain:

| # | Responsibility | MD File |
|---|---|---|
| 1 | Auth | (mentioned) |
| 2 | Super Admin Dashboard | ✅ |
| 3 | States & Cities Setup | ✅ |
| 4 | Roles & Permissions | ✅ |
| 5 | City Admin Creation | ✅ |
| 6 | External Users | ✅ |
| 7 | Builder Onboarding | ✅ |
| 8 | Partner Approval | ✅ |
| 9 | Project Approval | ✅ |
| 10 | Inventory Verification | ✅ |
| 11 | Booking Verification | ✅ |
| 12 | Commission Rule Config | ✅ |
| 13 | Commission Calculation & Payout | ✅ |
| 14 | Reports Center | ✅ |
| 15 | Audit Logs | ✅ |
| 16 | Settings & Configuration | ✅ |


