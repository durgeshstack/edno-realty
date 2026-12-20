# RESPONSIBILITY #17 — Leads Management (Super Admin + City Admin Oversight)

**Sequence:** #17  
**Role:** Super Admin (full visibility + overrides) + City Admin (own city scoped) + Sales / Call Center (scoped via RBAC)  
**Depends on:** #1 Auth, #3 States & Cities, #4 Roles & Permissions, #7 Builder Onboarding, #8 Partner Approval, #9 Project Approval, #16 Settings & Configuration  
**Blocks:** #11 Booking Verification (lead → booking link), #18 Site Visits, #19 Communication Log, #2 Super Admin Dashboard (leads summary & duplicate alerts)

---

## 1. OVERVIEW

Lead platform ka central entity hai — har customer enquiry (partner referral, customer portal, marketing campaign, walk-in, ya company direct) ek lead se start hoti hai aur site visit → booking → commission tak flow karti hai. Super Admin ko **poori platform ki leads par full read visibility aur controlled override authority** milti hai (reassignment, manual status override, transfer, duplicate resolution, aur Excel export), bina normal call-center/sales operational ownership ko todhe.

**Core principles:**
- **Super Admin = oversight + override** — day-to-day calling/follow-ups Call Center aur Sales teams karti hain; Super Admin escalations, disputes, SLA breaches, aur manual overrides handle karta hai
- **City Admin = city-scoped view** — sirf assigned cities ki leads access kar sakta hai
- **90-day attribution lock** (default, configurable via `lead.attribution_lock_days` ya per-project override) — partner attribution dispute protection
- **Duplicate detection on `(mobile + project)`** (configurable rule in #16) — pending queue mein manual review → `approve` / `reject` / `merge`
- **Mandatory reason + immutable audit log** on every Super Admin override (`assign`, `status`, `transfer`, `resolve_duplicate`)
- **Single source of truth** — `leads` table links directly to `customers` (1:1 per enquiry profile), `site_visits` (1:many), `bookings` (1:many, max 1 active), `communications` (polymorphic), `lead_status_history`, `lead_followups`, and `lead_assignments`

---

## 2. PREREQUISITES

Before implementing this responsibility:

- [ ] #1 Auth complete (`users`, sessions, RBAC middleware)
- [ ] #3 States & Cities complete (`cities` table)
- [ ] #4 Roles & Permissions complete — `lead.view`, `lead.assign`, `lead.update`, `lead.transfer`, `lead.export`, `lead.resolve_duplicate` seeded
- [ ] #8 Partner Approval complete (`partners` table, attribution lock rule confirmed)
- [ ] #9 Project Approval complete (`projects` table)
- [ ] #11 Booking Verification complete (`bookings` table + 16 lead statuses alignment)
- [ ] #15 Audit Logs complete (`logAudit()` helper, immutable `audit_logs` table)
- [ ] #16 Settings & Configuration complete (`lead.duplicate_check_rule`, `lead.attribution_lock_days`, `lead.sla_first_call_minutes`, `lead.sla_followup_hours`, `lead.sla_manager_action_minutes`, `lead.max_per_executive`, `numbering.lead_prefix`)
- [ ] Phase 1 base tables exist (from migration `20260101000023`):
  - `leads`, `lead_status_history`, `lead_followups`, `lead_assignments`, `customers`, `bookings`, `site_visits`, `communications`
- [ ] S3 bucket configured (only if async export > 10k rows is enabled) + Redis cache optional for summary badges

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Super Admin access scope | **All cities, all sources, full override** (assign, status override, transfer, resolve duplicate, export) |
| D-2 | City Admin access scope | **Own assigned cities only** (`city_id IN (user_city_ids)`) |
| D-3 | Lead statuses | **16 fixed statuses** (aligned with [RESPONSIBILITY-11-Booking-Verification.md](./RESPONSIBILITY-11-Booking-Verification.md)) |
| D-4 | Duplicate detection key | **`mobile + project`** default (configurable via `lead.duplicate_check_rule`: `mobile+project` / `mobile+city` / `mobile`) |
| D-5 | Attribution lock window | **90 days default** from lead submit (`lead.attribution_lock_days`, optional per-project override) |
| D-6 | Override reason requirement | **Mandatory** (10–500 chars) for `assign`, `status`, `transfer`, and `resolve_duplicate` |
| D-7 | Transfer vs Assign | **`assign`** = initial/SLA/override reassignment in current queue; **`transfer`** = cross-owner / cross-queue handover requiring `lead.transfer` + mandatory reason |
| D-8 | Bulk actions | **None in Phase 1** (single-record operations only for audit safety) |
| D-9 | Pagination & sorting | **20 per page default** (max 100), server-side sorting on whitelisted columns |
| D-10 | Export format & cap | **Excel (`.xlsx`) only**, max **100,000 rows**, audit logged |
| D-11 | Soft delete only | `deleted_at` timestamp; **hard delete prohibited** (no DELETE endpoint in Phase 1) |
| D-12 | Browser URL IDs | **Opaque encoded IDs** in frontend URLs (`encodeRouteId`/`decodeRouteId`) — never expose raw sequential numeric IDs in browser paths |
| D-13 | Lead → Customer relation | **1:1 logical link** (`leads.customer_id` → `customers.id`; one customer record may appear across multiple project enquiries, each lead maps to exactly one customer) |
| D-14 | Lead → Booking relation | **1:many historical**, **max 1 active booking** (excluding `cancelled`/`rejected`) |
| D-15 | Audit logging | **All writes + exports** logged to immutable `audit_logs` via `logAudit()` |

---

## 4. SCOPE

### ✅ IN SCOPE (Phase 1)

- Leads list page (`/admin/leads`) with global filters, SLA breach highlights, sorting, and 20/page pagination
- Lead detail page (`/admin/leads/:encodedId`) with 8 sections: Basic Info, Customer, Source & Attribution, Timeline, Follow-ups, Site Visits, Booking, Communications
- Lead reassignment override (Super Admin / `lead.assign`) to any eligible active internal employee
- Manual lead status change override (`lead.update`) with transition warning + mandatory reason + `lead_status_history` entry
- Lead transfer (`lead.transfer`) between employees / queues (`call_center` ↔ `sales`) with mandatory reason and history record
- Duplicate Queue (`/admin/leads/duplicate-queue`) showing side-by-side primary vs duplicate candidate with `approve`, `reject`, and `merge` actions (`lead.resolve_duplicate`)
- Attribution lock visibility (source partner, attribution type, referral code, locked-until timestamp, active/expired badge, source priority)
- Site visit history embedded per lead (with drill-down link to [RESPONSIBILITY-18-Site-Visits.md](./RESPONSIBILITY-18-Site-Visits.md))
- Communication history embedded per lead (with drill-down link to [RESPONSIBILITY-19-Communication-Log.md](./RESPONSIBILITY-19-Communication-Log.md))
- Excel export (`.xlsx`, 100k row limit) respecting active filters + role city scope
- Complete immutable audit trail for every mutation and export
- Drill-down links to Customer detail, Partner detail, Project detail, Booking detail ([RESPONSIBILITY-11-Booking-Verification.md](./RESPONSIBILITY-11-Booking-Verification.md))

### ❌ OUT OF SCOPE (Phase 1)

- Bulk lead reassignment / bulk status updates / bulk deletes
- Auto-distribution round-robin configuration UI (managed via backend queue worker + settings)
- Manual lead creation form for Super Admin (leads originate from Partner Portal, Customer Portal, Marketing integrations, Walk-in, or CSV import in separate ops flow)
- Hard deleting leads or altering `lead_status_history`
- Modifying partner commission attribution retroactively after a booking is confirmed (handled exclusively through dispute workflow & #13 reversal entries)
- Dialer / WhatsApp send composer inside Super Admin lead detail (read-only communication history; see #19)
- AI lead scoring — Phase 2

---

## 5. LEAD STATUS LIFECYCLE (16 Statuses)

Exact status enum aligned across dashboard (#2), booking verification (#11), and reports (#14):

| # | Status Code | Stage Group | Meaning |
|---|---|---|---|
| 1 | `new` | Intake | Freshly captured lead, not yet assigned |
| 2 | `assigned` | Contacting | Assigned to Call Center / Sales executive |
| 3 | `first_call_completed` | Contacting | Initial call attempt logged |
| 4 | `interested` | Qualified | Customer expressed interest |
| 5 | `not_interested` | Closed (Negative) | Customer declined |
| 6 | `follow_up` | Qualified | Scheduled callback / nurture |
| 7 | `site_visit_scheduled` | Sales Pipeline | Site visit booked ([RESPONSIBILITY-18-Site-Visits.md](./RESPONSIBILITY-18-Site-Visits.md)) |
| 8 | `site_visit_completed` | Sales Pipeline | Site visit completed with feedback |
| 9 | `booking_completed` | Conversion | Booking created in CRM, pending dual verification |
| 10 | `booking_verified` | Conversion | Builder + CRM verified ([RESPONSIBILITY-11-Booking-Verification.md](./RESPONSIBILITY-11-Booking-Verification.md)) |
| 11 | `commission_received` | Settlement | Builder commission received |
| 12 | `partner_paid` | Settlement | Partner commission payout completed |
| 13 | `lost` | Closed (Negative) | Dropped / unresponsive / bought elsewhere |
| 14 | `cancelled` | Closed (Negative) | Associated booking cancelled |
| 15 | `duplicate` | Intake Queue | Marked duplicate of a primary lead |
| 16 | `invalid` | Closed (Negative) | Wrong number, spam, or junk enquiry |

### Lead Funnel Mapping (for #2 Dashboard)

- **Total Leads:** all non-deleted leads
- **Assigned:** `assigned`, `first_call_completed`, `interested`, `follow_up`, `site_visit_scheduled`, `site_visit_completed`, `booking_completed`, `booking_verified`, `commission_received`, `partner_paid`
- **Interested:** `interested`, `follow_up`, `site_visit_scheduled`, `site_visit_completed`, `booking_completed`, `booking_verified`, `commission_received`, `partner_paid`
- **Site Visit:** `site_visit_scheduled`, `site_visit_completed`, `booking_completed`, `booking_verified`, `commission_received`, `partner_paid`
- **Booking:** `booking_completed`, `booking_verified`, `commission_received`, `partner_paid`
- **Verified:** `booking_verified`, `commission_received`, `partner_paid`

### Override Status Rules

- Normal workflow transitions are validated against standard stage progression.
- **Super Admin override (`lead.update`)** may jump across statuses when fixing operational errors, **except**:
  - Cannot move a lead out of `commission_received` or `partner_paid` (financial lock — handle via #13 clawback/reversal).
  - Moving into `booking_verified` manually is **blocked** — must go through #11 dual verification.
  - Moving into `duplicate` requires specifying `duplicate_of_lead_id` (use duplicate queue resolve endpoint).
  - Every override **requires `reason` (10–500 chars)** and creates both a `lead_status_history` row and an `audit_logs` row with `override: true`.

---

## 6. DATABASE SCHEMA

### Existing Phase 1 Tables (from migration `20260101000023_create_leads_and_sales_tables.ts`)

Already provisioned — **do not recreate**:
- `leads` (`id`, `lead_code`, `customer_id`, `project_id`, `city_id`, `source`, `source_partner_id`, `source_referral_code`, `status`, `current_assigned_to`, `assignment_queue`, `duplicate_of_lead_id`, `duplicate_status`, `attribution_type`, `attribution_locked_until`, `notes`, `created_by`, `created_at`, `updated_at`, `deleted_at`)
- `lead_status_history` (`id`, `lead_id`, `from_status`, `to_status`, `changed_by`, `notes`, `created_at`)
- `lead_followups` (`id`, `lead_id`, `user_id`, `type`, `outcome`, `notes`, `next_followup_at`, `created_at`)
- `lead_assignments` (`id`, `lead_id`, `assigned_to`, `assigned_by`, `assignment_type`, `action_deadline`, `reassigned_at`, `reassign_reason`, `escalated_at`, `escalated_to`, `sla_breached`, `created_at`)
- `customers`, `bookings`, `site_visits`, `communications`

### Schema Hardening Migration (Recommended New Additions)

```sql
-- Migration: harden leads constraints, override/duplicate metadata, and composite indexes
ALTER TABLE leads
  ADD COLUMN IF NOT EXISTS normalized_mobile          VARCHAR(20),
  ADD COLUMN IF NOT EXISTS source_priority            INT NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS duplicate_resolved_by      BIGINT REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS duplicate_resolved_at      TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS duplicate_resolution_note  TEXT,
  ADD COLUMN IF NOT EXISTS is_hot                     BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_activity_at           TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_by                 BIGINT REFERENCES users(id);

-- Backfill normalized mobile from customers (digits only, last 10 digits for India)
UPDATE leads l
SET normalized_mobile = RIGHT(REGEXP_REPLACE(c.mobile, '\D', '', 'g'), 10)
FROM customers c
WHERE c.id = l.customer_id
  AND l.normalized_mobile IS NULL;

-- Enforce valid 16 lead statuses
ALTER TABLE leads
  DROP CONSTRAINT IF EXISTS chk_leads_status;
ALTER TABLE leads
  ADD CONSTRAINT chk_leads_status CHECK (
    status IN (
      'new', 'assigned', 'first_call_completed', 'interested', 'not_interested',
      'follow_up', 'site_visit_scheduled', 'site_visit_completed',
      'booking_completed', 'booking_verified', 'commission_received',
      'partner_paid', 'lost', 'cancelled', 'duplicate', 'invalid'
    )
  );

-- Enforce valid attribution and duplicate states
ALTER TABLE leads
  DROP CONSTRAINT IF EXISTS chk_leads_attribution_type;
ALTER TABLE leads
  ADD CONSTRAINT chk_leads_attribution_type
  CHECK (attribution_type IN ('partner', 'company'));

ALTER TABLE leads
  DROP CONSTRAINT IF EXISTS chk_leads_duplicate_status;
ALTER TABLE leads
  ADD CONSTRAINT chk_leads_duplicate_status
  CHECK (duplicate_status IN ('none', 'pending', 'approved_unique', 'rejected_duplicate', 'merged'));

ALTER TABLE leads
  DROP CONSTRAINT IF EXISTS chk_leads_assignment_queue;
ALTER TABLE leads
  ADD CONSTRAINT chk_leads_assignment_queue
  CHECK (assignment_queue IN ('call_center', 'sales'));

ALTER TABLE leads
  DROP CONSTRAINT IF EXISTS chk_leads_source;
ALTER TABLE leads
  ADD CONSTRAINT chk_leads_source
  CHECK (source IN ('partner', 'customer_portal', 'marketing', 'walk_in', 'company_customer'));

-- Track override metadata on status history
ALTER TABLE lead_status_history
  ADD COLUMN IF NOT EXISTS is_override  BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reason       TEXT;

-- Track transfer type on assignments
ALTER TABLE lead_assignments
  DROP CONSTRAINT IF EXISTS chk_la_assignment_type;
ALTER TABLE lead_assignments
  ADD CONSTRAINT chk_la_assignment_type
  CHECK (assignment_type IN ('auto', 'manual', 'reassign', 'transfer', 'escalation'));

ALTER TABLE lead_assignments
  ADD COLUMN IF NOT EXISTS from_assigned_to  BIGINT REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS from_queue        VARCHAR(20),
  ADD COLUMN IF NOT EXISTS to_queue          VARCHAR(20);

-- Prevent duplicate active non-rejected leads for exact (mobile + project)
-- Only applies when duplicate_status = 'none' OR 'approved_unique'
CREATE UNIQUE INDEX IF NOT EXISTS uq_leads_active_mobile_project
  ON leads (normalized_mobile, project_id)
  WHERE deleted_at IS NULL
    AND project_id IS NOT NULL
    AND normalized_mobile IS NOT NULL
    AND status NOT IN ('duplicate', 'invalid')
    AND duplicate_status = 'none';

-- Performance indexes for list filters, duplicate queue & dashboard summary
CREATE INDEX IF NOT EXISTS idx_leads_created_at_desc
  ON leads (created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_leads_city_status_created
  ON leads (city_id, status, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_leads_duplicate_queue
  ON leads (duplicate_status, created_at ASC)
  WHERE deleted_at IS NULL AND duplicate_status = 'pending';

CREATE INDEX IF NOT EXISTS idx_leads_hot_active
  ON leads (is_hot, city_id)
  WHERE deleted_at IS NULL AND is_hot = TRUE;

CREATE INDEX IF NOT EXISTS idx_la_sla_breached_active
  ON lead_assignments (lead_id, sla_breached)
  WHERE sla_breached = TRUE AND reassigned_at IS NULL;

-- Ensure max 1 active booking per lead (aligned with #11)
CREATE UNIQUE INDEX IF NOT EXISTS uq_bookings_one_active_per_lead
  ON bookings (lead_id)
  WHERE status NOT IN ('cancelled', 'rejected');

-- Optional per-project attribution lock override
ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS attribution_lock_days INT;

ALTER TABLE projects
  DROP CONSTRAINT IF EXISTS chk_projects_attribution_lock_days;
ALTER TABLE projects
  ADD CONSTRAINT chk_projects_attribution_lock_days
  CHECK (attribution_lock_days IS NULL OR attribution_lock_days BETWEEN 1 AND 365);
```

### Source Priority Reference (Attribution Tie-Breaker)

| Priority | Source | `attribution_type` | Notes |
|---|---|---|---|
| 1 (Highest) | `partner` | `partner` | Verified partner referral with valid `source_referral_code`; locked for 90 days (or project override) |
| 2 | `walk_in` | `company` | Direct site office visit (cannot steal an active locked partner lead) |
| 3 | `customer_portal` | `company` | Self-registered buyer enquiry |
| 4 | `marketing` | `company` | Paid ads / campaigns / landing pages |
| 5 (Lowest) | `company_customer` | `company` | Outbound / referral from internal CRM |

> **Rule:** Lower number = higher priority. If a locked partner lead (`attribution_locked_until > NOW()`) receives a newer `marketing` or `walk_in` submission for the same `(mobile + project)`, the primary lead's partner attribution **remains untouched**, and the new submission enters the Duplicate Queue (`duplicate_status = 'pending'`).

---

## 7. API ENDPOINTS

All endpoints require Bearer JWT auth. City Admin queries are automatically constrained to assigned `city_id` values.

| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 1 | `GET` | `/api/leads` | `lead.view` | Paginated lead list with filters & sorting |
| 2 | `GET` | `/api/leads/stats` | `lead.view` | Lightweight KPI strip (`total`, `hot`, `sla_breached`, `duplicate_pending`) |
| 3 | `GET` | `/api/leads/export` | `lead.export` | Export filtered leads to Excel (`.xlsx`, max 100k rows) |
| 4 | `GET` | `/api/leads/duplicate-queue` | `lead.view` | Paginated pending duplicate candidates with primary comparison |
| 5 | `POST` | `/api/leads/duplicate/:id/resolve` | `lead.resolve_duplicate` | Resolve duplicate (`approve` / `reject` / `merge`) |
| 6 | `GET` | `/api/leads/:id` | `lead.view` | Full lead detail (all 8 sections) |
| 7 | `PATCH` | `/api/leads/:id/assign` | `lead.assign` | Reassign lead to an eligible employee (override) |
| 8 | `PATCH` | `/api/leads/:id/status` | `lead.update` | Manual status override with mandatory reason |
| 9 | `POST` | `/api/leads/:id/transfer` | `lead.transfer` | Transfer lead to another employee / queue |
| 10 | `GET` | `/api/leads/:id/timeline` | `lead.view` | Unified chronological event timeline |

---

## 8. API DETAILS

### 8.1 `GET /api/leads` — List Leads

**Query params:**
```text
?from=2026-12-01
&to=2026-12-31
&city_id=1,2
&project_id=10,11
&source=partner,marketing
&status=assigned,interested,site_visit_scheduled
&partner_id=14
&assigned_to=25
&sla_breached=true
&duplicate_status=none
&is_hot=true
&search=9876543210              (lead_code, customer name, or mobile partial match)
&sort_by=created_at             (created_at | updated_at | last_activity_at | status | attribution_locked_until)
&sort_order=desc                (asc | desc)
&page=1
&limit=20                       (default 20, max 100)
```

**Response (`200 OK`):**
```json
{
  "data": [
    {
      "id": 4501,
      "lead_code": "LEAD04501",
      "customer": {
        "id": 1205,
        "name": "Rohan Verma",
        "mobile": "9876543210",
        "email": "rohan.verma@example.com"
      },
      "city": { "id": 1, "name": "Jaipur" },
      "project": { "id": 10, "name": "Green Valley Residency" },
      "source": "partner",
      "source_partner": {
        "id": 14,
        "partner_code": "PART0014",
        "name": "Sharma Properties"
      },
      "attribution_type": "partner",
      "attribution_locked_until": "2027-03-10T10:15:00Z",
      "is_attribution_locked": true,
      "status": "site_visit_scheduled",
      "is_hot": true,
      "assignment_queue": "sales",
      "assigned_to": {
        "id": 25,
        "name": "Amit Kumar",
        "role_slug": "sales_executive"
      },
      "sla_breached": false,
      "action_deadline": "2026-12-22T06:00:00Z",
      "duplicate_status": "none",
      "has_active_booking": false,
      "last_activity_at": "2026-12-20T14:20:00Z",
      "created_at": "2026-12-10T10:15:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 5400,
    "total_pages": 270
  },
  "filters_applied": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "city_id": [1, 2],
    "sla_breached": false
  }
}
```

### 8.2 `GET /api/leads/:id` — Lead Detail (8 Sections)

**Response (`200 OK`):**
```json
{
  "basic_info": {
    "id": 4501,
    "lead_code": "LEAD04501",
    "status": "site_visit_scheduled",
    "is_hot": true,
    "city": { "id": 1, "name": "Jaipur" },
    "project": { "id": 10, "name": "Green Valley Residency", "builder_name": "Sunrise Builders" },
    "assignment_queue": "sales",
    "assigned_to": { "id": 25, "name": "Amit Kumar", "role_slug": "sales_executive", "mobile": "9988776655" },
    "sla_breached": false,
    "action_deadline": "2026-12-22T06:00:00Z",
    "notes": "Interested in 3 BHK east-facing unit, budget ₹75L–₹85L.",
    "created_at": "2026-12-10T10:15:00Z",
    "updated_at": "2026-12-20T14:20:00Z"
  },
  "customer": {
    "id": 1205,
    "customer_code": "CUST01205",
    "name": "Rohan Verma",
    "mobile": "9876543210",
    "email": "rohan.verma@example.com",
    "alternate_mobile": null,
    "preferred_city": "Jaipur",
    "total_leads_count": 2
  },
  "source_and_attribution": {
    "source": "partner",
    "source_priority": 1,
    "attribution_type": "partner",
    "source_partner": {
      "id": 14,
      "partner_code": "PART0014",
      "name": "Sharma Properties",
      "status": "approved"
    },
    "source_referral_code": "SHARMA2026",
    "attribution_locked_until": "2027-03-10T10:15:00Z",
    "is_attribution_locked": true,
    "days_remaining_in_lock": 79,
    "lock_duration_days_applied": 90,
    "duplicate_status": "none",
    "duplicate_of_lead_id": null
  },
  "followups": [
    {
      "id": 901,
      "user": { "id": 18, "name": "Priya Singh", "role_slug": "call_center_executive" },
      "type": "call",
      "outcome": "interested",
      "notes": "Requested brochure and site visit on Saturday.",
      "next_followup_at": "2026-12-21T05:30:00Z",
      "created_at": "2026-12-10T10:25:00Z"
    }
  ],
  "site_visits": [
    {
      "id": 310,
      "site_visit_code": "SV-2026-0310",
      "project_name": "Green Valley Residency",
      "scheduled_date": "2026-12-22",
      "scheduled_time": "11:00:00",
      "assigned_sales_executive": { "id": 25, "name": "Amit Kumar" },
      "status": "scheduled",
      "feedback": null
    }
  ],
  "bookings": [],
  "communications": [
    {
      "id": 7710,
      "channel": "call",
      "direction": "outbound",
      "duration": 245,
      "status": "completed",
      "recording_url": "https://s3.ap-south-1.amazonaws.com/edno-media/recordings/7710.mp3",
      "user": { "id": 18, "name": "Priya Singh" },
      "created_at": "2026-12-10T10:22:00Z"
    }
  ],
  "assignment_history": [
    {
      "id": 5120,
      "assignment_type": "auto",
      "assigned_to": { "id": 18, "name": "Priya Singh" },
      "assigned_by": null,
      "sla_breached": false,
      "created_at": "2026-12-10T10:15:05Z",
      "reassigned_at": "2026-12-11T09:00:00Z",
      "reassign_reason": "Qualified lead handed to Sales team for site visit"
    },
    {
      "id": 5188,
      "assignment_type": "transfer",
      "assigned_to": { "id": 25, "name": "Amit Kumar" },
      "assigned_by": { "id": 3, "name": "Jaipur City Admin" },
      "sla_breached": false,
      "created_at": "2026-12-11T09:00:00Z"
    }
  ]
}
```

### 8.3 `PATCH /api/leads/:id/assign` — Reassign Lead (Override)

**Request:**
```json
{
  "assigned_to": 29,
  "reason": "Previous executive on medical leave; customer requested immediate site visit follow-up.",
  "reset_sla": true
}
```

**Validation:**
- `assigned_to`: required, active internal user (`role_category = 'internal'`, `status = 'active'`). City Admin can assign only within own city; Super Admin can assign across any eligible employee.
- `reason`: required, 10–500 characters.
- `reset_sla`: optional boolean (default `true`); if `true`, recomputes `action_deadline` from `lead.sla_first_call_minutes` / `lead.sla_followup_hours`.
- Soft-warns (non-blocking) if target executive has exceeded `lead.max_per_executive`.

**Response (`200 OK`):**
```json
{
  "id": 4501,
  "lead_code": "LEAD04501",
  "previous_assigned_to": { "id": 25, "name": "Amit Kumar" },
  "assigned_to": { "id": 29, "name": "Vikram Joshi" },
  "assignment_type": "reassign",
  "sla_breached": false,
  "action_deadline": "2026-12-21T06:15:00Z",
  "warnings": [],
  "updated_at": "2026-12-20T15:00:00Z"
}
```

**Errors:** `400` validation / missing reason · `403` missing `lead.assign` or city mismatch · `404` lead or user not found · `409` lead is locked (`partner_paid` / `commission_received` / `duplicate`).

### 8.4 `PATCH /api/leads/:id/status` — Manual Status Change (Override)

**Request:**
```json
{
  "to_status": "interested",
  "reason": "Customer called company helpline directly confirming interest after accidental not_interested mark.",
  "is_hot": true
}
```

**Validation:**
- `to_status`: must be one of the 16 valid enum values.
- **Blocked transitions:**
  - `from_status IN ('commission_received', 'partner_paid')` → `409` "Financial settlement locked; use clawback/reversal in Finance."
  - `to_status = 'booking_verified'` → `409` "Booking verification must occur through Booking Verification (#11)."
  - `to_status = 'duplicate'` → `400` "Use POST /api/leads/duplicate/:id/resolve to mark a duplicate."
- `reason`: required, 10–500 characters.
- Creates `lead_status_history` (`is_override = true`) + `audit_logs` entry inside one DB transaction.

**Response (`200 OK`):**
```json
{
  "id": 4501,
  "lead_code": "LEAD04501",
  "from_status": "not_interested",
  "to_status": "interested",
  "is_override": true,
  "changed_by": { "id": 1, "name": "Super Admin" },
  "updated_at": "2026-12-20T15:10:00Z"
}
```

### 8.5 `POST /api/leads/:id/transfer` — Transfer Lead

**Request:**
```json
{
  "to_user_id": 42,
  "to_queue": "sales",
  "reason": "Qualified buyer ready for physical site visit; handing off from Call Center to Sales desk.",
  "notify_previous_owner": true,
  "notify_new_owner": true
}
```

**Validation:**
- Requires `lead.transfer`.
- `to_user_id` must be active internal user; cannot equal current owner unless queue changes.
- `to_queue`: `call_center` | `sales`.
- `reason`: required, 10–500 characters.
- Transactionally closes active `lead_assignments` row (`reassigned_at = NOW()`, `reassign_reason`), inserts new `lead_assignments` row (`assignment_type = 'transfer'`, `from_assigned_to`, `from_queue`, `to_queue`), updates `leads.current_assigned_to` and `leads.assignment_queue`, writes `audit_logs`, and queues notifications.

**Response (`200 OK`):**
```json
{
  "id": 4501,
  "lead_code": "LEAD04501",
  "from_user": { "id": 18, "name": "Priya Singh" },
  "to_user": { "id": 42, "name": "Rohit Mehta" },
  "from_queue": "call_center",
  "to_queue": "sales",
  "assignment_id": 5301,
  "transferred_at": "2026-12-20T15:20:00Z"
}
```

### 8.6 `GET /api/leads/:id/timeline` — Unified Event Timeline

Merges `lead_status_history`, `lead_followups`, `lead_assignments`, `site_visits`, `bookings` (`booking_status_history`), `communications`, and `audit_logs` (`entity_type = 'lead'`) sorted **newest first** (query param `?order=asc` supported).

**Response (`200 OK`):**
```json
{
  "lead_id": 4501,
  "events": [
    {
      "event_id": "status_990",
      "type": "status_changed",
      "title": "Status overridden: not_interested → interested",
      "description": "Customer called company helpline directly confirming interest.",
      "is_override": true,
      "actor": { "id": 1, "name": "Super Admin", "role_slug": "super_admin" },
      "timestamp": "2026-12-20T15:10:00Z"
    },
    {
      "event_id": "comm_7710",
      "type": "communication",
      "title": "Outbound call (4m 05s) — completed",
      "description": "Recording available",
      "actor": { "id": 18, "name": "Priya Singh", "role_slug": "call_center_executive" },
      "timestamp": "2026-12-10T10:22:00Z"
    }
  ],
  "pagination": { "current_page": 1, "per_page": 50, "total": 14, "total_pages": 1 }
}
```

### 8.7 `GET /api/leads/duplicate-queue` — Pending Duplicates

**Query params:** `?city_id=1&project_id=10&source=partner&page=1&limit=20`

**Response (`200 OK`):**
```json
{
  "data": [
    {
      "duplicate_lead": {
        "id": 4602,
        "lead_code": "LEAD04602",
        "customer_name": "Rohan Verma",
        "mobile": "9876543210",
        "source": "marketing",
        "source_partner": null,
        "created_at": "2026-12-18T09:10:00Z",
        "city_name": "Jaipur",
        "project_name": "Green Valley Residency",
        "duplicate_status": "pending"
      },
      "primary_lead": {
        "id": 4501,
        "lead_code": "LEAD04501",
        "customer_name": "Rohan Verma",
        "mobile": "9876543210",
        "source": "partner",
        "source_partner": { "id": 14, "name": "Sharma Properties" },
        "attribution_type": "partner",
        "attribution_locked_until": "2027-03-10T10:15:00Z",
        "is_attribution_locked": true,
        "status": "site_visit_scheduled",
        "created_at": "2026-12-10T10:15:00Z"
      },
      "match_reason": "mobile+project",
      "attribution_recommendation": "keep_primary_partner"
    }
  ],
  "pagination": { "current_page": 1, "per_page": 20, "total": 3, "total_pages": 1 }
}
```

### 8.8 `POST /api/leads/duplicate/:id/resolve` — Resolve Duplicate

**Request:**
```json
{
  "action": "merge",
  "reason": "Same customer submitted enquiry via Facebook ad while locked under Sharma Properties partner referral.",
  "notes_to_carry_forward": true
}
```

**Actions:**
- **`approve`** (Keep as separate valid lead): sets `duplicate_status = 'approved_unique'`, clears `duplicate_of_lead_id`, keeps lead active in queue.
- **`reject`** (Confirm duplicate, discard): sets `status = 'duplicate'`, `duplicate_status = 'rejected_duplicate'`, keeps `duplicate_of_lead_id` pointing to primary. Primary untouched.
- **`merge`** (Merge into primary): sets duplicate `status = 'duplicate'`, `duplicate_status = 'merged'`; appends duplicate's notes, follow-ups, and communications references onto primary lead (`entity_id = primary_id` or linked summary note) **without altering primary lead's partner attribution if `attribution_locked_until > NOW()`**.

**Response (`200 OK`):**
```json
{
  "duplicate_lead_id": 4602,
  "primary_lead_id": 4501,
  "action": "merge",
  "duplicate_status": "merged",
  "primary_attribution_preserved": true,
  "resolved_by": { "id": 1, "name": "Super Admin" },
  "resolved_at": "2026-12-20T16:00:00Z"
}
```

### 8.9 `GET /api/leads/export` — Excel Export

- Same filter query params as `GET /api/leads`.
- Formats `.xlsx` file (`Leads-Export_YYYY-MM-DD.xlsx`) using streaming writer.
- **Hard cap:** 100,000 rows (`400` if result count > 100,000, prompting narrower filters).
- Columns: `Lead Code`, `Created At`, `Customer Name`, `Mobile`, `Email`, `City`, `Project`, `Source`, `Partner`, `Attribution Type`, `Attribution Lock Until`, `Status`, `Assigned To`, `Queue`, `SLA Breached`, `Duplicate Status`, `Has Active Booking`, `Last Activity`.
- Inserts `audit_logs` record (`entity_type = 'export'`, `action = 'export'`).

---

## 9. FRONTEND SCREENS

### Screen 1: Leads List (`/admin/leads`)

```text
┌───────────────────────────────────────────────────────────────────────────┐
│  Leads Management                    [Duplicate Queue (3)] [Export Excel] │
├───────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐  │
│  │ Total Leads  │ │  Hot Leads   │ │ SLA Breached │ │ Duplicate Queue  │  │
│  │    5,400     │ │     800      │ │      8  🔴   │ │        3  🟠     │  │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────────┘  │
├───────────────────────────────────────────────────────────────────────────┤
│  [Search code/name/mobile___] [Date Range ▾] [City ▾] [Project ▾]        │
│  [Source ▾] [Status ▾] [Partner ▾] [Employee ▾] [☐ SLA Breached Only]    │
│                                                           [Clear Filters] │
├───────────────────────────────────────────────────────────────────────────┤
│  Lead Code  │ Customer    │ City/Proj     │ Source    │ Status   │ Owner  │
│  ───────────┼─────────────┼───────────────┼───────────┼──────────┼────────│
│  LEAD04501  │ Rohan Verma │ Jaipur /      │ Partner 🔒│ SV Sched │ Amit K │
│  🔥 Hot     │ 9876543210  │ Green Valley  │ Sharma P. │          │ [⋮]    │
│  ───────────┼─────────────┼───────────────┼───────────┼──────────┼────────│
│  LEAD04502  │ Neha Kapoor │ Delhi /       │ Marketing │ Assigned │ Unassg │
│  🔴 SLA     │ 9988112233  │ Skyline Twrs  │ Company   │          │ [⋮]    │
├───────────────────────────────────────────────────────────────────────────┤
│  ◀  1  2  3  ...  270  ▶       Showing 1–20 of 5,400 leads                │
└───────────────────────────────────────────────────────────────────────────┘
```

Row actions (`[⋮]`): `View Detail`, `Reassign` (`lead.assign`), `Change Status` (`lead.update`), `Transfer` (`lead.transfer`). Zero bulk selection checkboxes in Phase 1.

### Screen 2: Lead Detail (`/admin/leads/:encodedId`)

```text
┌───────────────────────────────────────────────────────────────────────────┐
│  ← Back to Leads   LEAD04501 · Rohan Verma          [Status: SV Sched]   │
│  [Reassign]  [Change Status]  [Transfer]                                  │
├───────────────────────────────────────────────────────────────────────────┤
│  1. BASIC INFO                        │  2. CUSTOMER (1:1 Link →)         │
│  City: Jaipur · Project: Green Valley │  Rohan Verma · CUST01205          │
│  Owner: Amit Kumar (Sales Exec)       │  Mobile: 9876543210               │
│  Queue: Sales · SLA: On Track         │  Email: rohan.verma@example.com   │
│  Created: 10 Dec 2026, 03:45 PM IST   │  Other leads: 2 total             │
├───────────────────────────────────────┴───────────────────────────────────┤
│  3. SOURCE & ATTRIBUTION                                                  │
│  Source: Partner (Priority #1) · Partner: Sharma Properties (PART0014 →)  │
│  Referral Code: SHARMA2026 · Attribution: PARTNER                         │
│  🔒 Locked Until: 10 Mar 2027 (79 days remaining · 90-day lock policy)    │
├───────────────────────────────────────────────────────────────────────────┤
│  Tabs: [Timeline] [Follow-ups (3)] [Site Visits (1)] [Booking (0)] [Comms]│
│  ┌──────────────────────────────────────────────────────────────────────┐ │
│  │ ● 20 Dec 2026, 08:40 PM · Super Admin · Status override             │ │
│  │   not_interested → interested  (Reason: Customer called helpline)   │ │
│  │ ● 11 Dec 2026, 02:30 PM · Jaipur City Admin · Transferred to Sales  │ │
│  │ ● 10 Dec 2026, 03:52 PM · Priya Singh · Outbound Call (4m 05s) ▶    │ │
│  └──────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
```

### Screen 3: Duplicate Queue (`/admin/leads/duplicate-queue`)

```text
┌───────────────────────────────────────────────────────────────────────────┐
│  ← Back to Leads   Duplicate Review Queue (3 pending)                     │
├───────────────────────────────────────────────────────────────────────────┤
│  MATCH: Mobile + Project (9876543210 · Green Valley Residency)            │
│  ┌──────────────────────────────────┬───────────────────────────────────┐ │
│  │ PRIMARY LEAD (Existing)          │ DUPLICATE CANDIDATE (New)         │ │
│  │ LEAD04501 · 10 Dec 2026          │ LEAD04602 · 18 Dec 2026           │ │
│  │ Source: Partner (Sharma Prop.)   │ Source: Marketing (FB Ad)         │ │
│  │ 🔒 Locked until 10 Mar 2027      │ Attribution: Company              │ │
│  │ Status: site_visit_scheduled     │ Status: new                       │ │
│  ├──────────────────────────────────┴───────────────────────────────────┤ │
│  │ Recommendation: Keep primary partner attribution (lock active)       │ │
│  │ [Approve Separate]     [Reject Duplicate]     [Merge into Primary]   │ │
│  └──────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
```

### Screen 4–6: Action Modals

- **Reassign Modal:** shows current owner, target employee searchable dropdown (active internal users), `Reset SLA timer` toggle (default ON), executive active-lead count warning badge, mandatory reason textarea (10–500 chars), `[Cancel] [Confirm Reassign]`.
- **Status Change Modal:** shows current status, target status dropdown (excludes `booking_verified` & `duplicate` with helper text), `Mark as Hot` checkbox, warning banner for override, mandatory reason textarea (10–500 chars), `[Cancel] [Override Status]`.
- **Transfer Modal:** shows current owner & queue, target queue (`call_center` / `sales`), target employee dropdown, notify toggles, mandatory reason textarea (10–500 chars), `[Cancel] [Transfer Lead]`.

---

## 10. BUSINESS RULES

| # | Rule | Enforcement |
|---|---|---|
| BR-1 | Duplicate detection defaults to `(mobile + project)` | Unique partial index + configurable `lead.duplicate_check_rule` |
| BR-2 | Partner attribution lock defaults to 90 days from lead creation | `attribution_locked_until = created_at + COALESCE(project.attribution_lock_days, settings.'lead.attribution_lock_days')` |
| BR-3 | Active attribution lock cannot be overwritten by lower-priority source or duplicate merge | Service transaction guard + unit test |
| BR-4 | Super Admin sees all leads; City Admin sees only assigned cities | Repository query scoping |
| BR-5 | All 16 statuses enforced via DB CHECK and Zod enum | DB + API validation |
| BR-6 | Cannot manually set `booking_verified` via lead status override | HTTP 409; must flow from #11 |
| BR-7 | Cannot mutate lead status once `commission_received` or `partner_paid` | HTTP 409; financial lock |
| BR-8 | Reason mandatory (10–500 chars) on `assign`, `status`, `transfer`, `resolve_duplicate` | Zod + service check |
| BR-9 | Lead → Customer is 1:1; Lead → Booking is 1:many with max 1 active booking | FK + unique partial index `uq_bookings_one_active_per_lead` |
| BR-10 | Duplicate resolution (`approve` / `reject` / `merge`) allowed only when `duplicate_status = 'pending'` | Transactional check (`SELECT ... FOR UPDATE`) |
| BR-11 | Target assignee must be an active internal user (`role_category = 'internal'`, `status = 'active'`) | Service validation |
| BR-12 | Exceeding `lead.max_per_executive` shows warning but allows Super Admin override | Non-blocking warning array |
| BR-13 | No hard delete in Phase 1; soft delete only (`deleted_at`) | No DELETE route |
| BR-14 | No bulk actions in Phase 1 | Single-record APIs only |
| BR-15 | Excel export capped at 100,000 rows and audit logged | Query count pre-check + `logAudit()` |
| BR-16 | Pagination default 20/page, max 100; whitelisted sort columns | Zod + sortingHelper |
| BR-17 | Frontend routes use opaque hex-encoded IDs (`encodeRouteId`/`decodeRouteId`) | Next.js routing convention |
| BR-18 | Every mutation writes `audit_logs` + domain history table in the same DB transaction | `withTransaction()` |
| BR-19 | Dates stored in UTC (`TIMESTAMPTZ`) and displayed in IST (`Asia/Kolkata`) | Frontend formatter |
| BR-20 | SLA breach clears on valid `assign` / `transfer` when `reset_sla = true` | Updates `lead_assignments.reassigned_at` & creates fresh deadline |

---

## 11. AUDIT LOG EVENTS

Logged via `logAudit()` (see [RESPONSIBILITY-15-Audit-Logs.md](./RESPONSIBILITY-15-Audit-Logs.md)) using schema columns `user_type`, `user_id`, `impersonator_id`, `city_id`, `entity_type`, `entity_id`, `entity_label`, `action`, `old_value`, `new_value`, `ip_address`, `user_agent`:

| Event | `entity_type` | `action` | Logged Data |
|---|---|---|---|
| Lead reassigned (override) | `lead` | `assign` | `old_assigned_to`, `new_assigned_to`, `reason`, `reset_sla` |
| Lead status overridden | `lead` | `status_override` | `from_status`, `to_status`, `is_override: true`, `reason` |
| Lead transferred | `lead` | `transfer` | `from_user_id`, `to_user_id`, `from_queue`, `to_queue`, `reason` |
| Duplicate approved separate | `lead` | `duplicate_approve` | `primary_lead_id`, `reason` |
| Duplicate rejected | `lead` | `duplicate_reject` | `primary_lead_id`, `reason` |
| Duplicate merged | `lead` | `duplicate_merge` | `primary_lead_id`, `preserved_attribution`, `reason` |
| Leads Excel exported | `export` | `export` | `report_type: 'leads'`, `filters`, `row_count` |
| List / Detail / Timeline viewed | ❌ | — | Not logged (non-sensitive operational read) |

---

## 12. UI STATES

- **Loading:** Table skeleton (20 rows) + KPI card skeletons + tabbed detail skeleton matching final layout height.
- **Empty (no leads yet):** "No leads captured yet" + helper link to verify Partners/Projects setup.
- **Empty (filtered):** "No leads match your current filters" + `[Clear Filters]` button.
- **Duplicate Queue empty:** "All caught up — no duplicate leads pending review."
- **Error:** Inline error banner / toast with `[Retry]`; optimistic mutations roll back cleanly on failure.
- **Success:** Toast notification (e.g., "LEAD04501 reassigned to Vikram Joshi") and automatic refresh of detail + timeline + KPI counts.

---

## 13. ACCEPTANCE CRITERIA

- [ ] Leads list loads with 20/page pagination, server-side sorting, and URL-persisted filters
- [ ] All 8 filters work together: date range, city, project, source, status, partner, employee, `sla_breached`
- [ ] Search matches `lead_code`, customer name, and mobile number
- [ ] City Admin can view/export **only** assigned cities (HTTP 403 on out-of-scope lead ID)
- [ ] Lead detail displays all 8 sections: Basic Info, Customer, Source & Attribution, Timeline, Follow-ups, Site Visits, Booking, Communications
- [ ] Attribution lock badge accurately shows active lock date, days remaining, source priority, and partner link
- [ ] Reassign modal validates active internal user + mandatory reason (10–500 chars) + updates `lead_assignments`
- [ ] Reassign warns (non-blocking) when assignee exceeds `lead.max_per_executive`
- [ ] Status override updates status + writes `lead_status_history` (`is_override = true`) + writes `audit_logs`
- [ ] Status override rejects `booking_verified` (409), `duplicate` (400), and leads in `commission_received`/`partner_paid` (409)
- [ ] Lead transfer requires `lead.transfer`, changes owner/queue atomically, and notifies both users
- [ ] Duplicate queue shows side-by-side comparison of primary vs candidate with match reason & recommendation
- [ ] Duplicate `approve` marks candidate `approved_unique` and removes it from queue
- [ ] Duplicate `reject` marks candidate `duplicate` / `rejected_duplicate` without touching primary
- [ ] Duplicate `merge` consolidates notes/comms onto primary **without** overwriting locked partner attribution
- [ ] Concurrent duplicate resolutions prevented via row lock (`SELECT ... FOR UPDATE`)
- [ ] Timeline merges status history, follow-ups, assignments, site visits, bookings, communications, and audit events
- [ ] Drill-down links navigate properly to Customer, Partner, Project, Site Visit (#18), Booking (#11), and Communication (#19)
- [ ] Browser URLs use hex-encoded IDs (no raw sequential IDs)
- [ ] Excel export respects active filters + city scope, rejects > 100k rows, and logs to `audit_logs`
- [ ] All write operations require matching RBAC permission (`403` otherwise) and persist immutable audit logs
- [ ] Loading, empty, filtered-empty, error/retry, and success states render cleanly across desktop and tablet

---

## 14. IMPLEMENTATION CHECKLIST

### Backend (`apps/api/src/modules/leads/`)
- [ ] Hardening migration (`normalized_mobile`, `source_priority`, `duplicate_resolved_*`, `is_hot`, CHECK constraints, unique partial indexes, `projects.attribution_lock_days`)
- [ ] Shared enums & helpers (`packages/shared/src/leads.ts`) + Zod schemas (`packages/validation/src/leads.ts`)
- [ ] Repository layer (`leads.repository.ts`) with city scoping, whitelisted sorting, `FOR UPDATE` locking
- [ ] Service layer (`leads.service.ts`) implementing list, stats, detail, assign, status override, transfer, timeline, duplicate queue, duplicate resolve, Excel export
- [ ] Controller & Fastify routes mounted under `/api/leads` with RBAC middleware (`lead.*`)
- [ ] `withTransaction()` + `logAudit()` on every mutation and export
- [ ] Unit + integration tests (attribution lock preservation, duplicate concurrency, blocked status overrides, city scoping)

### Frontend (`apps/web/src/features/leads/`)
- [ ] App Router pages: `/admin/leads`, `/admin/leads/[id]` (encoded ID), `/admin/leads/duplicate-queue`
- [ ] `LeadsListPage` with KPI strip, multi-filter bar (URL synced), `DataTable` (20/page), Excel export button
- [ ] `LeadDetailPage` with 8 sections + tabbed timeline/follow-ups/site visits/bookings/communications
- [ ] `DuplicateQueuePage` with side-by-side comparison cards + resolve modal
- [ ] `ReassignLeadModal`, `StatusOverrideModal`, `TransferLeadModal`
- [ ] Wire sidebar links under **Leads & Sales** (`Leads`, `Duplicate Queue`) — see [RESPONSIBILITY-02-SuperAdmin-Dashboard.md](./RESPONSIBILITY-02-SuperAdmin-Dashboard.md)

---

## 15. OPEN QUESTIONS

None — all Phase 1 requirements and business rules are confirmed.

**Estimated effort:** 4–5 days (backend + frontend).

---

END OF RESPONSIBILITY #17
