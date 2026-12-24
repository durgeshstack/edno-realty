# RESPONSIBILITY #18 — Site Visits (Super Admin Oversight)

**Sequence:** #18  
**Role:** Super Admin (full read + export) + City Admin (own city read) + Sales Manager / CC Manager (team read) + Sales Executive (creates/updates own — outside Super Admin write scope)  
**Depends on:** #1 Auth, #3 States & Cities, #4 Roles & Permissions, #9 Project Approval, #17 Leads Management  
**Blocks:** #2 Super Admin Dashboard (`site_visits` KPI widget), #11 Booking Verification (pipeline context)

---

## 1. OVERVIEW

Site Visit sales pipeline ka critical conversion milestone hai — qualified lead se booking ke beech ka physical project visit. **Is module mein Super Admin ka role full read-only visibility, KPI tracking, feedback review, aur Excel export hai** — actual site visit scheduling, check-in, aur status updates Sales Executive dwara kiye jaate hain.

**Core principle:** Super Admin = **pipeline oversight & SLA monitoring**, not day-to-day field scheduling.

---

## 2. PREREQUISITES

Before implementing this responsibility:

- [ ] #1 Auth complete
- [ ] #3 States & Cities complete (`cities` table)
- [ ] #4 Roles & Permissions complete — `site_visit.view`, `site_visit.export` seeded
- [ ] #9 Project Approval complete (`projects` table)
- [ ] #17 Leads Management complete (`leads`, `customers` tables)
- [ ] #15 Audit Logs complete (export logging)
- [ ] Phase 1 `site_visits` table exists (from migration `20260101000023_create_leads_and_sales_tables.ts`)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Super Admin access | **Read-only oversight + Excel export** (no create/edit/delete UI in Super Admin panel) |
| D-2 | Data scoping | Super Admin: all cities · City Admin: own city · Sales/CC Manager: team · Sales Exec: own assigned visits |
| D-3 | Site visit statuses | **4 statuses:** `scheduled` \| `completed` \| `cancelled` \| `no_show` |
| D-4 | Structured feedback | Rating (1–5), buyer interest level, budget fit, notes, optional follow-up date |
| D-5 | Calendar view | **Optional (nice-to-have)** — grouped by `scheduled_date` (month/week toggle) |
| D-6 | Pagination & sorting | **20 per page**, default sort `scheduled_date DESC, scheduled_time DESC` |
| D-7 | Export format | **Excel (`.xlsx`) only**, audit logged |
| D-8 | Browser URL IDs | Hex-encoded IDs (`encodeRouteId`/`decodeRouteId`) in detail links |
| D-9 | No-show rate formula | `no_show_count / NULLIF(completed_count + no_show_count, 0) * 100` (rounded to 2 decimals) |
| D-10 | Timezone | Dates stored in UTC / `DATE`+`TIME`; displayed in IST (`Asia/Kolkata`) |

---

## 4. SCOPE

### ✅ IN SCOPE (Phase 1)

- Site visits list page (`/admin/site-visits`) with KPI summary bar, filters, sorting, and 20/page pagination
- Site visit detail page (`/admin/site-visits/:encodedId`) showing lead, customer, project, schedule, assigned Sales Executive, status, structured feedback, and drill-down links (#17 Lead, Customer, Project, Booking if created)
- Filters: date range (`scheduled_date`), city, project, assigned executive, status
- Optional Calendar View tab (`/admin/site-visits?view=calendar`) grouped by date
- 4 KPI cards: **Scheduled Today**, **Completed This Week**, **No-Show Rate (%)**, **Avg Feedback Rating**
- Excel export (`.xlsx`) respecting active filters + RBAC scope

### ❌ OUT OF SCOPE (Phase 1)

- Creating, rescheduling, or cancelling site visits from Super Admin panel (Sales Executive flow)
- GPS geo-tagged mobile check-in / selfie verification — Phase 2 (mobile app)
- Automated customer SMS/WhatsApp reminders (handled by #16 notification templates & integrations)
- Bulk actions

---

## 5. DATABASE SCHEMA

### Existing Table (from migration `20260101000023_create_leads_and_sales_tables.ts`)

Already provisioned — **do not recreate**:
`site_visits` (`id`, `site_visit_code`, `lead_id`, `project_id`, `scheduled_date`, `scheduled_time`, `assigned_sales_executive`, `status`, `feedback`, `created_by`, `created_at`, `updated_at`)

### Schema Hardening Migration (Recommended Additions)

```sql
ALTER TABLE site_visits
  ADD COLUMN IF NOT EXISTS feedback_rating       SMALLINT,
  ADD COLUMN IF NOT EXISTS interest_level        VARCHAR(20),
  ADD COLUMN IF NOT EXISTS cancellation_reason   TEXT,
  ADD COLUMN IF NOT EXISTS completed_at          TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at            TIMESTAMPTZ;

ALTER TABLE site_visits DROP CONSTRAINT IF EXISTS chk_sv_status;
ALTER TABLE site_visits ADD CONSTRAINT chk_sv_status
  CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show'));

ALTER TABLE site_visits DROP CONSTRAINT IF EXISTS chk_sv_rating;
ALTER TABLE site_visits ADD CONSTRAINT chk_sv_rating
  CHECK (feedback_rating IS NULL OR feedback_rating BETWEEN 1 AND 5);

ALTER TABLE site_visits DROP CONSTRAINT IF EXISTS chk_sv_interest_level;
ALTER TABLE site_visits ADD CONSTRAINT chk_sv_interest_level
  CHECK (interest_level IS NULL OR interest_level IN ('hot', 'warm', 'cold', 'not_interested'));

CREATE INDEX IF NOT EXISTS idx_sv_status_date
  ON site_visits (status, scheduled_date DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_sv_project_date
  ON site_visits (project_id, scheduled_date DESC)
  WHERE deleted_at IS NULL;
```

---

## 6. API ENDPOINTS

All endpoints require Bearer JWT auth and apply RBAC scoping (Super Admin = global, City Admin = own cities, Managers = team, Sales Exec = own).

| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 1 | `GET` | `/api/site-visits` | `site_visit.view` | Paginated site visits list with filters & sorting |
| 2 | `GET` | `/api/site-visits/stats` | `site_visit.view` | 4 KPI metrics (`scheduled_today`, `completed_this_week`, `no_show_rate`, `avg_feedback`) |
| 3 | `GET` | `/api/site-visits/calendar` | `site_visit.view` | Visits grouped by `scheduled_date` (optional calendar view) |
| 4 | `GET` | `/api/site-visits/export` | `site_visit.export` | Export filtered site visits to Excel (`.xlsx`) |
| 5 | `GET` | `/api/site-visits/:id` | `site_visit.view` | Detailed site visit record with lead, customer, project, feedback |

---

## 7. API DETAILS

### 7.1 `GET /api/site-visits` — List Site Visits

**Query params:**
```text
?from=2026-12-01
&to=2026-12-31
&city_id=1,2
&project_id=10
&executive_id=25
&status=scheduled,completed
&search=SV-2026               (site_visit_code, lead_code, customer name/mobile)
&sort_by=scheduled_date       (scheduled_date | created_at | status | feedback_rating)
&sort_order=desc              (asc | desc)
&page=1
&limit=20                     (default 20, max 100)
```

**Response (`200 OK`):**
```json
{
  "data": [
    {
      "id": 310,
      "site_visit_code": "SV-2026-0310",
      "lead": { "id": 4501, "lead_code": "LEAD04501", "status": "site_visit_scheduled" },
      "customer": { "id": 1205, "name": "Rohan Verma", "mobile": "9876543210" },
      "project": { "id": 10, "name": "Green Valley Residency", "city_name": "Jaipur" },
      "scheduled_date": "2026-12-22",
      "scheduled_time": "11:00:00",
      "assigned_sales_executive": { "id": 25, "name": "Amit Kumar" },
      "status": "completed",
      "feedback_rating": 4,
      "interest_level": "hot",
      "feedback": "Liked 3 BHK east-facing unit; checking loan eligibility.",
      "created_at": "2026-12-18T09:00:00Z",
      "updated_at": "2026-12-22T07:10:00Z"
    }
  ],
  "pagination": { "current_page": 1, "per_page": 20, "total": 148, "total_pages": 8 }
}
```

### 7.2 `GET /api/site-visits/stats` — KPI Counts

**Response (`200 OK`):**
```json
{
  "scheduled_today": 12,
  "completed_this_week": 45,
  "no_show_count": 7,
  "completed_count": 75,
  "no_show_rate_percent": 8.54,
  "avg_feedback_rating": 4.2,
  "by_status": {
    "scheduled": 38,
    "completed": 75,
    "cancelled": 28,
    "no_show": 7
  }
}
```

### 7.3 `GET /api/site-visits/:id` — Detail

**Response (`200 OK`):**
```json
{
  "id": 310,
  "site_visit_code": "SV-2026-0310",
  "status": "completed",
  "scheduled_date": "2026-12-22",
  "scheduled_time": "11:00:00",
  "completed_at": "2026-12-22T07:05:00Z",
  "cancellation_reason": null,
  "lead": {
    "id": 4501,
    "lead_code": "LEAD04501",
    "source": "partner",
    "partner_name": "Sharma Properties",
    "status": "site_visit_completed"
  },
  "customer": {
    "id": 1205,
    "customer_code": "CUST01205",
    "name": "Rohan Verma",
    "mobile": "9876543210",
    "email": "rohan.verma@example.com"
  },
  "project": {
    "id": 10,
    "name": "Green Valley Residency",
    "builder_name": "Sunrise Builders",
    "city": { "id": 1, "name": "Jaipur" }
  },
  "assigned_sales_executive": {
    "id": 25,
    "name": "Amit Kumar",
    "email": "amit.kumar@company.com"
  },
  "feedback_detail": {
    "rating": 4,
    "interest_level": "hot",
    "notes": "Liked 3 BHK east-facing unit; checking loan eligibility."
  },
  "booking_created": null,
  "created_by": { "id": 25, "name": "Amit Kumar" },
  "created_at": "2026-12-18T09:00:00Z",
  "updated_at": "2026-12-22T07:10:00Z"
}
```

### 7.4 `GET /api/site-visits/calendar` — Grouped by Date (Optional)

**Query params:** `?month=2026-12&city_id=1&project_id=10&executive_id=25`

**Response (`200 OK`):**
```json
{
  "month": "2026-12",
  "days": [
    {
      "date": "2026-12-22",
      "total": 4,
      "scheduled": 2,
      "completed": 1,
      "no_show": 1,
      "visits": [
        { "id": 310, "site_visit_code": "SV-2026-0310", "time": "11:00:00", "customer_name": "Rohan Verma", "project_name": "Green Valley", "status": "completed" }
      ]
    }
  ]
}
```

### 7.5 `GET /api/site-visits/export` — Excel Export

Columns: `Visit Code`, `Scheduled Date`, `Time`, `Status`, `Lead Code`, `Customer Name`, `Mobile`, `City`, `Project`, `Assigned Executive`, `Interest Level`, `Rating`, `Feedback`, `Cancellation Reason`. Filename: `Site-Visits_YYYY-MM-DD.xlsx`. Audit logged (`entity_type = 'export'`).

---

## 8. FRONTEND SCREENS

### Screen 1: Site Visits List (`/admin/site-visits`)

```text
┌───────────────────────────────────────────────────────────────────────────┐
│  Site Visits                        [List | Calendar]  [Export Excel]     │
├───────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐ ┌──────────────────┐ ┌─────────────┐ ┌─────────────┐ │
│  │ Scheduled Today │ │ Completed (Week) │ │ No-Show %   │ │ Avg Rating  │ │
│  │       12        │ │        45        │ │    8.5%     │ │   4.2 / 5   │ │
│  └─────────────────┘ └──────────────────┘ └─────────────┘ └─────────────┘ │
├───────────────────────────────────────────────────────────────────────────┤
│  [Search_____] [Date Range ▾] [City ▾] [Project ▾] [Executive ▾] [Status▾]│
├───────────────────────────────────────────────────────────────────────────┤
│  Code         │ Lead/Customer │ Project / City │ Schedule     │ Status    │
│  ─────────────┼───────────────┼────────────────┼──────────────┼────────── │
│  SV-2026-0310 │ Rohan Verma   │ Green Valley   │ 22 Dec 11:00 │ Completed │
│               │ LEAD04501 →   │ Jaipur         │ Amit Kumar   │ ★ 4 · Hot │
│  ─────────────┼───────────────┼────────────────┼──────────────┼────────── │
│  SV-2026-0311 │ Neha Kapoor   │ Skyline Towers │ 22 Dec 02:30 │ Scheduled │
│               │ LEAD04502 →   │ Delhi          │ Rohit Mehta  │           │
├───────────────────────────────────────────────────────────────────────────┤
│  ◀  1  2  ...  8  ▶          Showing 1–20 of 148 site visits              │
└───────────────────────────────────────────────────────────────────────────┘
```

### Screen 2: Site Visit Detail (`/admin/site-visits/:encodedId`)

Two-column summary card: Schedule & Status + Sales Executive | Lead / Customer / Project links (clickable to `#17`, Project, and Booking if present), followed by structured Feedback card (rating stars, interest badge, notes, cancellation reason if cancelled) and read-only badge: *"Managed by Sales Executive"*.

### Screen 3: Optional Calendar View (`/admin/site-visits?view=calendar`)

Month grid showing daily colored status dots (`scheduled` blue, `completed` green, `no_show` amber, `cancelled` gray); clicking a day opens a right-side drawer with that day's visits linking to detail pages.

---

## 9. BUSINESS RULES

| # | Rule | Enforcement |
|---|---|---|
| BR-1 | Super Admin panel is strictly **read-only** (no create/update/delete routes exposed here) | RBAC + UI |
| BR-2 | City Admin scoped to assigned `city_id` (via joined `projects.city_id` / `leads.city_id`) | Repository query |
| BR-3 | Only 4 valid statuses: `scheduled`, `completed`, `cancelled`, `no_show` | DB CHECK + Zod |
| BR-4 | `no_show_rate_percent` = `no_show / (completed + no_show) * 100` (0 if denominator is 0) | Backend KPI helper |
| BR-5 | `avg_feedback_rating` averages only non-null ratings on `completed` visits | SQL `AVG()` |
| BR-6 | Soft-deleted visits (`deleted_at IS NOT NULL`) excluded from all views, KPIs, and exports | Default WHERE clause |
| BR-7 | Pagination default 20/page, max 100; whitelisted sort columns | Zod + sortingHelper |
| BR-8 | Frontend detail URLs use hex-encoded IDs (`encodeRouteId`/`decodeRouteId`) | Next.js route |
| BR-9 | Exports respect active filters + role scope and are audit logged | `logAudit()` |
| BR-10 | All timestamps displayed in IST (`Asia/Kolkata`) | Frontend formatter |

---

## 10. AUDIT LOG EVENTS

| Event | `entity_type` | `action` | Logged Data |
|---|---|---|---|
| Site visits Excel exported | `export` | `export` | `report_type: 'site_visits'`, filters, `row_count` |
| List / Detail / Calendar viewed | ❌ | — | Not logged (non-sensitive operational read) |

---

## 11. UI STATES

- **Loading:** 4 KPI skeletons + 20-row table skeleton (or calendar grid skeleton).
- **Empty (no visits yet):** "No site visits scheduled yet."
- **Empty (filtered):** "No site visits match your selected filters" + `[Clear Filters]`.
- **Error:** Inline widget/table error banner with `[Retry]`.

---

## 12. ACCEPTANCE CRITERIA

- [ ] Site visits list loads with 20/page pagination and sorting on `scheduled_date`, `created_at`, `status`, `feedback_rating`
- [ ] All 5 filters work together: date range, city, project, executive, status
- [ ] 4 KPI cards (`scheduled_today`, `completed_this_week`, `no_show_rate_percent`, `avg_feedback_rating`) calculate accurately
- [ ] Detail page displays lead, customer, project, schedule, executive, structured feedback, and drill-down links
- [ ] Optional calendar view groups visits by date and opens day drawer on click
- [ ] Super Admin has zero write/delete controls; Sales Executive remains owner of visit updates
- [ ] City Admin cannot access visits outside assigned cities (HTTP 403)
- [ ] Excel export applies active filters + city scope and writes an immutable `audit_logs` record
- [ ] Browser URLs use hex-encoded IDs (no raw sequential IDs)
- [ ] Loading, empty, filtered-empty, and error/retry states render properly across desktop and tablet
- [ ] `no_show_rate_percent` handles zero denominator safely without `NaN` or division error

---

## 13. IMPLEMENTATION CHECKLIST

### Backend (`apps/api/src/modules/site-visits/`)
- [ ] Hardening migration (`feedback_rating`, `interest_level`, `cancellation_reason`, `completed_at`, `deleted_at`, CHECK constraints, composite indexes)
- [ ] Shared types & Zod schemas (`site-visits.ts`)
- [ ] Read/KPI/calendar/export service + repository with role city scoping
- [ ] Fastify routes mounted under `/api/site-visits` (`site_visit.view`, `site_visit.export`)
- [ ] Unit + integration tests (KPI division-by-zero, city scoping, export audit log)

### Frontend (`apps/web/src/features/site-visits/`)
- [ ] App Router pages: `/admin/site-visits`, `/admin/site-visits/[id]` (encoded ID)
- [ ] `SiteVisitsListPage`, `SiteVisitDetailPage`, optional `SiteVisitsCalendar`
- [ ] Sidebar link added under **Leads & Sales** (`Site Visits`) — see [RESPONSIBILITY-02-SuperAdmin-Dashboard.md](./RESPONSIBILITY-02-SuperAdmin-Dashboard.md)

---

## 14. OPEN QUESTIONS

None — all Phase 1 requirements are confirmed.

**Estimated effort:** 2–3 days (backend + frontend).

---

END OF RESPONSIBILITY #18
