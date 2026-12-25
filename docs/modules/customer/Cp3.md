# RESPONSIBILITY-CP-03 — Enquiry & Site Visit Request (Customer Web Portal)

**Sequence:** CP-03 (Customer Portal #3)  
**Role:** Customer (guest → email OTP verified → lead created)  
**Depends on:** #1 Auth (email OTP infra), #3 Cities, #9 Project Approval, #10 Inventory Verification, CP-01 Discovery, CP-02 Property Detail, #17 Leads Management  
**Blocks:** Customer lead generation — CP-04 (customer account), CRM lead queue

---

## 1. OVERVIEW

Customer property detail page (CP-02) se **Enquire Now** ya **Request Site Visit** click karta hai → modal form opens → **email OTP verify** hota hai → **customer + lead create** hota hai (source = `customer_portal`) → confirmation.

**Core principle:**
- **Guest allowed** — no pre-login needed (OTP during form submission)
- **Email OTP mandatory** — verifies customer email before lead capture
- **Lead source = `customer_portal`** — attribution = company (unless partner referral code)
- **Enquiry** — general interest → lead created → call center queue
- **Site Visit Request** — preferred date/time → lead + site_visit created (status = `requested`) → team confirms
- **Partner referral** — `?ref=CODE` captured via cookie → partner attribution
- **Consent mandatory** — customer consent checkbox (D-24)
- **Auto-login** — session token issued after OTP verify (optional but recommended)
- **Duplicate handling** — same email/mobile → link to existing customer
- **Rate limited** — spam prevention
- **No payment** — enquiry only (booking at builder office)

**What Customer does:**
- Click "Enquire Now" or "Request Site Visit" from CP-02
- Fill form (name, mobile, email, optional notes)
- Verify email via OTP
- Submit → creates customer (if new) + lead (+ site visit request if applicable)
- Get confirmation with reference number
- (Optional) Auto-login → view enquiry in CP-04

**What Customer does NOT do:**
- Book property directly
- Pay online
- Book a *confirmed* site visit (team confirms after request)
- See other customers' enquiries
- Skip email OTP verification
- Submit multiple identical enquiries (rate limited)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — email OTP infra, customer OTP purposes
- [ ] #3 Cities setup complete — active cities
- [ ] #9 Project Approval complete — published projects
- [ ] #10 Inventory Verification complete — units
- [ ] CP-01 Discovery + CP-02 Property Detail complete
- [ ] #17 Leads Management complete — lead schema + duplicate detection + auto-assign
- [ ] #8 Partner Approval complete — partner referral codes
- [ ] Phase 1 base tables: `customers`, `leads`, `lead_status_history`, `site_visits`, `otp_verifications`, `projects`, `partners`, `cities`, `audit_logs`
- [ ] `customers` table has: `email`, `mobile`, `source`, `source_partner_id`, `source_referral_code`, `attribution_type`, `attribution_locked_until`, `consent_given`, `consent_at`, `consent_ip`
- [ ] `leads` table has: `source`, `source_partner_id`, `source_referral_code`, `attribution_type`, `attribution_locked_until`, `duplicate_status`, `current_assigned_to`
- [ ] `site_visits` table — **status enum needs `requested` added** (Section 9)
- [ ] `otp_verifications` table — add `metadata` JSONB column (Section 9)
- [ ] Redis configured (for rate limiting)
- [ ] Email service configured (OTP delivery)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Access | **Guest allowed** — OTP verifies email during submission |
| D-2 | Email OTP | **Mandatory** — verifies email before lead capture |
| D-3 | OTP delivery | **Email only** (no SMS — no SMS gateway Phase 1) |
| D-4 | OTP expiry | **10 min** (from settings) |
| D-5 | OTP attempts | **Max 3** per OTP |
| D-6 | OTP resend cooldown | **60 sec** |
| D-7 | OTP rate limit | **5 per email/hour**, **10 per IP/hour** |
| D-8 | Enquiry rate limit | **10 per email/day** |
| D-9 | Consent | **Mandatory checkbox** (customer contact consent) |
| D-10 | Lead source | **`customer_portal`** — attribution = company |
| D-11 | Partner referral | **`?ref=CODE` cookie** → partner attribution |
| D-12 | Duplicate customer | **Email first, then mobile** — link to existing |
| D-13 | Duplicate lead | **Same email/mobile + same project** → flag or allow (see BR-8) |
| D-14 | Enquiry form | Name, mobile, email, notes, consent |
| D-15 | Site visit form | + preferred date, preferred time |
| D-16 | Site visit status | **`requested`** (new) — team confirms → `scheduled` |
| D-17 | Auto-login | **Yes** — session token issued after OTP verify |
| D-18 | Confirmation | Reference number + "What happens next" |
| D-19 | Assigned executive | **Auto-assign** to call center queue (non-duplicate) |
| D-20 | Duplicate handling | **Flag for review** — does NOT auto-reject (from CA-03) |
| D-21 | Form persistence | OTP metadata (JSONB) — form data stored alongside OTP |
| D-22 | Honeypot field | **Yes** — anti-bot |
| D-23 | Captcha | **Phase 2** |
| D-24 | Attribution lock | **90 days** from enquiry (from #8/#17) |
| D-25 | Audit | Enquiry submission logged |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Enquiry modal** — from CP-02 CTA
- **Site visit request modal** — from CP-02 CTA
- **Email OTP send/verify** — with resend + expiry
- **Form data persistence** — in OTP metadata
- **Customer creation** — find or create by email/mobile
- **Lead creation** — source `customer_portal`
- **Site visit creation** — status `requested`
- **Partner referral attribution** — `?ref=CODE` cookie
- **Consent capture** — `consent_given`, `consent_at`, `consent_ip`
- **Duplicate flagging** — same email/mobile + same project
- **Auto-assign** — call center queue
- **Auto-login** — customer session token
- **Confirmation screen** — reference + next steps
- **Rate limiting** — OTP + enquiry
- **Honeypot** — anti-bot field
- **Audit log** — submission

### ❌ OUT OF SCOPE

- Direct booking (builder office)
- Payment — no
- Captcha — Phase 2
- WhatsApp OTP — Phase 2 (WhatsApp not enabled)
- SMS OTP — no SMS gateway Phase 1
- Customer account creation UI — CP-04
- Site visit confirmation — team action (CA-04)
- Bulk enquiry — no
- Enquiry modification after submit — CP-04 (view only)
- Customer reviews — Phase 2

---

## 5. ENQUIRY FORM FIELDS

### Enquiry Modal

| Field | Type | Required | Validation |
|---|---|---|---|
| **Name** | Text | ✅ | 2–100 chars |
| **Mobile** | Text | ✅ | 10 digits, India format |
| **Email** | Email | ✅ | Valid format, OTP verified |
| **Message / Notes** | Textarea | ❌ | Max 1000 chars |
| **Consent** | Checkbox | ✅ | Must be checked |
| **Honeypot** | Hidden text | — | Must be empty (bot check) |
| **Project ID** | Hidden | ✅ | From CP-02 context |
| **Referral Code** | Hidden | ❌ | From cookie `ref_code` |

### Consent Checkbox Text

> "I confirm that I have read the privacy policy and consent to being contacted by Edno Realty and its team regarding this property enquiry."

**Stored:** `consent_given = true`, `consent_at = NOW()`, `consent_ip = request_ip`

### Auto-filled (not editable)

| Field | Value |
|---|---|
| `source` | `customer_portal` (or `partner` if referral) |
| `source_partner_id` | From referral code (if valid) |
| `source_referral_code` | From cookie `ref_code` (if present) |
| `attribution_type` | `company` or `partner` |
| `attribution_locked_until` | `NOW() + 90 days` (if partner) |
| `project_id` | From CP-02 context |
| `city_id` | Project's city |

---

## 6. SITE VISIT REQUEST FORM FIELDS

### Site Visit Modal (extends Enquiry)

| Field | Type | Required | Validation |
|---|---|---|---|
| **Name** | Text | ✅ | 2–100 chars |
| **Mobile** | Text | ✅ | 10 digits |
| **Email** | Email | ✅ | Valid format, OTP verified |
| **Preferred Date** | Date picker | ✅ | Today+1 to Today+30 (future, max 30 days) |
| **Preferred Time** | Time picker | ✅ | 9:00 AM – 6:00 PM |
| **Notes** | Textarea | ❌ | Max 1000 chars |
| **Consent** | Checkbox | ✅ | Mandatory |
| **Honeypot** | Hidden | — | Empty check |

### Date/Time Constraints

- Preferred date: tomorrow to 30 days from today
- Preferred time: 9 AM to 6 PM (business hours)
- Sunday: disabled or allowed (configurable — recommendation: allowed but note "subject to confirmation")

### Site Visit Request Fields (on creation)

| Field | Value |
|---|---|
| `site_visit_code` | Auto-generated (`SV-YYYY-XXXX`) |
| `status` | **`requested`** |
| `lead_id` | Newly created lead |
| `project_id` | From CP-02 |
| `scheduled_date` | Customer's preferred date |
| `scheduled_time` | Customer's preferred time |
| `assigned_sales_executive` | **NULL** (team assigns on confirm) |
| `requested_at` | `NOW()` |
| `customer_notes` | From notes field |
| `created_by` | NULL (system — from customer) |

---

## 7. FLOWS

### 7.1 Enquiry Flow
STEP 1: Customer clicks "Enquire Now" on CP-02
↓
STEP 2: Modal opens with form (name, mobile, email, notes, consent, honeypot)
↓
STEP 3: Customer fills form + submits
↓
STEP 4: POST /api/customer/enquiry/send-otp

Validates form

Checks honeypot (must be empty)

Rate limit check (per email + per IP)

Generates 6-digit OTP

Stores OTP + form metadata in otp_verifications

Sends OTP to email

Returns: otp_token (for verify step)
↓
STEP 5: OTP entry screen (modal shows 6-digit input)

Customer receives OTP email

Enters 6-digit code
↓
STEP 6: POST /api/customer/enquiry/verify-otp

Validates OTP token + code

Max 3 attempts

On success:

Find or create customer (email first, then mobile)

Create lead (source = customer_portal, project, city)

Attribution: partner if ref_code valid, else company

Duplicate check: same email/mobile + same project → flag (duplicate_status = pending_review)

Auto-assign to call center queue (if not duplicate)

Insert lead_status_history

Auto-login: create customer session, return session token

Audit log

Notification to city admin (if duplicate)

Returns: lead_code, customer_session_token, message
↓
STEP 7: Confirmation screen

"Thank you! Reference: LEAD0500"

"Our team will contact you within 24 hours"

(Optional) "View My Enquiries →" (auto-logged in)

text

### 7.2 Site Visit Request Flow

Same as Enquiry flow, but:
STEP 2: Modal includes preferred date + preferred time fields
STEP 4: Form data includes preferred_date, preferred_time
STEP 6: After OTP verify:

Find or create customer

Create lead (source = customer_portal)

Create site_visit (status = 'requested', scheduled_date, scheduled_time, requested_at)

Duplicate check (same email/mobile + same project)

Auto-assign to call center queue

Auto-login

Audit log

Notification to call center (new site visit request)
STEP 7: Confirmation

"Site visit request received! Reference: LEAD0500"

"Preferred: Dec 26, 2026 · 10:00 AM"

"Our team will confirm your site visit shortly"

text

### 7.3 OTP Resend Flow
Customer clicks "Resend OTP"

POST /api/customer/enquiry/resend-otp

Body: { otp_token }

Server:

Validates token

Checks rate limit (60s cooldown, 5/hour per email)

Generates new OTP

Updates otp_verifications (new hash, new expiry, attempts reset)

Sends OTP

Response: { message: "OTP resent", next_resend_at: "..." }

text

---

## 8. ATTRIBUTION & REFERRAL CODE

### Referral Code Capture (CP-01)

When customer arrives via `?ref=CODE`:
- Set cookie `ref_code=CODE` (30-day expiry)
- Store in session/localStorage as fallback

### Referral Code Application (CP-03)

On enquiry submit:
1. Read `ref_code` from cookie (or hidden form field)
2. Validate against `partners.referral_code` (must exist + partner status = 'approved' + partner mapped to project's city)
3. If valid:
   - `source = 'partner'`
   - `source_partner_id = partner.id`
   - `source_referral_code = CODE`
   - `attribution_type = 'partner'`
   - `attribution_locked_until = NOW() + 90 days`
4. Else:
   - `source = 'customer_portal'`
   - `attribution_type = 'company'`
   - `attribution_locked_until = NULL`

### Partner Validation Rules

| Check | Required |
|---|---|
| `referral_code` exists in `partners` | ✅ |
| Partner `status = 'approved'` | ✅ |
| Partner mapped to project's city | ✅ (via `partner_city_mappings`) |
| Partner `deleted_at IS NULL` | ✅ |

**If invalid referral:** Ignore → company attribution (don't block enquiry).

### Attribution Lock (from #8/#17)

- Partner attribution locked for **90 days** from enquiry
- During lock: even if customer contacts company directly → partner attribution stays
- After lock: new attribution rules apply

---

## 9. DATABASE SCHEMA

### Migration: Add `requested` Status to `site_visits`

```sql
-- Add 'requested' status + requested_at + customer_notes
ALTER TABLE site_visits
    ADD COLUMN IF NOT EXISTS requested_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS customer_notes TEXT;

-- Update status check constraint (if exists)
ALTER TABLE site_visits
    DROP CONSTRAINT IF EXISTS chk_site_visits_status;

ALTER TABLE site_visits
    ADD CONSTRAINT chk_site_visits_status
    CHECK (status IN ('requested', 'scheduled', 'completed', 'cancelled', 'no_show'));
Migration: Add metadata to otp_verifications
sql
ALTER TABLE otp_verifications
    ADD COLUMN IF NOT EXISTS metadata JSONB;

CREATE INDEX IF NOT EXISTS idx_otp_metadata_token
    ON otp_verifications(identifier, purpose, expires_at)
    WHERE verified_at IS NULL;
Purpose: Store form data alongside OTP. On verify, use metadata to create customer + lead.

otp_verifications — metadata structure
json
{
  "flow": "enquiry" | "site_visit_request",
  "name": "Rahul Sharma",
  "mobile": "9876543210",
  "email": "rahul@example.com",
  "notes": "Interested in 2 BHK",
  "project_id": 25,
  "city_id": 1,
  "preferred_date": "2026-12-26",
  "preferred_time": "10:00",
  "consent_given": true,
  "consent_ip": "1.2.3.4",
  "referral_code": "RAJESH10",
  "honeypot": ""
}
site_visits — updated structure
sql
-- Existing columns:
-- id, site_visit_code, lead_id, project_id,
-- scheduled_date, scheduled_time,
-- assigned_sales_executive, status, feedback,
-- created_by, created_at, updated_at

-- New columns:
-- requested_at TIMESTAMPTZ,
-- customer_notes TEXT
Query: find existing customer
sql
-- By email (priority)
SELECT * FROM customers WHERE email = :email AND deleted_at IS NULL LIMIT 1;

-- By mobile (fallback)
SELECT * FROM customers WHERE mobile = :mobile AND deleted_at IS NULL LIMIT 1;
Query: create customer
sql
INSERT INTO customers (
    customer_code, first_name, last_name, email, mobile,
    email_verified, mobile_verified, city_id,
    source, source_partner_id, source_referral_code,
    attribution_type, attribution_locked_until,
    consent_given, consent_at, consent_ip,
    status, created_at
) VALUES (
    :customer_code, :name, NULL, :email, :mobile,
    TRUE, FALSE, :cityId,
    :source, :partnerId, :referralCode,
    :attributionType, :attributionLockedUntil,
    TRUE, NOW(), :consentIp,
    'active', NOW()
);
Query: create lead
sql
INSERT INTO leads (
    lead_code, customer_id, project_id, city_id,
    source, source_partner_id, source_referral_code,
    status, assignment_queue,
    duplicate_status, duplicate_of_lead_id,
    attribution_type, attribution_locked_until,
    notes, created_by, created_at
) VALUES (
    :leadCode, :customerId, :projectId, :cityId,
    :source, :partnerId, :referralCode,
    'new', 'call_center',
    :duplicateStatus, :duplicateOfLeadId,
    :attributionType, :attributionLockedUntil,
    :notes, NULL, NOW()
);
Query: create site visit
sql
INSERT INTO site_visits (
    site_visit_code, lead_id, project_id,
    scheduled_date, scheduled_time,
    assigned_sales_executive, status,
    requested_at, customer_notes,
    created_by, created_at
) VALUES (
    :siteVisitCode, :leadId, :projectId,
    :preferredDate, :preferredTime,
    NULL, 'requested',
    NOW(), :notes,
    NULL, NOW()
);
Duplicate check
sql
SELECT id, lead_code, duplicate_status
FROM leads
WHERE customer_id = :customerId
  AND project_id = :projectId
  AND deleted_at IS NULL
LIMIT 1;
10. API ENDPOINTS
#	Method	Endpoint	Purpose
1	POST	/api/customer/enquiry/send-otp	Validate form + send OTP to email
2	POST	/api/customer/enquiry/verify-otp	Verify OTP + create customer + lead
3	POST	/api/customer/enquiry/resend-otp	Resend OTP
4	POST	/api/customer/site-visit/send-otp	Send OTP for site visit request
5	POST	/api/customer/site-visit/verify-otp	Verify + create customer + lead + site_visit
6	POST	/api/customer/site-visit/resend-otp	Resend OTP
Note: All endpoints public (no auth). Rate-limited per IP + per email. Referral code from cookie/hidden field.

11. API DETAILS
11.1 POST /api/customer/enquiry/send-otp
Request:

json
{
  "name": "Rahul Sharma",
  "mobile": "9876543210",
  "email": "rahul@example.com",
  "notes": "Interested in 2 BHK",
  "project_id": 25,
  "consent_given": true,
  "referral_code": "RAJESH10",
  "honeypot": ""
}
Validation:

name — required, 2–100 chars

mobile — required, 10 digits, India format

email — required, valid format

project_id — required, must be published project

consent_given — required, must be true

honeypot — must be empty (bot check)

referral_code — optional, validated if present

Rate limits:

5 OTP sends per email per hour

10 OTP sends per IP per hour

On success:

Validate all fields + honeypot

Check rate limits

Generate 6-digit OTP + hash

Store in otp_verifications:

entity_type = 'customer'

entity_id = NULL (customer not created yet)

identifier = email

otp_hash = bcrypt(otp)

purpose = 'customer_enquiry'

expires_at = NOW() + 10 min

metadata = { form data + project_id + city_id + referral_code + consent_ip }

Send OTP email

Return otp_token (otp_verifications.id or a wrapper token)

Success (200):

json
{
  "otp_token": "otp_abc123",
  "message": "OTP sent to rahul@example.com",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-25T10:01:00Z"
}
Errors:

400 — validation error

400 — honeypot filled (bot detected → generic error)

429 — rate limit exceeded:

json
{
  "error": "rate_limit_exceeded",
  "message": "Too many OTP requests. Try again later.",
  "retry_after_seconds": 3600
}
11.2 POST /api/customer/enquiry/verify-otp
Request:

json
{
  "otp_token": "otp_abc123",
  "otp": "123456"
}
Validation:

Token valid + not expired

OTP matches

Max 3 attempts

Not already verified

On success:

Mark otp_verifications.verified_at = NOW()

Extract metadata (form data)

Find or create customer:

Check by email first → if exists, use it

Else check by mobile → if exists, use it (may update email if null)

Else create new customer

Referral validation:

If referral_code in metadata:

Look up partner by referral_code

Validate partner active + mapped to project's city

If valid → source = 'partner', source_partner_id, source_referral_code, attribution_type = 'partner', attribution_locked_until = NOW() + 90 days

Else → source = 'customer_portal', attribution_type = 'company'

Duplicate check:

Same customer + same project → existing lead?

If yes → duplicate_status = 'pending_review', duplicate_of_lead_id = existing.id

Else → duplicate_status = 'none'

Create lead:

lead_code auto-generated (LEAD####)

status = 'new'

assignment_queue = 'call_center'

All attribution fields set

Auto-assign to call center executive (if not duplicate)

Auto-login:

Create customer session token

Set cookie customer_token (httpOnly, secure)

Insert lead_status_history entry

Audit log

Notify City Admin (if duplicate)

Return confirmation + session token

Success (200):

json
{
  "lead_code": "LEAD0500",
  "reference": "LEAD0500",
  "status": "new",
  "customer": {
    "id": 250,
    "customer_code": "CUST0250",
    "name": "Rahul Sharma",
    "email": "rahul@example.com"
  },
  "project": {
    "id": 25,
    "name": "Green Valley Residency"
  },
  "duplicate_status": "none",
  "attribution": {
    "type": "partner",
    "partner_name": "Sharma Properties"
  },
  "auto_logged_in": true,
  "customer_session_token": "eyJhbGciOiJIUzI1NiIs...",
  "message": "Enquiry submitted! Our team will contact you within 24 hours.",
  "next_steps": "Our sales team will call you on 9876543210 within 24 hours.",
  "view_link": "/account/enquiries"
}
Duplicate scenario:

json
{
  "lead_code": "LEAD0501",
  "status": "new",
  "duplicate_status": "pending_review",
  "duplicate_message": "This enquiry is being reviewed. Our team will contact you shortly.",
  "auto_logged_in": true,
  "customer_session_token": "...",
  "message": "Enquiry submitted for review."
}
Errors:

400 — invalid OTP

410 — OTP expired:

json
{
  "error": "otp_expired",
  "message": "OTP has expired. Please request a new one."
}
429 — too many attempts:

json
{
  "error": "too_many_attempts",
  "message": "Too many incorrect attempts. Please request a new OTP."
}
409 — already verified:

json
{
  "error": "already_verified",
  "message": "This OTP was already used.",
  "lead_code": "LEAD0500"
}
11.3 POST /api/customer/enquiry/resend-otp
Request:

json
{
  "otp_token": "otp_abc123"
}
Validation:

Token valid + not expired

Not already verified

Resend cooldown (60s)

Rate limit (5/hour per email)

On success:

Generate new OTP

Update otp_verifications (new hash, new expiry, reset attempts)

Send OTP

Return next resend time

Success (200):

json
{
  "message": "OTP resent to rahul@example.com",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-25T10:02:00Z"
}
Error (429) — cooldown:

json
{
  "error": "resend_cooldown",
  "message": "Please wait before requesting a new OTP.",
  "retry_after_seconds": 45
}
11.4 POST /api/customer/site-visit/send-otp
Request:

json
{
  "name": "Rahul Sharma",
  "mobile": "9876543210",
  "email": "rahul@example.com",
  "notes": "Want to visit on weekend",
  "project_id": 25,
  "preferred_date": "2026-12-26",
  "preferred_time": "10:00",
  "consent_given": true,
  "referral_code": "RAJESH10",
  "honeypot": ""
}
Validation:

Same as enquiry + preferred_date, preferred_time

preferred_date — must be future (tomorrow to 30 days)

preferred_time — must be 9:00 AM – 6:00 PM

On success:

Same as enquiry send-otp, but purpose = 'customer_site_visit'

Metadata includes preferred_date, preferred_time

flow = 'site_visit_request'

Success (200):

json
{
  "otp_token": "otp_def456",
  "message": "OTP sent to rahul@example.com",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-25T10:01:00Z"
}
11.5 POST /api/customer/site-visit/verify-otp
Request:

json
{
  "otp_token": "otp_def456",
  "otp": "123456"
}
On success:

Same as enquiry verify-otp steps 1-6

Create site_visit:

site_visit_code auto-generated (SV-YYYY-XXXX)

lead_id = newly created lead

project_id = from metadata

scheduled_date = preferred_date

scheduled_time = preferred_time

status = 'requested'

requested_at = NOW()

customer_notes = notes

assigned_sales_executive = NULL

Auto-login

Notify call center (new site visit request)

Audit log

Success (200):

json
{
  "lead_code": "LEAD0501",
  "site_visit_code": "SV-2026-0100",
  "status": "requested",
  "customer": {
    "id": 250,
    "customer_code": "CUST0250",
    "name": "Rahul Sharma",
    "email": "rahul@example.com"
  },
  "project": {
    "id": 25,
    "name": "Green Valley Residency"
  },
  "preferred_visit": {
    "date": "2026-12-26",
    "time": "10:00",
    "formatted": "Dec 26, 2026 · 10:00 AM"
  },
  "auto_logged_in": true,
  "customer_session_token": "eyJhbGciOiJIUzI1NiIs...",
  "message": "Site visit request received! Our team will confirm shortly.",
  "next_steps": "Our team will call you on 9876543210 to confirm the site visit."
}
11.6 POST /api/customer/site-visit/resend-otp
Same as 11.3 but for site visit flow.

12. FRONTEND SCREENS
Screen 1: Enquiry Modal — Form Step
Opens on: "Enquire Now" click on CP-02

text
┌──────────────────────────────────────────────┐
│  Enquire About: Green Valley Residency   ✕  │
├──────────────────────────────────────────────┤
│  Name *                                       │
│  [Rahul Sharma________________________]      │
│                                               │
│  Mobile *                                     │
│  [9876543210__________________________]      │
│                                               │
│  Email *                                      │
│  [rahul@example.com___________________]      │
│  ℹ️ We'll verify this email with an OTP       │
│                                               │
│  Message (optional)                           │
│  [Interested in 2 BHK_________________]      │
│  [___________________________________]       │
│                                               │
│  ☐ I confirm that I have read the privacy    │
│    policy and consent to be contacted by     │
│    Edno Realty and its team regarding this   │
│    property enquiry. *                        │
│                                               │
│  [hidden honeypot field — invisible]          │
│                                               │
│  [Cancel]  [Send OTP]                         │
└──────────────────────────────────────────────┘
Behavior:

Form validation on submit

Honeypot check (backend)

"Send OTP" → POST send-otp → transitions to OTP step

Screen 2: Enquiry Modal — OTP Step
text
┌──────────────────────────────────────────────┐
│  Verify Your Email                       ✕  │
├──────────────────────────────────────────────┤
│  We sent a 6-digit code to:                   │
│  rahul@example.com                            │
│                                               │
│  [ ] [ ] [ ] [ ] [ ] [ ]                     │
│                                               │
│  Didn't receive? Resend in 45s                │
│                                               │
│  [Back]  [Verify & Submit]                    │
└──────────────────────────────────────────────┘
Behavior:

Auto-focus first input

Auto-advance on digit entry

Resend button → POST resend-otp → cooldown timer resets

"Back" → returns to form (form data preserved)

"Verify & Submit" → POST verify-otp

On success → confirmation screen

Error states:

Invalid OTP → inline error + shake animation

Expired OTP → "OTP expired. Request new one."

Too many attempts → "Too many attempts. Request new OTP."

Screen 3: Enquiry Modal — Confirmation
text
┌──────────────────────────────────────────────┐
│  ✅ Thank You!                                │
├──────────────────────────────────────────────┤
│  Your enquiry has been submitted.             │
│                                               │
│  Reference: LEAD0500                          │
│                                               │
│  WHAT HAPPENS NEXT?                           │
│  • Our sales team will call you on            │
│    9876543210 within 24 hours                 │
│  • You can view your enquiry status in        │
│    your account                               │
│                                               │
│  [View My Enquiries]  [Close]                 │
└──────────────────────────────────────────────┘
Behavior:

Auto-logged in (session token set)

"View My Enquiries" → CP-04 /account/enquiries

"Close" → dismiss modal, stay on CP-02

Screen 4: Site Visit Modal — Form Step
Opens on: "Request Site Visit" click on CP-02

text
┌──────────────────────────────────────────────┐
│  Request Site Visit: Green Valley Residency ✕│
├──────────────────────────────────────────────┤
│  Name *                                       │
│  [Rahul Sharma________________________]      │
│                                               │
│  Mobile *                                     │
│  [9876543210__________________________]      │
│                                               │
│  Email *                                      │
│  [rahul@example.com___________________]      │
│                                               │
│  PREFERRED VISIT DATE/TIME                    │
│  Date *  [Date picker: Dec 26, 2026]         │
│  Time *  [10:00 AM ▾]                         │
│                                               │
│  Notes (optional)                             │
│  [Want to visit on weekend_____________]     │
│                                               │
│  ☐ I confirm that I have read the privacy    │
│    policy and consent to be contacted... *   │
│                                               │
│  [hidden honeypot]                            │
│                                               │
│  [Cancel]  [Send OTP]                         │
└──────────────────────────────────────────────┘
Screen 5: Site Visit Modal — Confirmation
text
┌──────────────────────────────────────────────┐
│  ✅ Site Visit Requested!                     │
├──────────────────────────────────────────────┤
│  Your site visit request has been received.   │
│                                               │
│  Reference: LEAD0501                          │
│  Site Visit: SV-2026-0100                     │
│                                               │
│  PREFERRED VISIT:                             │
│  Dec 26, 2026 · 10:00 AM                      │
│                                               │
│  WHAT HAPPENS NEXT?                           │
│  • Our team will confirm your site visit      │
│  • You'll receive confirmation on your email  │
│  • Our sales executive will accompany you     │
│                                               │
│  [View My Site Visits]  [Close]               │
└──────────────────────────────────────────────┘
13. BUSINESS RULES
#	Rule	Enforcement
BR-1	Guest allowed — no pre-login	No auth middleware on send-otp
BR-2	Email OTP mandatory before lead creation	Backend (no lead without verified OTP)
BR-3	OTP expires in 10 min	expires_at check
BR-4	Max 3 OTP verify attempts	attempts counter
BR-5	OTP resend cooldown 60s	Rate limit
BR-6	OTP rate limit: 5/email/hour, 10/IP/hour	Redis rate limiter
BR-7	Enquiry rate limit: 10/email/day	Redis rate limiter
BR-8	Duplicate lead (same customer + same project) → flag	duplicate_status = pending_review
BR-9	Duplicate flag does NOT auto-reject (from CA-03)	Lead still created
BR-10	Consent mandatory	Validation
BR-11	Honeypot must be empty	Validation (bot check)
BR-12	Partner referral code validated	Lookup + status + city mapping
BR-13	Invalid referral code ignored (company attribution)	Backend fallback
BR-14	Attribution lock 90 days (partner)	attribution_locked_until
BR-15	Customer dedup — email first, then mobile	Backend lookup
BR-16	Auto-assign to call center queue (non-duplicate)	Backend
BR-17	Duplicate → notify city admin	Notification
BR-18	Site visit status = requested	Backend
BR-19	Preferred date: tomorrow to 30 days	Validation
BR-20	Preferred time: 9 AM – 6 PM	Validation
BR-21	Site visit created with assigned_sales_executive = NULL	Backend (team assigns)
BR-22	Auto-login after OTP verify	Session token issued
BR-23	Session cookie — httpOnly, secure, sameSite=lax	Backend
BR-24	Audit log on submission	audit_logs
BR-25	Lead status = new	Backend
BR-26	Lead source = customer_portal (or partner if referral)	Backend
BR-27	City ID from project's city	Backend
BR-28	No personal data exposed in public APIs	Backend filter
BR-29	Rate limits enforced per IP + per email	Redis
BR-30	OTP email sent via configured email service	Email service
14. AUDIT LOG EVENTS
Event	entity_type	action
Enquiry submitted	lead	create
Site visit requested	site_visit	create
OTP sent	❌	Not logged (routine)
OTP verified	❌	Not logged (routine)
Duplicate flagged	lead	duplicate_flagged
Note: Enquiry + site visit creation logged (business-critical). OTP events not logged (high volume).

15. UI STATES
Loading states
Form submit spinner

OTP send spinner

OTP verify spinner

Resend OTP spinner

Empty states
State	Display
No project context	(should not happen — modal only opens from CP-02)
OTP expired	"OTP expired. Request new one."
Rate limited	"Too many requests. Please try again later."
Error states
Validation error → inline

Invalid OTP → inline + shake animation

Expired OTP → "OTP expired. Request new one."

Too many attempts → "Too many attempts. Request new OTP."

Rate limit → "Please wait before requesting new OTP"

Network error → retry button

Duplicate flagged → still succeeds with message

Success states
OTP sent → OTP input screen

Enquiry submitted → confirmation screen

Site visit requested → confirmation screen

16. ACCEPTANCE CRITERIA
Enquiry Flow
□ "Enquire Now" on CP-02 opens modal
□ Form validation works (name, mobile, email, consent)
□ Honeypot field invisible + must be empty
□ "Send OTP" → OTP sent to email
□ OTP input screen appears
□ Auto-advance between OTP digits
□ Resend OTP with 60s cooldown
□ Invalid OTP → error
□ Expired OTP → error
□ Max 3 attempts enforced
□ Valid OTP → customer + lead created
□ Lead source = customer_portal (or partner if referral)
□ Duplicate detection (same customer + same project)
□ Duplicate flag → pending_review (not auto-rejected)
□ Auto-assign to call center queue (non-duplicate)
□ Auto-login (session token issued)
□ Confirmation screen with reference number
□ Lead status = new
□ Audit log created
□ Duplicate → city admin notified
Site Visit Flow
□ "Request Site Visit" opens modal
□ Preferred date + time fields shown
□ Date validation (tomorrow to 30 days)
□ Time validation (9 AM – 6 PM)
□ OTP flow same as enquiry
□ On verify → lead + site_visit created
□ Site visit status = requested
□ requested_at set
□ customer_notes saved
□ assigned_sales_executive = NULL
□ Confirmation shows preferred date/time
□ Call center notified
Referral Attribution
□ ?ref=CODE captured in cookie (CP-01)
□ Valid referral code → partner attribution
□ Partner validated (active + mapped to city)
□ Invalid referral → company attribution (fallback)
□ attribution_locked_until = NOW + 90 days (partner)
□ source_partner_id set (partner)
□ source_referral_code set (partner)
OTP Management
□ OTP 6 digits
□ OTP expiry 10 min
□ OTP rate limit: 5/email/hour
□ OTP rate limit: 10/IP/hour
□ Resend cooldown 60s
□ Max 3 attempts
□ OTP metadata stores form data
□ OTP used → can't reuse
Customer Dedup
□ Existing customer by email → linked
□ Existing customer by mobile → linked (email added if null)
□ New customer → created
□ Customer email_verified = true set
Security
□ Guest access (no login required)
□ OTP verified before lead creation
□ Honeypot check
□ Rate limits enforced
□ No personal data exposed in APIs
□ Cross-site request protection (CSRF token optional)
□ Session cookie httpOnly + secure
General
□ Responsive (desktop + tablet + mobile)
□ Loading / error / success states
□ Confirmation screen with next steps
□ Auto-login → CP-04 access
17. IMPLEMENTATION CHECKLIST
Backend
□ MIGRATION: Add requested status + requested_at + customer_notes to site_visits
□ MIGRATION: Add metadata JSONB to otp_verifications
□ POST /api/customer/enquiry/send-otp
□ POST /api/customer/enquiry/verify-otp
□ POST /api/customer/enquiry/resend-otp
□ POST /api/customer/site-visit/send-otp
□ POST /api/customer/site-visit/verify-otp
□ POST /api/customer/site-visit/resend-otp
□ OTP generation + hash + expiry
□ OTP metadata storage (form data JSON)
□ Rate limiting (Redis) — per email + per IP
□ Honeypot validation
□ Customer dedup (email → mobile → create)
□ Lead creation (source, attribution, duplicate check)
□ Site visit creation (status = requested)
□ Referral code validation (partner lookup + city mapping)
□ Attribution lock (90 days)
□ Auto-assign to call center queue
□ Auto-login (customer session token)
□ Email OTP delivery
□ Audit log integration
□ Notification to city admin (duplicate) / call center (site visit)
□ Lead code generation (LEAD####)
□ Site visit code generation (SV-YYYY-XXXX)
□ Customer code generation (CUST####)
Frontend
□ Enquiry modal — form step
□ Enquiry modal — OTP step
□ Enquiry modal — confirmation
□ Site visit modal — form step
□ Site visit modal — OTP step
□ Site visit modal — confirmation
□ Form validation (client-side)
□ Honeypot field (hidden)
□ OTP input component (6 digits, auto-advance)
□ Resend button + cooldown timer
□ Loading states
□ Error states (inline + toast)
□ Success states
□ Auto-login handling (cookie set)
□ Referral code capture (from cookie)
□ Date/time pickers (site visit)
□ Consent checkbox
□ Responsive modal (mobile drawer)
□ Toast notifications
18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CP-03

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-CP-03-Customer-Enquiry-SiteVisit.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Access** | Guest allowed (OTP verifies during submit) |
| **Email OTP** | Mandatory — verifies before lead creation |
| **OTP expiry** | 10 min |
| **OTP attempts** | Max 3 |
| **OTP resend** | 60s cooldown |
| **OTP rate limit** | 5/email/hour, 10/IP/hour |
| **Enquiry rate limit** | 10/email/day |
| **Consent** | Mandatory checkbox |
| **Lead source** | `customer_portal` (or `partner` if referral) |
| **Partner referral** | `?ref=CODE` cookie → partner attribution |
| **Attribution lock** | 90 days (partner) |
| **Customer dedup** | Email → mobile → create |
| **Duplicate lead** | Same customer + same project → flag (not auto-reject) |
| **Auto-assign** | Call center queue (non-duplicate) |
| **Site visit status** | `requested` → team confirms → `scheduled` |
| **Preferred date** | Tomorrow to 30 days |
| **Preferred time** | 9 AM – 6 PM |
| **Auto-login** | Yes — session token issued |
| **Honeypot** | Anti-bot field |

---
