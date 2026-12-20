# RESPONSIBILITY #8 — Partner Approval + City Mapping (Super Admin)

**Sequence:** #8  
**Role:** Super Admin  
**Depends on:** #1 Auth, #3 Cities setup, #5 City Admin Creation (invite infra), #7 Builder Onboarding (impersonation infra)  
**Blocks:** #9+ (Leads, Bookings, Commissions — partner attribution)

---

## 1. OVERVIEW

Partner **self-registers** multi-step form ke through → Super Admin review/approve → approve hone ke baad partner gets Portal access. Super Admin bhi directly partner create kar sakta hai (all pre-verified).

**Key architectural principle:** Partner is **NOT a user** in `users` table. Partner is a **separate entity** (`partners` table from Phase 1). Partner submits leads only (D-05), sees own leads/booking status/commission only (D-06).

**Two creation paths:**
1. **Self-registration** — multi-step public form → Super Admin approves
2. **Super Admin direct create** — all details pre-verified, instant approval

**No mobile OTP service** in Phase 1 → **email OTP only** for verification. Mobile OTP Phase 2.

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #3 Cities setup complete — at least 1 city active
- [ ] #5 City Admin Creation complete — `user_invite_tokens`, `user_backup_codes`, `impersonation_sessions` tables exist
- [ ] #7 Builder Onboarding complete — S3 storage, email service, impersonation middleware exist
- [ ] Phase 1 base tables: `partners`, `partner_registration_requests`, `partner_city_mappings`, `partner_sessions`, `leads`, `bookings`, `partner_commissions`, `partner_payouts`, `audit_logs`
- [ ] New tables created (Section 6): `partner_invite_tokens`, `partner_backup_codes`, `partner_impersonation_sessions`
- [ ] Email service (SMTP/SES) configured
- [ ] S3 / file storage configured (for KYC docs)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | Registration flow | **C — Full info upfront + password via approval email link** |
| Q1a | OTP type | **Email OTP only** (no mobile OTP in Phase 1) |
| Q1b | Multi-step form | ✅ Yes — 6 steps with progress indicator |
| Q1c | Super Admin direct create | ✅ All pre-verified, instant approval |
| Q2 | Category fields | **B — Professional has extra fields** (business name, GSTIN, business address, RERA) |
| Q3 | Login method | **B — Email/mobile + password** |
| Q4 | 2FA | **B — Optional** — can enable from profile |
| Q5 | Auto-verification | **Manual for everything except email OTP** |
| Q6 | Approval workflow | **A — Simple approve/reject** |
| Q6a | Rejection reason | **Optional** |
| Q7 | Re-application | **A — No re-application** (Phase 1) |
| Q7a | Duplicate block | ✅ Same mobile/email/PAN blocked if pending/approved |
| Q8 | City mapping | **C — Partner selects during registration; Super Admin confirms post-approval** |
| Q8a | Multiple cities | ✅ Allowed (many-to-many) |
| Q8b | City mapping before lead submit | ✅ Required — must have ≥1 active city |
| Q9 | Active after approval | **A — After approval (login allowed); lead submit needs city mapping** |
| Q10 | Lifecycle | **A — Suspend + Deactivate + Delete** (delete blocked if any leads/commissions) |
| Q11 | Portal access | Own data only; profile editable with re-verify on bank/email/mobile |
| Q12 | Referral code | **B — Separate `referral_code`** (auto-gen + customizable) |
| Q12a | Referral code format | Alphanumeric, 6–12 chars, uppercase |
| Q12b | Usage | **C — URL tracking + manual code entry** |
| Q13 | KYC docs | **A — Fixed required docs per category** |
| Q13a | File limits | 5 MB per file, max 5 docs |
| Q14 | Bank verification | **C — Manual verify only** (no penny drop API in Phase 1) |
| Q15 | List filters / columns | Section 9.1 |
| Q16 | Export | **Excel only** |
| Q17 | Impersonation | **A — Allowed** (same rules as #5/#6/#7) |
| Q18 | Duplicate detection | ✅ mobile/email/PAN blocked for pending/approved |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Public self-registration** (multi-step form, email OTP)
  - Step 1: Basic info
  - Step 2: Email OTP verification
  - Step 3: KYC docs upload
  - Step 4: Bank details
  - Step 5: City preferences
  - Step 6: Review & submit
- **Super Admin direct create** (pre-verified, instant approval)
- **Partner approval queue** (pending list + review)
- **Approve / reject** (rejection reason optional)
- **Password setup via approval email link** (invite-based)
- **City mapping** — add/remove (multiple cities)
- **Partner list** (filter + pagination)
- **Edit partner** (admin side)
- **Status transitions** — suspend / deactivate / delete
- **Referral code** — auto-generated + customizable by partner
- **Partner profile edit** (from Partner Portal — profile section)
- **Impersonation** (Super Admin as Partner)
- **Force logout**
- **Excel export**
- **Audit log** for all writes

### ❌ OUT OF SCOPE

- Mobile OTP — Phase 2 (no SMS service)
- PAN auto-verification API — Phase 2 (manual in Phase 1)
- Bank penny drop API — Phase 2 (manual in Phase 1)
- Request more info flow — Phase 1 no (simple approve/reject)
- Re-application after rejection — Phase 1 no
- Bulk approve — Phase 1 no
- Partner Portal UI — separate (parallel work)
- Lead submission, bookings — Responsibility #9+
- Commission calculation — Responsibility #12/#13

---

## 5. REGISTRATION FLOWS

### 5.1 Flow A — Self-Registration (Multi-Step)
Step 1: Basic Info → creates draft with registration session token

Name, email, mobile, category

For professional: business name, GSTIN, business address, RERA (optional)

City preferences (optional)

Returns: registration_session_token (valid 24h)

Duplicate check: mobile/email in pending/approved → block

Step 2: Email OTP Verification

Send 6-digit OTP to email

Verify OTP → mark email_otp_verified = true

Resend option (60s cooldown)

Max 3 attempts

Step 3: KYC Documents

PAN card (number + upload image)

Aadhaar/ID proof (upload)

[Professional] Business proof (GST cert / shop license)

[Professional] RERA agent cert (optional)

File limits: 5 MB per file, max 5 docs

Step 4: Bank Details

Account holder name

Account number

IFSC code

Bank name

Step 5: Review & Submit

Show all entered data

Checkbox: "I confirm all information is accurate"

Submit → status = 'pending'

Step 6: Confirmation

"Registration submitted"

"You will be notified via email once reviewed"

No login possible yet

text

**Resumability:**
- User can close browser and resume within 24h using registration_session_token
- Token stored in localStorage
- After 24h → token expires → must start fresh (new attempt)
- If email already has pending registration → resume existing session

**Rate limiting:**
- Max 3 registration attempts per IP per hour
- Max 5 OTP sends per email per hour
- Max 3 OTP verify attempts per session

---

### 5.2 Flow B — Super Admin Direct Create
Super Admin clicks "Add Partner"

Fills ALL fields in single form:

Name, email, mobile, category

[Professional] Business name, GSTIN, business address, RERA

PAN number + (optional) KYC docs upload

Bank details

Cities (multi-select)

All verified by Super Admin (manual review)

Submit → partner row created with:

status = 'approved'

partner_code + referral_code auto-generated

No email OTP needed

Invite email sent to partner with password setup link

Partner clicks link → sets password → status = 'active'

text

**No OTP, no approval queue needed** — Super Admin is the authority.

---

### 5.3 Password Setup (After Approval)

**Both flows (self-register approved + direct create):**
Approval creates partner row + invite token (valid 48h, single-use)

Email sent with setup link

Partner clicks link → public password setup page

Sets password (min 8 chars, 1 upper/lower/digit/special)

Optional: 2FA setup (can skip — Q4 optional)

Account becomes active

Partner can login to Portal

text

**After password set:**
- `partners.password_hash` = bcrypt hash
- `partners.email_verified` = true (already from reg/approval)
- `partners.mobile_verified` = true (set by Super Admin on approval — manual verify)
- `partners.status` = `active`

---

## 6. DATABASE SCHEMA

### ALTER `partners` table

```sql
ALTER TABLE partners
    ALTER COLUMN password_hash DROP NOT NULL,           -- null until password setup
    ADD COLUMN referral_code VARCHAR(20) UNIQUE,        -- NEW: separate referral code
    ADD COLUMN deleted_by BIGINT REFERENCES users(id),
    ADD COLUMN twofa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN twofa_secret VARCHAR(255),
    ADD COLUMN business_name VARCHAR(200),              -- for professional
    ADD COLUMN business_address TEXT,                   -- for professional
    ADD COLUMN gstin VARCHAR(20),                       -- for professional
    ADD COLUMN rera_agent_number VARCHAR(50);           -- for professional (optional)

CREATE UNIQUE INDEX idx_partners_referral_code
    ON partners(referral_code)
    WHERE referral_code IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX idx_partners_status  ON partners(status);
CREATE INDEX idx_partners_deleted ON partners(deleted_at);
ALTER partner_registration_requests table
sql
ALTER TABLE partner_registration_requests
    ADD COLUMN registration_session_token VARCHAR(255) UNIQUE,
    ADD COLUMN session_expires_at TIMESTAMPTZ,
    ADD COLUMN current_step INT NOT NULL DEFAULT 1,
    ADD COLUMN email_otp_verified_at TIMESTAMPTZ,
    ADD COLUMN business_name VARCHAR(200),
    ADD COLUMN business_address TEXT,
    ADD COLUMN gstin VARCHAR(20),
    ADD COLUMN rera_agent_number VARCHAR(50),
    ADD COLUMN city_preferences JSONB,           -- array of city_ids
    ADD COLUMN pan_image_url TEXT,
    ADD COLUMN aadhaar_image_url TEXT,
    ADD COLUMN business_proof_url TEXT,
    ADD COLUMN rera_cert_url TEXT,
    ADD COLUMN ip_address VARCHAR(45),
    ADD COLUMN user_agent TEXT,
    ADD COLUMN submitted_at TIMESTAMPTZ;

CREATE INDEX idx_prr_status      ON partner_registration_requests(status);
CREATE INDEX idx_prr_session     ON partner_registration_requests(registration_session_token);
CREATE INDEX idx_prr_mobile      ON partner_registration_requests(mobile);
CREATE INDEX idx_prr_email       ON partner_registration_requests(email);
CREATE INDEX idx_prr_pan         ON partner_registration_requests(pan);
New table 1: partner_invite_tokens
sql
CREATE TABLE partner_invite_tokens (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id      BIGINT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    token_hash      VARCHAR(255) NOT NULL,
    purpose         VARCHAR(30) NOT NULL DEFAULT 'password_setup',
    expires_at      TIMESTAMPTZ NOT NULL,
    used_at         TIMESTAMPTZ,
    created_by      BIGINT REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pit_partner   ON partner_invite_tokens(partner_id);
CREATE INDEX idx_pit_hash      ON partner_invite_tokens(token_hash);
CREATE INDEX idx_pit_purpose   ON partner_invite_tokens(purpose);
New table 2: partner_backup_codes
sql
CREATE TABLE partner_backup_codes (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id      BIGINT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    code_hash       VARCHAR(255) NOT NULL,
    used_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pbc_partner ON partner_backup_codes(partner_id);
CREATE INDEX idx_pbc_unused  ON partner_backup_codes(partner_id) WHERE used_at IS NULL;
New table 3: partner_impersonation_sessions
sql
CREATE TABLE partner_impersonation_sessions (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    super_admin_id  BIGINT NOT NULL REFERENCES users(id),
    partner_id      BIGINT NOT NULL REFERENCES partners(id),
    mode            VARCHAR(20) NOT NULL DEFAULT 'read_only',
    token_hash      VARCHAR(255) NOT NULL,
    ip_address      VARCHAR(45),
    user_agent      TEXT,
    expires_at      TIMESTAMPTZ NOT NULL,
    ended_at        TIMESTAMPTZ,
    ended_reason    VARCHAR(50),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pis_super_admin ON partner_impersonation_sessions(super_admin_id);
CREATE INDEX idx_pis_partner     ON partner_impersonation_sessions(partner_id);
CREATE INDEX idx_pis_active      ON partner_impersonation_sessions(ended_at) WHERE ended_at IS NULL;
Audit log — reuse existing + add column
sql
ALTER TABLE audit_logs
    ADD COLUMN impersonated_partner_id BIGINT REFERENCES partners(id);

CREATE INDEX idx_audit_imp_partner ON audit_logs(impersonated_partner_id)
    WHERE impersonated_partner_id IS NOT NULL;
7. API ENDPOINTS
7.1 Public Self-Registration Flow (no auth)
#	Method	Endpoint	Purpose
1	POST	/api/partner-registration/start	Step 1 — basic info → session token
2	POST	/api/partner-registration/send-email-otp	Send email OTP
3	POST	/api/partner-registration/verify-email-otp	Verify OTP
4	POST	/api/partner-registration/kyc	Step 3 — upload KYC docs
5	POST	/api/partner-registration/bank	Step 4 — bank details
6	POST	/api/partner-registration/cities	Step 5 — city preferences
7	POST	/api/partner-registration/submit	Step 6 — final submit
8	GET	/api/partner-registration/status	Check draft status (resume)
7.2 Public Password Setup Flow (no auth)
#	Method	Endpoint	Purpose
9	POST	/api/partner-setup/verify-token	Verify password setup token
10	POST	/api/partner-setup/set-password	Set password (optional 2FA)
11	POST	/api/partner-setup/complete	Finalize account
7.3 Partner Management (Super Admin)
#	Method	Endpoint	Purpose
12	GET	/api/partners	List (filter + pagination)
13	GET	/api/partners/pending	Pending approval queue
14	GET	/api/partners/:id	Detail
15	POST	/api/partners	Direct create (Super Admin)
16	PATCH	/api/partners/:id	Update fields
17	POST	/api/partners/:id/approve	Approve pending
18	POST	/api/partners/:id/reject	Reject pending
19	PATCH	/api/partners/:id/status	Suspend / deactivate
20	DELETE	/api/partners/:id	Soft delete
21	POST	/api/partners/:id/resend-invite	Resend password setup email
22	POST	/api/partners/:id/force-logout	Revoke all sessions
23	GET	/api/partners/export	Excel export
7.4 City Mapping
#	Method	Endpoint	Purpose
24	POST	/api/partners/:id/cities	Add cities
25	DELETE	/api/partners/:id/cities/:cityId	Remove city
26	GET	/api/partners/:id/cities	List mapped cities
7.5 Impersonation
#	Method	Endpoint	Purpose
27	POST	/api/partner-impersonation/start	Start impersonation
28	POST	/api/partner-impersonation/end	End impersonation
29	GET	/api/partner-impersonation/active	Check active
7.6 Partner Profile (Partner Portal — cross-responsibility)
#	Method	Endpoint	Purpose
30	GET	/api/partner/me	Profile info
31	PATCH	/api/partner/me	Edit profile (re-verify on bank/email/mobile)
32	PATCH	/api/partner/me/referral-code	Customize referral code
33	POST	/api/partner/me/change-password	Change password
8. API DETAILS
8.1 POST /api/partner-registration/start
Request:

json
{
  "name": "Rajesh Kumar",
  "email": "rajesh@example.com",
  "mobile": "9876543210",
  "category": "professional",
  "business_name": "Sharma Properties",
  "gstin": "08AAACA1234A1Z5",
  "business_address": "123, MG Road, Jaipur",
  "rera_agent_number": "RJ/RERA/AG/2026/001"
}
Validation:

name — required, 2–200 chars

email — required, valid, unique check:

If existing partner in pending / approved → 409

If existing request in pending status → return existing session token (resume)

If existing request in draft → resume existing session token

mobile — required, 10 digits, same duplicate check

category — professional | individual

business_name, gstin, business_address, rera_agent_number — required for professional, ignored for individual

On success:

Create partner_registration_requests row with status = 'draft'

Generate registration_session_token (valid 24h)

Store current_step = 1

Return session token

Success (201):

json
{
  "registration_session_token": "reg_session_abc123...",
  "current_step": 1,
  "next_step": "email_otp",
  "expires_at": "2026-12-21T10:00:00Z",
  "message": "Draft saved. Next: verify your email."
}
Duplicate error (409):

json
{
  "error": "duplicate_partner",
  "message": "A partner with this email already exists",
  "details": {
    "existing_status": "pending",
    "existing_partner_id": 5
  }
}
8.2 POST /api/partner-registration/send-email-otp
Request:

json
{
  "registration_session_token": "reg_session_abc123..."
}
Logic:

Validate session token (valid, not expired)

Generate 6-digit OTP (hash stored in otp_verifications table — from #1)

Send email with OTP

Rate limit: 60s cooldown per session, max 5 sends per hour

Success (200):

json
{
  "message": "OTP sent to email",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-20T10:01:00Z"
}
Errors:

400 — invalid/expired session token

429 — rate limit exceeded (cooldown)

8.3 POST /api/partner-registration/verify-email-otp
Request:

json
{
  "registration_session_token": "reg_session_abc123...",
  "otp": "123456"
}
Validation:

Session token valid

OTP matches

OTP not expired (10 min)

Max 3 attempts per session

On success:

Mark email_otp_verified_at = NOW() in partner_registration_requests

Update current_step = 2

Success (200):

json
{
  "current_step": 2,
  "next_step": "kyc",
  "message": "Email verified. Next: upload KYC documents."
}
Errors:

400 — invalid OTP

410 — OTP expired

429 — too many attempts

8.4 POST /api/partner-registration/kyc
Request: multipart/form-data

text
registration_session_token: reg_session_abc123...
pan_number: AAACA1234A
pan_image: <file>
aadhaar_image: <file>
business_proof: <file>        (professional only)
rera_cert: <file>              (optional, professional only)
Validation:

Session valid + email verified

pan_number — 10 chars, PAN format

pan_image — required, PDF/JPG/PNG, max 5 MB

aadhaar_image — required, PDF/JPG/PNG, max 5 MB

business_proof — required for professional

rera_cert — optional

Total docs ≤ 5, each ≤ 5 MB

On success:

Upload files to S3 → store URLs

Update partner_registration_requests with URLs + PAN

current_step = 3

Success (200):

json
{
  "current_step": 3,
  "next_step": "bank",
  "uploaded_docs": {
    "pan_image_url": "https://s3.../pan.jpg",
    "aadhaar_image_url": "https://s3.../aadhaar.jpg",
    "business_proof_url": "https://s3.../gst.jpg"
  },
  "message": "KYC uploaded. Next: bank details."
}
8.5 POST /api/partner-registration/bank
Request:

json
{
  "registration_session_token": "reg_session_abc123...",
  "bank_account_name": "Rajesh Kumar",
  "bank_account_number": "1234567890",
  "bank_ifsc": "HDFC0001234",
  "bank_name": "HDFC Bank"
}
Validation:

Session valid + KYC done

All bank fields required

IFSC — 11 chars, format ^[A-Z]{4}0[A-Z0-9]{6}$

On success:

Update partner_registration_requests

current_step = 4

Success (200):

json
{
  "current_step": 4,
  "next_step": "cities",
  "message": "Bank details saved. Next: select cities."
}
8.6 POST /api/partner-registration/cities
Request:

json
{
  "registration_session_token": "reg_session_abc123...",
  "city_ids": [1, 2]
}
Validation:

Session valid + bank done

city_ids — optional array; if provided, each must be valid active city

On success:

Update partner_registration_requests.city_preferences

current_step = 5

Success (200):

json
{
  "current_step": 5,
  "next_step": "review",
  "cities": [
    { "id": 1, "name": "Jaipur" },
    { "id": 2, "name": "Delhi" }
  ],
  "message": "City preferences saved. Next: review & submit."
}
8.7 POST /api/partner-registration/submit
Request:

json
{
  "registration_session_token": "reg_session_abc123...",
  "confirmed": true
}
Validation:

Session valid + all steps completed (email OTP verified, KYC uploaded, bank saved)

confirmed must be true

On success:

Update partner_registration_requests:

status = 'pending'

submitted_at = NOW()

Send confirmation email to partner

Audit log

Success (200):

json
{
  "status": "pending",
  "message": "Registration submitted. You will be notified via email once reviewed.",
  "submitted_at": "2026-12-20T10:00:00Z"
}
8.8 GET /api/partner-registration/status
Query params: ?registration_session_token=...

Response:

json
{
  "status": "draft",           // draft | pending | approved | rejected
  "current_step": 3,
  "next_step": "bank",
  "completed_steps": ["basic_info", "email_otp", "kyc"],
  "expires_at": "2026-12-21T10:00:00Z",
  "is_complete": false
}
8.9 POST /api/partner-setup/verify-token
Request:

json
{
  "token": "raw-password-setup-token"
}
Validation:

Token hash exists in partner_invite_tokens

used_at IS NULL AND expires_at > NOW()

Success (200):

json
{
  "valid": true,
  "partner": {
    "name": "Rajesh Kumar",
    "email": "rajesh@example.com",
    "partner_code": "PART0001",
    "category": "professional"
  }
}
Errors (400/410): token_not_found, token_expired, token_used

8.10 POST /api/partner-setup/set-password
Request:

json
{
  "token": "raw-password-setup-token",
  "password": "NewPassword@123",
  "confirm_password": "NewPassword@123"
}
Validation:

Token valid

Password policy: min 8 chars, 1 upper, 1 lower, 1 digit, 1 special

Passwords match

On success:

Set partners.password_hash (bcrypt 12 rounds)

Mark token as used

Mark partner as active (if not already)

Set email_verified = true

Return optional 2FA setup (skip allowed)

Success (200):

json
{
  "status": "active",
  "2fa_optional": true,
  "message": "Password set. You can now login. Optionally enable 2FA from your profile.",
  "login_url": "https://partner.company.com/login"
}
8.11 POST /api/partner-setup/complete
Request:

json
{
  "token": "raw-password-setup-token"
}
Finalize — mark setup complete. Audit log.

8.12 GET /api/partners/pending — Approval Queue
Query params:

text
?page=1&limit=20
&sort_by=submitted_at
&sort_order=asc       (oldest first — default)
Response:

json
{
  "data": [
    {
      "registration_id": 5,
      "name": "Rajesh Kumar",
      "email": "rajesh@example.com",
      "mobile": "9876543210",
      "category": "professional",
      "business_name": "Sharma Properties",
      "pan": "AAACA1234A",
      "submitted_at": "2026-12-20T09:00:00Z",
      "city_preferences": [
        { "id": 1, "name": "Jaipur" },
        { "id": 2, "name": "Delhi" }
      ],
      "kyc_status": "submitted",
      "email_verified": true
    }
  ],
  "pagination": { ... }
}
8.13 GET /api/partners/:id — Detail
For pending: :id = registration_id? Or partner_id?

Solution: Use registration_id for pending entries; partner_id for approved partners.

Better — Use separate endpoint for pending detail:

GET /api/partners/pending/:registrationId — pending detail

GET /api/partners/:partnerId — approved partner detail

Let me structure response for pending detail:

json
{
  "registration_id": 5,
  "status": "pending",
  "name": "Rajesh Kumar",
  "email": "rajesh@example.com",
  "mobile": "9876543210",
  "category": "professional",
  "business_name": "Sharma Properties",
  "gstin": "08AAACA1234A1Z5",
  "business_address": "123, MG Road, Jaipur",
  "rera_agent_number": "RJ/RERA/AG/2026/001",
  "pan": "AAACA1234A",
  "kyc_docs": {
    "pan_image_url": "https://s3.../pan.jpg",
    "aadhaar_image_url": "https://s3.../aadhaar.jpg",
    "business_proof_url": "https://s3.../gst.jpg",
    "rera_cert_url": null
  },
  "bank_details": {
    "bank_account_name": "Rajesh Kumar",
    "bank_account_number": "1234567890",
    "bank_ifsc": "HDFC0001234",
    "bank_name": "HDFC Bank"
  },
  "city_preferences": [
    { "id": 1, "name": "Jaipur" },
    { "id": 2, "name": "Delhi" }
  ],
  "email_verified_at": "2026-12-20T09:05:00Z",
  "submitted_at": "2026-12-20T09:10:00Z",
  "ip_address": "1.2.3.4",
  "user_agent": "Chrome on Windows"
}
8.14 POST /api/partners/:registrationId/approve — Approve Pending
Request:

json
{
  "city_ids": [1, 2],       // optional — if not provided, use city_preferences
  "notes": "Verified docs"   // optional internal note
}
On success:

Create partners row:

partner_code = auto-generated (PART####)

referral_code = auto-generated (from name + random)

status = 'approved' (but password not set → pending_setup variant? Use approved with password null)

email_verified = true

mobile_verified = true (manual — Super Admin confirms)

approved_by = Super Admin

approved_at = NOW()

Create partner_city_mappings for each city_id (status = 'active')

Generate invite token → send password setup email

Update partner_registration_requests.status = 'approved'

Audit log

Success (200):

json
{
  "partner_id": 10,
  "partner_code": "PART0001",
  "referral_code": "RAJESH10",
  "status": "pending_password_setup",
  "cities": [
    { "id": 1, "name": "Jaipur" },
    { "id": 2, "name": "Delhi" }
  ],
  "invite": {
    "sent_to": "rajesh@example.com",
    "expires_at": "2026-12-22T09:00:00Z"
  },
  "message": "Partner approved. Password setup email sent."
}
Note: partners.status values:

pending_password_setup — approved but password not set yet

active — password set, full access

suspended / deactivated / deleted

8.15 POST /api/partners/:registrationId/reject
Request:

json
{
  "reason": "Invalid PAN documents"   // optional per Q6a
}
On success:

Update partner_registration_requests.status = 'rejected'

reviewed_by = Super Admin

reviewed_at = NOW()

rejection_reason = reason

Send rejection email (reason included if provided)

Audit log

Success (200):

json
{
  "status": "rejected",
  "message": "Partner registration rejected. Email sent."
}
8.16 POST /api/partners — Direct Create (Super Admin)
Request:

json
{
  "name": "Rajesh Kumar",
  "email": "rajesh@example.com",
  "mobile": "9876543210",
  "category": "professional",
  "business_name": "Sharma Properties",
  "gstin": "08AAACA1234A1Z5",
  "business_address": "123, MG Road, Jaipur",
  "rera_agent_number": "RJ/RERA/AG/2026/001",
  "pan": "AAACA1234A",
  "bank_account_name": "Rajesh Kumar",
  "bank_account_number": "1234567890",
  "bank_ifsc": "HDFC0001234",
  "bank_name": "HDFC Bank",
  "city_ids": [1, 2],
  "kyc_docs": {
    "pan_image_url": "https://s3.../pan.jpg",
    "aadhaar_image_url": "https://s3.../aadhaar.jpg"
  }
}
On success:

All fields pre-verified by Super Admin

Create partners row with status = 'pending_password_setup'

email_verified = true, mobile_verified = true (Super Admin verified)

kyc_status = 'verified'

bank_verified = true (Super Admin verified)

created_by = Super Admin

Create city mappings

Generate invite token → send password setup email

Audit log

Success (201):

json
{
  "partner_id": 10,
  "partner_code": "PART0001",
  "referral_code": "RAJESH10",
  "status": "pending_password_setup",
  "invite": {
    "sent_to": "rajesh@example.com",
    "expires_at": "2026-12-22T10:00:00Z"
  }
}
8.17 GET /api/partners — List
Query params:

text
?search=rajesh
&category=professional|individual|all
&city_id=1
&city_filter=mapped|unmapped|all
&status=pending_password_setup|active|suspended|deactivated|all
&show_deleted=false
&page=1&limit=20
&sort_by=name|created_at|last_login_at
&sort_order=asc|desc
Response:

json
{
  "data": [
    {
      "id": 10,
      "partner_code": "PART0001",
      "referral_code": "RAJESH10",
      "name": "Rajesh Kumar",
      "category": "professional",
      "business_name": "Sharma Properties",
      "email": "rajesh@example.com",
      "mobile": "9876543210",
      "cities": [
        { "id": 1, "name": "Jaipur", "status": "active" },
        { "id": 2, "name": "Delhi", "status": "active" }
      ],
      "status": "active",
      "twofa_enabled": false,
      "total_leads": 15,
      "bookings": 3,
      "commission_earned": 180000,
      "last_login_at": "2026-12-20T09:00:00Z",
      "created_at": "2026-12-01T10:00:00Z"
    }
  ],
  "pagination": { ... }
}
8.18 PATCH /api/partners/:id — Update Partner
Editable fields (admin side):

name, email, mobile, category (locked after approval? — recommend locked)

business_name, gstin, business_address, rera_agent_number

bank_account_name, bank_account_number, bank_ifsc, bank_name

kyc_docs (re-upload allowed)

Locked after approval: category, pan, partner_code, referral_code

Success: Updated partner object

8.19 PATCH /api/partners/:id/status — Suspend / Deactivate
Request:

json
{
  "status": "suspended",       // suspended | deactivated | active
  "reason": "Policy violation"
}
Rules:

active → suspended or active → deactivated — allowed anytime

Existing leads unaffected (historical)

New leads blocked (login blocked)

Commission payable still payable

suspended → active / deactivated → active — allowed

On success:

Update status

Revoke all partner sessions

Audit log

Success (200):

json
{
  "id": 10,
  "status": "suspended",
  "sessions_revoked": 2,
  "updated_at": "2026-12-20T10:00:00Z"
}
8.20 DELETE /api/partners/:id — Soft Delete
Block check:

javascript
// Block if partner has any leads
const leadsCount = await countLeadsByPartner(partnerId);
if (leadsCount > 0) {
  return 409 "Cannot delete: partner has submitted leads (count: N). Suspend instead.";
}

// Block if any commission earned
const commissionCount = await countPartnerCommissions(partnerId);
if (commissionCount > 0) {
  return 409 "Cannot delete: partner has earned commissions. Suspend instead.";
}

// Block if any payouts
const payoutCount = await countPartnerPayouts(partnerId);
if (payoutCount > 0) {
  return 409 "Cannot delete: partner has payout history. Suspend instead.";
}
On success:

Soft delete (deleted_at = NOW(), deleted_by, status = 'deleted')

Revoke all sessions

Delete city mappings

Audit log

8.21 POST /api/partners/:id/resend-invite
Same as #5/#6/#7 — invalidate old token, send new email.

Error (409): if password already set (partner active)

8.22 POST /api/partners/:id/force-logout
Same as #5/#6/#7 — revoke all partner_sessions.

8.23 City Mapping Endpoints
POST /api/partners/:id/cities

json
{
  "city_ids": [3, 4]
}
Response:

json
{
  "added": [
    { "id": 3, "name": "Mumbai" },
    { "id": 4, "name": "Pune" }
  ],
  "skipped": []
}
DELETE /api/partners/:id/cities/:cityId

Block check:

If partner has active leads in that city → block ("Partner has active leads in this city")

Historical leads preserved after removal

New leads blocked in removed city

GET /api/partners/:id/cities

8.24 Impersonation Endpoints
Same as #5/#6/#7:

POST /api/partner-impersonation/start

json
{
  "partner_id": 10,
  "super_admin_password": "YourPassword@123",
  "mode": "read_only"
}
Response:

json
{
  "impersonation_token": "eyJhbGci...",
  "target": {
    "id": 10,
    "name": "Rajesh Kumar",
    "category": "professional",
    "partner_code": "PART0001"
  },
  "mode": "read_only",
  "expires_at": "2026-12-20T11:00:00Z"
}
POST /api/partner-impersonation/end — end session
GET /api/partner-impersonation/active — check active

8.25 Partner Profile (Partner Portal — cross-responsibility)
GET /api/partner/me — profile info
PATCH /api/partner/me — edit profile

Editable:

name, email, mobile, business_name, business_address, bank_account_name, bank_account_number, bank_ifsc, bank_name

Re-verification rules:

Email change → requires email OTP re-verify

Mobile change → Super Admin re-verification flag (manual in Phase 1, no SMS OTP)

Bank details change → flag for Super Admin re-verification before next payout

Locked:

pan, partner_code, category

PATCH /api/partner/me/referral-code

json
{
  "referral_code": "RAJESH2026"
}
Format: 6–12 chars, uppercase, alphanumeric

Unique check

Audit log

POST /api/partner/me/change-password — current password + new password

9. FRONTEND SCREENS
9.1 Partner Approval Queue
URL: /admin/partners/pending

text
┌──────────────────────────────────────────────────────────────┐
│  Pending Partner Approvals (5)                                │
├──────────────────────────────────────────────────────────────┤
│  ┌────┬──────────────┬────────────┬──────────┬───────────┐  │
│  │ #  │ Name         │ Category   │ Submitted│ Actions   │  │
│  ├────┼──────────────┼────────────┼──────────┼───────────┤  │
│  │ 5  │ Rajesh Kumar │ Professional│ 2h ago  │ [Review]  │  │
│  │ 6  │ Sunita Devi  │ Individual  │ 1d ago  │ [Review]  │  │
│  └────┴──────────────┴────────────┴──────────┴───────────┘  │
└──────────────────────────────────────────────────────────────┘
Review screen: /admin/partners/pending/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Review Partner: Rajesh Kumar                       │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Name                │ Rajesh Kumar                   │    │
│  │ Category            │ Professional                   │    │
│  │ Email (verified ✓)  │ rajesh@example.com             │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Business Name       │ Sharma Properties              │    │
│  │ GSTIN               │ 08AAACA1234A1Z5                │    │
│  │ Business Address    │ 123, MG Road, Jaipur           │    │
│  │ RERA Agent Number   │ RJ/RERA/AG/2026/001            │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  KYC DOCUMENTS                                                │
│  ┌────────────────────────────────────────────────────┐      │
│  │ PAN Card (AAACA1234A) · [View]                     │      │
│  │ Aadhaar/ID · [View]                                │      │
│  │ Business Proof · [View]                            │      │
│  │ RERA Cert · [View] (optional)                      │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  BANK DETAILS                                                 │
│  ┌────────────────────────────────────────────────────┐      │
│  │ Account Name: Rajesh Kumar                          │      │
│  │ Account Number: 1234567890                          │      │
│  │ IFSC: HDFC0001234 · HDFC Bank                      │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  CITIES (preference)                                          │
│  ┌────────────────────────────────────────────────────┐      │
│  │ ☑ Jaipur  ☑ Delhi  ☐ Mumbai  ☐ Lucknow            │      │
│  │ (Super Admin can edit selection)                   │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  NOTES (internal)                                             │
│  [____________________________________________]              │
│                                                               │
│  ┌────────────────────────────┐                              │
│  │   [Reject]   [Approve]      │                              │
│  └────────────────────────────┘                              │
└──────────────────────────────────────────────────────────────┘
Approve flow:

Click "Approve" → confirmation dialog → city selection confirmed

POST /api/partners/:id/approve

Success → partner code + referral code generated

Password setup email sent

Redirect to partner detail page

Reject flow:

Click "Reject" → modal asks optional reason

Confirm → POST /api/partners/:id/reject

Success → rejection email sent

Redirect to pending queue

9.2 Partner List
URL: /admin/partners

text
┌──────────────────────────────────────────────────────────────┐
│  Partners                          [Export ▾] [+ Add Partner]│
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Category ▾] [City ▾] [Status ▾] [Show 🗑️] │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────┬──────────┬────────┬──────┬───────┐ │
│  │Code  │Name          │Category  │Cities  │Status│Leads  │ │
│  ├──────┼──────────────┼──────────┼────────┼──────┼───────┤ │
│  │P0001 │Rajesh Kumar  │Prof.     │ Jaipur │ 🟢  │  15   │ │
│  │P0002 │Sunita Devi   │Indiv.    │ Delhi  │ 🟢  │   3   │ │
│  └──────┴──────────────┴──────────┴────────┴──────┴───────┘ │
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 30       20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Row actions:

View

Edit

Manage Cities

Impersonate

Force Logout

Resend Invite (if pending_password_setup)

Suspend / Activate

Deactivate

Delete

9.3 Add Partner Modal (Super Admin Direct Create)
text
┌──────────────────────────────────────────────────┐
│  Add Partner                                 ✕  │
├──────────────────────────────────────────────────┤
│  Category *       ⦿ Professional  ○ Individual  │
│  Name *           [__________________________]  │
│  Email *          [__________________________]  │
│  Mobile *         [__________________________]  │
│  Business Name *  [__________________________]  │  (professional only)
│  GSTIN            [__________________________]  │  (professional only)
│  Business Address [__________________________]  │
│  RERA Agent No.   [__________________________]  │  (optional)
│  PAN *            [__________________________]  │
│  Bank Details     [expand section]               │
│  KYC Docs         [upload — optional]           │
│  Cities *         [Multi-select ▾]              │
│                                                  │
│  ℹ️ All details pre-verified by you. Password    │
│  setup email will be sent to partner.           │
├──────────────────────────────────────────────────┤
│             [Cancel]  [Create & Send Invite]    │
└──────────────────────────────────────────────────┘
Behavior:

Category toggle shows/hides professional fields

Cities required (at least 1) for direct create

On submit → create + invite sent → redirect to detail

9.4 Partner Detail
URL: /admin/partners/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Rajesh Kumar · PART0001 · Prof.     [Edit] [⋮]   │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Partner Code        │ PART0001                       │    │
│  │ Referral Code       │ RAJESH10                       │    │
│  │ Category            │ Professional                   │    │
│  │ Business Name       │ Sharma Properties              │    │
│  │ GSTIN               │ 08AAACA1234A1Z5                │    │
│  │ Email               │ rajesh@example.com             │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ 2FA                 │ Optional (not enabled)         │    │
│  │ Last Login          │ 2h ago · 1.2.3.4              │    │
│  │ Approved            │ Dec 1, 2026 · Super Admin     │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  CITIES (2)                              [+ Add Cities]      │
│  • Jaipur (RJ) · Active                      [Remove]        │
│  • Delhi (DL) · Active                       [Remove]        │
│                                                               │
│  PERFORMANCE                                                  │
│  ┌────────────┬────────────┬────────────┬────────────────┐  │
│  │Total Leads │Bookings    │Commission  │Paid            │  │
│  │   15       │    3       │ ₹1,80,000  │ ₹1,00,000      │  │
│  └────────────┴────────────┴────────────┴────────────────┘  │
│                                                               │
│  ACTIVE SESSIONS (2)                     [Force Logout All]   │
│  • Chrome on Windows · 1.2.3.4                               │
│                                                               │
│  RECENT AUDIT LOG                                             │
│  [View full →]                                                │
└──────────────────────────────────────────────────────────────┘
9.5 Public Self-Registration — Multi-Step Form
URL: /partner-register

Progress indicator:

text
Step 1 [●] ─ Step 2 [○] ─ Step 3 [○] ─ Step 4 [○] ─ Step 5 [○] ─ Step 6 [○]
Basic Info   Email OTP   KYC       Bank       Cities    Review
Step 1 — Basic Info:

text
┌──────────────────────────────────────────────────┐
│  🏢 Partner Registration                          │
│  Step 1 of 6: Basic Info                          │
├──────────────────────────────────────────────────┤
│  Category *       ⦿ Professional  ○ Individual  │
│  Name *           [__________________________]  │
│  Email *          [__________________________]  │
│  Mobile *         [__________________________]  │
│  Business Name *  [__________________________]  │
│  GSTIN            [__________________________]  │
│  Business Address [__________________________]  │
│  RERA Agent No.   [__________________________]  │
├──────────────────────────────────────────────────┤
│                                    [Continue →]  │
└──────────────────────────────────────────────────┘
Step 2 — Email OTP:

text
┌──────────────────────────────────────────────────┐
│  Step 2 of 6: Verify Email                        │
├──────────────────────────────────────────────────┤
│  We sent a 6-digit code to:                       │
│  rajesh@example.com                               │
│                                                    │
│  [ ] [ ] [ ] [ ] [ ] [ ]                          │
│                                                    │
│  Didn't receive? Resend in 45s                    │
├──────────────────────────────────────────────────┤
│  [← Back]  [Verify & Continue →]                  │
└──────────────────────────────────────────────────┘
Step 3 — KYC Docs:

text
┌──────────────────────────────────────────────────┐
│  Step 3 of 6: KYC Documents                       │
├──────────────────────────────────────────────────┤
│  PAN Number *     [__________________________]  │
│  PAN Card Image * [Upload]                       │
│  Aadhaar/ID Image * [Upload]                     │
│  Business Proof * [Upload]                       │  (professional)
│  RERA Cert        [Upload]                       │  (optional)
│                                                    │
│  Files: PDF/JPG/PNG, max 5 MB each               │
├──────────────────────────────────────────────────┤
│  [← Back]  [Continue →]                           │
└──────────────────────────────────────────────────┘
Step 4 — Bank Details:

text
┌──────────────────────────────────────────────────┐
│  Step 4 of 6: Bank Details                        │
├──────────────────────────────────────────────────┤
│  Account Holder Name *  [____________________]  │
│  Account Number *       [____________________]  │
│  IFSC *                 [____________________]  │
│  Bank Name *            [____________________]  │
├──────────────────────────────────────────────────┤
│  [← Back]  [Continue →]                           │
└──────────────────────────────────────────────────┘
Step 5 — Cities:

text
┌──────────────────────────────────────────────────┐
│  Step 5 of 6: Preferred Cities (Optional)         │
├──────────────────────────────────────────────────┤
│  Select cities where you can submit leads:        │
│                                                    │
│  ☑ Jaipur  ☑ Delhi  ☐ Mumbai  ☐ Lucknow          │
│                                                    │
│  (You can add more later after approval)          │
├──────────────────────────────────────────────────┤
│  [← Back]  [Continue →]                           │
└──────────────────────────────────────────────────┘
Step 6 — Review & Submit:

text
┌──────────────────────────────────────────────────┐
│  Step 6 of 6: Review & Submit                     │
├──────────────────────────────────────────────────┤
│  BASIC INFO                                       │
│  Rajesh Kumar · Professional                      │
│  rajesh@example.com · 9876543210                  │
│  Sharma Properties · GSTIN 08AAACA1234A1Z5        │
│                                                    │
│  KYC                                              │
│  PAN: AAACA1234A · 3 documents uploaded           │
│                                                    │
│  BANK                                             │
│  HDFC Bank · XXXX7890 · HDFC0001234               │
│                                                    │
│  CITIES                                           │
│  Jaipur, Delhi                                    │
│                                                    │
│  ☐ I confirm all information is accurate          │
├──────────────────────────────────────────────────┤
│  [← Back]  [Submit Registration]                  │
└──────────────────────────────────────────────────┘
Success screen:

text
┌──────────────────────────────────────────────────┐
│  ✅ Registration Submitted                        │
│                                                    │
│  Thank you! Your registration is under review.    │
│  You will receive an email once it is processed.  │
│                                                    │
│  Registration Reference: REQ-2026-0005            │
└──────────────────────────────────────────────────┘
Resume: If user closes browser and returns within 24h:

Registration token in localStorage

On /partner-register → check token → resume where left off

If token expired → start fresh

9.6 Public Password Setup
URL: /partner-setup/:token

Landing:

text
┌──────────────────────────────────────────────────┐
│  🏢 Welcome, Rajesh Kumar!                        │
│                                                    │
│  Your partner account has been approved.           │
│  Set your password to complete setup.              │
│                                                    │
│  Partner Code: PART0001                            │
│  Referral Code: RAJESH10                           │
│                                                    │
│  [Set Password →]                                 │
└──────────────────────────────────────────────────┘
Set Password screen:

New password, Confirm password

Password requirements checklist

Optional 2FA setup (skip button)

Complete setup

9.7 Impersonation (Super Admin → Partner)
Same pattern as #5/#6/#7:

Confirmation modal (password re-enter + mode)

Persistent banner

30 min max

Audit both IDs

10. EMAIL TEMPLATES
Registration Confirmation (after submit)
text
Subject: Registration received — Pending approval

Hi [Name],

Thank you for registering as a Partner with [Company].

Your registration is under review. You will receive an email once it is processed.

Registration Reference: [REQ-2026-XXXX]

Need help? Contact [support email].

Thanks,
[Company Name]
Approval Email (password setup)
text
Subject: Your partner account is approved — Set up your password

Hi [Name],

Your partner registration has been approved!

Partner Code: [PART0001]
Referral Code: [RAJESH10]

To complete setup, click the link below and set your password:
[Password Setup Link]

This link expires on [Expiry Date/Time] and can only be used once.

After setting password, you can login to the Partner Portal:
[Partner Portal Login URL]

Note: 2FA is optional — you can enable it later from your profile.

Thanks,
[Company Name]
Rejection Email
text
Subject: Registration status update

Hi [Name],

Thank you for your interest in becoming a Partner with [Company].

After reviewing your application, we are unable to approve it at this time.

Reason: [Reason if provided]

If you have questions, please contact [support email].

Thanks,
[Company Name]
Email OTP (during registration)
text
Subject: Your verification code

Hi [Name],

Your email verification code is:

[123456]

This code expires in 10 minutes.

If you didn't request this, please ignore this email.

Thanks,
[Company Name]
11. BUSINESS RULES
#	Rule	Enforcement
BR-1	Partner = separate entity (partners table)	Schema
BR-2	Self-registration OR Super Admin direct create	Both flows supported
BR-3	Email OTP only — no mobile OTP (Phase 1)	Reg flow
BR-4	Multi-step registration — resumable within 24h	Session token
BR-5	Duplicate mobile/email/PAN blocked (pending/approved)	Validation
BR-6	Super Admin direct create → all verified → instant approval	Bypasses queue
BR-7	Password set via approval email link	Invite-based
BR-8	2FA optional (can enable from profile)	Not enforced
BR-9	All manual verification except email OTP	No auto-verify APIs
BR-10	Approval simple — approve/reject only	No info request flow
BR-11	Rejection reason optional	Text field optional
BR-12	No re-application after rejection (Phase 1)	Same email blocked
BR-13	Partner code auto-generated (PART####)	Backend
BR-14	Referral code auto-generated + customizable	Backend + validation
BR-15	City mapping — multiple cities, required for lead submit	partner_city_mappings
BR-16	City mapping after approval	Via #3/#8 action
BR-17	Lead submit blocked without ≥1 mapped city	Frontend + backend check
BR-18	Partner active after password set	Status transitions
BR-19	Suspend / deactivate — anytime; existing leads unaffected	No block
BR-20	Delete — blocked if any leads, commissions, or payouts	Pre-check
BR-21	Remove city — blocked if partner has active leads in that city	Pre-check
BR-22	Impersonation — 30 min, password re-enter, audit	Middleware
BR-23	Force logout — revoke all sessions	partner_sessions
BR-24	Profile edit — bank/email/mobile needs re-verify	Flag for Super Admin
BR-25	PAN/category/partner_code/referral_code — locked after approval	Backend
BR-26	Excel export — filtered list	Export endpoint
BR-27	No bulk approve, no bulk actions	Phase 1
BR-28	All writes audit logged	audit_logs
BR-29	Partner session — revoke on status change to non-active	Auto
BR-30	Referral code — 6-12 chars, alphanumeric uppercase, unique	Backend
12. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Registration started	partner_registration	create	name, email, mobile, category
Email OTP verified	partner_registration	email_verified	—
KYC uploaded	partner_registration	kyc_uploaded	doc URLs
Bank details saved	partner_registration	bank_saved	(masked account)
Registration submitted	partner_registration	submit	—
Partner approved	partner	approve	partner_code, referral_code
Partner rejected	partner_registration	reject	reason
Partner direct created	partner	create	all fields
Password set	partner	password_set	—
Partner updated	partner	update	old vs new
City added	partner	city_added	city_id
City removed	partner	city_removed	city_id
Status changed	partner	status_change	old, new, reason
Partner deleted	partner	delete	id, name
Force logout	partner	force_logout	sessions_revoked
Impersonation start	impersonation	start	partner_id, mode
Impersonation end	impersonation	end	duration, reason
Referral code changed	partner	referral_code_change	old, new
Profile updated (self)	partner	self_update	old vs new
Action during impersonation	varies	varies	impersonator_id + impersonated_partner_id
13. UI STATES
Loading states
Registration step loading

OTP send spinner

Queue list skeleton

Detail skeleton

Button loading states

Empty states
State	Display
No pending approvals	"All caught up! No pending approvals." 🎉
No partners yet	"No partners yet" + "Add Partner" CTA
No filter results	"No partners found matching filters" + "Clear Filters"
No cities available	"No active cities" + link
No leads yet	"No leads submitted yet"
No commission	"No commissions yet"
Error states
API error → toast

Optimistic failure → rollback + toast

Block error (409) → modal with details

OTP error → inline error

Session expired → "Session expired. Start again."

Success states
Registered → "Registration submitted"

Approved → "Approved. Password setup email sent."

Rejected → "Rejected. Email sent."

Created → "Created. Password setup email sent."

City added/removed → toast

Profile updated → toast

Impersonation started → banner

14. ACCEPTANCE CRITERIA
Self-Registration
□ Multi-step form works end-to-end (6 steps)
□ Progress indicator shows current step
□ Back button works on each step
□ Resume within 24h works (localStorage token)
□ Session expired → restart flow
□ Duplicate mobile/email/PAN → blocked
□ Email OTP sent, verified (6 digits, 10 min expiry)
□ OTP resend with 60s cooldown
□ OTP max 3 attempts
□ KYC docs uploaded to S3
□ File limits enforced (5 MB, 5 files)
□ PAN format validation works
□ Bank details validation works (IFSC format)
□ City selection optional
□ Review screen shows all data
□ Submit → status = pending
□ Confirmation email sent
□ Success screen shown
Approval Queue
□ Pending list loads (oldest first)
□ Review detail shows all data + KYC docs (viewable)
□ Approve → partner created + code + referral code + invite email
□ Reject → status = rejected + email (reason optional)
□ City selection editable before approve
□ Internal notes saved
Partner List
□ List loads with filters + pagination
□ Search by name/mobile/email/partner_code
□ Filter by category, city, status, show deleted
□ Row actions work (view, edit, cities, impersonate, etc.)
Direct Create
□ Super Admin can create partner directly
□ All fields validated
□ Cities required (at least 1)
□ Status = pending_password_setup
□ Password setup email sent
Password Setup
□ Public password setup page works
□ Token verified
□ Password policy enforced
□ Optional 2FA setup (skip button)
□ Partner becomes active
□ Can login
City Mapping
□ Add cities (multiple)
□ Remove city (blocked if active leads)
□ List mapped cities
Status Management
□ Suspend — revokes sessions, existing leads preserved
□ Deactivate — same as suspend
□ Reactivate — allowed
□ Delete — blocked if leads/commissions/payouts
□ Delete — allowed otherwise (soft)
Impersonation
□ Start — password re-enter, mode selection
□ Banner shown
□ 30 min auto-expire
□ End button works
□ Audit both IDs
□ Cannot impersonate deleted partner
Export
□ Excel export works (filtered)
Profile Edit (Partner Portal)
□ Profile editable
□ Bank/email/mobile change → re-verify flag
□ Referral code customizable
□ PAN/category locked
Other
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Excel export
□ Force logout
15. IMPLEMENTATION CHECKLIST
Backend
□ ALTER partners table (referral_code, business fields, 2FA, deleted_by)
□ ALTER partner_registration_requests table (session token, business fields, step, city prefs, etc.)
□ Create partner_invite_tokens table
□ Create partner_backup_codes table
□ Create partner_impersonation_sessions table
□ Add impersonated_partner_id to audit_logs
□ Registration flow endpoints (8 endpoints)
□ Password setup flow endpoints (3 endpoints)
□ Partner list/detail/edit endpoints
□ Approval endpoints (approve/reject)
□ Direct create endpoint
□ Status change endpoint
□ Delete endpoint (block check)
□ Resend invite / force logout endpoints
□ City mapping endpoints (3)
□ Impersonation endpoints (3)
□ Partner profile endpoints (4) — partner self-edit
□ Export endpoint
□ Partner code generator (PART####)
□ Referral code generator (auto + custom validation)
□ Session token generator (registration)
□ Email OTP helpers (reuse from #1)
□ File upload helper (S3)
□ Email templates (5 templates)
□ Duplicate detection helper (mobile/email/PAN)
□ Block check helpers (delete, city remove)
□ Audit log integration
□ Transaction for approve (partner + cities + invite)
Frontend — Super Admin
□ Pending queue page
□ Pending review screen (all data + KYC viewable + city edit)
□ Approve/reject modals
□ Partner list page
□ Filter bar
□ Pagination
□ Add Partner modal (direct create)
□ Partner detail page
□ Edit modal
□ City mapping modal
□ Status change modal
□ Delete confirmation modal (blocked case)
□ Impersonation modal
□ Impersonation banner
□ Resend invite
□ Force logout
□ Export dropdown (Excel)
□ Optimistic UI handlers
□ Toast notifications
□ Loading skeletons
□ Empty states
□ Error states + retry
Frontend — Public Registration
□ Multi-step form (6 steps)
□ Progress indicator
□ Step 1: Basic info + category toggle
□ Step 2: Email OTP (send + verify + resend)
□ Step 3: KYC upload (file validation, multiple uploads)
□ Step 4: Bank details
□ Step 5: Cities multi-select
□ Step 6: Review + submit
□ Success screen
□ Resume flow (token in localStorage)
□ Error states (duplicate, expired)
□ Mobile responsive
Frontend — Public Password Setup
□ Landing page (/partner-setup/:token)
□ Token verify + error states
□ Set password screen
□ Optional 2FA screen (skip button)
□ Success screen
□ Mobile responsive
Frontend — Partner Portal (Partial — for Profile Edit)
□ Profile view
□ Edit profile form
□ Referral code editor
□ Change password
□ Re-verify flags display
Middleware
□ Partner impersonation middleware
□ Read-only mode enforcement
□ Auto-expire impersonation
□ Session token validation (registration)
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #8

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-08-Partner-Approval.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| Entity | `partners` table (NOT users) |
| Creation paths | Self-register (multi-step) OR Super Admin direct |
| OTP | **Email only** (no mobile OTP) |
| Registration steps | 6 steps (basic → email OTP → KYC → bank → cities → review) |
| Password setup | Via approval email link (invite-based) |
| 2FA | Optional (can enable from profile) |
| Verification | **All manual except email OTP** |
| Approval | Simple approve/reject; rejection reason optional |
| Re-application | Blocked (Phase 1) |
| City mapping | Multiple cities; partner selects during reg; Super Admin confirms |
| Delete block | If any leads OR commissions OR payouts |
| Referral code | Separate field; auto-generated + customizable |
| Impersonation | Allowed (30 min, password re-enter, audit) |
| Export | Excel only |

---

