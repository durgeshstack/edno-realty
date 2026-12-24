# RESPONSIBILITY #11 — Booking Verification (Super Admin + City Admin + Builder)

**Sequence:** #11  
**Role:** Sales Executive (creates) + Builder (confirms) + City Admin/Super Admin (verifies)  
**Depends on:** #1 Auth, #3 Cities, #4 Roles, #7 Builder Onboarding, #9 Project Approval, #10 Inventory Verification  
**Blocks:** #12 Commission Calculation, #13 Payouts, customer/partner visibility

---

## 1. OVERVIEW

Booking is created in CRM by Sales team (customer visits builder office → selects unit). Then **dual verification**:

1. **Builder confirms** (Builder Portal) — booking `pending` → `builder_confirmed`
2. **CRM verifies** (City Admin / Super Admin) — `builder_confirmed` → `crm_verified` → `confirmed`

**Core principles:**
- Booking requires **both** — builder confirmation AND CRM verification (D-14)
- Unit status: `available` → `on_hold` (pending) → `booked` (confirmed)
- Auto-cancel after X days if builder doesn't act (configurable, default 7 days) + reminders until action
- Cancellation after confirmed → 30-day clawback window (D-21)
- Partner attribution preserved from lead → booking
- Booking ID format: `BOOK-YYYY-XXXX`

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #3 Cities setup complete
- [ ] #4 Roles & Permissions complete — `booking.create`, `booking.approve`, `booking.cancel` permissions configured
- [ ] #7 Builder Onboarding complete — Builder Portal exists
- [ ] #9 Project Approval complete — at least 1 published project
- [ ] #10 Inventory Verification complete — units exist with `available` status
- [ ] Phase 1 base tables: `bookings`, `booking_status_history`, `units`, `leads`, `customers`, `projects`, `partners`, `builder_commissions`, `partner_commissions`, `commission_clawbacks`, `audit_logs`, `notifications`
- [ ] New columns on `bookings` table (Section 6)
- [ ] New table: `booking_documents` (Section 6)
- [ ] Email + notification infra configured
- [ ] Scheduler/cron infra (for reminders + auto-cancel)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | Who creates booking | **C — Permission-based (`booking.create`)** |
| Q2 | Required fields | All fields required; unit must be `available` or `on_hold` |
| Q2a | Unit availability check | `available` or `on_hold` → allow; `booked`/`sold`/`blocked` → block |
| Q3 | Race condition | **A — DB lock; first wins** |
| Q3a | Unit status during pending | **A — `on_hold`** (reserved); `booked` after confirm |
| Q4 | Builder confirmation | **B — Confirm or reject** |
| Q4a | Builder rejection reason | **B — Optional** |
| Q5 | Builder time limit | **Reminders until action + auto-cancel after X days (configurable, default 7)** |
| Q6 | CRM verify authority | **A + C — City Admin + Super Admin + permission-based** |
| Q7 | CRM verification checks | **B — Data check** |
| Q7a | Booking documents | **A — Optional upload** |
| Q8 | CRM rejection | **C — Reject + cancel separate actions** |
| Q8a | Reject/cancel authority | **A — Permission-based (`booking.approve` / `booking.cancel`)** |
| Q9 | Cancellation after confirmed | **C — 30-day clawback window (per D-21)** |
| Q9a | Commission on cancellation | Per PRD clawback rules (Section 12) |
| Q10 | Who can cancel | **C — Permission-based (`booking.cancel`)** |
| Q11 | Cancellation reason | **A — Mandatory (10–500 chars)** |
| Q11a | Cancellation category | **B — Category + text** |
| Q12 | Editable after creation | **A — Editable while `pending`** |
| Q12a | Editable fields | Booking amount, agreement value, notes, documents; structural locked |
| Q13 | Unit status on cancel | **A — Auto-release to `available`** |
| Q14 | Re-verification after edit | **A + C — Notify builder + reset state** |
| Q15 | Filters & columns | Section 10 |
| Q16 | Detail sections | Section 9 |
| Q17 | Manual status set | **A + C — No arbitrary status; cancel action only** |
| Q18 | Bulk actions | **A — No bulk** |
| Q19 | Notifications | All events (Section 11) |
| Q20 | Export | **Excel only** |
| Q21 | Audit | All writes logged |
| Q22 | Booking ID format | **A — `BOOK-YYYY-XXXX`** |
| Q23 | Customer portal booking | **Confirmed — CRM only; portal = enquiry only** |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Booking creation** (CRM — permission-based)
- **Unit lock** on booking create (`available → on_hold`)
- **Builder confirmation** (Builder Portal — confirm/reject)
- **Reminders** to builder until action (email + in-app, daily)
- **Auto-cancel** after X days (configurable, default 7)
- **CRM verification** (City Admin / Super Admin)
- **CRM reject** (separate from cancel)
- **Booking cancellation** (any stage; permission-based)
- **Cancellation categories** (predefined + free text)
- **Booking edit** (while `pending` only)
- **Documents upload** (optional)
- **Status history** (timeline)
- **Unit status auto-update** (on create, confirm, cancel)
- **Clawback trigger** (on cancel after confirmed — 30-day window)
- **Filters + pagination**
- **Excel export**
- **Notifications** (all events)
- **Audit log**

### ❌ OUT OF SCOPE

- Customer portal booking creation — CRM only
- Commission calculation — #12
- Partner payout — #13
- Payment gateway integration — Phase 2
- Bulk actions — Phase 1 no
- Booking modification post-confirm — must cancel + recreate
- Customer-side cancel — no (staff-mediated)
- Payment tracking beyond booking_amount — Finance ERP
- Refund processing — Finance ERP
- Loan/disbursement — excluded (per PRD)

---

## 5. BOOKING LIFECYCLE

### Statuses

| Status | Meaning | Unit Status |
|---|---|---|
| `pending` | Created by Sales Exec — awaiting builder confirmation | `on_hold` |
| `builder_confirmed` | Builder confirmed — awaiting CRM verification | `on_hold` |
| `crm_verified` | CRM verified — final confirmation in progress | `on_hold` |
| `confirmed` | Both confirmations done — booking complete | `booked` |
| `rejected` | Rejected by builder OR CRM (with reason) | `available` (released) |
| `cancelled` | Cancelled (customer backed out, etc.) | `available` (released) |
| `auto_cancelled` | Auto-cancelled after X days (builder didn't act) | `available` (released) |

### Transition matrix

| From → To | Trigger | Who |
|---|---|---|
| (new) → `pending` | Booking created | Sales Exec / permission |
| `pending` → `builder_confirmed` | Builder confirms | Builder |
| `pending` → `rejected` | Builder rejects | Builder |
| `pending` → `cancelled` | Cancel | permission `booking.cancel` |
| `pending` → `auto_cancelled` | Auto-cancel after X days | System (cron) |
| `builder_confirmed` → `crm_verified` | CRM verifies | City Admin / Super Admin |
| `builder_confirmed` → `rejected` | CRM rejects | City Admin / Super Admin |
| `builder_confirmed` → `cancelled` | Cancel | permission `booking.cancel` |
| `crm_verified` → `confirmed` | Auto (both verifications done) | System |
| `crm_verified` → `cancelled` | Cancel | permission `booking.cancel` |
| `confirmed` → `cancelled` | Cancel (triggers clawback if ≤30 days) | permission `booking.cancel` |

**Note:** `crm_verified → confirmed` is **automatic** — once CRM verifies, booking is considered confirmed (both conditions met). `crm_verified` status may exist for milliseconds in practice, but tracked in history.

### Status flow
┌─────────────────────────┐
│ Sales Exec creates │
└────────────┬────────────┘
▼
┌─────────┐
│ pending │ ← Unit: on_hold
└────┬────┘
│
┌────────────────┼────────────────┐
│ │ │
Builder Cancel Auto-cancel
confirms (any) (X days)
│ │ │
▼ ▼ ▼
builder_confirmed cancelled auto_cancelled
│ (Unit: available)(Unit: available)
│
┌─────────┴─────────┐
│ │
CRM verify CRM reject
│ │
▼ ▼
crm_verified rejected
│ (Unit: available)
│ (auto)
▼
confirmed
(Unit: booked)
│
│ (later)
▼
cancelled
(Unit: available; clawback if ≤30 days)

text

---

## 6. DATABASE SCHEMA

### ALTER `bookings` table

```sql
ALTER TABLE bookings
    ADD COLUMN booking_sequence INT,                           -- for BOOK-YYYY-XXXX format
    ADD COLUMN unit_locked_at TIMESTAMPTZ,                     -- when unit went on_hold
    ADD COLUMN builder_action_deadline TIMESTAMPTZ,            -- auto-cancel deadline
    ADD COLUMN builder_reminder_count INT NOT NULL DEFAULT 0,
    ADD COLUMN last_reminder_sent_at TIMESTAMPTZ,
    ADD COLUMN builder_rejected_at TIMESTAMPTZ,
    ADD COLUMN builder_rejected_by BIGINT REFERENCES builders(id),
    ADD COLUMN builder_rejection_reason TEXT,
    ADD COLUMN crm_rejected_at TIMESTAMPTZ,
    ADD COLUMN crm_rejected_by BIGINT REFERENCES users(id),
    ADD COLUMN crm_rejection_reason TEXT,
    ADD COLUMN cancelled_by BIGINT REFERENCES users(id),
    ADD COLUMN cancelled_at TIMESTAMPTZ,
    ADD COLUMN cancellation_category VARCHAR(50),
    ADD COLUMN cancellation_reason TEXT,
    ADD COLUMN auto_cancelled_at TIMESTAMPTZ,
    ADD COLUMN notes TEXT;

CREATE INDEX idx_bookings_status          ON bookings(status);
CREATE INDEX idx_bookings_unit            ON bookings(unit_id);
CREATE INDEX idx_bookings_customer        ON bookings(customer_id);
CREATE INDEX idx_bookings_project         ON bookings(project_id);
CREATE INDEX idx_bookings_partner         ON bookings(partner_id);
CREATE INDEX idx_bookings_builder_deadline ON bookings(builder_action_deadline)
    WHERE status = 'pending' AND builder_action_deadline IS NOT NULL;

-- Unique booking code per year
CREATE UNIQUE INDEX idx_bookings_code ON bookings(booking_code);

-- Partial unique: only one active booking per unit
CREATE UNIQUE INDEX idx_one_active_booking_per_unit
    ON bookings(unit_id)
    WHERE status IN ('pending', 'builder_confirmed', 'crm_verified', 'confirmed');
Existing booking_status_history (from Phase 1 — confirm)
sql
-- Already exists from Phase 1:
--   id, booking_id, from_status, to_status, changed_by, notes, created_at
-- Add actor_type for clarity
ALTER TABLE booking_status_history
    ADD COLUMN actor_type VARCHAR(20);  -- sales_exec | builder | city_admin | super_admin | system
New table: booking_documents
sql
CREATE TABLE booking_documents (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id      BIGINT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    doc_type        VARCHAR(30) NOT NULL,           -- booking_form | payment_receipt | id_proof | agreement | other
    file_name       VARCHAR(255) NOT NULL,
    file_url        TEXT NOT NULL,                  -- S3 URL
    file_size_bytes BIGINT,
    mime_type       VARCHAR(100),
    uploaded_by     BIGINT REFERENCES users(id),
    uploaded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_bd_booking ON booking_documents(booking_id);
Settings (via settings table from Phase 1)
Setting key	Default	Purpose
booking.builder_action_days	7	Days before auto-cancel
booking.reminder_frequency_hours	24	Reminder interval
booking.clawback_window_days	30	Days after confirmed for full clawback
booking.booking_code_prefix	BOOK	Prefix for booking code
Note: Super Admin can change booking.builder_action_days from Settings (#16).

7. API ENDPOINTS
7.1 Booking Management (CRM — Admin/Sales)
#	Method	Endpoint	Purpose
1	GET	/api/bookings	List (filter + pagination)
2	POST	/api/bookings	Create booking
3	GET	/api/bookings/:id	Detail
4	PATCH	/api/bookings/:id	Edit (while pending)
5	POST	/api/bookings/:id/verify	CRM verify
6	POST	/api/bookings/:id/reject	CRM reject
7	POST	/api/bookings/:id/cancel	Cancel booking
8	POST	/api/bookings/:id/documents	Upload document
9	DELETE	/api/bookings/:id/documents/:docId	Delete document
10	GET	/api/bookings/export	Excel export
11	GET	/api/bookings/stats	Pending counts for badges
7.2 Builder Confirmation (Builder Portal)
#	Method	Endpoint	Purpose
12	GET	/api/builder/bookings	List builder's bookings
13	GET	/api/builder/bookings/:id	Detail
14	POST	/api/builder/bookings/:id/confirm	Confirm booking
15	POST	/api/builder/bookings/:id/reject	Reject booking
7.3 System / Cron
#	Method	Endpoint	Purpose
—	(cron)	Send reminders	Daily reminder to builders
—	(cron)	Auto-cancel	Cancel pending bookings past deadline
8. API DETAILS
8.1 POST /api/bookings — Create Booking
Request:

json
{
  "lead_id": 500,
  "unit_id": 1001,
  "booking_date": "2026-12-20",
  "booking_amount": 200000,
  "total_value": 4500000,
  "agreement_value": 4450000,
  "partner_id": 10,
  "sales_exec_id": 8,
  "call_center_exec_id": 5,
  "notes": "Customer visited builder office, paid token amount"
}
Validation:

lead_id — required, valid lead (not deleted)

unit_id — required, valid unit, status must be available or on_hold

booking_date — required, not future

booking_amount — required, > 0

total_value — required, > 0

agreement_value — optional (default = total_value)

partner_id — optional; if provided, must be active partner mapped to project's city

sales_exec_id — required, user with booking.create permission

call_center_exec_id — optional

Race condition handling:

sql
BEGIN;
  -- Lock unit row
  SELECT * FROM units WHERE id = :unitId FOR UPDATE;

  -- Check status
  IF unit.status NOT IN ('available', 'on_hold') THEN
    ROLLBACK;
    RETURN 409 "Unit not available for booking (current status: X)";
  END IF;

  -- Check no active booking
  SELECT COUNT(*) FROM bookings
  WHERE unit_id = :unitId
    AND status IN ('pending', 'builder_confirmed', 'crm_verified', 'confirmed');
  IF count > 0 THEN
    ROLLBACK;
    RETURN 409 "Unit already has an active booking";
  END IF;

  -- Create booking
  INSERT INTO bookings (
    booking_code, booking_sequence, lead_id, customer_id,
    project_id, unit_id, partner_id, ...
  ) VALUES (...);

  -- Lock unit → on_hold
  UPDATE units SET status = 'on_hold', last_verified_at = NOW()
  WHERE id = :unitId;

  COMMIT;
Booking code generation:

javascript
function generateBookingCode(year) {
  // Get max sequence for current year
  const maxSeq = await db.query(`
    SELECT COALESCE(MAX(booking_sequence), 0) as max
    FROM bookings
    WHERE EXTRACT(YEAR FROM created_at) = $1
  `, [year]);

  const nextSeq = maxSeq + 1;
  const code = `BOOK-${year}-${String(nextSeq).padStart(4, '0')}`;

  return { code, sequence: nextSeq };
}
On success:

Unit locked (on_hold)

builder_action_deadline = NOW() + booking.builder_action_days (default 7 days)

Insert booking_status_history row (from_status=null, to_status='pending')

Send notifications: builder (to confirm), sales manager (optional)

Send builder reminder email (initial)

Audit log

Success (201):

json
{
  "id": 100,
  "booking_code": "BOOK-2026-0001",
  "status": "pending",
  "unit": {
    "id": 1001,
    "unit_number": "A-101",
    "status": "on_hold"
  },
  "customer": {
    "id": 250,
    "name": "Rahul Sharma",
    "mobile": "9876543210"
  },
  "project": {
    "id": 25,
    "name": "Green Valley Residency",
    "project_code": "PRJ0025"
  },
  "partner": {
    "id": 10,
    "name": "Sharma Properties",
    "partner_code": "PART0001"
  },
  "booking_date": "2026-12-20",
  "booking_amount": 200000,
  "total_value": 4500000,
  "agreement_value": 4450000,
  "builder_action_deadline": "2026-12-27T10:00:00Z",
  "created_at": "2026-12-20T10:00:00Z"
}
Errors:

400 — validation error

409 — unit not available / already has active booking

404 — lead/unit not found

8.2 GET /api/bookings — List
Query params:

text
?search=BOOK-2026-0001            (booking_code, customer name/mobile, unit number, project name)
&city_id=1
&builder_id=1
&project_id=25
&unit_id=1001
&status=pending|builder_confirmed|crm_verified|confirmed|rejected|cancelled|auto_cancelled|all
&partner_filter=attributed|direct|all  (default all)
&date_from=2026-12-01
&date_to=2026-12-31
&show_cancelled=false               (default false — exclude cancelled/rejected/auto_cancelled)
&page=1&limit=20
&sort_by=created_at|booking_date   (default created_at DESC)
&sort_order=asc|desc
Role scoping:

City Admin: only own city's bookings

Super Admin: all bookings

Sales Executive: only bookings they created (or assigned)

Sales Manager: team's bookings

Response:

json
{
  "data": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "customer": { "id": 250, "name": "Rahul Sharma", "mobile": "9876543210" },
      "project": { "id": 25, "name": "Green Valley Residency" },
      "unit": { "id": 1001, "unit_number": "A-101", "unit_type": "2 BHK" },
      "partner": { "id": 10, "name": "Sharma Properties" },
      "booking_date": "2026-12-20",
      "booking_amount": 200000,
      "total_value": 4500000,
      "agreement_value": 4450000,
      "status": "pending",
      "builder_action_deadline": "2026-12-27T10:00:00Z",
      "builder_confirmed_at": null,
      "crm_verified_at": null,
      "created_at": "2026-12-20T10:00:00Z"
    }
  ],
  "pagination": { ... },
  "filters": { ... }
}
8.3 GET /api/bookings/:id — Detail
Response:

json
{
  "id": 100,
  "booking_code": "BOOK-2026-0001",
  "status": "builder_confirmed",
  "booking_date": "2026-12-20",
  "booking_amount": 200000,
  "total_value": 4500000,
  "agreement_value": 4450000,
  "notes": "Customer visited builder office...",

  "customer": {
    "id": 250,
    "customer_code": "CUST0250",
    "name": "Rahul Sharma",
    "mobile": "9876543210",
    "email": "rahul@example.com"
  },
  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" }
  },
  "builder": {
    "id": 1,
    "builder_code": "BLD0001",
    "name": "ABC Developers"
  },
  "unit": {
    "id": 1001,
    "unit_number": "A-101",
    "floor": "1",
    "unit_type": "2 BHK",
    "area_sqft": 1000,
    "price": 4500000
  },
  "partner": {
    "id": 10,
    "partner_code": "PART0001",
    "name": "Sharma Properties",
    "referral_code": "RAJESH10"
  },
  "lead": { "id": 500, "lead_code": "LEAD0500" },
  "sales_exec": { "id": 8, "name": "Amit Kumar" },
  "call_center_exec": { "id": 5, "name": "Priya Singh" },

  "timeline": {
    "created_at": "2026-12-20T10:00:00Z",
    "created_by": { "id": 8, "name": "Amit Kumar" },
    "builder_action_deadline": "2026-12-27T10:00:00Z",
    "builder_confirmed_at": "2026-12-20T14:00:00Z",
    "builder_confirmed_by": { "id": 1, "name": "ABC Developers" },
    "crm_verified_at": null,
    "crm_verified_by": null,
    "confirmed_at": null,
    "cancelled_at": null,
    "cancelled_by": null
  },

  "documents": [
    {
      "id": 50,
      "doc_type": "booking_form",
      "file_name": "booking_form.pdf",
      "file_url": "https://s3.../booking_form.pdf",
      "uploaded_at": "2026-12-20T11:00:00Z",
      "uploaded_by": { "id": 8, "name": "Amit Kumar" }
    }
  ],

  "status_history": [
    {
      "from_status": null,
      "to_status": "pending",
      "actor_type": "sales_exec",
      "changed_by": { "id": 8, "name": "Amit Kumar" },
      "created_at": "2026-12-20T10:00:00Z"
    },
    {
      "from_status": "pending",
      "to_status": "builder_confirmed",
      "actor_type": "builder",
      "changed_by": { "id": 1, "name": "ABC Developers" },
      "created_at": "2026-12-20T14:00:00Z"
    }
  ],

  "commission": {
    "partner_commission_id": null,
    "status": "pending_booking_confirmation"
  },

  "can_verify": true,
  "can_reject": true,
  "can_cancel": true,
  "can_edit": false
}
8.4 PATCH /api/bookings/:id — Edit Booking
Allowed only while status = 'pending'.

Request (partial):

json
{
  "booking_amount": 250000,
  "agreement_value": 4400000,
  "notes": "Updated after customer negotiation"
}
Editable fields:

booking_amount

agreement_value

notes

call_center_exec_id

Locked fields (cannot edit):

customer_id

project_id

unit_id

partner_id

booking_date

total_value

Validation:

Booking must be pending status

booking_amount > 0

agreement_value > 0, ≤ total_value

On success:

Update fields

Insert booking_status_history row (status stays pending; notes log the edit)

Notify builder — "Booking updated, please re-confirm" (if builder already viewed)

Audit log

Success (200): Updated booking object

Error (409):

json
{
  "error": "not_editable",
  "message": "Booking can only be edited while pending. Current status: builder_confirmed"
}
8.5 POST /api/bookings/:id/verify — CRM Verify
Request:

json
{
  "notes": "Data verified against builder confirmation"  // optional
}
Validation:

Booking status = builder_confirmed (builder must have confirmed first)

Reviewer = City Admin (own city) or Super Admin (or permission booking.approve)

Booking's project's city matches reviewer's scope (for City Admin)

On success:

sql
BEGIN;
  -- Verify booking
  UPDATE bookings SET
    status = 'crm_verified',
    crm_verified_at = NOW(),
    crm_verified_by = :currentUserId
  WHERE id = :bookingId;

  -- Auto-confirm (both verifications done)
  UPDATE bookings SET
    status = 'confirmed'
  WHERE id = :bookingId;

  -- Lock unit
  UPDATE units SET
    status = 'booked',
    last_verified_at = NOW()
  WHERE id = :unitId;

  -- Status history entries (crm_verified + confirmed)
  INSERT INTO booking_status_history ...
COMMIT;
Notifications:

Builder — booking confirmed

Partner (if attributed) — booking confirmed

Sales Exec — booking confirmed

Trigger commission calculation (#12)

Success (200):

json
{
  "id": 100,
  "status": "confirmed",
  "verified_at": "2026-12-20T16:00:00Z",
  "verified_by": { "id": 5, "name": "Rahul Sharma" },
  "unit_status_updated": { "id": 1001, "status": "booked" },
  "commission_triggered": true,
  "message": "Booking verified and confirmed."
}
Errors:

400 — booking not in builder_confirmed status

403 — City Admin trying to verify other city's booking

404 — not found

8.6 POST /api/bookings/:id/reject — CRM Reject
Request:

json
{
  "reason": "Booking amount mismatch — builder confirmed 2.5L, CRM shows 2L"  // REQUIRED
}
Validation:

Booking status = builder_confirmed (or pending — allow CRM to reject even without builder confirmation? — recommend: only builder_confirmed)

reason — required, 10–500 chars

Reviewer = City Admin (own city) or Super Admin

On success:

Booking status → rejected

crm_rejected_at, crm_rejected_by, crm_rejection_reason

Unit released: units.status = 'available' (if no other active booking)

Notify builder + sales exec

Audit log

Success (200):

json
{
  "id": 100,
  "status": "rejected",
  "reason": "Booking amount mismatch...",
  "unit_released": { "id": 1001, "status": "available" },
  "message": "Booking rejected. Builder and sales exec notified."
}
8.7 POST /api/bookings/:id/cancel — Cancel Booking
Request:

json
{
  "category": "customer_backed_out",
  "reason": "Customer found another property nearby"  // REQUIRED
}
Categories (predefined):

customer_backed_out

payment_failed

found_other_property

builder_issue

price_disagreement

other

Validation:

category — required, must be one of predefined

reason — required, 10–500 chars

Booking status in pending | builder_confirmed | crm_verified | confirmed

User has booking.cancel permission (Sales Exec can cancel own booking only while pending; others need broader permission)

Authorization rules:

Status	Who can cancel
pending	Sales Exec (creator) + permission booking.cancel
builder_confirmed	City Admin + Super Admin + permission booking.cancel
crm_verified	City Admin + Super Admin + permission booking.cancel
confirmed	City Admin + Super Admin + permission booking.cancel
On success:

sql
BEGIN;
  -- Cancel booking
  UPDATE bookings SET
    status = 'cancelled',
    cancelled_at = NOW(),
    cancelled_by = :currentUserId,
    cancellation_category = :category,
    cancellation_reason = :reason
  WHERE id = :bookingId;

  -- Release unit
  UPDATE units SET status = 'available', last_verified_at = NOW()
  WHERE id = :unitId;

  -- Insert history
  INSERT INTO booking_status_history ...

  -- Commission clawback check (if confirmed)
  IF was_confirmed THEN
    -- Trigger clawback flow (Section 12)
    -- Determine if within 30-day window
    IF days_since_confirmation <= 30 THEN
      -- Full clawback
      -- Reverse builder commission (if received)
      -- Reverse partner commission (or add clawback if paid)
    ELSE
      -- Per contract terms — Phase 1: manual handling by Accountant
    END IF;
  END IF;
COMMIT;
Success (200):

json
{
  "id": 100,
  "status": "cancelled",
  "unit_released": { "id": 1001, "status": "available" },
  "clawback": {
    "applicable": true,
    "days_since_confirmation": 15,
    "within_window": true,
    "status": "triggered"
  },
  "message": "Booking cancelled. Unit released. Clawback triggered."
}
Clawback edge cases:

If booking was pending / builder_confirmed / crm_verified (not yet confirmed) → no commission existed → no clawback

If confirmed and ≤30 days → full clawback (auto)

If confirmed and >30 days → per builder terms (manual handling)

8.8 POST /api/bookings/:id/documents — Upload Document
Request: multipart/form-data

text
doc_type: booking_form
file: <PDF/JPG/PNG>
Validation:

doc_type — one of predefined (booking_form, payment_receipt, id_proof, agreement, other)

File: max 10 MB, PDF/JPG/PNG

Booking exists

On success:

Upload to S3

Insert booking_documents row

Audit log

Success (201):

json
{
  "id": 51,
  "doc_type": "booking_form",
  "file_name": "booking_form.pdf",
  "file_url": "https://s3.../booking_form.pdf",
  "uploaded_at": "2026-12-20T11:00:00Z"
}
8.9 DELETE /api/bookings/:id/documents/:docId
Delete document. Audit log.

8.10 Builder Confirmation (Builder Portal)
GET /api/builder/bookings

List builder's bookings (for own projects).

Filters: status, project, date range, show cancelled

Response:

json
{
  "data": [
    {
      "id": 100,
      "booking_code": "BOOK-2026-0001",
      "project": { "id": 25, "name": "Green Valley Residency" },
      "unit": { "id": 1001, "unit_number": "A-101" },
      "customer": { "name": "Rahul Sharma" },
      "booking_date": "2026-12-20",
      "booking_amount": 200000,
      "total_value": 4500000,
      "status": "pending",
      "action_deadline": "2026-12-27T10:00:00Z",
      "days_until_auto_cancel": 6
    }
  ]
}
POST /api/builder/bookings/:id/confirm

Builder confirms booking:

json
{
  "notes": "Confirmed. Customer paid token amount at office."  // optional
}
→ status: pending → builder_confirmed
→ Notify City Admin + Super Admin + Sales Exec

POST /api/builder/bookings/:id/reject

Builder rejects:

json
{
  "reason": "Unit already sold via direct channel"  // optional (Q4a=B)
}
→ status: pending → rejected
→ Unit released to available
→ Notify Sales Exec + City Admin + Super Admin

Note: Builder can only confirm/reject while status = pending. After CRM verify/confirm → locked.

8.11 GET /api/bookings/stats — Pending Counts
Response:

json
{
  "pending_builder_confirmation": 5,
  "pending_crm_verification": 3,
  "confirmed_this_month": 12,
  "cancelled_this_month": 2,
  "auto_cancelled_this_month": 1,
  "by_city": [
    { "city_id": 1, "city_name": "Jaipur", "pending_builder": 3, "pending_crm": 2 },
    { "city_id": 2, "city_name": "Delhi", "pending_builder": 2, "pending_crm": 1 }
  ]
}
8.12 GET /api/bookings/export — Excel Export
Query params: same as list
Filename: Bookings_2026-12-20.xlsx

Columns: Booking Code, Customer, Project, Unit, Partner, Booking Amount, Total Value, Agreement Value, Status, Booking Date, Builder Confirmed At, CRM Verified At, Confirmed At, Cancelled At, Cancellation Reason

9. FRONTEND SCREENS
9.1 Booking List
URL: /admin/bookings

text
┌──────────────────────────────────────────────────────────────┐
│  Bookings                           [Export ▾] [+ Add Booking]│
├──────────────────────────────────────────────────────────────┤
│  [Search______] [City ▾] [Builder ▾] [Project ▾] [Status ▾] │
│  [Partner ▾] [Date Range ▾] [Show Cancelled ☐]               │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬─────────────┬──────────┬───────┬───────┬────────┐  │
│  │Code  │Customer     │Project   │Unit   │Partner│Status  │  │
│  ├──────┼─────────────┼──────────┼───────┼───────┼────────┤  │
│  │B0001 │Rahul Sharma │GreenVal. │A-101  │Sharma │ 🟢 Pnd │  │
│  │B0002 │Priya Singh  │Skyline   │B-205  │—      │ 🟡 BC  │  │
│  │B0003 │Amit Kumar   │GreenVal. │A-102  │Royal  │ 🟢 Cnf │  │
│  └──────┴─────────────┴──────────┴───────┴───────┴────────┘  │
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 45       20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Status badges:

🟢 Confirmed

🟡 Builder Confirmed (pending CRM verify)

⏳ Pending (builder confirmation)

🔴 Rejected

⚫ Cancelled

⚠️ Auto-Cancelled

Row actions:

View

Verify (if builder_confirmed and user can verify)

Reject (if builder_confirmed)

Cancel (if cancellable)

Edit (if pending)

9.2 Create Booking Modal
text
┌──────────────────────────────────────────┐
│  Create Booking                      ✕  │
├──────────────────────────────────────────┤
│  Lead *         [Search lead ▾]         │
│  Customer       (auto-filled from lead) │
│  Project *      [Dropdown ▾]            │
│  Unit *         [Dropdown ▾]            │
│                 (available / on_hold)   │
│  Partner        [Dropdown ▾]            │
│                 (optional)              │
│  Booking Date * [Date picker]           │
│  Booking Amount * [____________]        │
│  Total Value *   [____________]         │
│  Agreement Value [____________]         │
│  Sales Exec *    [Dropdown ▾]           │
│  Call Center     [Dropdown ▾]           │
│  Notes           [____________]         │
│                                          │
│  ⚠️ Unit will be locked (on_hold)       │
│  until booking is verified or cancelled │
├──────────────────────────────────────────┤
│             [Cancel]  [Create Booking]  │
└──────────────────────────────────────────┘
Behavior:

Lead dropdown → searches leads (by name/mobile/lead_code)

On lead select → auto-fills customer

Project dropdown → filtered by lead's project (if set) or all

Unit dropdown → filtered by project, status available or on_hold

Partner dropdown → filtered by partner mapped to project's city

On submit → optimistic add to list → API call

9.3 Booking Detail
URL: /admin/bookings/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back  BOOK-2026-0001 · Confirmed       [+ Verify] [⋮]    │
├──────────────────────────────────────────────────────────────┤
│  STATUS TIMELINE                                              │
│  ┌────────────────────────────────────────────────────┐      │
│  │ ✅ Created         Dec 20, 10:00 · Amit Kumar      │      │
│  │ ✅ Builder Conf.   Dec 20, 14:00 · ABC Developers  │      │
│  │ ✅ CRM Verified    Dec 20, 16:00 · Rahul Sharma    │      │
│  │ ✅ Confirmed       Dec 20, 16:00 · System          │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  CUSTOMER                                                     │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Name                │ Rahul Sharma                   │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Email               │ rahul@example.com              │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  PROJECT & UNIT                                               │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Builder             │ ABC Developers                 │    │
│  │ Unit                │ A-101 · 2 BHK · 1000 sqft      │    │
│  │ Price               │ ₹45,00,000                     │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  BOOKING DETAILS                                              │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Booking Date        │ Dec 20, 2026                   │    │
│  │ Booking Amount      │ ₹2,00,000                      │    │
│  │ Total Value         │ ₹45,00,000                     │    │
│  │ Agreement Value     │ ₹44,50,000                     │    │
│  │ Partner             │ Sharma Properties (PART0001)   │    │
│  │ Sales Executive     │ Amit Kumar                     │    │
│  │ Call Center Exec    │ Priya Singh                    │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  DOCUMENTS (1)                                                │
│  • booking_form.pdf · [View] [Delete]                        │
│  [+ Upload Document]                                          │
│                                                               │
│  COMMISSION                                                   │
│  • Partner Commission: Calculated (₹40,050) [View →]         │
│                                                               │
│  AUDIT HISTORY                                                │
│  [View full →]                                                │
└──────────────────────────────────────────────────────────────┘
9.4 CRM Verify Modal
text
┌──────────────────────────────────────┐
│  Verify Booking                  ✕  │
├──────────────────────────────────────┤
│  BOOK-2026-0001                      │
│  Rahul Sharma · A-101 · Green Valley │
│                                      │
│  Builder Confirmation:                │
│  ✅ Confirmed by ABC Developers      │
│     Dec 20, 14:00                    │
│                                      │
│  Verify booking data:                 │
│  ☐ Booking amount matches builder    │
│  ☐ Agreement value matches           │
│  ☐ Customer details correct          │
│                                      │
│  Notes (optional)                     │
│  [__________________________________]│
│                                      │
│  Once verified:                       │
│  ✅ Unit → Booked                     │
│  ✅ Commission calculation triggered │
│  ✅ Partner + Builder notified        │
├──────────────────────────────────────┤
│           [Cancel]  [Verify & Confirm]│
└──────────────────────────────────────┘
9.5 CRM Reject Modal
text
┌──────────────────────────────────────┐
│  Reject Booking                  ✕  │
├──────────────────────────────────────┤
│  BOOK-2026-0001                      │
│                                      │
│  Reason * (mandatory)                │
│  ┌──────────────────────────────────┐│
│  │ Booking amount mismatch — builder ││
│  │ confirmed 2.5L, CRM shows 2L      ││
│  └──────────────────────────────────┘│
│  10–500 characters                   │
│                                      │
│  ⚠️ Builder and sales exec will be   │
│  notified. Unit will be released.    │
├──────────────────────────────────────┤
│           [Cancel]  [Reject]         │
└──────────────────────────────────────┘
9.6 Cancel Booking Modal
text
┌──────────────────────────────────────┐
│  Cancel Booking                  ✕  │
├──────────────────────────────────────┤
│  BOOK-2026-0001 · Confirmed          │
│  Rahul Sharma · A-101 · Green Valley │
│                                      │
│  Category *                           │
│  [Dropdown ▾]                         │
│    • Customer backed out              │
│    • Payment failed                   │
│    • Found other property             │
│    • Builder issue                    │
│    • Price disagreement               │
│    • Other                            │
│                                      │
│  Reason * (mandatory)                │
│  [__________________________________]│
│                                      │
│  ⚠️ This booking was CONFIRMED       │
│  (Dec 20, 16:00 — 5 days ago)        │
│                                       │
│  Cancellation will:                   │
│  • Release unit to Available          │
│  • Trigger commission clawback        │
│    (within 30-day window)             │
│  • Notify builder + partner           │
├──────────────────────────────────────┤
│           [Back]  [Cancel Booking]   │
└──────────────────────────────────────┘
9.7 Builder Portal — Booking Confirmation
URL: Builder Portal → Bookings

text
┌──────────────────────────────────────────────────────────────┐
│  My Bookings                                                  │
├──────────────────────────────────────────────────────────────┤
│  [Status ▾] [Project ▾] [Date Range ▾]                       │
├──────────────────────────────────────────────────────────────┤
│  PENDING CONFIRMATION (3)                                     │
│  ┌──────────────────────────────────────────────────────┐    │
│  │ BOOK-2026-0001 · A-101 · Green Valley                │    │
│  │ Rahul Sharma · ₹2,00,000 · Dec 20                    │    │
│  │ ⏰ Auto-cancel in 6 days (Dec 27)                     │    │
│  │ [View Detail] [Confirm] [Reject]                     │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                               │
│  CONFIRMED (12)                                               │
│  ...                                                          │
└──────────────────────────────────────────────────────────────┘
Detail screen:

Customer info, unit, amounts, dates

Documents (view)

Timeline

Action buttons: [Confirm] [Reject]

Confirm modal:

text
┌──────────────────────────────────────┐
│  Confirm Booking                 ✕  │
├──────────────────────────────────────┤
│  BOOK-2026-0001                      │
│  Rahul Sharma · A-101                │
│  ₹2,00,000                           │
│                                      │
│  Notes (optional)                     │
│  [__________________________________]│
│                                      │
│  Confirming will:                     │
│  • Send booking to CRM for final      │
│    verification                       │
├──────────────────────────────────────┤
│           [Cancel]  [Confirm]        │
└──────────────────────────────────────┘
10. LIST FILTERS & COLUMNS
10.1 Filters
Filter	Type	Options
Search	Text	Booking code, customer name/mobile, unit number, project
City	Dropdown	Multi-select
Builder	Dropdown	Multi-select
Project	Dropdown	Depends on city/builder
Status	Dropdown	All statuses
Partner	Dropdown	Attributed / Direct / All
Date From	Date picker	Booking date
Date To	Date picker	—
Show Cancelled	Toggle	Include cancelled/rejected/auto_cancelled
10.2 Columns
Column	Details
Booking Code	BOOK-YYYY-XXXX
Customer	Name + mobile
Project	Name
Unit	Unit number + type
Partner	Name or "—" (direct)
Booking Amount	₹
Total Value	₹
Status	Badge
Booking Date	Date
Builder Confirmed At	Timestamp or "—"
CRM Verified At	Timestamp or "—"
Actions	Dropdown
11. NOTIFICATIONS
Event	Notify	Channel
Booking created	Builder (to confirm)	Email + in-app
Booking created	Sales Manager (optional, if configured)	In-app
Reminder — builder hasn't acted	Builder	Email (daily until action)
Builder confirmed	City Admin + Super Admin + Sales Exec	Email + in-app
Builder rejected	Sales Exec + City Admin + Super Admin	Email + in-app
CRM verified → confirmed	Builder + Partner (if attributed) + Sales Exec	Email + in-app
CRM rejected	Builder + Sales Exec	Email + in-app
Booking cancelled	Builder + Partner (if attributed) + Sales Exec	Email + in-app
Auto-cancelled	Builder + Sales Exec + City Admin	Email + in-app
Commission calculated	Partner (from #12)	Email + in-app
12. CLAWBACK TRIGGER (from booking cancel)
When booking is cancelled:

javascript
async function handleCancellationClawback(booking) {
  // Only if booking was confirmed
  if (booking.status !== 'confirmed') return;

  const daysSinceConfirm = daysBetween(booking.confirmed_at, NOW());

  // 30-day window (from D-21, configurable)
  const windowDays = await getSetting('booking.clawback_window_days', 30);

  if (daysSinceConfirm <= windowDays) {
    // Full clawback
    await triggerFullClawback(booking);
  } else {
    // Per builder terms — manual handling
    await flagForManualReview(booking);
  }
}

async function triggerFullClawback(booking) {
  // 1. Reverse builder commission (if received)
  const builderCommission = await getBuilderCommission(booking.id);
  if (builderCommission?.status === 'received') {
    await reverseBuilderCommission(builderCommission);
  }

  // 2. Reverse partner commission
  const partnerCommission = await getPartnerCommission(booking.id);
  if (partnerCommission) {
    if (partnerCommission.status === 'paid') {
      // Create clawback record
      await createClawback({
        partner_commission_id: partnerCommission.id,
        amount: partnerCommission.total_amount,
        reason: 'booking_cancelled',
        status: 'pending',
        applied_to_payout_id: null  // will be applied to next payout
      });
    } else {
      // Not yet paid → mark as reversed
      await reversePartnerCommission(partnerCommission);
    }
  }

  // 3. Update booking + unit
  // (done in main cancellation flow)
}
Clawback logic (from #12/#13):

Cancel before builder commission received → no partner commission → no clawback

Cancel after builder commission received, before partner paid → partner commission reversed

Cancel after partner paid → clawback record created → applied to next payout

Cancel after 30 days → per builder terms (manual)

Audit log: every clawback action logged.

13. AUTO-CANCEL & REMINDERS (Q5 confirmed)
Reminders
Frequency: daily (configurable via booking.reminder_frequency_hours, default 24h)

Trigger: booking status = 'pending' AND builder_action_deadline > NOW()

Content:

Reminder email to builder

Reminder in-app notification

Subject: "Reminder: Booking pending confirmation — BOOK-2026-0001"

Show: days remaining until auto-cancel

Implementation:

Cron job (every hour) → find bookings pending builder confirmation where last_reminder_sent_at is null OR older than reminder frequency

Send reminder → update builder_reminder_count, last_reminder_sent_at

Stop reminders when booking status changes from pending

Auto-cancel
Trigger: status = 'pending' AND builder_action_deadline <= NOW()

Cron job (every 15 min):

sql
SELECT * FROM bookings
WHERE status = 'pending'
  AND builder_action_deadline <= NOW()
  AND deleted_at IS NULL;
For each:

Status → auto_cancelled

auto_cancelled_at = NOW()

Unit released: units.status = 'available'

Notify: Builder, Sales Exec, City Admin

Insert booking_status_history row (actor_type = 'system')

Audit log

Config: booking.builder_action_days (default 7 days). Super Admin can change from Settings.

14. BUSINESS RULES
#	Rule	Enforcement
BR-1	Booking creation requires permission booking.create	Backend RBAC
BR-2	Unit must be available or on_hold at creation	Race condition lock
BR-3	Only one active booking per unit	Unique partial index
BR-4	Unit goes on_hold at booking creation	Transaction
BR-5	Builder action deadline = creation + X days (default 7)	Backend
BR-6	Daily reminders to builder until action	Cron
BR-7	Auto-cancel after deadline	Cron
BR-8	Both verifications required — builder + CRM	State machine
BR-9	CRM verification only when builder has confirmed	Status check
BR-10	After CRM verify → auto-confirm	Transaction
BR-11	Unit → booked at confirmed	Auto-update
BR-12	Unit → available at cancel/reject/auto-cancel	Auto-update
BR-13	Booking edit only while pending	Status check
BR-14	Structural fields locked after creation	Validation
BR-15	Edit while pending → resets builder attention (notification)	Backend
BR-16	Cancel reason mandatory (10–500 chars)	Validation
BR-17	Cancel category from predefined list + text	Validation
BR-18	Cancel authority — permission-based + status-based rules	RBAC
BR-19	Cancellation after confirmed → clawback (30-day window)	Trigger
BR-20	Cancel >30 days → manual handling	Flag for review
BR-21	Reject vs Cancel — separate actions, different triggers	State machine
BR-22	No arbitrary status change — workflow only	No status PATCH
BR-23	Bulk actions not supported	No endpoint
BR-24	Partner attribution preserved from lead → booking	Field copied
BR-25	Partner must be mapped to project's city (if attributed)	Validation
BR-26	Booking code BOOK-YYYY-XXXX	Backend
BR-27	Booking unique code	Unique index
BR-28	2FA not required for booking actions	—
BR-29	Documents optional, max 10 MB	Upload validation
BR-30	All writes audit logged	audit_logs
BR-31	Excel export filtered	Export endpoint
BR-32	Auto-cancel sends all notifications	Cron
BR-33	CRM rejection requires builder_confirmed status	Status check
BR-34	Builder rejection reason optional	Validation
BR-35	Builder rejection releases unit	Auto-update
15. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Booking created	booking	create	code, customer, unit, amounts, partner
Unit locked	unit	status_update	available → on_hold (auto)
Booking edited	booking	update	old vs new
Builder confirmed	booking	builder_confirm	actor = builder
Builder rejected	booking	builder_reject	reason
CRM verified	booking	crm_verify	actor = reviewer
CRM rejected	booking	crm_reject	reason
Booking confirmed	booking	confirm	auto (both done)
Booking cancelled	booking	cancel	category, reason
Booking auto-cancelled	booking	auto_cancel	system
Unit released	unit	status_update	→ available (auto)
Unit booked	unit	status_update	on_hold → booked (auto)
Document uploaded	booking_document	create	doc_type, file
Document deleted	booking_document	delete	doc_type
Clawback triggered	commission_clawback	create	amount, reason
Builder commission reversed	builder_commission	reverse	amount
Partner commission reversed	partner_commission	reverse	amount
Reminder sent	booking	reminder_sent	count
16. UI STATES
Loading states
List skeleton

Detail skeleton

Button loading

Empty states
State	Display
No bookings yet	"No bookings yet" + "Add Booking" CTA
No filter results	"No bookings found matching filters" + "Clear Filters"
No documents	"No documents uploaded" + "Upload" CTA
No status history	"No history yet"
No pending approvals	"All caught up! 🎉" (dashboard badge)
Error states
API error → toast

Unit not available → 409 error modal

Optimistic failure → rollback + toast

Forbidden (403) → "You don't have access"

Validation error → inline error

Success states
Created → toast "Booking created. Builder notified."

Verified → toast "Booking confirmed. Commission calculation triggered."

Rejected → toast "Booking rejected. Builder notified."

Cancelled → toast "Booking cancelled. Unit released."

Auto-cancelled → toast "Booking auto-cancelled (builder didn't confirm in time)"

Document uploaded → toast

17. ACCEPTANCE CRITERIA
Booking Creation
□ Create booking form works
□ Lead search + auto-fill customer
□ Project → Unit cascade works
□ Unit availability check (available/on_hold only)
□ Race condition: two simultaneous bookings → one wins
□ Booking code generated BOOK-YYYY-XXXX
□ Unit status → on_hold immediately
□ Builder action deadline set (default 7 days)
□ Builder notified (email + in-app)
□ Audit log entry created
□ Partner attribution preserved if provided
□ Partner must be mapped to project's city
Builder Confirmation
□ Builder sees pending bookings in Builder Portal
□ Days remaining shown
□ Confirm action → status builder_confirmed
□ Reject action → status rejected (reason optional)
□ Unit released on reject
□ Notifications sent on confirm/reject
Reminders
□ Initial reminder sent at booking creation
□ Daily reminders until builder acts
□ Reminder stops when status changes from pending
□ Reminder count tracked
Auto-Cancel
□ After X days (configurable), booking auto-cancels
□ Unit released
□ Notifications sent (builder, sales exec, city admin)
□ History entry with actor_type = 'system'
□ Audit log entry
CRM Verification
□ Verify button enabled only when builder_confirmed
□ Verify → status crm_verified → confirmed (auto)
□ Unit → booked
□ Commission calculation triggered (#12)
□ Notifications sent (builder, partner, sales exec)
□ Audit log entry
CRM Rejection
□ Reject button → modal with mandatory reason
□ Reject → status rejected
□ Unit released
□ Notifications sent (builder, sales exec)
Cancellation
□ Cancel modal with category + reason (mandatory)
□ Cancel works at any stage (pending/builder_confirmed/crm_verified/confirmed)
□ Unit → available
□ Clawback triggered if confirmed ≤30 days
□ Clawback flag if confirmed >30 days
□ Notifications sent
□ Audit log entry
Edit
□ Edit available only while pending
□ Editable fields: amounts, notes, call_center_exec
□ Locked: customer, unit, project, partner, booking_date
□ Edit triggers builder notification
Documents
□ Upload document (max 10 MB, PDF/JPG/PNG)
□ Multiple documents per booking
□ Download via signed URL
□ Delete document
List & Filters
□ List loads with filters + pagination
□ Search works (booking code, customer, unit, project)
□ Filter by city, builder, project, status, partner, date range
□ Show cancelled toggle
□ Sort by created_at (desc default)
□ Excel export works
General
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Status badges consistent
□ City Admin scoped to own city
18. IMPLEMENTATION CHECKLIST
Backend
□ ALTER bookings table (all new columns)
□ ALTER booking_status_history (actor_type)
□ Create booking_documents table
□ GET /api/bookings — list + filters
□ POST /api/bookings — create (with race condition lock + code gen)
□ GET /api/bookings/:id — detail
□ PATCH /api/bookings/:id — edit (pending only)
□ POST /api/bookings/:id/verify — CRM verify
□ POST /api/bookings/:id/reject — CRM reject
□ POST /api/bookings/:id/cancel — cancel (with clawback trigger)
□ POST /api/bookings/:id/documents — upload
□ DELETE /api/bookings/:id/documents/:docId — delete
□ GET /api/bookings/export — Excel
□ GET /api/bookings/stats — counts
□ Builder side: list, detail, confirm, reject (4 endpoints)
□ Cron job: reminders (hourly)
□ Cron job: auto-cancel (every 15 min)
□ Booking code generator (year-based sequence)
□ Race condition handler (DB lock)
□ Unit status auto-update logic
□ Clawback trigger logic
□ Notification triggers (10 events)
□ Email templates (8+)
□ Audit log integration
□ Permission checks (booking.create, booking.approve, booking.cancel)
Frontend — Admin / CRM
□ Booking list page
□ Filter bar
□ Pagination
□ Create booking modal (lead search, cascades)
□ Booking detail page
□ Status timeline component
□ Document upload + list + delete
□ Verify modal (checklist + notes)
□ Reject modal (reason)
□ Cancel modal (category + reason + clawback warning)
□ Edit modal (pending only)
□ Export dropdown (Excel)
□ Status badges
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Optimistic UI updates
□ Responsive layout
Frontend — Builder Portal
□ Builder bookings list
□ Filter bar
□ Booking detail (read-only for builder)
□ Confirm modal
□ Reject modal (reason optional)
□ Days-until-auto-cancel countdown
□ Status timeline
Cron / Scheduler
□ Reminder job (hourly check)
□ Auto-cancel job (15 min check)
□ Settings: booking.builder_action_days, booking.reminder_frequency_hours, booking.clawback_window_days
19. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #11

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-11-Booking-Verification.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| Booking creation | CRM only (permission-based) |
| Unit lock | `on_hold` on creation → `booked` on confirm |
| Statuses | `pending` → `builder_confirmed` → `crm_verified` → `confirmed` |
| Builder action | Confirm or reject (reason optional) |
| **Reminders** | Daily until action (Q5 confirmed) |
| **Auto-cancel** | After X days (default 7, configurable — Q5 confirmed) |
| CRM verify | Data check; permission-based |
| CRM reject | Separate from cancel; mandatory reason |
| Cancel | Any stage; permission-based; mandatory reason + category |
| Clawback | 30-day window after confirm (D-21) |
| Edit | Only while `pending` |
| Documents | Optional upload (max 10 MB) |
| Booking code | `BOOK-YYYY-XXXX` |
| Race condition | DB lock — first wins |
| Bulk actions | ❌ No |
| Export | Excel only |
| Notifications | 10 events |

---


