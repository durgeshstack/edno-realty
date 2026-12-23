# RESPONSIBILITY-CA-06 — Customers Management (City Admin)

**Sequence:** CA-06 (City Admin #6)  
**Role:** City Admin  
**Depends on:** #1 Auth, #3 Cities, CA-03 Leads Management, CA-05 Booking Verification, #19 Communication Log  
**Blocks:** Customer lifecycle visibility

---

## 1. OVERVIEW

City Admin apne city ke **all customers** dekh sakta hai — customer lifecycle complete visibility. Customers **auto-create** hote hain leads se (partner submission, customer portal, marketing). City Admin **limited edit** kar sakta hai (contact info correction with reason).

**Core principle:**
- **Auto-scoped to own city** (`customers.city_id = currentUser.city_id`)
- **View complete customer journey** — leads, bookings, communications
- **Limited edit** — contact info correction (with reason, audit logged)
- **Cannot create customer** — auto from leads
- **Cannot delete customer** — business data preserved
- **Attribution visibility** — partner source, referral code
- **Timeline** — full event history

**What City Admin does:**
- View all customers (own city)
- View customer detail (profile, leads, bookings, timeline, communications)
- Limited edit — contact info correction (with reason)
- View customer journey (lead → booking → payment)
- View attribution (partner source, referral code)
- Export Excel

**What City Admin does NOT do:**
- Create customer (auto from leads)
- Delete customer (business data preserved)
- Change attribution (locked — partner attribution)
- Change source (locked)
- View other cities' customers

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] CA-03 Leads Management complete — leads exist in own city
- [ ] CA-05 Booking Verification complete — bookings exist in own city
- [ ] #19 Communication Log complete — communications exist
- [ ] Phase 1 base tables: `customers`, `leads`, `bookings`, `communications`, `site_visits`, `partner_commissions`
- [ ] `customers` table exists with: `customer_code`, `first_name`, `last_name`, `email`, `mobile`, `city_id`, `source`, `source_partner_id`, `source_referral_code`, `attribution_type`, `attribution_locked_until`, `consent_given`, `status`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city** (`customers.city_id`) |
| D-2 | Customer list | **Own city only** |
| D-3 | Customer detail | **Full context** — profile, leads, bookings, timeline, communications |
| D-4 | Create customer | **❌ Not allowed** (auto from leads) |
| D-5 | Delete customer | **❌ Not allowed** (business data) |
| D-6 | Edit | **Limited** — contact info correction only |
| D-7 | Edit reason | **Mandatory** (10–500 chars) |
| D-8 | Attribution | **View only** — locked |
| D-9 | Source | **View only** — locked |
| D-10 | Customer journey | **Full visibility** — lead → booking → payment |
| D-11 | Communications | **View history** per customer |
| D-12 | Filters | Search, source, partner, status, date range, consent |
| D-13 | Pagination | **20/page**, newest first |
| D-14 | Export | **Excel only** |
| D-15 | Bulk actions | **No** (Phase 1) |
| D-16 | PII masking | Mobile, email partial in list (full in detail) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Customer list** (own city) — filter + pagination
- **Customer detail** — profile, leads, bookings, timeline, communications
- **Limited edit** — contact info correction (with reason)
- **View customer journey** — lead → booking → payment
- **Attribution visibility** — partner source, referral code
- **Timeline** — full event history
- **Communications history** — all channels
- **Filters** — search, source, partner, status, date range, consent
- **Excel export**
- **Audit log**

### ❌ OUT OF SCOPE

- **Create customer** — auto from leads (no POST endpoint)
- **Delete customer** — business data preserved
- **Change source / attribution** — locked after creation
- **Change partner attribution** — locked
- **Bulk actions** — Phase 1
- **Customer merge** — Phase 2
- **Customer segmentation / tags** — Phase 2
- **Customer scoring** — Phase 2

---

## 5. CUSTOMER SOURCES

| Source | Meaning |
|---|---|
| `partner` | Partner submitted lead (attribution to partner) |
| `customer_portal` | Customer came via web portal enquiry |
| `marketing` | Google Ads, Facebook, property portal, etc. |
| `walk_in` | Direct walk-in |
| `company_customer` | Existing company customer (repeat) |

**Attribution types:**
- `partner` — attributed to a partner (with `source_partner_id`)
- `company` — company-owned lead

**Attribution lock:**
- Default **90 days** (configurable per project from settings)
- Locked until `attribution_locked_until` date
- After lock expiry: new leads from same customer → company attribution (unless partner referral code)

---

## 6. DATABASE SCHEMA

### Existing table (from Phase 1)

```sql
CREATE TABLE customers (
    id                        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_code             VARCHAR(30) NOT NULL UNIQUE,        -- CUST0250
    first_name                VARCHAR(100),
    last_name                 VARCHAR(100),
    email                     VARCHAR(150) UNIQUE,
    mobile                    VARCHAR(20) UNIQUE,
    email_verified            BOOLEAN NOT NULL DEFAULT FALSE,
    mobile_verified           BOOLEAN NOT NULL DEFAULT FALSE,
    password_hash             VARCHAR(255),
    city_id                   BIGINT REFERENCES cities(id),
    address                   TEXT,
    source                    VARCHAR(50) NOT NULL,               -- partner | customer_portal | marketing | walk_in | company_customer
    source_partner_id         BIGINT REFERENCES partners(id),
    source_referral_code      VARCHAR(50),
    attribution_type          VARCHAR(20) DEFAULT 'company',      -- company | partner
    attribution_locked_until  TIMESTAMPTZ,
    consent_given             BOOLEAN NOT NULL DEFAULT FALSE,
    consent_at                TIMESTAMPTZ,
    consent_ip                VARCHAR(45),
    status                    VARCHAR(20) NOT NULL DEFAULT 'active',
    last_login_at             TIMESTAMPTZ,
    last_login_ip             VARCHAR(45),
    created_by                BIGINT REFERENCES users(id),
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at                TIMESTAMPTZ
);

CREATE INDEX idx_customers_mobile   ON customers(mobile);
CREATE INDEX idx_customers_email    ON customers(email);
CREATE INDEX idx_customers_city     ON customers(city_id);
CREATE INDEX idx_customers_source   ON customers(source);
CREATE INDEX idx_customers_partner  ON customers(source_partner_id);
No schema changes needed.

customer_edit_history table (NEW — for limited edit tracking)
sql
CREATE TABLE customer_edit_history (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    customer_id     BIGINT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    field_name      VARCHAR(50) NOT NULL,               -- first_name | last_name | email | mobile | address
    old_value       TEXT,
    new_value       TEXT,
    edit_reason     TEXT NOT NULL,                      -- mandatory reason
    edited_by       BIGINT REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ceh_customer ON customer_edit_history(customer_id);
CREATE INDEX idx_ceh_edited_by ON customer_edit_history(edited_by);
7. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/customers	List (own city, filters + pagination)
2	GET	/api/customers/:id	Detail (full context)
3	PATCH	/api/customers/:id	Limited edit (contact info + reason)
4	GET	/api/customers/:id/timeline	Full event timeline
5	GET	/api/customers/:id/leads	Lead history
6	GET	/api/customers/:id/bookings	Booking history
7	GET	/api/customers/:id/communications	Communication history
8	GET	/api/customers/:id/edit-history	Edit history (admin view)
9	GET	/api/customers/export	Excel export
10	GET	/api/customers/stats	KPIs for dashboard
8. API DETAILS
8.1 GET /api/customers — List
Query params:

text
?search=rahul                    (customer_code, name, mobile, email)
&source=partner|customer_portal|marketing|walk_in|company_customer|all
&partner_id=10                   (source partner)
&attribution_type=partner|company|all
&consent_given=true|false|all
&status=active|inactive|all
&date_from=2026-12-01            (created_at range)
&date_to=2026-12-31
&page=1&limit=20
&sort_by=name|created_at|last_login_at
&sort_order=asc|desc
Role scoping: Middleware auto-filters city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 250,
      "customer_code": "CUST0250",
      "first_name": "Rahul",
      "last_name": "Sharma",
      "full_name": "Rahul Sharma",
      "mobile": "98765****0",
      "email": "rahul@example.com",
      "source": "partner",
      "source_partner": {
        "id": 10,
        "name": "Sharma Properties",
        "partner_code": "PART0001"
      },
      "attribution_type": "partner",
      "attribution_locked_until": "2027-03-03T10:00:00Z",
      "consent_given": true,
      "status": "active",
      "leads_count": 1,
      "bookings_count": 1,
      "total_value": 4500000,
      "created_at": "2026-12-05T10:00:00Z",
      "last_login_at": "2026-12-20T09:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 1250,
    "total_pages": 63
  },
  "filters": {
    "source": "all",
    "attribution_type": "all",
    "consent_given": "all"
  }
}
PII masking:

List view: mobile partially masked (98765****0), email full (less sensitive)

Detail view: full mobile, full email

8.2 GET /api/customers/:id — Detail
Response:

json
{
  "id": 250,
  "customer_code": "CUST0250",
  "first_name": "Rahul",
  "last_name": "Sharma",
  "email": "rahul@example.com",
  "mobile": "9876543210",
  "email_verified": true,
  "mobile_verified": true,
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "address": "123, MG Road, Jaipur",

  "source": "partner",
  "source_partner": {
    "id": 10,
    "partner_code": "PART0001",
    "name": "Sharma Properties",
    "referral_code": "RAJESH10"
  },
  "source_referral_code": "RAJESH10",
  "attribution_type": "partner",
  "attribution_locked_until": "2027-03-03T10:00:00Z",

  "consent_given": true,
  "consent_at": "2026-12-05T10:00:00Z",
  "consent_ip": "1.2.3.4",

  "status": "active",
  "last_login_at": "2026-12-20T09:00:00Z",
  "created_at": "2026-12-05T10:00:00Z",
  "updated_at": "2026-12-20T09:00:00Z",

  "summary": {
    "total_leads": 1,
    "active_leads": 0,
    "total_bookings": 1,
    "confirmed_bookings": 1,
    "total_business_value": 4500000,
    "total_communications": 15,
    "site_visits_completed": 2
  },

  "leads": [
    {
      "id": 500,
      "lead_code": "LEAD0500",
      "status": "booking_verified",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "source": "partner",
      "created_at": "2026-12-05T10:00:00Z"
    }
  ],

  "bookings": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "status": "confirmed",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "unit": { "id": 1001, "unit_number": "A-101", "unit_type": "2 BHK" },
      "booking_date": "2026-12-12",
      "total_value": 4500000,
      "agreement_value": 4450000
    }
  ],

  "communications_summary": {
    "total": 15,
    "calls": 8,
    "sms": 4,
    "whatsapp": 2,
    "email": 1,
    "last_contact_at": "2026-12-20T10:00:00Z"
  },

  "timeline_preview": [
    { "date": "2026-12-05", "event": "Customer created from partner submission (Sharma Properties)" },
    { "date": "2026-12-05", "event": "Lead LEAD0500 created" },
    { "date": "2026-12-10", "event": "Site visit completed" },
    { "date": "2026-12-12", "event": "Booking BOOK-2026-0001 created" },
    { "date": "2026-12-14", "event": "Booking confirmed" }
  ],

  "actions_available": {
    "can_edit": true,
    "can_create_lead": false,
    "can_delete": false,
    "can_change_attribution": false
  }
}
8.3 PATCH /api/customers/:id — Limited Edit
Request:

json
{
  "first_name": "Rahul",
  "last_name": "Sharma",
  "email": "rahul.new@example.com",
  "mobile": "9876543211",
  "address": "456, New Address, Jaipur",
  "edit_reason": "Customer requested contact info update"
}
Editable fields:

first_name

last_name

email

mobile

address

Locked fields (cannot edit):

customer_code

city_id

source

source_partner_id

source_referral_code

attribution_type

attribution_locked_until

consent_given (can only change via consent update flow — Phase 2)

Validation:

edit_reason — required, 10–500 chars

email — valid, unique check (excluding current customer)

mobile — 10 digits, unique check (excluding current customer)

first_name, last_name — 1–100 chars

address — max 500 chars

On success:

Update fields

Insert customer_edit_history rows (one per changed field)

Audit log

Notify? (optional — no notification to customer for contact correction)

Success (200):

json
{
  "id": 250,
  "updated_fields": ["email", "address"],
  "edit_history_ids": [1, 2],
  "updated_at": "2026-12-21T10:00:00Z",
  "message": "Customer contact info updated. Edit logged."
}
Error (400) — missing reason:

json
{
  "error": "edit_reason_required",
  "message": "Edit reason is required (10-500 characters)"
}
Error (403) — trying to edit locked field:

json
{
  "error": "locked_field",
  "message": "Cannot edit locked fields: source, attribution_type",
  "locked_fields": ["source", "source_partner_id", "attribution_type"]
}
8.4 GET /api/customers/:id/timeline — Full Event Timeline
Response:

json
{
  "customer_id": 250,
  "customer_code": "CUST0250",
  "total_events": 20,
  "events": [
    {
      "type": "customer_created",
      "timestamp": "2026-12-05T10:00:00Z",
      "actor": { "type": "partner", "id": 10, "name": "Sharma Properties" },
      "description": "Customer created from partner submission"
    },
    {
      "type": "lead_created",
      "timestamp": "2026-12-05T10:00:00Z",
      "actor": { "type": "partner", "id": 10, "name": "Sharma Properties" },
      "description": "Lead LEAD0500 created for Green Valley Residency"
    },
    {
      "type": "lead_assigned",
      "timestamp": "2026-12-05T10:05:00Z",
      "actor": { "type": "system", "name": "Auto-assign" },
      "description": "Assigned to Call Center Executive Priya Singh"
    },
    {
      "type": "follow_up",
      "timestamp": "2026-12-05T10:10:00Z",
      "actor": { "type": "user", "id": 8, "name": "Priya Singh" },
      "description": "First call completed — customer interested"
    },
    {
      "type": "site_visit_completed",
      "timestamp": "2026-12-10T10:00:00Z",
      "actor": { "type": "user", "id": 15, "name": "Amit Kumar" },
      "description": "Site visit completed — liked A-101"
    },
    {
      "type": "booking_created",
      "timestamp": "2026-12-12T10:00:00Z",
      "actor": { "type": "user", "id": 15, "name": "Amit Kumar" },
      "description": "Booking BOOK-2026-0001 created"
    },
    {
      "type": "booking_confirmed",
      "timestamp": "2026-12-14T16:00:00Z",
      "actor": { "type": "user", "id": 5, "name": "City Admin" },
      "description": "Booking confirmed (CRM verified)"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 50,
    "total": 20,
    "total_pages": 1
  }
}
8.5 GET /api/customers/:id/leads
Response:

json
{
  "customer_id": 250,
  "leads": [
    {
      "id": 500,
      "lead_code": "LEAD0500",
      "status": "booking_verified",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "source": "partner",
      "source_partner": { "id": 10, "name": "Sharma Properties" },
      "assigned_to": { "id": 15, "name": "Amit Kumar" },
      "created_at": "2026-12-05T10:00:00Z",
      "updated_at": "2026-12-14T16:00:00Z"
    }
  ],
  "total": 1
}
8.6 GET /api/customers/:id/bookings
Response:

json
{
  "customer_id": 250,
  "bookings": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "status": "confirmed",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "unit": { "id": 1001, "unit_number": "A-101", "unit_type": "2 BHK" },
      "partner": { "id": 10, "name": "Sharma Properties" },
      "booking_date": "2026-12-12",
      "booking_amount": 200000,
      "total_value": 4500000,
      "agreement_value": 4450000,
      "created_at": "2026-12-12T10:00:00Z"
    }
  ],
  "total": 1
}
8.7 GET /api/customers/:id/communications
Response:

json
{
  "customer_id": 250,
  "total": 15,
  "communications": [
    {
      "id": 1000,
      "channel": "call",
      "direction": "outbound",
      "content": "First call completed — customer interested in 2 BHK",
      "duration_seconds": 180,
      "recording_url": "https://s3.../call-1000.mp3",
      "status": "completed",
      "user": { "id": 15, "name": "Amit Kumar" },
      "created_at": "2026-12-05T10:10:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 15,
    "total_pages": 1
  }
}
8.8 GET /api/customers/:id/edit-history
Response:

json
{
  "customer_id": 250,
  "edit_history": [
    {
      "id": 1,
      "field_name": "email",
      "old_value": "rahul@old.com",
      "new_value": "rahul.new@example.com",
      "edit_reason": "Customer requested contact info update",
      "edited_by": { "id": 5, "name": "City Admin" },
      "created_at": "2026-12-21T10:00:00Z"
    }
  ]
}
8.9 GET /api/customers/export — Excel
Query params: same as list

Response: Excel file download
Filename: Customers_Jaipur_2026-12-21.xlsx

Columns: Customer Code, Name, Email, Mobile, Source, Partner, Attribution Type, Consent, Status, Total Leads, Total Bookings, Total Value, Created At, Last Login

Note: Mobile masked in export? No — full export for admin use. Masking only in list UI.

8.10 GET /api/customers/stats — KPIs
Response:

json
{
  "city_id": 1,
  "total_customers": 1250,
  "this_month": {
    "new_customers": 150,
    "active_customers": 1200,
    "customers_with_booking": 140,
    "conversion_percent": 11.2
  },
  "by_source": {
    "partner": 600,
    "customer_portal": 300,
    "marketing": 200,
    "walk_in": 100,
    "company_customer": 50
  },
  "by_attribution": {
    "partner": 600,
    "company": 650
  },
  "consent_given": 1200,
  "consent_pending": 50
}
9. FRONTEND SCREENS
9.1 Customers List (Main)
URL: /admin/customers

text
┌──────────────────────────────────────────────────────────────┐
│  Customers · Jaipur                        [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Source ▾] [Partner ▾] [Attribution ▾]      │
│  [Consent ▾] [Date Range ▾]                                  │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────┬─────────────┬──────────┬─────────┬─────┬─────┐│
│  │Code      │Name         │Mobile    │Source   │Lds  │Bkgs ││
│  ├──────────┼─────────────┼──────────┼─────────┼─────┼─────┤│
│  │CUST0250  │Rahul Sharma │98765****0│Partner  │  1  │  1  ││
│  │CUST0251  │Priya Singh  │98765****1│Portal   │  1  │  0  ││
│  │CUST0252  │Amit Kumar   │98765****2│Marketing│  2  │  0  ││
│  └──────────┴─────────────┴──────────┴─────────┴─────┴─────┘│
│                                                              │
│  ◀ 1 2 3 ... 63 ▶   Showing 1–20 of 1,250  20/page ▾      │
└──────────────────────────────────────────────────────────────┘
Row actions:

View (→ detail)

Edit (limited)

Status/source badges:

🟢 Active

🔴 Inactive

Partner / Portal / Marketing / Walk-in / Company badges

9.2 Customer Detail
URL: /admin/customers/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Rahul Sharma · CUST0250             [Edit] [⋮]    │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Customer Code       │ CUST0250                       │    │
│  │ Name                │ Rahul Sharma                   │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Email               │ rahul@example.com              │    │
│  │ City                │ Jaipur (RJ)                    │    │
│  │ Address             │ 123, MG Road, Jaipur           │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ Created             │ Dec 5, 2026                    │    │
│  │ Last Login          │ Dec 20, 2026 · 2h ago         │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  ATTRIBUTION                                                  │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Source              │ Partner                        │    │
│  │ Partner             │ Sharma Properties (PART0001)   │    │
│  │ Referral Code       │ RAJESH10                       │    │
│  │ Attribution Type    │ Partner                        │    │
│  │ Locked Until        │ 🔒 Mar 3, 2027                 │    │
│  │ Consent             │ ✅ Given (Dec 5, 2026)         │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  SUMMARY                                                      │
│  ┌────────────┬────────────┬────────────┬────────────────┐   │
│  │Leads       │Bookings    │Business    │Communications  │   │
│  │   1        │    1       │₹45,00,000  │     15         │   │
│  └────────────┴────────────┴────────────┴────────────────┘   │
│                                                               │
│  [📋 Timeline] [🎯 Leads (1)] [✅ Bookings (1)] [📞 Comms]   │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  TIMELINE                                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ Dec 5 · Customer created (Partner Sharma Props)      │    │
│  │ Dec 5 · Lead LEAD0500 created                        │    │
│  │ Dec 10 · Site visit completed — liked A-101          │    │
│  │ Dec 12 · Booking BOOK-2026-0001 created              │    │
│  │ Dec 14 · Booking confirmed                           │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  EDIT HISTORY                                                 │
│  [View edit history →]                                        │
└──────────────────────────────────────────────────────────────┘
Tabs:

Timeline — full event history

Leads — list of leads with drill-down

Bookings — list of bookings with drill-down

Communications — communication history

Edit History — contact info corrections

9.3 Edit Customer Modal
text
┌──────────────────────────────────────┐
│  Edit Customer                   ✕  │
├──────────────────────────────────────┤
│  CUST0250 · Rahul Sharma              │
│                                      │
│  First Name *     [Rahul__________]  │
│  Last Name        [Sharma_________]  │
│  Email            [rahul@example.com]│
│  Mobile *         [9876543210____]   │
│  Address          [123, MG Road,    │
│                    Jaipur_______]    │
│                                      │
│  Edit Reason * (10-500 chars)         │
│  ┌──────────────────────────────────┐│
│  │ Customer requested contact info   ││
│  │ update                            ││
│  └──────────────────────────────────┘│
│                                      │
│  Locked fields: Source, Attribution,  │
│  Consent                              │
│                                      │
│  ⚠️ This edit is audit logged.       │
│                                      │
│  [Cancel]  [Save Changes]            │
└──────────────────────────────────────┘
Locked fields shown (read-only):

Source, Partner, Attribution Type, Consent

9.4 Edit History Modal
text
┌──────────────────────────────────────┐
│  Customer Edit History           ✕  │
├──────────────────────────────────────┤
│  ┌────────┬────────────┬──────────┬─────────────┐│
│  │Date    │Field       │Old → New │By           ││
│  ├────────┼────────────┼──────────┼─────────────┤│
│  │Dec 21  │email       │r@old → r@new│City Admin││
│  │Dec 20  │mobile      │98765... → 98765...│City Admin││
│  └────────┴────────────┴──────────┴─────────────┘│
│                                                       │
│  Reason: Customer requested contact info update      │
└──────────────────────────────────────────────────────┘
10. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city	Backend middleware
BR-2	Cannot create customer	No POST endpoint
BR-3	Cannot delete customer	No DELETE endpoint
BR-4	Cannot change source / attribution / partner	Locked fields
BR-5	Cannot change consent	Consent flow separate (Phase 2)
BR-6	Edit requires reason (10–500 chars)	Validation
BR-7	Email unique globally	DB + validation
BR-8	Mobile unique globally	DB + validation
BR-9	Edit history logged per field	customer_edit_history
BR-10	Attribution lock visible, read-only	UI + backend
BR-11	Source visible, read-only	UI + backend
BR-12	PII masking in list view	Backend response
BR-13	Full PII in detail view (City Admin)	Backend
BR-14	Pagination 20/page, newest first	Backend
BR-15	Export Excel only	Backend
BR-16	No bulk actions	Phase 1
BR-17	All writes audit logged	audit_logs
BR-18	Customer timeline aggregates from leads/bookings/communications	Backend
BR-19	Drill-down links to lead/booking detail	Frontend
BR-20	Customer portal login history (if customer logged in)	Viewable
11. AUDIT LOG EVENTS
Event	entity_type	action
Customer edited	customer	update
Customer viewed	❌	Not logged
Customer exported	report_export	export
12. UI STATES
Loading states
List skeleton

Detail skeleton

Timeline loading

Modal loading

Empty states
State	Display
No customers yet	"No customers in your city yet"
No filter results	"No customers found matching filters" + "Clear Filters"
No leads	"No leads yet"
No bookings	"No bookings yet"
No communications	"No communications yet"
No edit history	"No edits recorded"
Error states
API error → toast

Validation error → inline

Forbidden (403) → "You don't have access"

Duplicate email/mobile → inline

Success states
Edited → toast "Customer updated. Edit logged."

Export → auto-download

13. ACCEPTANCE CRITERIA
List
□ List loads with filters + pagination
□ Only own city customers visible
□ Filter by search, source, partner, attribution, consent, date range
□ PII masked in list (mobile partial)
□ Pagination: 20/page, newest first
□ Excel export works
Detail
□ Detail loads with all sections
□ Profile info correct
□ Attribution section visible (source, partner, referral code, lock)
□ Consent info visible
□ Summary metrics correct
□ Timeline tab works
□ Leads tab works (with drill-down)
□ Bookings tab works (with drill-down)
□ Communications tab works
□ Edit history tab works
Edit
□ Edit modal opens
□ Editable fields: first_name, last_name, email, mobile, address
□ Locked fields shown (read-only)
□ Reason required (10–500 chars)
□ Email/mobile uniqueness validated
□ Save → updates + edit history logged
□ Audit log created
□ Cannot edit locked fields (403)
Timeline
□ Full event timeline loads
□ Events from leads, bookings, communications aggregated
□ Pagination works
□ Drill-down links work
General
□ Data auto-scoped to own city
□ Cannot create customers
□ Cannot delete customers
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
14. IMPLEMENTATION CHECKLIST
Backend
□ Create customer_edit_history table
□ GET /api/customers — list (city scope, filters, pagination)
□ GET /api/customers/:id — detail (full context)
□ PATCH /api/customers/:id — limited edit (with reason)
□ GET /api/customers/:id/timeline — full event timeline
□ GET /api/customers/:id/leads
□ GET /api/customers/:id/bookings
□ GET /api/customers/:id/communications
□ GET /api/customers/:id/edit-history
□ GET /api/customers/export — Excel
□ GET /api/customers/stats — KPIs
□ City scope middleware
□ PII masking helper (list view)
□ Locked fields validation (edit)
□ Edit reason validation
□ Email/mobile uniqueness check
□ Edit history logging
□ Timeline aggregation (from leads/bookings/communications)
□ Audit log integration
Frontend
□ Customers list page
□ Filter bar
□ Pagination
□ PII masked display
□ Detail page
□ Basic info card
□ Attribution card
□ Summary stats
□ Timeline tab
□ Leads tab (with drill-down)
□ Bookings tab (with drill-down)
□ Communications tab
□ Edit history tab
□ Edit modal (with reason)
□ Locked fields display
□ Export dropdown (Excel)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-06

text

---

## 🎯 Next: RESPONSIBILITY-CA-07 — Project Approval (City Admin)

Ab **CA-07 (Project Approval)** bana raha hoon? Ya CA-06 mein koi change chahiye?

**CA-07 mein hoga:**
- Own city projects list (filter + pagination)
- Project detail (basic info, media, units, history)
- Project approval queue (builder drafts)
- Approve → publish (customer portal + partner access live)
- Reject (mandatory reason)
- Unpublish (published → draft)
- Archive (any → archived, permanent)
- Internal notes
- Review history
- Excel export

**Batao — CA-07 banau?**
