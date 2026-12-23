# RESPONSIBILITY-CA-09 — External Views: Builders + Partners (City Admin)

**Sequence:** CA-09 (City Admin #9)  
**Role:** City Admin (view only)  
**Depends on:** #1 Auth, #3 Cities, #7 Builder Onboarding, #8 Partner Approval, CA-03 Leads Management, CA-05 Booking Verification, CA-07 Project Approval  
**Blocks:** Context visibility — no new operations

---

## 1. OVERVIEW

City Admin apne city se **mapped builders** aur **partners** ko **view** kar sakta hai — read-only access. Ye external entities Super Admin manage karta hai (#7 Builder Onboarding, #8 Partner Approval). City Admin ko **visibility** chahiye:

- Kaunsa builder apne city mein active hai
- Kaunsa partner apne city mein mapped hai
- Unka performance (own city scope)
- Unke projects / leads / bookings (own city only)

**Core principle:**
- **View only** — no create, edit, delete, approve, reject
- **Auto-scoped to own city** (via `builder_city_mappings` / `partner_city_mappings`)
- **Own city data only** — builders' own city projects, partners' own city leads/bookings
- **No city mapping changes** — Super Admin controls
- **No onboarding / approval actions** — Super Admin only
- **Performance metrics** — own city performance only
- **Excel export**

**What City Admin does:**
- View builders mapped to own city (list + detail)
- View partners mapped to own city (list + detail)
- View builder's own city projects + inventory (read-only)
- View partner's own city leads + bookings + commission (read-only)
- Filter + pagination
- Excel export

**What City Admin does NOT do:**
- Onboard builder (Super Admin)
- Suspend/deactivate builder (Super Admin)
- Change builder city mapping (Super Admin)
- Approve/reject partner (Super Admin)
- Suspend/deactivate partner (Super Admin)
- Change partner city mapping (Super Admin)
- Edit builder/partner details (Super Admin)
- Impersonate builder/partner (only Super Admin)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] #7 Builder Onboarding complete — `builders`, `builder_city_mappings` exist
- [ ] #8 Partner Approval complete — `partners`, `partner_city_mappings` exist
- [ ] CA-03 Leads Management complete — leads exist
- [ ] CA-05 Booking Verification complete — bookings exist
- [ ] CA-07 Project Approval complete — projects exist
- [ ] Phase 1 base tables: `builders`, `builder_city_mappings`, `partners`, `partner_city_mappings`, `projects`, `units`, `bookings`, `leads`, `partner_commissions`
- [ ] `builder_city_mappings` + `partner_city_mappings` tables exist with `status` column

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Access type | **View only** — no create/edit/delete |
| D-2 | Data scope | **Auto-filtered to own city** (via city mappings) |
| D-3 | Builder list | **Builders mapped to own city** (active mappings only) |
| D-4 | Partner list | **Partners mapped to own city** (active mappings only) |
| D-5 | Builder detail | **Read-only** — company info + own city projects + inventory |
| D-6 | Partner detail | **Read-only** — profile + own city leads/bookings/commission |
| D-7 | Actions available | **None** — no onboarding, approval, mapping, impersonation |
| D-8 | Filters | Search, type/category, status, project (for builder) |
| D-9 | Pagination | **20/page**, newest first |
| D-10 | Export | **Excel only** |
| D-11 | Impersonation | **❌ Not allowed** for City Admin |
| D-12 | Performance metrics | **Own city scope only** |
| D-13 | PII masking | Bank details masked; PAN partial in list; full in detail |
| D-14 | Audit log | **Views not logged**; exports logged |

---

## 4. SCOPE

### ✅ IN SCOPE

#### Builders View
- Builder list (mapped to own city) — filter + pagination
- Builder detail (read-only) — company info, own city projects, inventory
- Filters — search, builder type, status
- Excel export

#### Partners View
- Partner list (mapped to own city) — filter + pagination
- Partner detail (read-only) — profile, own city performance, leads, bookings, commission
- Filters — search, category, status
- Excel export

### ❌ OUT OF SCOPE

- Builder onboarding — Super Admin (#7)
- Builder status change — Super Admin
- Builder city mapping changes — Super Admin
- Builder agreement upload — Super Admin
- Partner approval — Super Admin (#8)
- Partner status change — Super Admin
- Partner city mapping changes — Super Admin
- Partner edit — Super Admin
- Impersonation — Super Admin only
- Create/edit/delete anything — no POST/PATCH/DELETE endpoints

---

## 5. DATABASE SCHEMA

### Existing tables (from Phase 1 + #7 + #8 — no changes needed)

```sql
-- builders (already exists from #7)
-- builder_city_mappings (already exists from #7)
-- partners (already exists from #8)
-- partner_city_mappings (already exists from #8)
-- projects (already exists from #9)
-- units (already exists from #10)
-- bookings (already exists from #11)
-- leads (already exists from #17)
-- partner_commissions (already exists from #13)
City scoping queries
Builders:

sql
SELECT b.*
FROM builders b
JOIN builder_city_mappings bcm ON bcm.builder_id = b.id
WHERE bcm.city_id = :currentUserCityId
  AND bcm.status = 'active'
  AND b.status IN ('active', 'suspended')  -- active or suspended builders visible
  AND b.deleted_at IS NULL
Partners:

sql
SELECT p.*
FROM partners p
JOIN partner_city_mappings pcm ON pcm.partner_id = p.id
WHERE pcm.city_id = :currentUserCityId
  AND pcm.status = 'active'
  AND p.status = 'approved'  -- approved partners visible
  AND p.deleted_at IS NULL
Note: Only active mappings + relevant builder/partner statuses visible. Pending/suspended mappings hidden from City Admin view.

6. API ENDPOINTS
6.1 Builders View
#	Method	Endpoint	Purpose
1	GET	/api/city/builders	List builders mapped to own city
2	GET	/api/city/builders/:id	Builder detail (read-only)
3	GET	/api/city/builders/export	Excel export
4	GET	/api/city/builders/stats	KPIs
6.2 Partners View
#	Method	Endpoint	Purpose
5	GET	/api/city/partners	List partners mapped to own city
6	GET	/api/city/partners/:id	Partner detail (read-only)
7	GET	/api/city/partners/export	Excel export
8	GET	/api/city/partners/stats	KPIs
Note: All endpoints are read-only GET. No POST/PATCH/DELETE for City Admin.

7. API DETAILS
7.1 GET /api/city/builders — Builders List
Query params:

text
?search=abc                       (name, builder_code, contact_email, contact_mobile)
&type=national|regional|local|all
&status=active|suspended|all
&project_type=residential|commercial|all  (filter builders who have this project type)
&page=1&limit=20
&sort_by=name|created_at|projects_count
&sort_order=asc|desc
Role scoping: Middleware auto-filters by builder_city_mappings.city_id = currentUser.city_id AND status = 'active'

Response:

json
{
  "data": [
    {
      "id": 1,
      "builder_code": "BLD0001",
      "name": "ABC Developers",
      "type": "national",
      "rera_number": "RJ/RERA/2026/001",
      "contact_person": "Mr. Sharma",
      "contact_email": "info@abcdev.com",
      "contact_mobile": "9876543210",
      "login_email": "sharma@abcdev.com",
      "status": "active",
      "city_mapping_status": "active",
      "city_mapped_since": "2026-12-01T10:00:00Z",
      "own_city_projects_count": 3,
      "own_city_units_count": 180,
      "own_city_bookings_count": 45,
      "own_city_confirmed_bookings": 40,
      "created_at": "2026-12-01T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 8,
    "total_pages": 1
  },
  "filters": {
    "search": null,
    "type": "all",
    "status": "all"
  }
}
Note: own_city_projects_count, own_city_units_count, etc. = own city only (not builder's global counts).

7.2 GET /api/city/builders/:id — Builder Detail (Read-Only)
Response:

json
{
  "id": 1,
  "builder_code": "BLD0001",
  "name": "ABC Developers",
  "type": "national",
  "gstin": "08AAACA1234A1Z5",
  "pan": "AAACA1234A",
  "rera_number": "RJ/RERA/2026/001",
  "authorized_contact": "Mr. Sharma",
  "contact_mobile": "9876543210",
  "contact_email": "info@abcdev.com",
  "login_email": "sharma@abcdev.com",

  "status": "active",
  "twofa_enabled": true,
  "last_login_at": "2026-12-20T09:00:00Z",
  "created_at": "2026-12-01T10:00:00Z",

  "city_mapping": {
    "city_id": 1,
    "city_name": "Jaipur",
    "status": "active",
    "mapped_since": "2026-12-01T10:00:00Z"
  },

  "agreement": {
    "document_url": "https://s3.../agreement.pdf",
    "signed_at": "2026-12-05T10:00:00Z",
    "uploaded": true
  },

  "summary_own_city": {
    "total_projects": 3,
    "published_projects": 2,
    "pending_approval_projects": 1,
    "total_units": 180,
    "units_available": 120,
    "units_booked": 40,
    "units_sold": 20,
    "total_bookings": 45,
    "confirmed_bookings": 40,
    "cancelled_bookings": 5,
    "total_business_value": 135000000,
    "commission_received": 5400000,
    "commission_pending": 1200000
  },

  "projects_in_own_city": [
    {
      "id": 25,
      "project_code": "PRJ0025",
      "name": "Green Valley Residency",
      "project_type": "residential",
      "status": "published",
      "units_count": 100,
      "units_available": 70,
      "units_booked": 25,
      "units_sold": 5,
      "submitted_at": "2026-12-20T09:00:00Z",
      "approved_at": "2026-12-21T10:00:00Z"
    },
    {
      "id": 26,
      "project_code": "PRJ0026",
      "name": "Skyline Towers",
      "project_type": "commercial",
      "status": "pending_approval",
      "units_count": 80,
      "units_available": 80,
      "units_booked": 0,
      "units_sold": 0,
      "submitted_at": "2026-12-21T09:00:00Z",
      "approved_at": null
    }
  ],

  "actions_available": {
    "can_edit": false,
    "can_suspend": false,
    "can_deactivate": false,
    "can_impersonate": false,
    "can_change_city_mapping": false
  }
}
All actions disabled — City Admin cannot perform any write actions on builders.

7.3 GET /api/city/builders/export — Excel
Query params: same as list

Response: Excel file download
Filename: Builders_Jaipur_2026-12-23.xlsx

Columns: Builder Code, Name, Type, Contact Person, Contact Mobile, Contact Email, RERA, Status, Own City Projects, Own City Units, Own City Bookings, Mapped Since

7.4 GET /api/city/builders/stats — KPIs
Response:

json
{
  "city_id": 1,
  "total_builders": 8,
  "by_type": {
    "national": 3,
    "regional": 3,
    "local": 2
  },
  "by_status": {
    "active": 7,
    "suspended": 1
  },
  "with_agreement": 6,
  "without_agreement": 2,
  "total_projects": 12,
  "total_units": 600
}
7.5 GET /api/city/partners — Partners List
Query params:

text
?search=rajesh                    (name, partner_code, referral_code, mobile, email)
&category=professional|individual|all
&status=approved|suspended|all
&page=1&limit=20
&sort_by=name|created_at|leads_count|bookings_count
&sort_order=asc|desc
Role scoping: Middleware auto-filters by partner_city_mappings.city_id = currentUser.city_id AND status = 'active'

Response:

json
{
  "data": [
    {
      "id": 10,
      "partner_code": "PART0001",
      "referral_code": "RAJESH10",
      "name": "Sharma Properties",
      "category": "professional",
      "business_name": "Sharma Properties",
      "mobile": "98765****0",
      "email": "rajesh@example.com",
      "status": "approved",
      "city_mapping_status": "active",
      "city_mapped_since": "2026-12-01T10:00:00Z",
      "own_city_leads_count": 45,
      "own_city_bookings_count": 8,
      "own_city_commission_earned": 440000,
      "own_city_commission_paid": 300000,
      "own_city_commission_payable": 140000,
      "created_at": "2026-12-01T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 15,
    "total_pages": 1
  },
  "filters": {
    "search": null,
    "category": "all",
    "status": "all"
  }
}
PII masking in list: Mobile partially masked (98765****0), email full.

7.6 GET /api/city/partners/:id — Partner Detail (Read-Only)
Response:

json
{
  "id": 10,
  "partner_code": "PART0001",
  "referral_code": "RAJESH10",
  "name": "Sharma Properties",
  "category": "professional",
  "business_name": "Sharma Properties",
  "gstin": "08AAACA1234A1Z5",
  "business_address": "123, MG Road, Jaipur",
  "rera_agent_number": "RJ/RERA/AG/2026/001",
  "pan": "AAACA1234A",
  "pan_verified": true,
  "kyc_status": "verified",
  "mobile": "9876543210",
  "email": "rajesh@example.com",
  "mobile_verified": true,
  "email_verified": true,

  "bank_details": {
    "bank_account_name": "Rajesh Kumar",
    "bank_account_number": "XXXX7890",
    "bank_ifsc": "HDFC0001234",
    "bank_name": "HDFC Bank",
    "bank_verified": true
  },

  "status": "approved",
  "twofa_enabled": false,
  "last_login_at": "2026-12-20T09:00:00Z",
  "approved_at": "2026-12-01T10:00:00Z",
  "created_at": "2026-12-01T10:00:00Z",

  "city_mapping": {
    "city_id": 1,
    "city_name": "Jaipur",
    "status": "active",
    "mapped_since": "2026-12-01T10:00:00Z"
  },

  "summary_own_city": {
    "total_leads": 45,
    "approved_leads": 40,
    "duplicate_leads": 3,
    "rejected_leads": 2,
    "total_bookings": 8,
    "confirmed_bookings": 7,
    "cancelled_bookings": 1,
    "total_business_value": 36000000,
    "commission_earned": 440000,
    "commission_paid": 300000,
    "commission_payable": 140000,
    "commission_clawback": 0
  },

  "recent_leads_own_city": [
    {
      "id": 500,
      "lead_code": "LEAD0500",
      "customer_name": "Rahul Sharma",
      "project_name": "Green Valley Residency",
      "status": "booking_verified",
      "created_at": "2026-12-05T10:00:00Z"
    },
    {
      "id": 501,
      "lead_code": "LEAD0501",
      "customer_name": "Priya Singh",
      "project_name": "Skyline Towers",
      "status": "interested",
      "created_at": "2026-12-18T10:00:00Z"
    }
  ],

  "recent_bookings_own_city": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "customer_name": "Rahul Sharma",
      "project_name": "Green Valley Residency",
      "unit_number": "A-101",
      "status": "confirmed",
      "booking_date": "2026-12-12",
      "total_value": 4500000
    }
  ],

  "actions_available": {
    "can_edit": false,
    "can_approve": false,
    "can_reject": false,
    "can_suspend": false,
    "can_deactivate": false,
    "can_change_city_mapping": false,
    "can_impersonate": false
  }
}
PII in detail: Full mobile, full email, bank account partial (XXXX7890), PAN partial (AAACA1234A — full in detail? Yes, full in detail for City Admin).

Note: recent_leads_own_city + recent_bookings_own_city — last 5-10 items, own city only.

7.7 GET /api/city/partners/export — Excel
Query params: same as list

Response: Excel file download
Filename: Partners_Jaipur_2026-12-23.xlsx

Columns: Partner Code, Referral Code, Name, Category, Mobile, Email, Status, Own City Leads, Own City Bookings, Own City Commission Earned, Own City Commission Paid, Mapped Since

7.8 GET /api/city/partners/stats — KPIs
Response:

json
{
  "city_id": 1,
  "total_partners": 15,
  "by_category": {
    "professional": 10,
    "individual": 5
  },
  "by_status": {
    "approved": 14,
    "suspended": 1
  },
  "total_leads_from_partners": 600,
  "total_bookings_from_partners": 95,
  "total_commission_earned": 4180000,
  "total_commission_paid": 2500000,
  "total_commission_payable": 1680000
}
8. FRONTEND SCREENS
8.1 Builders List
URL: /admin/builders

text
┌──────────────────────────────────────────────────────────────┐
│  Builders · Jaipur                         [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Type ▾] [Status ▾]                          │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────┬────────┬──────────┬───────┬─────┐  │
│  │Code  │Name          │Type    │Contact   │Proj.  │Book.│  │
│  ├──────┼──────────────┼────────┼──────────┼───────┼─────┤  │
│  │B0001 │ABC Developers│National│Mr. Sharma│   3   │ 45  │  │
│  │B0002 │XYZ Builders  │Regional│Ms. Priya │   2   │ 20  │  │
│  │B0003 │PQR Realty    │Local   │Mr. Anil  │   1   │ 10  │  │
│  └──────┴──────────────┴────────┴──────────┴───────┴─────┘  │
│                                                              │
│  ◀ 1 ▶   Showing 1–20 of 8         20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Features:

Search (name, code, contact)

Filter: type, status

Row click → detail

Export dropdown (Excel)

No action buttons (no Add, no Edit)

Status badges:

🟢 Active

⚠️ Suspended

Info banner:

text
┌──────────────────────────────────────────────────────────┐
│  ℹ️ Builder onboarding and management is handled by     │
│  Super Admin. You can view builders mapped to Jaipur.    │
└──────────────────────────────────────────────────────────┘
8.2 Builder Detail
URL: /admin/builders/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   ABC Developers · BLD0001                           │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO (Read-Only)                                       │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Builder Code        │ BLD0001                        │    │
│  │ Type                │ National                       │    │
│  │ GSTIN               │ 08AAACA1234A1Z5                │    │
│  │ PAN                 │ AAACA1234A                     │    │
│  │ RERA Number         │ RJ/RERA/2026/001               │    │
│  │ Contact Person      │ Mr. Sharma                     │    │
│  │ Contact Mobile      │ 9876543210                     │    │
│  │ Contact Email       │ info@abcdev.com                │    │
│  │ Login Email         │ sharma@abcdev.com              │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ Last Login          │ Dec 20, 2026 · 2h ago         │    │
│  │ Mapped Since        │ Dec 1, 2026                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  AGREEMENT                                                    │
│  ┌────────────────────────────────────────────────────┐      │
│  │ 📄 agreement.pdf · Signed Dec 5, 2026              │      │
│  │ [View]                                             │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  PERFORMANCE (Jaipur only)                                    │
│  ┌────────────┬────────────┬────────────┬────────────────┐   │
│  │Projects    │Units       │Bookings    │Business Value  │   │
│  │   3        │  180       │    45      │ ₹13,50,00,000  │   │
│  └────────────┴────────────┴────────────┴────────────────┘   │
│                                                               │
│  PROJECTS IN JAIPUR (3)                                       │
│  ┌──────┬──────────────────┬──────────┬─────────┬──────┬───┐│
│  │Code  │Name              │Type      │Status   │Units │Act││
│  ├──────┼──────────────────┼──────────┼─────────┼──────┼───┤│
│  │PRJ025│Green Valley      │Resid.    │ 🟢 Pub. │ 100  │[→]││
│  │PRJ026│Skyline Towers    │Commercial│ 🟡 Pend.│  80  │[→]││
│  │PRJ027│Sunrise Villas    │Resid.    │ 🔴 Rej. │  50  │[→]││
│  └──────┴──────────────────┴──────────┴─────────┴──────┴───┘│
│                                                               │
│  COMMISSION (Jaipur)                                          │
│  • Received: ₹54,00,000  • Pending: ₹12,00,000              │
└──────────────────────────────────────────────────────────────┘
Features:

Read-only — no edit buttons

Project click → project detail (CA-07)

Agreement download (signed URL)

Performance metrics = own city only

No impersonate button (City Admin cannot impersonate)

8.3 Partners List
URL: /admin/partners

text
┌──────────────────────────────────────────────────────────────┐
│  Partners · Jaipur                         [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Category ▾] [Status ▾]                      │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────┬──────────┬────────┬───────┬───────┐│
│  │Code  │Name          │Category  │Leads   │Book.  │Comm.  ││
│  ├──────┼──────────────┼──────────┼────────┼───────┼───────┤│
│  │P0001 │Sharma Props. │Prof.     │  45    │   8   │₹4.4L  ││
│  │P0002 │Rajesh Kumar  │Individual│  12    │   2   │₹50K   ││
│  │P0003 │Royal Realty  │Prof.     │  30    │   5   │₹2.5L  ││
│  └──────┴──────────────┴──────────┴────────┴───────┴───────┘│
│                                                              │
│  ◀ 1 ▶   Showing 1–20 of 15        20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Features:

Search (name, code, referral code, mobile, email)

Filter: category, status

Row click → detail

Export dropdown (Excel)

No action buttons (no approve, no reject, no edit)

Info banner:

text
┌──────────────────────────────────────────────────────────┐
│  ℹ️ Partner onboarding and approval is handled by Super │
│  Admin. You can view partners mapped to Jaipur.          │
└──────────────────────────────────────────────────────────┘
8.4 Partner Detail
URL: /admin/partners/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Sharma Properties · PART0001                       │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO (Read-Only)                                       │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Partner Code        │ PART0001                       │    │
│  │ Referral Code       │ RAJESH10                       │    │
│  │ Category            │ Professional                   │    │
│  │ Business Name       │ Sharma Properties              │    │
│  │ GSTIN               │ 08AAACA1234A1Z5                │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Email               │ rajesh@example.com             │    │
│  │ PAN                 │ AAACA1234A                     │    │
│  │ KYC Status          │ ✅ Verified                    │    │
│  │ Status              │ 🟢 Approved                    │    │
│  │ Last Login          │ Dec 20, 2026 · 2h ago         │    │
│  │ Mapped Since        │ Dec 1, 2026                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BANK DETAILS                                                 │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Account Name        │ Rajesh Kumar                   │    │
│  │ Account Number      │ XXXX7890                       │    │
│  │ IFSC                │ HDFC0001234                    │    │
│  │ Bank                │ HDFC Bank                      │    │
│  │ Verified            │ ✅ Verified                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  PERFORMANCE (Jaipur only)                                    │
│  ┌────────────┬────────────┬────────────┬────────────────┐   │
│  │Leads       │Bookings    │Commission  │Paid            │   │
│  │   45       │    8       │ ₹4,40,000  │ ₹3,00,000      │   │
│  └────────────┴────────────┴────────────┴────────────────┘   │
│                                                               │
│  RECENT LEADS (Jaipur)                                        │
│  • LEAD0500 · Rahul Sharma · Green Valley · ✅ Booking Verified │
│  • LEAD0501 · Priya Singh · Skyline · 🟡 Interested            │
│                                                               │
│  RECENT BOOKINGS (Jaipur)                                     │
│  • BOOK-2026-0001 · A-101 · Green Valley · Confirmed         │
│  • BOOK-2026-0002 · B-205 · Skyline · Pending                │
│                                                               │
│  COMMISSION SUMMARY (Jaipur)                                  │
│  • Earned: ₹4,40,000  • Paid: ₹3,00,000  • Payable: ₹1,40,000│
└──────────────────────────────────────────────────────────────┘
Features:

Read-only — no edit buttons

Lead click → lead detail (CA-03)

Booking click → booking detail (CA-05)

Performance metrics = own city only

Commission = own city only

No impersonate button

No approve/reject buttons

9. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city (via city mappings)	Backend middleware
BR-2	Only active city mappings visible	Backend filter
BR-3	Builders — only active / suspended status visible	Backend filter
BR-4	Partners — only approved / suspended status visible	Backend filter
BR-5	View only — no create/edit/delete endpoints	No POST/PATCH/DELETE
BR-6	No onboarding / approval actions	No such endpoints
BR-7	No city mapping changes	No such endpoints
BR-8	No impersonation	No such endpoints
BR-9	Performance metrics — own city only	Backend queries scoped
BR-10	Project list — own city only	Backend queries scoped
BR-11	Lead list — own city only	Backend queries scoped
BR-12	Booking list — own city only	Backend queries scoped
BR-13	Commission data — own city only	Backend queries scoped
BR-14	Bank details masked in response	Partial mask (XXXX7890)
BR-15	PAN partial in list, full in detail	Backend response
BR-16	Mobile partial in list, full in detail	Backend response
BR-17	Pagination 20/page, newest first	Backend
BR-18	Export Excel only	Backend
BR-19	Views not logged; exports logged	audit_logs
BR-20	Cross-city access blocked (403)	Backend scope
BR-21	Pending city mappings hidden	Backend filter
BR-22	Deleted builders/partners hidden	Backend filter
BR-23	Agreement download — signed URL (5 min)	Backend
BR-24	Info banner on list — "managed by Super Admin"	Frontend
10. AUDIT LOG EVENTS
Event	entity_type	action
Builders list exported	report_export	export
Builder detail exported	report_export	export
Partners list exported	report_export	export
Partner detail exported	report_export	export
Builder viewed	❌	Not logged
Partner viewed	❌	Not logged
11. UI STATES
Loading states
List skeleton

Detail skeleton

Agreement download spinner

Empty states
State	Display
No builders mapped	"No builders mapped to your city yet"
No partners mapped	"No partners mapped to your city yet"
No filter results	"No builders/partners found matching filters" + "Clear Filters"
No projects	"No projects in your city yet"
No leads	"No leads from this partner yet"
No bookings	"No bookings from this partner yet"
Error states
API error → toast

Forbidden (403) → "You don't have access"

Not found (404) → "Builder/Partner not found"

Success states
Export → auto-download + toast

12. ACCEPTANCE CRITERIA
Builders List
□ List loads with filters + pagination
□ Only builders mapped to own city visible
□ Only active mappings shown
□ Search by name, code, contact works
□ Filter by type, status works
□ Status badges correct
□ Pagination: 20/page
□ Info banner shown ("managed by Super Admin")
□ No action buttons (no Add, no Edit)
□ Excel export works
Builder Detail
□ Detail loads with all sections
□ Basic info read-only (no edit buttons)
□ Agreement download works (signed URL)
□ Performance metrics = own city only
□ Project list = own city projects only
□ Project click → project detail (CA-07)
□ Commission data = own city only
□ No impersonate button
□ No edit/suspend buttons
Partners List
□ List loads with filters + pagination
□ Only partners mapped to own city visible
□ Only active mappings shown
□ Only approved partners visible
□ Search by name, code, referral, mobile, email works
□ Filter by category, status works
□ PII masked (mobile partial)
□ Status badges correct
□ Pagination: 20/page
□ Info banner shown
□ No action buttons (no Approve, no Reject, no Edit)
□ Excel export works
Partner Detail
□ Detail loads with all sections
□ Basic info read-only
□ Bank details shown (masked)
□ Performance metrics = own city only
□ Recent leads list = own city only
□ Recent bookings list = own city only
□ Lead click → lead detail (CA-03)
□ Booking click → booking detail (CA-05)
□ Commission summary = own city only
□ No approve/reject buttons
□ No impersonate button
□ No edit/suspend buttons
Security
□ Cross-city access blocked (403)
□ Pending city mappings hidden
□ Deleted builders/partners hidden
□ Bank details masked in response
□ PAN partial in list, full in detail
□ Mobile partial in list, full in detail
General
□ Data auto-scoped to own city
□ Views not logged; exports logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ No write actions available anywhere
13. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/city/builders — list (city scope, filters, pagination)
□ GET /api/city/builders/:id — detail (read-only)
□ GET /api/city/builders/export — Excel
□ GET /api/city/builders/stats — KPIs
□ GET /api/city/partners — list (city scope, filters, pagination)
□ GET /api/city/partners/:id — detail (read-only)
□ GET /api/city/partners/export — Excel
□ GET /api/city/partners/stats — KPIs
□ City mapping scope middleware (builders + partners)
□ PII masking helpers (list vs detail)
□ Own-city performance metric queries
□ Agreement signed URL helper (reuse from #7)
□ Audit log for exports
□ Cross-city block check
Frontend
□ Builders list page
□ Builder list filters
□ Builder list pagination
□ Builder detail page (read-only)
□ Builder projects section (own city)
□ Builder agreement download
□ Builder info banner
□ Partners list page
□ Partner list filters
□ Partner list pagination
□ Partner detail page (read-only)
□ Partner leads section (own city)
□ Partner bookings section (own city)
□ Partner commission summary
□ Partner info banner
□ PII masked display (list)
□ Export dropdowns (Excel)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
14. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-09

text

---




