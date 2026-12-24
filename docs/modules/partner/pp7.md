# RESPONSIBILITY-PP-07 — My Profile (Partner Portal)

**Sequence:** PP-07 (Partner Portal #7)  
**Role:** Partner  
**Depends on:** #1 Auth, #8 Partner Approval, PP-06 My Payouts  
**Blocks:** Partner's own profile management — bank details for payouts

---

## 1. OVERVIEW

Partner apna **profile** dekh sakta hai + **limited edit** kar sakta hai. Basic info, business info (professional only), bank details, KYC documents, referral code — sab visible. Sensitive fields (email, mobile, bank) change karne par **re-verification** required hai.

**Core principle:**
- **Auto-scoped to own partner** (`partners.id = currentUser.partner_id`)
- **Self-edit only** — partner edits own profile
- **Re-verify on sensitive changes** — email, mobile, bank details
- **PAN locked** — cannot change (contact Super Admin)
- **Category locked** — professional/individual cannot change
- **Partner code locked** — system-generated
- **KYC docs viewable** — re-upload if rejected or admin request
- **Referral code customizable** — partner can change (with availability check)
- **Business info (professional only)** — business name, GSTIN, address, RERA
- **Profile picture** — Phase 2 (not in Phase 1)

**What Partner does:**
- View own profile (all sections)
- Edit basic info (first name, last name)
- Edit business info (professional only — business name, GSTIN, business address, RERA)
- Change email (with OTP re-verify)
- Change mobile (with OTP re-verify)
- Edit bank details (flagged for re-verify by Super Admin)
- View KYC documents
- Re-upload KYC docs (only if rejected or admin requested)
- Customize referral code (with availability check)
- View partner code + referral code

**What Partner does NOT do:**
- Change PAN (locked)
- Change category (locked — contact Super Admin)
- Change partner code (locked)
- Edit KYC status (Super Admin only)
- Edit bank verification status (Super Admin only)
- Change approval status (Super Admin only)
- View other partners' profiles
- Delete own account
- Change city mapping (Super Admin only)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login
- [ ] #8 Partner Approval complete — partner approved
- [ ] Phase 1 base tables: `partners`, `partner_city_mappings`, `otp_verifications`, `audit_logs`
- [ ] `partners` table has: `partner_code`, `referral_code`, `first_name`/`name`, `category`, `pan`, `pan_verified`, `kyc_documents`, `kyc_status`, `bank_account_name`, `bank_account_number`, `bank_ifsc`, `bank_name`, `bank_verified`, `email`, `mobile`, `email_verified`, `mobile_verified`, `business_name`, `business_address`, `gstin`, `rera_agent_number`
- [ ] Email OTP infra configured (from #1)
- [ ] Audit log integration

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-scoped to own partner** |
| D-2 | Edit scope | **Self-edit only** |
| D-3 | Basic info edit | Name — direct save |
| D-4 | Email change | **Re-verify via OTP** — new email OTP |
| D-5 | Mobile change | **Re-verify via OTP** — new mobile OTP |
| D-6 | Bank details change | **Flag for Super Admin re-verify** |
| D-7 | PAN | **Locked** — cannot edit |
| D-8 | Category | **Locked** — cannot edit |
| D-9 | Partner code | **Locked** — system-generated |
| D-10 | Referral code | **Customizable** — availability check |
| D-11 | Business info | **Professional only** — editable |
| D-12 | KYC docs | **Viewable** — re-upload only if rejected/requested |
| D-13 | KYC status | **Read-only** — Super Admin controlled |
| D-14 | Profile picture | **❌ Phase 2** |
| D-15 | Bank details masking | **Partial** (`XXXX7890`) |
| D-16 | Audit log | Profile changes logged |
| D-17 | Resend verification | **Allowed** for unverified email/mobile |
| D-18 | Referral code format | **6–12 chars, alphanumeric uppercase** |
| D-19 | Referral code change frequency | **Limited** — once per 30 days (configurable) |
| D-20 | Delete account | **❌ Not allowed** |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Profile view** — all sections (basic, business, bank, KYC, referral)
- **Basic info edit** — first name, last name
- **Email change** — with OTP re-verify
- **Mobile change** — with OTP re-verify
- **Business info edit** (professional only) — business name, GSTIN, address, RERA
- **Bank details edit** — flagged for re-verify
- **KYC docs view** — all uploaded docs
- **KYC docs re-upload** — if rejected or admin requested
- **Referral code customize** — availability check
- **Partner code display** — read-only
- **KYC status display** — read-only
- **Bank verify status display** — read-only
- **Audit log** — profile changes

### ❌ OUT OF SCOPE

- PAN change — locked (contact Super Admin)
- Category change — locked (contact Super Admin)
- Partner code change — locked
- KYC status edit — Super Admin only
- Bank verification edit — Super Admin only
- Approval status change — Super Admin only
- City mapping change — Super Admin only
- Profile picture upload — Phase 2
- Delete account — not allowed
- View other partners' profiles
- Change password — PP-08 Security
- 2FA management — PP-08 Security
- Session management — PP-08 Security

---

## 5. PROFILE SECTIONS

### Section 1: Basic Info

| Field | Type | Editable | Notes |
|---|---|---|---|
| Partner Code | Text | ❌ Locked | `PART0001` — system-generated |
| Category | Badge | ❌ Locked | Professional / Individual |
| First Name | Text | ✅ | 2–100 chars |
| Last Name | Text | ✅ | 2–100 chars |
| Email | Email | ⚠️ OTP re-verify | Unique globally |
| Mobile | Text | ⚠️ OTP re-verify | 10 digits, unique globally |
| Email Verified | Badge | ❌ Read-only | ✅ / ⚠️ Pending |
| Mobile Verified | Badge | ❌ Read-only | ✅ / ⚠️ Pending |

### Section 2: Business Info (Professional only)

**Shown only if `category = 'professional'`:**

| Field | Type | Editable | Notes |
|---|---|---|---|
| Business Name | Text | ✅ | 2–200 chars |
| GSTIN | Text | ✅ | 15 chars (optional) |
| Business Address | Textarea | ✅ | Max 500 chars |
| RERA Agent Number | Text | ✅ | Optional (state-wise) |

**Note:** Individual partners see "Not applicable — individual partner" message.

### Section 3: Bank Details

| Field | Type | Editable | Notes |
|---|---|---|---|
| Bank Name | Text | ✅ | — |
| Account Holder Name | Text | ✅ | — |
| Account Number | Text | ✅ | Masked in view (`XXXX7890`) |
| IFSC | Text | ✅ | 11 chars |
| Verified | Badge | ❌ Read-only | ✅ Verified / ⚠️ Pending verify |

**Note:** Changing bank details → `bank_verified = false` → Super Admin re-verify required before next payout. Existing payouts unaffected.

### Section 4: KYC Documents

| Field | Type | Editable | Notes |
|---|---|---|---|
| PAN | Text | ❌ Locked | `AAACA1234A` |
| PAN Verified | Badge | ❌ Read-only | ✅ / ⚠️ |
| PAN Card Image | File | ⚠️ Re-upload if rejected | — |
| Aadhaar/ID Image | File | ⚠️ Re-upload if rejected | — |
| Business Proof (professional) | File | ⚠️ Re-upload if rejected | — |
| RERA Cert (professional, optional) | File | ⚠️ Re-upload if rejected | — |
| KYC Status | Badge | ❌ Read-only | ✅ Verified / ⚠️ Pending / ❌ Rejected |

### Section 5: Referral Code

| Field | Type | Editable | Notes |
|---|---|---|---|
| Partner Code | Text | ❌ Locked | `PART0001` |
| Referral Code | Text | ✅ Customize | `RAJESH10` — 6-12 chars |
| Share Link | Text | — | `app.company.com?ref=RAJESH10` |
| Last Changed | Timestamp | — | Track frequency |

### Section 6: City Mapping (Read-only)

| Field | Type | Editable |
|---|---|---|
| Mapped Cities | List | ❌ Locked (Super Admin only) |
| Mapped Since | Timestamp | — |

---

## 6. EDIT FLOWS

### Flow 1: Basic Info Edit (Name)

**Simple edit — no re-verify:**

1. Click "Edit Basic Info" → modal opens
2. Update first_name / last_name
3. Click "Save"
4. `PATCH /api/partner/profile/basic`
5. Success → toast "Profile updated" + modal closes
6. Audit log

### Flow 2: Email Change (with OTP re-verify)

**Two-step verification:**

1. Click "Change Email" → modal opens
2. Enter new email
3. Click "Send OTP" → `POST /api/partner/profile/email/send-otp`
   - Sends 6-digit OTP to **new email**
4. Enter OTP → click "Verify & Change"
5. `POST /api/partner/profile/email/verify-otp`
6. Success → email updated, `email_verified = true` → toast "Email updated"
7. Old email notified (security) — optional
8. Audit log

**Validation:**
- New email unique (excluding own)
- OTP expires 10 min
- Max 3 attempts per OTP
- Resend cooldown 60s
- Rate limit: 5 OTP sends per hour

### Flow 3: Mobile Change (with OTP re-verify)

**Same as email — but OTP via email (no SMS gateway Phase 1):**

1. Click "Change Mobile" → modal opens
2. Enter new mobile
3. Click "Send OTP" → `POST /api/partner/profile/mobile/send-otp`
   - **OTP sent to current email** (not mobile — no SMS service Phase 1)
4. Enter OTP → click "Verify & Change"
5. `POST /api/partner/profile/mobile/verify-otp`
6. Success → mobile updated, `mobile_verified = true`
7. Audit log

**Note:** Mobile OTP via SMS is Phase 2 (no SMS service in Phase 1). Email OTP used for mobile verification.

### Flow 4: Business Info Edit (Professional only)

**Simple edit — no re-verify:**

1. Click "Edit Business Info" → modal opens
2. Update business_name / gstin / business_address / rera_agent_number
3. Click "Save"
4. `PATCH /api/partner/profile/business`
5. Success → toast "Business info updated"
6. Audit log

### Flow 5: Bank Details Edit

**Flag for re-verification:**

1. Click "Edit Bank Details" → modal opens
2. Update any field (bank name, account holder, account number, IFSC)
3. Click "Save"
4. `PATCH /api/partner/profile/bank`
5. Success → `bank_verified = false` (flagged for re-verify)
6. Toast: "Bank details updated. Re-verification required before next payout."
7. Notify Super Admin to verify
8. Audit log

**Note:** Payouts already approved/paid are unaffected. Next payout request needs bank re-verify.

### Flow 6: KYC Docs Re-upload

**Only if `kyc_status = 'rejected'` OR admin requested re-upload:**

1. Click "Re-upload" on rejected doc
2. File upload modal opens
3. Select file (PDF/JPG/PNG, max 5 MB)
4. Click "Upload"
5. `POST /api/partner/profile/kyc/:docType/reupload`
6. Success → `kyc_status = 'pending'` (back to review queue)
7. Toast: "Document uploaded. Pending Admin review."
8. Notify Super Admin
9. Audit log

**When `kyc_status = 'verified'`:**
- No "Re-upload" button
- Docs view only
- Message: "KYC verified. Contact Super Admin if any changes needed."

### Flow 7: Referral Code Customize

**With availability check + frequency limit:**

1. Click "Customize Referral Code" → modal opens
2. Enter new code (6-12 chars, alphanumeric uppercase)
3. Click "Check Availability" → `GET /api/partner/profile/referral-code/check?code=NEWCODE`
   - Shows ✅ Available / ❌ Taken
4. If available → click "Update"
5. `PATCH /api/partner/profile/referral-code`
6. Success → referral_code updated
7. Toast: "Referral code updated"
8. Audit log

**Validation:**
- Format: 6-12 chars, uppercase alphanumeric
- Unique across all partners
- Frequency limit: once per 30 days (configurable via `settings`)
- Cannot be same as current

---

## 7. DATABASE SCHEMA

### Existing tables (no changes needed)

```sql
-- partners (exists)
-- partner_city_mappings (exists)
-- otp_verifications (exists from #1)
-- audit_logs (exists)
partners — key columns
sql
-- Identity
partner_code (unique, locked)
referral_code (unique, customizable)
category (professional | individual, locked)
name (first_name + last_name — or single `name` field)
-- Check actual schema: from #8, `name` is single field. Profile edit uses `name` or split.

-- Contact
email (unique, re-verify on change)
mobile (unique, re-verify on change)
email_verified, mobile_verified

-- PAN & KYC
pan (locked)
pan_verified
kyc_documents (JSONB: { pan_image_url, aadhaar_image_url, business_proof_url, rera_cert_url })
kyc_status (pending | verified | rejected)

-- Bank
bank_account_name, bank_account_number, bank_ifsc, bank_name
bank_verified

-- Business (professional only)
business_name, business_address, gstin, rera_agent_number

-- Status
status (pending | approved | rejected | suspended | deactivated)
Note: From #8, partners has name (single field). Profile edit:

Option A: Keep single name field (no first/last split)

Option B: Split into first_name + last_name (migration needed)

Recommendation: Keep name as single field for consistency with #8. Profile edit updates name.

New table: partner_profile_change_log (optional — audit support)
sql
CREATE TABLE partner_profile_change_log (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id      BIGINT NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
    field_name      VARCHAR(50) NOT NULL,
    old_value       TEXT,
    new_value       TEXT,
    change_type     VARCHAR(30) NOT NULL,  -- 'direct_edit' | 'otp_verified' | 'reupload'
    changed_by      BIGINT,                 -- partner_id (self-edit) or user_id (admin)
    changed_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ppcl_partner ON partner_profile_change_log(partner_id);
CREATE INDEX idx_ppcl_field   ON partner_profile_change_log(field_name);
Purpose: Track all profile changes with old/new values — for audit + support.

Alternative: Use audit_logs (from #15) with entity_type = 'partner' — already captures old/new. partner_profile_change_log is optional (more structured).

Recommendation: Use audit_logs (existing) — no new table needed. Add entity_type = 'partner' entries with old_value/new_value.

⚠️ Optional: Split name into first_name + last_name
If Profile UI needs first/last split:

sql
-- Migration (optional)
ALTER TABLE partners
    ADD COLUMN first_name VARCHAR(100),
    ADD COLUMN last_name VARCHAR(100);

-- Backfill from existing `name`
UPDATE partners SET
    first_name = SPLIT_PART(name, ' ', 1),
    last_name = CASE WHEN POSITION(' ' IN name) > 0 THEN SUBSTRING(name FROM POSITION(' ' IN name) + 1) ELSE '' END;

-- New writes use first_name + last_name
-- `name` = first_name || ' ' || last_name (generated column or trigger)
Recommendation: Keep name single field — simpler. Profile edit uses "Name" field (full name).

8. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/partner/profile	Get full profile (all sections)
2	PATCH	/api/partner/profile/basic	Update name
3	POST	/api/partner/profile/email/send-otp	Send OTP to new email
4	POST	/api/partner/profile/email/verify-otp	Verify OTP + change email
5	POST	/api/partner/profile/mobile/send-otp	Send OTP (to current email)
6	POST	/api/partner/profile/mobile/verify-otp	Verify OTP + change mobile
7	PATCH	/api/partner/profile/business	Update business info (professional)
8	PATCH	/api/partner/profile/bank	Update bank details (flagged)
9	POST	/api/partner/profile/kyc/:docType/reupload	Re-upload KYC doc
10	GET	/api/partner/profile/kyc/:docType/download	Download KYC doc
11	GET	/api/partner/profile/referral-code/check	Check referral code availability
12	PATCH	/api/partner/profile/referral-code	Update referral code
13	POST	/api/partner/profile/resend-verification	Resend email/mobile verification
Note: All PATCH/POST endpoints require partner authentication. Profile edits logged to audit log.

9. API DETAILS
9.1 GET /api/partner/profile — Full Profile
Response:

json
{
  "id": 10,
  "partner_code": "PART0001",
  "referral_code": "RAJESH10",
  "referral_code_changed_at": "2026-12-01T10:00:00Z",
  "referral_code_next_change_allowed_at": "2026-12-31T10:00:00Z",
  "category": "professional",
  "category_display": "Professional",
  "name": "Rajesh Kumar",
  "status": "approved",
  "status_display": "Approved",

  "email": "rajesh@example.com",
  "mobile": "9876543210",
  "email_verified": true,
  "mobile_verified": true,

  "pan": "AAACA1234A",
  "pan_verified": true,
  "kyc_status": "verified",
  "kyc_status_display": "Verified",
  "kyc_documents": {
    "pan_image_url": "https://s3.../pan.jpg",
    "aadhaar_image_url": "https://s3.../aadhaar.jpg",
    "business_proof_url": "https://s3.../gst.jpg",
    "rera_cert_url": "https://s3.../rera.pdf",
    "uploaded_at": "2026-12-01T10:00:00Z"
  },

  "bank_details": {
    "bank_name": "HDFC Bank",
    "account_holder": "Rajesh Kumar",
    "account_number": "XXXX7890",
    "ifsc": "HDFC0001234",
    "verified": true,
    "verified_at": "2026-12-01T10:00:00Z"
  },

  "business_info": {
    "business_name": "Sharma Properties",
    "gstin": "08AAACA1234A1Z5",
    "business_address": "123, MG Road, Jaipur",
    "rera_agent_number": "RJ/RERA/AG/2026/001"
  },

  "mapped_cities": [
    { "id": 1, "name": "Jaipur", "state_code": "RJ", "mapped_since": "2026-12-01T10:00:00Z" },
    { "id": 2, "name": "Delhi", "state_code": "DL", "mapped_since": "2026-12-01T10:00:00Z" }
  ],

  "approved_at": "2026-12-01T10:00:00Z",

  "actions_available": {
    "can_edit_basic_info": true,
    "can_change_email": true,
    "can_change_mobile": true,
    "can_edit_business_info": true,
    "can_edit_bank_details": true,
    "can_reupload_kyc": false,
    "can_customize_referral_code": true,
    "can_edit_pan": false,
    "can_edit_category": false,
    "can_edit_partner_code": false,
    "can_change_city_mapping": false
  }
}
Note:

can_reupload_kyc = true only if kyc_status = 'rejected' OR admin requested re-upload

can_customize_referral_code = true only if frequency limit not reached (30 days)

bank_details.account_number masked (XXXX7890)

9.2 PATCH /api/partner/profile/basic — Update Name
Request:

json
{
  "name": "Rajesh Kumar Sharma"
}
Validation:

name — required, 2–100 chars

On success:

Update partners.name

Audit log

Response

Success (200):

json
{
  "name": "Rajesh Kumar Sharma",
  "updated_at": "2026-12-24T10:00:00Z",
  "message": "Profile updated."
}
9.3 POST /api/partner/profile/email/send-otp — Send OTP to New Email
Request:

json
{
  "new_email": "rajesh.new@example.com"
}
Validation:

new_email — required, valid format

Unique in partners (excluding current partner)

Rate limit: 5 OTP sends per hour

On success:

Generate 6-digit OTP

Store in otp_verifications (entity_type = 'partner', entity_id = partner_id, purpose = 'email_change', identifier = new_email)

Send OTP to new email

Response

Success (200):

json
{
  "message": "OTP sent to rajesh.new@example.com",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-24T10:01:00Z"
}
Errors:

400 — invalid email / duplicate email

429 — rate limit exceeded

9.4 POST /api/partner/profile/email/verify-otp — Verify OTP + Change Email
Request:

json
{
  "new_email": "rajesh.new@example.com",
  "otp": "123456"
}
Validation:

OTP matches + not expired + not used

Max 3 attempts

New email still unique

On success:

Update partners.email = new_email

partners.email_verified = true

Mark OTP as used

Audit log (old email → new email)

Notify old email (optional — security)

Response

Success (200):

json
{
  "email": "rajesh.new@example.com",
  "email_verified": true,
  "message": "Email updated successfully."
}
Errors:

400 — invalid OTP

410 — OTP expired

429 — too many attempts

9.5 POST /api/partner/profile/mobile/send-otp — Send OTP for Mobile Change
Request:

json
{
  "new_mobile": "9876543211"
}
Validation:

new_mobile — required, 10 digits, India format

Unique in partners (excluding current partner)

Rate limit: 5 OTP sends per hour

On success:

Generate 6-digit OTP

Send OTP to current email (no SMS service Phase 1)

Response

Success (200):

json
{
  "message": "OTP sent to your current email (rajesh@example.com)",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-24T10:01:00Z"
}
Note: OTP is sent to current email (not mobile) since SMS gateway not configured in Phase 1.

9.6 POST /api/partner/profile/mobile/verify-otp — Verify OTP + Change Mobile
Request:

json
{
  "new_mobile": "9876543211",
  "otp": "123456"
}
On success:

Update partners.mobile = new_mobile

partners.mobile_verified = true

Audit log

Response

Success (200):

json
{
  "mobile": "9876543211",
  "mobile_verified": true,
  "message": "Mobile updated successfully."
}
9.7 PATCH /api/partner/profile/business — Update Business Info
Only for category = 'professional'

Request:

json
{
  "business_name": "Sharma Properties Pvt Ltd",
  "gstin": "08AAACA1234A1Z5",
  "business_address": "456, New Road, Jaipur",
  "rera_agent_number": "RJ/RERA/AG/2026/001"
}
Validation:

business_name — optional, 2–200 chars

gstin — optional, 15 chars, valid format

business_address — optional, max 500 chars

rera_agent_number — optional, max 50 chars

Only allowed if category = 'professional' → else 403 "Business info only for professional partners"

On success:

Update partners fields

Audit log

Success (200):

json
{
  "business_name": "Sharma Properties Pvt Ltd",
  "gstin": "08AAACA1234A1Z5",
  "business_address": "456, New Road, Jaipur",
  "rera_agent_number": "RJ/RERA/AG/2026/001",
  "updated_at": "2026-12-24T10:00:00Z",
  "message": "Business info updated."
}
9.8 PATCH /api/partner/profile/bank — Update Bank Details
Request:

json
{
  "bank_name": "HDFC Bank",
  "account_holder": "Rajesh Kumar",
  "account_number": "1234567890",
  "ifsc": "HDFC0001234"
}
Validation:

All bank fields required if any change

account_number — 9–18 digits

ifsc — 11 chars, format ^[A-Z]{4}0[A-Z0-9]{6}$

bank_name — 2–100 chars

account_holder — 2–100 chars

On success:

Update partners bank fields

Set bank_verified = false (flagged for Super Admin re-verify)

Audit log

Notify Super Admin to verify

Response

Success (200):

json
{
  "bank_details": {
    "bank_name": "HDFC Bank",
    "account_holder": "Rajesh Kumar",
    "account_number": "XXXX7890",
    "ifsc": "HDFC0001234",
    "verified": false
  },
  "message": "Bank details updated. Re-verification required before next payout.",
  "warning": "Super Admin will verify your bank details. Until then, payout requests will be blocked."
}
Important: When bank_verified = false, payout request from PP-06 is blocked with message "Bank details pending verification."

9.9 POST /api/partner/profile/kyc/:docType/reupload — Re-upload KYC Doc
Allowed only if:

kyc_status = 'rejected' OR

Admin explicitly requested re-upload (via notification)

Path param :docType:

pan_card

aadhaar_id

business_proof

rera_cert

Request: multipart/form-data

text
file: <PDF/JPG/PNG, max 5 MB>
Validation:

File required

Max 5 MB

PDF/JPG/PNG

Allowed only if re-upload permitted

On success:

Upload to S3

Update partners.kyc_documents (replace URL for that doc type)

Set kyc_status = 'pending' (back to review queue)

Audit log

Notify Super Admin to re-review

Response

Success (200):

json
{
  "doc_type": "pan_card",
  "doc_url": "https://s3.../pan-new.jpg",
  "kyc_status": "pending",
  "message": "Document uploaded. Pending Admin review."
}
Errors:

403 — re-upload not allowed (KYC already verified / not requested)

400 — invalid file

9.10 GET /api/partner/profile/kyc/:docType/download — Download KYC Doc
Validation:

Partner owns the doc

Doc exists

Response: Signed URL (5 min expiry) or direct download

json
{
  "signed_url": "https://s3.../pan.jpg?X-Amz-Signature=...&expires=300",
  "expires_in": 300,
  "file_name": "pan.jpg"
}
9.11 GET /api/partner/profile/referral-code/check?code=NEWCODE — Check Availability
Query params:

code — required, 6–12 chars, uppercase alphanumeric

Validation:

Format valid

Not same as current referral code

Response:

json
{
  "code": "NEWCODE",
  "available": true,
  "message": "Code is available"
}
Or:

json
{
  "code": "NEWCODE",
  "available": false,
  "message": "Code is already taken"
}
9.12 PATCH /api/partner/profile/referral-code — Update Referral Code
Request:

json
{
  "new_referral_code": "NEWCODE"
}
Validation:

Format: 6–12 chars, uppercase alphanumeric

Unique across all partners

Not same as current

Frequency: once per 30 days (configurable via settings.referral_code_change_frequency_days)

Check referral_code_next_change_allowed_at ≤ NOW()

On success:

Update partners.referral_code

referral_code_changed_at = NOW()

referral_code_next_change_allowed_at = NOW() + 30 days

Audit log

Response

Success (200):

json
{
  "referral_code": "NEWCODE",
  "share_link": "https://app.company.com?ref=NEWCODE",
  "changed_at": "2026-12-24T10:00:00Z",
  "next_change_allowed_at": "2027-01-23T10:00:00Z",
  "message": "Referral code updated."
}
Errors:

400 — invalid format

409 — code already taken

429 — frequency limit reached:

json
{
  "error": "frequency_limit",
  "message": "Referral code can only be changed once every 30 days.",
  "next_change_allowed_at": "2027-01-23T10:00:00Z"
}
9.13 POST /api/partner/profile/resend-verification — Resend Verification
Request:

json
{
  "type": "email"  // or "mobile"
}
On success:

Send verification OTP to email/mobile

Response

10. FRONTEND SCREENS
Screen 1: Profile Page
URL: /partner/profile

text
┌──────────────────────────────────────────────────────────────┐
│  My Profile · Sharma Properties                              │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Partner Code        │ PART0001 🔒                    │    │
│  │ Category            │ Professional 🔒                │    │
│  │ Name                │ Rajesh Kumar     [Edit]        │    │
│  │ Email               │ rajesh@example.com ✅ [Change] │    │
│  │ Mobile              │ 9876543210 ✅       [Change]   │    │
│  │ Status              │ 🟢 Approved                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BUSINESS INFO (Professional)                                 │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Business Name       │ Sharma Properties  [Edit]      │    │
│  │ GSTIN               │ 08AAACA1234A1Z5                │    │
│  │ Business Address    │ 123, MG Road, Jaipur           │    │
│  │ RERA Agent Number   │ RJ/RERA/AG/2026/001            │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BANK DETAILS                                                 │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Bank                │ HDFC Bank              [Edit]  │    │
│  │ Account Holder      │ Rajesh Kumar                   │    │
│  │ Account Number      │ XXXX7890                       │    │
│  │ IFSC                │ HDFC0001234                    │    │
│  │ Verified            │ ✅ Verified                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  KYC DOCUMENTS                                                │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ PAN                 │ AAACA1234A 🔒                  │    │
│  │ PAN Verified        │ ✅                             │    │
│  │ KYC Status          │ ✅ Verified                    │    │
│  │ Documents           │                                │    │
│  │ • PAN Card          │ [View] [Download]              │    │
│  │ • Aadhaar/ID        │ [View] [Download]              │    │
│  │ • Business Proof    │ [View] [Download]              │    │
│  │ • RERA Cert         │ [View] [Download]              │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  REFERRAL CODE                                                │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Referral Code       │ RAJESH10               [Copy]  │    │
│  │ Share Link          │ app.company.com?ref=RAJESH10[Copy]│  │
│  │ Last Changed        │ Dec 1, 2026                    │    │
│  │ Next Change         │ Dec 31, 2026                   │    │
│  │ [Customize Referral Code]                            │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  MAPPED CITIES (Read-only)                                    │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ • Jaipur (RJ) · Since Dec 1, 2026                     │    │
│  │ • Delhi (DL) · Since Dec 1, 2026                      │    │
│  │ ℹ️ City mapping managed by Super Admin                │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Features:

All sections visible

Edit buttons per editable section

Locked indicators (🔒) for non-editable fields

View/Download for KYC docs

Copy buttons for referral code + share link

Screen 2: Basic Info Edit Modal
text
┌──────────────────────────────────────┐
│  Edit Basic Info                 ✕  │
├──────────────────────────────────────┤
│  Name * [Rajesh Kumar Sharma____]    │
│                                      │
│  [Cancel]  [Save Changes]            │
└──────────────────────────────────────┘
Screen 3: Change Email Modal
Step 1:

text
┌──────────────────────────────────────┐
│  Change Email                    ✕  │
├──────────────────────────────────────┤
│  Current Email: rajesh@example.com   │
│                                      │
│  New Email *                          │
│  [rajesh.new@example.com___________] │
│                                      │
│  [Send OTP]                          │
└──────────────────────────────────────┘
Step 2:

text
┌──────────────────────────────────────┐
│  Verify Email                    ✕  │
├──────────────────────────────────────┤
│  OTP sent to: rajesh.new@example.com │
│                                      │
│  Enter 6-digit OTP *                 │
│  [ ] [ ] [ ] [ ] [ ] [ ]             │
│                                      │
│  Resend in 45s                       │
│                                      │
│  [Back]  [Verify & Change]           │
└──────────────────────────────────────┘
Screen 4: Change Mobile Modal
Same as email flow — OTP sent to current email:

text
┌──────────────────────────────────────┐
│  Change Mobile                   ✕  │
├──────────────────────────────────────┤
│  Current Mobile: 9876543210           │
│                                      │
│  New Mobile *                         │
│  [9876543211_______________________] │
│                                      │
│  ℹ️ OTP will be sent to your email    │
│  rajesh@example.com                   │
│                                      │
│  [Send OTP]                          │
└──────────────────────────────────────┘
Screen 5: Business Info Edit Modal
text
┌──────────────────────────────────────┐
│  Edit Business Info              ✕  │
├──────────────────────────────────────┤
│  Business Name *                      │
│  [Sharma Properties Pvt Ltd________] │
│                                      │
│  GSTIN                                │
│  [08AAACA1234A1Z5__________________] │
│                                      │
│  Business Address                     │
│  [456, New Road, Jaipur____________] │
│  [________________________________]  │
│                                      │
│  RERA Agent Number                    │
│  [RJ/RERA/AG/2026/001______________] │
│                                      │
│  [Cancel]  [Save Changes]            │
└──────────────────────────────────────┘
Screen 6: Bank Details Edit Modal
text
┌──────────────────────────────────────┐
│  Edit Bank Details               ✕  │
├──────────────────────────────────────┤
│  Bank Name *                          │
│  [HDFC Bank________________________] │
│                                      │
│  Account Holder Name *                │
│  [Rajesh Kumar____________________]  │
│                                      │
│  Account Number *                     │
│  [1234567890______________________]  │
│                                      │
│  IFSC *                               │
│  [HDFC0001234_____________________]  │
│                                      │
│  ⚠️ Changing bank details will        │
│  require re-verification by Super     │
│  Admin. Payout requests will be       │
│  blocked until verified.              │
│                                      │
│  [Cancel]  [Save Changes]            │
└──────────────────────────────────────┘
Screen 7: KYC Re-upload Modal
text
┌──────────────────────────────────────┐
│  Re-upload PAN Card              ✕  │
├──────────────────────────────────────┤
│  Upload new PAN Card image            │
│                                      │
│  ┌──────────────────────────────┐    │
│  │  Drag & drop file here       │    │
│  │  or [Choose File]            │    │
│  └──────────────────────────────┘    │
│                                      │
│  PDF/JPG/PNG · Max 5 MB              │
│                                      │
│  [Cancel]  [Upload]                  │
└──────────────────────────────────────┘
Screen 8: Referral Code Customize Modal
text
┌──────────────────────────────────────┐
│  Customize Referral Code         ✕  │
├──────────────────────────────────────┤
│  Current Code: RAJESH10               │
│                                      │
│  New Referral Code *                  │
│  [NEWCODE________] [Check Avail.]     │
│                                      │
│  ✅ Code is available                 │
│                                      │
│  Format: 6-12 chars, uppercase        │
│  Next change allowed: Dec 31, 2026    │
│                                      │
│  [Cancel]  [Update]                  │
└──────────────────────────────────────┘
Live availability check:

On "Check Availability" click → API call

Shows ✅ Available / ❌ Taken

"Update" button enabled only if available

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-scoped to own partner	Backend middleware
BR-2	Partner code locked	No edit endpoint
BR-3	Category locked	No edit endpoint
BR-4	PAN locked	No edit endpoint
BR-5	Name editable directly	PATCH /basic
BR-6	Email change requires OTP re-verify	OTP flow
BR-7	Mobile change requires OTP re-verify (via email)	OTP flow
BR-8	Email unique globally	Validation
BR-9	Mobile unique globally	Validation
BR-10	Bank change → bank_verified = false	Backend
BR-11	Bank re-verify needed before payout	Payout request blocked (PP-06)
BR-12	Business info editable only for professional	Backend check
BR-13	Business info editable directly	No re-verify
BR-14	KYC docs re-upload only if rejected/requested	Backend check
BR-15	KYC status read-only	No edit endpoint
BR-16	Referral code customizable	PATCH /referral-code
BR-17	Referral code format: 6-12 chars uppercase	Validation
BR-18	Referral code unique	Validation
BR-19	Referral code change frequency: 30 days	Backend check
BR-20	City mapping read-only	No edit endpoint
BR-21	Profile changes logged	audit_logs
BR-22	OTP rate limit: 5/hour	Backend
BR-23	OTP expiry: 10 min	Backend
BR-24	OTP max 3 attempts	Backend
BR-25	Resend cooldown: 60s	Backend
BR-26	Bank account masked in response	Backend
BR-27	PAN full in detail (partner owns it)	Backend
BR-28	No delete account	No DELETE endpoint
BR-29	Cross-partner access blocked (403)	Backend scope
BR-30	Views not logged (except docs download)	No log on read
12. AUDIT LOG EVENTS
Event	entity_type	action
Basic info updated	partner	update
Email changed	partner	email_change
Mobile changed	partner	mobile_change
Business info updated	partner	update
Bank details updated	partner	bank_update
KYC doc re-uploaded	partner	kyc_reupload
Referral code changed	partner	referral_code_change
KYC doc downloaded	partner	kyc_download
Profile viewed	❌	Not logged
Note: KYC doc download logged (sensitive document access).

13. UI STATES
Loading states
Profile skeleton

Modal loading

OTP send spinner

Availability check spinner

KYC upload spinner

Empty states
State	Display
No business info (professional)	"Add business info" CTA
No bank details	"Add bank details" CTA
No KYC docs	"Upload KYC documents" CTA
No referral code	(should never happen — always exists)
No mapped cities	"No cities mapped. Contact Super Admin."
Error states
API error → toast + retry

Validation error → inline

OTP expired → "OTP expired. Resend."

OTP invalid → inline

Rate limit → toast with cooldown

Bank re-verify warning → show in modal

Referral code taken → inline

Referral frequency limit → toast with next date

Success states
Basic info updated → toast "Profile updated"

Email changed → toast "Email updated"

Mobile changed → toast "Mobile updated"

Business info updated → toast "Business info updated"

Bank details updated → toast "Bank details updated. Re-verification required."

KYC re-uploaded → toast "Document uploaded. Pending review."

Referral code updated → toast "Referral code updated"

Copy code/link → toast "Copied!"

14. ACCEPTANCE CRITERIA
Profile View
□ Profile page loads with all sections
□ Basic info shown (name, email, mobile, partner code, category, status)
□ Business info shown (professional only)
□ Bank details shown (account number masked)
□ KYC docs shown with view/download buttons
□ Referral code shown with copy buttons
□ Mapped cities shown (read-only)
□ Locked fields show lock icon (🔒)
□ Edit buttons shown for editable sections
□ Verified badges shown (email, mobile, bank, KYC)
Basic Info Edit
□ Edit modal opens
□ Name editable
□ Save → updates + toast
□ Audit log created
Email Change
□ Change email modal opens
□ New email validated (format + unique)
□ Send OTP → OTP sent to new email
□ OTP verification works
□ Email updated on success
□ Old email notified (optional)
□ Rate limit enforced (5/hour)
Mobile Change
□ Change mobile modal opens
□ New mobile validated (10 digits + unique)
□ Send OTP → OTP sent to current email
□ OTP verification works
□ Mobile updated on success
Business Info Edit
□ Edit modal opens (professional only)
□ Individual partners see "not applicable" message
□ All business fields editable
□ Save → updates + toast
Bank Details Edit
□ Edit modal opens
□ All fields editable
□ Warning shown ("re-verification required")
□ Save → bank_verified = false
□ Toast: "Bank details updated. Re-verification required."
□ Payout request blocked until re-verified
□ Audit log created
KYC Re-upload
□ Re-upload button shown only if kyc_status = 'rejected' or admin requested
□ File upload works (PDF/JPG/PNG, max 5 MB)
□ Success → kyc_status = 'pending'
□ Toast: "Document uploaded. Pending review."
□ When KYC verified → no re-upload button
Referral Code
□ Check availability works (API call)
□ Format validation (6-12 chars, uppercase)
□ Update → referral code changed
□ Frequency limit enforced (30 days)
□ Copy code + copy link work (toast)
□ Next change date shown
Security
□ PAN locked (no edit)
□ Category locked (no edit)
□ Partner code locked (no edit)
□ City mapping read-only
□ Cross-partner access blocked (403)
□ Bank account masked in view
□ OTP rate limited
General
□ Data auto-scoped to own partner
□ Profile changes logged
□ KYC downloads logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No delete account button
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/partner/profile — full profile (all sections)
□ PATCH /api/partner/profile/basic — update name
□ POST /api/partner/profile/email/send-otp — OTP to new email
□ POST /api/partner/profile/email/verify-otp — verify + change email
□ POST /api/partner/profile/mobile/send-otp — OTP to current email
□ POST /api/partner/profile/mobile/verify-otp — verify + change mobile
□ PATCH /api/partner/profile/business — business info (professional)
□ PATCH /api/partner/profile/bank — bank details (flag verify)
□ POST /api/partner/profile/kyc/:docType/reupload — KYC doc upload
□ GET /api/partner/profile/kyc/:docType/download — KYC doc download
□ GET /api/partner/profile/referral-code/check — availability check
□ PATCH /api/partner/profile/referral-code — update referral code
□ POST /api/partner/profile/resend-verification — resend OTP
□ Partner scope middleware
□ Email/mobile uniqueness check
□ OTP generation + validation (email/mobile)
□ OTP rate limit (5/hour)
□ Bank verification flag on change
□ KYC re-upload permission check
□ Referral code format + uniqueness + frequency check
□ Business info category check
□ Audit log integration (all writes + KYC downloads)
□ Notification to Super Admin (bank re-verify, KYC re-upload)
□ S3 upload/signed URL helpers
□ Cross-partner block check
Frontend
□ Profile page (all sections)
□ Basic info section + edit modal
□ Email change flow (2-step modal)
□ Mobile change flow (2-step modal)
□ Business info section + edit modal (professional only)
□ Bank details section + edit modal
□ KYC documents section (view/download)
□ KYC re-upload modal (conditional)
□ Referral code section + copy buttons
□ Referral code customize modal (with availability check)
□ Mapped cities section (read-only)
□ Locked field indicators (🔒)
□ Verified badges
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-PP-07

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-07-Partner-Profile.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-scoped to own partner |
| **Edit scope** | Self-edit only |
| **Name edit** | Direct save (no re-verify) |
| **Email change** | OTP re-verify (to new email) |
| **Mobile change** | OTP re-verify (to current email — no SMS) |
| **Bank change** | Flag for Super Admin re-verify |
| **PAN** | 🔒 Locked |
| **Category** | 🔒 Locked |
| **Partner code** | 🔒 Locked |
| **Referral code** | ✅ Customizable (6-12 chars, 30-day frequency) |
| **Business info** | Professional only, direct edit |
| **KYC docs** | View + re-upload only if rejected |
| **KYC status** | Read-only |
| **City mapping** | 🔒 Read-only |
| **Profile picture** | Phase 2 |
| **Delete account** | ❌ Not allowed |

---
