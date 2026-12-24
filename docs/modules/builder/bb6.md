# RESPONSIBILITY-BB-06 — My Profile (Builder Portal)

**Sequence:** BB-06 (Builder Portal #6)  
**Role:** Builder (external — single login)  
**Depends on:** #1 Auth, #7 Builder Onboarding, BB-02 Projects  
**Blocks:** Builder's own company profile management

---

## 1. OVERVIEW

Builder apna **company profile** dekh sakta hai + **limited edit** kar sakta hai. Company info, contact details, agreement document, mapped cities — sab visible. Sensitive fields (GSTIN, PAN, login email) change karne par **re-verification** required hai.

**Core principle:**
- **Auto-scoped to own builder** (`builders.id = currentUser.builder_id`)
- **Self-edit only** — builder edits own profile
- **Re-verify on login email change** — OTP flow
- **GSTIN/PAN locked** — compliance data (contact Super Admin)
- **Builder code locked** — system-generated
- **Agreement document** — view/download only (uploaded by Super Admin)
- **Mapped cities** — read-only (Super Admin manages)
- **2FA mandatory** — already enabled (BB-07 Security)
- **Single login** — no team members

**What Builder does:**
- View own company profile (all sections)
- Edit company info (name, type, RERA, contacts)
- Change login email (OTP re-verify)
- Change contact email / mobile (direct edit)
- View/download agreement document
- View mapped cities (read-only)
- View builder code + status

**What Builder does NOT do:**
- Change GSTIN (locked)
- Change PAN (locked)
- Change builder code (locked)
- Change approval status (Super Admin only)
- Change city mapping (Super Admin only)
- Upload/edit agreement document (Super Admin only)
- Delete account
- View other builders' profiles
- Change password — BB-07 Security
- 2FA management — BB-07 Security
- Session management — BB-07 Security

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Builder login
- [ ] #7 Builder Onboarding complete — builder active + 2FA enabled
- [ ] Phase 1 base tables: `builders`, `builder_city_mappings`, `cities`, `otp_verifications`, `audit_logs`
- [ ] `builders` table has: `builder_code`, `name`, `type`, `gstin`, `pan`, `rera_number`, `authorized_contact`, `contact_mobile`, `contact_email`, `login_email`, `password_hash`, `agreement_document_url`, `agreement_signed_at`, `status`, `twofa_enabled`, `email_verified_at`, `last_login_at`
- [ ] Email OTP infra configured (from #1)
- [ ] Audit log integration

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-scoped to own builder** |
| D-2 | Edit scope | **Self-edit only** |
| D-3 | Company name edit | **Allowed** — direct save |
| D-4 | Builder type edit | **Allowed** — direct save |
| D-5 | GSTIN | **🔒 Locked** — compliance data (contact Super Admin) |
| D-6 | PAN | **🔒 Locked** — compliance data (contact Super Admin) |
| D-7 | RERA number | **Allowed** — direct save |
| D-8 | Authorized contact | **Allowed** — direct save |
| D-9 | Contact mobile | **Allowed** — direct save |
| D-10 | Contact email | **Allowed** — direct save |
| D-11 | Login email | **⚠️ OTP re-verify** — new email OTP |
| D-12 | Builder code | **🔒 Locked** — system-generated |
| D-13 | Status | **🔒 Locked** — Super Admin controlled |
| D-14 | Agreement document | **View/download** — upload by Super Admin only |
| D-15 | Mapped cities | **🔒 Read-only** — Super Admin manages |
| D-16 | Login email uniqueness | **Unique globally** |
| D-17 | Contact email uniqueness | **Not unique** (can be same as login email) |
| D-18 | OTP rate limit | **5 per hour** (for login email change) |
| D-19 | Audit log | Profile changes logged |
| D-20 | Delete account | **❌ Not allowed** |
| D-21 | Profile picture | **❌ Phase 2** |
| D-22 | Resend verification | **Allowed** for email |
| D-23 | Address field | **Not in schema** — Phase 2 (add if needed) |
| D-24 | Multiple contacts | **❌ Single authorized contact** (Phase 1) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Profile view** — all sections (company, contacts, agreement, cities)
- **Company info edit** — name, type, RERA
- **Contact edit** — authorized contact, contact mobile, contact email
- **Login email change** — with OTP re-verify
- **Agreement document** — view/download (signed URL)
- **Mapped cities** — read-only list
- **Builder code + status** — display
- **Audit log** — profile changes

### ❌ OUT OF SCOPE

- GSTIN change — locked (contact Super Admin)
- PAN change — locked (contact Super Admin)
- Builder code change — locked
- Status change — Super Admin only
- City mapping change — Super Admin only
- Agreement upload/edit — Super Admin only
- Delete account — not allowed
- Profile picture upload — Phase 2
- Multiple authorized contacts — Phase 2
- Change password — BB-07 Security
- 2FA management — BB-07 Security
- Session management — BB-07 Security
- View other builders' profiles

---

## 5. PROFILE SECTIONS

### Section 1: Company Info

| Field | Type | Editable | Notes |
|---|---|---|---|
| Builder Code | Text | 🔒 Locked | `BLD0001` — system-generated |
| Company Name | Text | ✅ Editable | 2–200 chars |
| Builder Type | Dropdown | ✅ Editable | national / regional / local |
| GSTIN | Text | 🔒 Locked | `08AAACA1234A1Z5` |
| PAN | Text | 🔒 Locked | `AAACA1234A` |
| RERA Number | Text | ✅ Editable | Optional, max 50 chars |
| Status | Badge | 🔒 Locked | 🟢 Active / ⚠️ Suspended / 🔴 Deactivated |
| Onboarded At | Timestamp | 🔒 Read-only | — |

### Section 2: Contact Details

| Field | Type | Editable | Notes |
|---|---|---|---|
| Authorized Contact | Text | ✅ Editable | 2–100 chars |
| Contact Mobile | Text | ✅ Editable | 10 digits, India format |
| Contact Email | Email | ✅ Editable | Valid format — not unique |
| Login Email | Email | ⚠️ OTP re-verify | Unique globally — needs OTP |
| Login Email Verified | Badge | 🔒 Read-only | ✅ / ⚠️ Pending |

### Section 3: Agreement Document

| Field | Type | Editable | Notes |
|---|---|---|---|
| Agreement Document | File | 🔒 View/Download | Uploaded by Super Admin |
| Agreement Signed At | Timestamp | 🔒 Read-only | — |
| Upload Status | Badge | 🔒 Read-only | ✅ Uploaded / ⚠️ Not uploaded |

**Note:** Builder cannot upload/edit agreement. Contact Super Admin for updates.

### Section 4: Mapped Cities (Read-only)

| Field | Type | Editable |
|---|---|---|
| Mapped Cities | List | 🔒 Locked (Super Admin only) |
| Mapped Since | Timestamp | 🔒 Read-only |

### Section 5: Security Summary (Link to BB-07)

| Field | Value |
|---|---|
| 2FA Status | ✅ Enabled (mandatory) |
| Last Password Change | Timestamp |
| Last Login | Timestamp + IP |

**Note:** "Manage Security →" link → BB-07 Security page.

---

## 6. EDIT FLOWS

### Flow 1: Company Info Edit (Name, Type, RERA)

**Simple edit — no re-verify:**
Click "Edit Company Info" → modal opens

Update name / type / rera_number

Click "Save"

PATCH /api/builder/profile/company

Success → toast "Company info updated"

Audit log

text

**Editable fields:**
- `name` — 2–200 chars
- `type` — national / regional / local
- `rera_number` — optional, max 50 chars

**Locked fields (shown read-only):**
- `gstin`, `pan`, `builder_code`, `status`

### Flow 2: Contact Details Edit (Direct)

**Simple edit — no re-verify:**
Click "Edit Contact Details" → modal opens

Update authorized_contact / contact_mobile / contact_email

Click "Save"

PATCH /api/builder/profile/contacts

Success → toast "Contact details updated"

Audit log

text

**Validation:**
- `authorized_contact` — required, 2–100 chars
- `contact_mobile` — required, 10 digits, India format
- `contact_email` — required, valid format (not unique)

### Flow 3: Login Email Change (with OTP re-verify)

**Two-step verification:**
Click "Change Login Email" → modal opens

Enter new login email

Click "Send OTP" → POST /api/builder/profile/login-email/send-otp

Sends 6-digit OTP to new email

Enter OTP → click "Verify & Change"

POST /api/builder/profile/login-email/verify-otp

Success → login_email updated, email_verified_at = NOW()

Toast: "Login email updated successfully"

Audit log

text

**Validation:**
- New email unique globally (excluding own)
- OTP expires 10 min
- Max 3 attempts per OTP
- Resend cooldown 60s
- Rate limit: 5 OTP sends per hour

---

## 7. DATABASE SCHEMA

### Existing table (from #7 — no changes needed)

```sql
-- builders (exists from #7)
-- builder_city_mappings (exists from #7)
-- cities (exists)
-- otp_verifications (exists from #1)
-- audit_logs (exists from #15)
builders — key columns
sql
-- Identity
id, builder_code (unique, locked), name, type (national|regional|local)

-- Compliance
gstin, pan, rera_number

-- Contact
authorized_contact, contact_mobile, contact_email,
login_email (unique, re-verify on change),
email_verified_at, last_login_at, last_login_ip,
failed_login_attempts, locked_until

-- Agreement
agreement_document_url, agreement_signed_at

-- Security
password_hash, twofa_enabled, twofa_secret, password_changed_at

-- Status
status (pending_setup|active|suspended|deactivated|deleted),
onboarded_by, created_at, updated_at, deleted_at, deleted_by
Query for profile
sql
SELECT
    b.id, b.builder_code, b.name, b.type,
    b.gstin, b.pan, b.rera_number,
    b.authorized_contact, b.contact_mobile, b.contact_email,
    b.login_email, b.email_verified_at,
    b.agreement_document_url, b.agreement_signed_at,
    b.status, b.twofa_enabled, b.password_changed_at,
    b.last_login_at, b.last_login_ip,
    b.created_at,
    u.first_name || ' ' || u.last_name AS onboarded_by_name
FROM builders b
LEFT JOIN users u ON u.id = b.onboarded_by
WHERE b.id = :builderId
  AND b.deleted_at IS NULL;
Query for mapped cities
sql
SELECT
    c.id, c.name AS city_name, c.state AS state_name,
    bcm.created_at AS mapped_since
FROM builder_city_mappings bcm
JOIN cities c ON c.id = bcm.city_id
WHERE bcm.builder_id = :builderId
  AND bcm.status = 'active'
ORDER BY c.name;
8. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/builder/profile	Full profile (all sections)
2	PATCH	/api/builder/profile/company	Update name, type, RERA
3	PATCH	/api/builder/profile/contacts	Update authorized contact, contact mobile, contact email
4	POST	/api/builder/profile/login-email/send-otp	Send OTP to new login email
5	POST	/api/builder/profile/login-email/verify-otp	Verify OTP + change login email
6	GET	/api/builder/profile/agreement/download	Get signed URL for agreement
7	GET	/api/builder/profile/mapped-cities	List mapped cities
8	POST	/api/builder/profile/resend-verification	Resend login email verification
Note: No delete endpoint. No GSTIN/PAN edit endpoints. No status edit endpoints.

9. API DETAILS
9.1 GET /api/builder/profile — Full Profile
Role scoping: Builder's own profile (builders.id = currentUser.builder_id)

Response:

json
{
  "id": 1,
  "builder_code": "BLD0001",
  "name": "ABC Developers",
  "type": "national",
  "type_display": "National",
  "gstin": "08AAACA1234A1Z5",
  "pan": "AAACA1234A",
  "rera_number": "RJ/RERA/2026/001",

  "authorized_contact": "Mr. Sharma",
  "contact_mobile": "9876543210",
  "contact_email": "info@abcdev.com",
  "login_email": "sharma@abcdev.com",
  "email_verified_at": "2026-12-01T11:00:00Z",

  "status": "active",
  "status_display": "Active",
  "twofa_enabled": true,

  "agreement": {
    "document_url": "https://s3.../agreement.pdf",
    "signed_at": "2026-12-05T10:00:00Z",
    "uploaded": true
  },

  "mapped_cities": [
    { "id": 1, "name": "Jaipur", "state_code": "RJ", "mapped_since": "2026-12-01T10:00:00Z" },
    { "id": 2, "name": "Delhi", "state_code": "DL", "mapped_since": "2026-12-01T10:00:00Z" }
  ],

  "security_summary": {
    "twofa_enabled": true,
    "password_last_changed_at": "2026-12-01T10:00:00Z",
    "last_login_at": "2026-12-24T09:00:00Z",
    "last_login_ip": "1.2.3.4"
  },

  "onboarded_by": { "id": 1, "name": "Super Admin" },
  "created_at": "2026-12-01T10:00:00Z",
  "updated_at": "2026-12-20T09:00:00Z",

  "actions_available": {
    "can_edit_company_info": true,
    "can_edit_contacts": true,
    "can_change_login_email": true,
    "can_download_agreement": true,
    "can_edit_gstin": false,
    "can_edit_pan": false,
    "can_edit_builder_code": false,
    "can_edit_status": false,
    "can_change_city_mapping": false
  }
}
9.2 PATCH /api/builder/profile/company — Update Company Info
Request:

json
{
  "name": "ABC Developers Pvt Ltd",
  "type": "national",
  "rera_number": "RJ/RERA/2026/001"
}
Validation:

name — required, 2–200 chars

type — required, national / regional / local

rera_number — optional, max 50 chars

Cannot edit: gstin, pan, builder_code, status (backend rejects if included)

On success:

Update builders row

Audit log

Success (200):

json
{
  "id": 1,
  "name": "ABC Developers Pvt Ltd",
  "type": "national",
  "type_display": "National",
  "rera_number": "RJ/RERA/2026/001",
  "updated_at": "2026-12-24T10:00:00Z",
  "message": "Company info updated."
}
Error (400) — locked field attempted:

json
{
  "error": "locked_field",
  "message": "Cannot edit locked fields: gstin, pan. Contact Super Admin for changes.",
  "locked_fields": ["gstin", "pan"]
}
9.3 PATCH /api/builder/profile/contacts — Update Contact Details
Request:

json
{
  "authorized_contact": "Mr. Sharma",
  "contact_mobile": "9876543210",
  "contact_email": "info@abcdev.com"
}
Validation:

authorized_contact — required, 2–100 chars

contact_mobile — required, 10 digits, India format

contact_email — required, valid format (not unique)

Cannot edit: login_email (separate flow with OTP)

On success:

Update builders row

Audit log

Success (200):

json
{
  "authorized_contact": "Mr. Sharma",
  "contact_mobile": "9876543210",
  "contact_email": "info@abcdev.com",
  "updated_at": "2026-12-24T10:00:00Z",
  "message": "Contact details updated."
}
9.4 POST /api/builder/profile/login-email/send-otp — Send OTP to New Login Email
Request:

json
{
  "new_login_email": "new.sharma@abcdev.com"
}
Validation:

new_login_email — required, valid format

Unique in builders (excluding current builder)

Rate limit: 5 OTP sends per hour

On success:

Generate 6-digit OTP

Store in otp_verifications (entity_type = 'builder', entity_id = builder_id, purpose = 'login_email_change', identifier = new_email)

Send OTP to new email

Response

Success (200):

json
{
  "message": "OTP sent to new.sharma@abcdev.com",
  "expires_in_seconds": 600,
  "next_resend_at": "2026-12-24T10:01:00Z"
}
Errors:

400 — invalid email / duplicate email

429 — rate limit exceeded

9.5 POST /api/builder/profile/login-email/verify-otp — Verify OTP + Change Login Email
Request:

json
{
  "new_login_email": "new.sharma@abcdev.com",
  "otp": "123456"
}
Validation:

OTP matches + not expired + not used

Max 3 attempts

New email still unique

On success:

Update builders.login_email = new_login_email

builders.email_verified_at = NOW()

Mark OTP as used

Audit log

Notify old email (optional — security)

Response

Success (200):

json
{
  "login_email": "new.sharma@abcdev.com",
  "email_verified_at": "2026-12-24T10:00:00Z",
  "message": "Login email updated successfully."
}
Errors:

400 — invalid OTP

410 — OTP expired

429 — too many attempts

9.6 GET /api/builder/profile/agreement/download — Download Agreement
Validation:

Agreement exists (agreement_document_url not null)

Response: Signed URL (5 min expiry)

json
{
  "signed_url": "https://s3.../agreement.pdf?X-Amz-Signature=...&expires=300",
  "expires_in": 300,
  "file_name": "agreement.pdf",
  "uploaded_at": "2026-12-05T10:00:00Z"
}
Error (404):

json
{
  "error": "no_agreement",
  "message": "No agreement document uploaded yet. Contact Super Admin."
}
9.7 GET /api/builder/profile/mapped-cities
Response:

json
{
  "cities": [
    { "id": 1, "name": "Jaipur", "state_code": "RJ", "mapped_since": "2026-12-01T10:00:00Z" },
    { "id": 2, "name": "Delhi", "state_code": "DL", "mapped_since": "2026-12-01T10:00:00Z" }
  ],
  "total": 2
}
9.8 POST /api/builder/profile/resend-verification
Request:

json
{
  "type": "login_email"  // only login_email in builder context
}
On success:

Send verification OTP to login_email (if not verified)

Response

10. FRONTEND SCREENS
Screen 1: Profile Page
URL: /builder/profile

text
┌──────────────────────────────────────────────────────────────┐
│  My Profile · ABC Developers                                 │
├──────────────────────────────────────────────────────────────┤
│  COMPANY INFO                                                 │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Builder Code        │ BLD0001 🔒                     │    │
│  │ Company Name        │ ABC Developers      [Edit]     │    │
│  │ Builder Type        │ National 🔒                    │    │
│  │ GSTIN               │ 08AAACA1234A1Z5 🔒             │    │
│  │ PAN                 │ AAACA1234A 🔒                  │    │
│  │ RERA Number         │ RJ/RERA/2026/001               │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ Onboarded At        │ Dec 1, 2026                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│  [Edit Company Info]                                          │
│                                                               │
│  CONTACT DETAILS                                              │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Authorized Contact  │ Mr. Sharma             [Edit]  │    │
│  │ Contact Mobile      │ 9876543210                     │    │
│  │ Contact Email       │ info@abcdev.com                │    │
│  │ Login Email         │ sharma@abcdev.com ✅   [Change]│    │
│  └─────────────────────┴────────────────────────────────┘    │
│  [Edit Contact Details]                                       │
│                                                               │
│  AGREEMENT DOCUMENT                                           │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 📄 agreement.pdf · Signed Dec 5, 2026                  │    │
│  │ [View] [Download]                                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  MAPPED CITIES (2)                                            │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ • Jaipur (RJ) · Since Dec 1, 2026                     │    │
│  │ • Delhi (DL) · Since Dec 1, 2026                      │    │
│  │ ℹ️ City mapping managed by Super Admin                │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  SECURITY                                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 2FA Status: ✅ Enabled (mandatory)                    │    │
│  │ Last Password Change: Dec 1, 2026                     │    │
│  │ Last Login: Dec 24, 2026 · 9:00 AM · 1.2.3.4         │    │
│  │ [Manage Security →]  (goes to BB-07)                  │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Features:

All sections visible

Edit buttons per editable section

Locked indicators (🔒) for non-editable fields

Agreement view/download buttons

Mapped cities read-only list

Security summary + link to BB-07

Screen 2: Edit Company Info Modal
text
┌──────────────────────────────────────┐
│  Edit Company Info               ✕  │
├──────────────────────────────────────┤
│  Company Name *                       │
│  [ABC Developers Pvt Ltd__________]  │
│                                      │
│  Builder Type *                       │
│  ⦿ National  ○ Regional  ○ Local     │
│                                      │
│  RERA Number                          │
│  [RJ/RERA/2026/001________________] │
│                                      │
│  🔒 Locked fields:                    │
│  • GSTIN: 08AAACA1234A1Z5            │
│  • PAN: AAACA1234A                    │
│  (Contact Super Admin for changes)    │
│                                      │
│  [Cancel]  [Save Changes]            │
└──────────────────────────────────────┘
Screen 3: Edit Contact Details Modal
text
┌──────────────────────────────────────┐
│  Edit Contact Details            ✕  │
├──────────────────────────────────────┤
│  Authorized Contact *                 │
│  [Mr. Sharma_____________________]   │
│                                      │
│  Contact Mobile *                     │
│  [9876543210_____________________]   │
│                                      │
│  Contact Email *                      │
│  [info@abcdev.com________________]   │
│                                      │
│  ℹ️ Login email is changed separately  │
│  with OTP verification.               │
│                                      │
│  [Cancel]  [Save Changes]            │
└──────────────────────────────────────┘
Screen 4: Change Login Email Modal
Step 1:

text
┌──────────────────────────────────────┐
│  Change Login Email              ✕  │
├──────────────────────────────────────┤
│  Current Login Email:                 │
│  sharma@abcdev.com                    │
│                                      │
│  New Login Email *                    │
│  [new.sharma@abcdev.com___________]  │
│                                      │
│  [Send OTP]                          │
└──────────────────────────────────────┘
Step 2:

text
┌──────────────────────────────────────┐
│  Verify Login Email              ✕  │
├──────────────────────────────────────┤
│  OTP sent to: new.sharma@abcdev.com  │
│                                      │
│  Enter 6-digit OTP *                 │
│  [ ] [ ] [ ] [ ] [ ] [ ]             │
│                                      │
│  Resend in 45s                       │
│                                      │
│  [Back]  [Verify & Change]           │
└──────────────────────────────────────┘
Screen 5: Agreement Download
On "Download" click:

Fetch signed URL

Auto-download PDF

Toast: "Agreement downloaded"

On "View" click:

Fetch signed URL

Open in browser PDF viewer (new tab)

Or embed in modal

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-scoped to own builder	Backend middleware
BR-2	Company name editable	PATCH /company
BR-3	Builder type editable	PATCH /company
BR-4	RERA number editable	PATCH /company
BR-5	GSTIN locked	Backend rejects if included
BR-6	PAN locked	Backend rejects if included
BR-7	Builder code locked	No edit endpoint
BR-8	Status locked	No edit endpoint
BR-9	Contact fields editable directly	PATCH /contacts
BR-10	Login email change requires OTP	OTP flow
BR-11	Login email unique globally	Validation
BR-12	Contact email not unique	No uniqueness check
BR-13	OTP rate limit: 5/hour	Backend
BR-14	OTP expiry: 10 min	Backend
BR-15	OTP max 3 attempts	Backend
BR-16	Resend cooldown: 60s	Backend
BR-17	Agreement view/download only	No upload endpoint
BR-18	Agreement signed URL (5 min expiry)	Backend
BR-19	Mapped cities read-only	No edit endpoint
BR-20	City mapping Super Admin only	No endpoint
BR-21	Profile changes audit logged	audit_logs
BR-22	Views not logged	No log on read
BR-23	No delete account	No DELETE endpoint
BR-24	Cross-builder access blocked (403)	Backend scope
BR-25	2FA mandatory — link to BB-07	No 2FA toggle in profile
BR-26	Single login — no team	No team management
BR-27	Agreement missing → 404 on download	Backend
BR-28	Login email old notification (optional)	Backend
12. AUDIT LOG EVENTS
Event	entity_type	action
Company info updated	builder	update
Contact details updated	builder	update
Login email changed	builder	email_change
Agreement downloaded	builder	agreement_download
Profile viewed	❌	Not logged
Note: Agreement download logged (sensitive document access).

13. UI STATES
Loading states
Profile skeleton

Modal loading

OTP send spinner

Agreement download spinner

Empty states
State	Display
No agreement uploaded	"No agreement document uploaded yet. Contact Super Admin."
No RERA number	"No RERA number added" (with edit CTA)
No mapped cities	"No cities mapped yet. Contact Super Admin."
Error states
API error → toast + retry

Validation error → inline

OTP expired → "OTP expired. Resend."

OTP invalid → inline

Rate limit → toast with cooldown

Agreement missing → toast "No agreement uploaded yet"

Locked field attempted → inline / 400

Cross-builder → 403

Success states
Company info updated → toast "Company info updated"

Contact details updated → toast "Contact details updated"

Login email changed → toast "Login email updated successfully"

Agreement downloaded → auto-download + toast

14. ACCEPTANCE CRITERIA
Profile View
□ Profile page loads with all sections
□ Company info shown (name, type, GSTIN, PAN, RERA, code, status)
□ Contact details shown (authorized contact, mobile, contact email, login email)
□ Agreement document shown (if uploaded)
□ Mapped cities shown (read-only)
□ Security summary shown (2FA, last login)
□ Locked fields show 🔒 lock icon
□ Edit buttons shown for editable sections
□ Verified badge shown for login email
Company Info Edit
□ Edit modal opens
□ Name, type, RERA editable
□ GSTIN/PAN shown as locked (read-only)
□ Save → updates + toast
□ Audit log created
□ Locked field attempted → 400
Contact Details Edit
□ Edit modal opens
□ Authorized contact, mobile, contact email editable
□ Validation works (mobile 10 digits, email format)
□ Save → updates + toast
□ Audit log created
Login Email Change
□ Change login email modal opens
□ New email validated (format + unique)
□ Send OTP → OTP sent to new email
□ OTP verification works
□ Login email updated on success
□ Verified badge updates
□ Old email notified (optional)
□ Rate limit enforced (5/hour)
□ OTP expiry handled (10 min)
□ Max 3 attempts enforced
Agreement Document
□ View button works (opens PDF)
□ Download button works (signed URL, auto-download)
□ Download logged to audit
□ No agreement → 404 with message
□ No upload button (Super Admin only)
Mapped Cities
□ List shown (read-only)
□ Info note "managed by Super Admin"
□ No edit buttons
Security
□ GSTIN locked (no edit)
□ PAN locked (no edit)
□ Builder code locked (no edit)
□ Status locked (no edit)
□ City mapping read-only
□ Cross-builder access blocked (403)
□ No delete account button
General
□ Data auto-scoped to own builder
□ Profile changes logged
□ Agreement downloads logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
15. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/builder/profile — full profile (all sections)
□ PATCH /api/builder/profile/company — update name, type, RERA
□ PATCH /api/builder/profile/contacts — update contact fields
□ POST /api/builder/profile/login-email/send-otp — OTP to new login email
□ POST /api/builder/profile/login-email/verify-otp — verify + change login email
□ GET /api/builder/profile/agreement/download — signed URL
□ GET /api/builder/profile/mapped-cities — list
□ POST /api/builder/profile/resend-verification — resend OTP
□ Builder scope middleware
□ Login email uniqueness check
□ OTP generation + validation (login email)
□ OTP rate limit (5/hour)
□ Locked field rejection (gstin, pan, builder_code, status)
□ Agreement signed URL generator (S3, 5 min)
□ Audit log integration (all writes + agreement downloads)
□ Cross-builder block check
Frontend
□ Profile page (all sections)
□ Company info section + edit modal
□ Contact details section + edit modal
□ Login email change flow (2-step modal)
□ Agreement document section (view/download)
□ Mapped cities section (read-only)
□ Security summary section (link to BB-07)
□ Locked field indicators (🔒)
□ Verified badges
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-BB-06

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-BB-06-Builder-Profile.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-scoped to own builder |
| **Edit scope** | Self-edit only |
| **Company name** | ✅ Editable (direct) |
| **Builder type** | ✅ Editable (direct) |
| **RERA number** | ✅ Editable (direct) |
| **GSTIN** | 🔒 Locked |
| **PAN** | 🔒 Locked |
| **Builder code** | 🔒 Locked |
| **Status** | 🔒 Locked |
| **Authorized contact** | ✅ Editable (direct) |
| **Contact mobile** | ✅ Editable (direct) |
| **Contact email** | ✅ Editable (direct — not unique) |
| **Login email** | ⚠️ OTP re-verify (unique globally) |
| **Agreement document** | View/download only (Super Admin uploads) |
| **Mapped cities** | 🔒 Read-only |
| **Delete account** | ❌ Not allowed |
| **Profile picture** | Phase 2 |
| **2FA / Security** | Link to BB-07 |

---

