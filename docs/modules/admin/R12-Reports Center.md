 RESPONSIBILITY-CA-12 — Reports Center (City Admin)

**Sequence:** CA-12 (City Admin #12)  
**Role:** City Admin (own city reports only)  
**Depends on:** #1 Auth, #3 Cities, CA-02 to CA-11 (all city modules), #14 Reports Center (Super Admin)  
**Blocks:** City-level reporting visibility

---

## 1. OVERVIEW

City Admin apne city ke **reports** dekh sakta hai — read-only. Super Admin Reports Center (#14) ka city-scoped subset. Sab data auto-filtered to own city.

**Core principle:**
- **Auto-scoped to own city** — no city filter
- **Subset of #14** — only city-relevant reports
- **No financial reports** — Accountant only (Trial Balance, Balance Sheet, P&L)
- **No city comparison** — single city only
- **Saved filters** — user presets per report
- **Table + Chart views** (toggle)
- **Excel export** — filtered
- **Cache strategy** — same as #14 (hybrid)
- **URL shareable** — filters in query string

**What City Admin sees:**
- Lead reports (funnel, source, detail, duplicate, SLA breach)
- Sales reports (site visit, booking, cancellation)
- Partner reports (performance, commission view, payout view)
- Builder reports (performance, commission view)
- Project reports (performance, inventory status)
- Employee reports (CC + Sales performance)
- City reports (own city only — no comparison)
- **Not financial reports**

**What City Admin does NOT see:**
- Financial reports (Trial Balance, Balance Sheet, P&L, Party Ledger)
- City comparison report (single city only)
- Marketing ROI reports (marketing team / Super Admin)
- Multi-city reports
- Audit log reports (own view only — CA-13)
- Export history (own only — CA-13)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] CA-02 to CA-11 complete — all city modules operational
- [ ] #14 Reports Center (Super Admin) complete — base infrastructure
- [ ] Redis cache configured
- [ ] Materialized views created (from #14)
- [ ] PDF generator + Excel generator (from #14)
- [ ] `saved_report_filters` table exists (from #14)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city** |
| D-2 | City filter | **Removed** — auto-scoped |
| D-3 | Reports included | **17 reports** (subset of #14) |
| D-4 | Financial reports | **❌ Not visible** (Accountant only) |
| D-5 | City comparison | **❌ Not visible** (single city only) |
| D-6 | Marketing reports | **❌ Not visible** |
| D-7 | Export | **Excel only** (no PDF — Phase 1) |
| D-8 | Saved filters | **Yes** — per user per report |
| D-9 | Charts | **Bar, Line, Pie, Funnel** |
| D-10 | Table + Chart toggle | **Yes** |
| D-11 | Pagination | **20/page** |
| D-12 | Export limit | **100,000 rows** |
| D-13 | Cache TTL | **Same as #14** (60s–5min) |
| D-14 | URL persistence | **Yes** — shareable links |
| D-15 | Role-based access | **RBAC** — `report.<code>.view` |
| D-16 | Drill-down | **Yes** — links to source modules |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Reports Center landing** — categorized list + search
- **17 reports** (Section 5)
- **Common filters** — date range only (city auto-scoped)
- **Per-report specific filters**
- **Table + Chart views** (toggle)
- **Saved filters** (user presets)
- **Excel export** (with confirm dialog for large)
- **URL persistence**
- **Drill-down links**
- **Redis caching** + materialized views
- **RBAC permissions**
- **Export history tracking**

### ❌ OUT OF SCOPE

- Financial reports (Trial Balance, Balance Sheet, P&L, Party Ledger)
- City comparison report
- Marketing ROI reports
- Multi-city reports
- Cross-city data access
- PDF export (Phase 1 — Excel only for City Admin)
- Scheduled email reports — Phase 2
- Full custom report builder — Phase 2

---

## 5. REPORT CATALOG (City Admin — 17 Reports)

### 5.1 Lead Reports (5)

| # | Code | Name | Filters |
|---|---|---|---|
| 1 | `LEAD_FUNNEL` | Lead Funnel Report | Date, Project, Source |
| 2 | `LEAD_SOURCE` | Lead Source Report | Date, Source, Project |
| 3 | `LEAD_DETAIL` | Lead Detail Report | Date, Project, Status, Source, Employee, Partner |
| 4 | `DUPLICATE_ANALYSIS` | Duplicate Lead Analysis | Date, Project, Status |
| 5 | `SLA_BREACH` | SLA Breach Report | Date, Employee, Severity |

### 5.2 Sales Reports (3)

| # | Code | Name | Filters |
|---|---|---|---|
| 6 | `SITE_VISIT` | Site Visit Report | Date, Project, Executive, Status |
| 7 | `BOOKING` | Booking Report | Date, Project, Builder, Partner, Status |
| 8 | `BOOKING_CANCELLATION` | Booking Cancellation Report | Date, Project, Category |

### 5.3 Partner Reports (3)

| # | Code | Name | Filters |
|---|---|---|---|
| 9 | `PARTNER_PERFORMANCE` | Partner Performance | Date, Partner, Category |
| 10 | `PARTNER_COMMISSION` | Partner Commission (View) | Date, Partner, Status |
| 11 | `PARTNER_PAYOUT` | Partner Payout (View) | Date, Partner, Status |

### 5.4 Builder Reports (2)

| # | Code | Name | Filters |
|---|---|---|---|
| 12 | `BUILDER_PERFORMANCE` | Builder Performance | Date, Builder, Type |
| 13 | `BUILDER_COMMISSION` | Builder Commission (View) | Date, Builder, Project, Status |

### 5.5 Project Reports (2)

| # | Code | Name | Filters |
|---|---|---|---|
| 14 | `PROJECT_PERFORMANCE` | Project Performance | Date, Builder, Project, Type |
| 15 | `INVENTORY_STATUS` | Inventory Status Report | Date, Builder, Project, Status |

### 5.6 Employee Reports (1)

| # | Code | Name | Filters |
|---|---|---|---|
| 16 | `EMPLOYEE_PERFORMANCE` | Employee Performance | Date, Role, Employee |

### 5.7 City Reports (1)

| # | Code | Name | Filters |
|---|---|---|---|
| 17 | `CITY_PERFORMANCE` | City Performance (Own City) | Date |

**Note:** City Performance report — own city only. No comparison (single city).

### 5.8 Reports NOT Available to City Admin

| Code | Report | Reason |
|---|---|---|
| `TRIAL_BALANCE` | Trial Balance | Financial — Accountant only |
| `BALANCE_SHEET` | Balance Sheet | Financial — Accountant only |
| `PROFIT_LOSS` | Profit & Loss | Financial — Accountant only |
| `PARTY_LEDGER` | Party Ledger | Financial — Accountant only |
| `CITY_COMPARISON` | City Comparison | Multi-city — Super Admin only |
| `LEAD_SOURCE_ROI` | Marketing ROI | Marketing team / Super Admin |
| `COST_PER_ACQUISITION` | Cost per Acquisition | Marketing team / Super Admin |
| `AUDIT_LOG` | Audit Log Report | Linked from CA-13 (own view) |
| `EXPORT_HISTORY` | Export History | Linked from CA-13 (own view) |

---

## 6. DATABASE SCHEMA

### Existing tables (from #14 — no changes needed)

```sql
-- saved_report_filters (already exists from #14)
-- report_export_history (already exists from #14)
-- materialized views (already created from #14)
City scoping
All report queries auto-filter by city_id:

sql
-- Lead reports
WHERE leads.city_id = :currentUserCityId

-- Booking reports
JOIN projects p ON p.id = bookings.project_id
WHERE p.city_id = :currentUserCityId

-- Partner reports (own city bookings)
JOIN partner_commissions pc ON pc.partner_id = partners.id
JOIN bookings b ON b.id = pc.booking_id
JOIN projects p ON p.id = b.project_id
WHERE p.city_id = :currentUserCityId

-- Builder reports (own city projects)
JOIN projects p ON p.builder_id = builders.id
WHERE p.city_id = :currentUserCityId

-- City performance
WHERE city_id = :currentUserCityId
7. API ENDPOINTS
7.1 Reports Center — Catalog
#	Method	Endpoint	Purpose
1	GET	/api/city/reports/catalog	List available reports (own city — RBAC filtered)
2	GET	/api/city/reports/:reportCode	Get report data (filters via query)
3	GET	/api/city/reports/:reportCode/export	Export report (Excel only)
7.2 Saved Filters
#	Method	Endpoint	Purpose
4	GET	/api/city/saved-report-filters	List user's saved filters
5	POST	/api/city/saved-report-filters	Save new filter preset
6	PATCH	/api/city/saved-report-filters/:id	Update filter preset
7	DELETE	/api/city/saved-report-filters/:id	Delete filter preset
7.3 Export History
#	Method	Endpoint	Purpose
8	GET	/api/city/report-export-history	Export history (own only)
Note: All endpoints are read-only GET (except saved filter CRUD which is user-level). No report data modification.

8. API DETAILS
8.1 GET /api/city/reports/catalog — Report Catalog
Role scoping: Only reports City Admin has permission to view. Financial reports excluded.

Response:

json
{
  "categories": [
    {
      "category": "lead",
      "label": "Lead Reports",
      "reports": [
        {
          "code": "LEAD_FUNNEL",
          "name": "Lead Funnel Report",
          "description": "Stage-wise conversion flow",
          "url": "/reports/lead-funnel",
          "icon": "funnel",
          "supports_chart": true,
          "supports_export": ["excel"]
        },
        {
          "code": "LEAD_SOURCE",
          "name": "Lead Source Report",
          "url": "/reports/lead-source",
          "supports_chart": true,
          "supports_export": ["excel"]
        },
        {
          "code": "LEAD_DETAIL",
          "name": "Lead Detail Report",
          "url": "/reports/lead-detail",
          "supports_chart": false,
          "supports_export": ["excel"]
        },
        {
          "code": "DUPLICATE_ANALYSIS",
          "name": "Duplicate Lead Analysis",
          "url": "/reports/duplicate-analysis",
          "supports_chart": true,
          "supports_export": ["excel"]
        },
        {
          "code": "SLA_BREACH",
          "name": "SLA Breach Report",
          "url": "/reports/sla-breach",
          "supports_chart": true,
          "supports_export": ["excel"]
        }
      ]
    },
    {
      "category": "sales",
      "label": "Sales Reports",
      "reports": [
        { "code": "SITE_VISIT", "name": "Site Visit Report", "url": "/reports/site-visit" },
        { "code": "BOOKING", "name": "Booking Report", "url": "/reports/booking" },
        { "code": "BOOKING_CANCELLATION", "name": "Booking Cancellation Report", "url": "/reports/booking-cancellation" }
      ]
    },
    {
      "category": "partner",
      "label": "Partner Reports",
      "reports": [
        { "code": "PARTNER_PERFORMANCE", "name": "Partner Performance", "url": "/reports/partner-performance" },
        { "code": "PARTNER_COMMISSION", "name": "Partner Commission", "url": "/reports/partner-commission" },
        { "code": "PARTNER_PAYOUT", "name": "Partner Payout", "url": "/reports/partner-payout" }
      ]
    },
    {
      "category": "builder",
      "label": "Builder Reports",
      "reports": [
        { "code": "BUILDER_PERFORMANCE", "name": "Builder Performance", "url": "/reports/builder-performance" },
        { "code": "BUILDER_COMMISSION", "name": "Builder Commission", "url": "/reports/builder-commission" }
      ]
    },
    {
      "category": "project",
      "label": "Project Reports",
      "reports": [
        { "code": "PROJECT_PERFORMANCE", "name": "Project Performance", "url": "/reports/project-performance" },
        { "code": "INVENTORY_STATUS", "name": "Inventory Status", "url": "/reports/inventory-status" }
      ]
    },
    {
      "category": "employee",
      "label": "Employee Reports",
      "reports": [
        { "code": "EMPLOYEE_PERFORMANCE", "name": "Employee Performance", "url": "/reports/employee-performance" }
      ]
    },
    {
      "category": "city",
      "label": "City Reports",
      "reports": [
        { "code": "CITY_PERFORMANCE", "name": "City Performance", "url": "/reports/city-performance" }
      ]
    }
  ]
}
Note: Financial reports, city comparison, marketing ROI — not in catalog for City Admin.

8.2 GET /api/city/reports/:reportCode — Report Data
Common query params:

text
from=2026-01-01              (required, default current month start)
to=2026-12-31                (required, default today)
project_id=25,26             (optional, multi-select)
partner_id=10,15             (optional)
builder_id=1                 (optional)
employee_id=8,15             (optional)
page=1                       (optional, default 1)
limit=20                     (optional, default 20, max 100)
sort_by=...                  (report-specific)
sort_order=asc|desc
Per-report specific filters (passed as query params):

source=partner,marketing (lead reports)

status=pending,confirmed (booking/project reports)

category=professional (partner reports)

role=sales_executive (employee reports)

severity=high (SLA breach)

Validation:

Date range max: 2 years (730 days)

From ≤ To

City scoping: auto-filtered via currentUser.city_id

Response format (standard):

json
{
  "report_code": "LEAD_FUNNEL",
  "report_name": "Lead Funnel Report",
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "project_id": null,
    "source": null
  },
  "summary": {
    "total_leads": 2400,
    "assigned": 2100,
    "interested": 900,
    "site_visit": 320,
    "booking": 140,
    "verified": 120,
    "conversion_percent": 5.83
  },
  "chart": {
    "type": "funnel",
    "data": [
      { "stage": "Total Leads", "value": 2400 },
      { "stage": "Assigned", "value": 2100 },
      { "stage": "Interested", "value": 900 },
      { "stage": "Site Visit", "value": 320 },
      { "stage": "Booking", "value": 140 },
      { "stage": "Verified", "value": 120 }
    ]
  },
  "table": {
    "columns": [
      { "key": "stage", "label": "Stage", "sortable": false },
      { "key": "count", "label": "Count", "sortable": true },
      { "key": "percent", "label": "%", "sortable": true }
    ],
    "rows": [
      { "stage": "Total Leads", "count": 2400, "percent": 100.00 },
      { "stage": "Assigned", "count": 2100, "percent": 87.50 }
    ]
  },
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 6,
    "total_pages": 1
  },
  "generated_at": "2026-12-23T10:00:00Z",
  "cache": {
    "source": "cache",
    "ttl_seconds": 60
  }
}
8.3 Report-Specific Details (City Admin — 17 reports)
LEAD_FUNNEL
Summary: funnel stages + conversion %

Chart: funnel type

Table: 6 rows (stages)

Cache: 60s

LEAD_SOURCE
Summary: total leads, top source, conversion %

Chart: pie (source distribution) + bar (conversion)

Table: source-wise rows

Cache: 5 min (MV)

LEAD_DETAIL
Summary: total leads, active, lost, converted

Table: full lead list (paginated)

Cache: none (real-time)

Drill-down: lead detail links

DUPLICATE_ANALYSIS
Summary: total duplicates, pending review, approved, rejected, merged

Chart: pie (resolution distribution)

Table: duplicate pairs

Cache: 5 min

SLA_BREACH
Summary: total breaches, avg delay, severity split

Chart: bar (by severity) + line (trend)

Table: breached leads

Cache: 5 min

SITE_VISIT
Summary: scheduled, completed, cancelled, no-show, feedback score

Chart: bar (status) + line (trend)

Table: site visits

Cache: 5 min

BOOKING
Summary: total bookings, confirmed, cancelled, total value

Chart: bar (status) + line (trend)

Table: bookings

Cache: 5 min

BOOKING_CANCELLATION
Summary: total cancellations, total value lost, category split

Chart: pie (category) + bar (monthly)

Table: cancelled bookings

Cache: 5 min

PARTNER_PERFORMANCE
Summary: total partners (own city), active, top partner, avg conversion

Chart: bar (top partners) + pie (category)

Table: partner-wise rows

Cache: 5 min (MV)

Note: Own city partners only

PARTNER_COMMISSION
Summary: total earned, payable, paid, clawback (own city)

Chart: bar (partner-wise)

Table: partner commission list

Cache: 5 min

Note: Read-only view

PARTNER_PAYOUT
Summary: total paid, pending, count (own city)

Chart: line (monthly trend)

Table: payout history

Cache: 5 min

Note: Read-only view

BUILDER_PERFORMANCE
Summary: total builders (own city), projects, bookings, revenue

Chart: bar (builder-wise) + pie (type)

Table: builder-wise rows

Cache: 5 min

BUILDER_COMMISSION
Summary: total receivable, received, pending (own city)

Chart: bar (builder-wise) + pie (status)

Table: builder commission list

Cache: 5 min

Note: Read-only view

PROJECT_PERFORMANCE
Summary: total projects (own city), leads, bookings, units sold

Chart: bar (project-wise) + line (monthly)

Table: project-wise rows

Cache: 5 min

INVENTORY_STATUS
Summary: total units, available, on_hold, booked, sold, blocked

Chart: pie (status distribution)

Table: unit list

Cache: 5 min

EMPLOYEE_PERFORMANCE
Summary: total employees (own city), top performer, avg metrics

Chart: bar (top performers) + line (trend)

Table: employee-wise rows

Cache: 5 min (MV)

Note: Own city team only

CITY_PERFORMANCE
Summary: own city KPIs

Chart: bar (monthly trend) + pie (source distribution)

Table: monthly breakdown

Cache: 5 min

Note: Own city only — no comparison

8.4 GET /api/city/reports/:reportCode/export — Export
Query params: same as report + format=excel (only Excel in Phase 1)

Confirm dialog (frontend): For exports > 1,000 rows, show confirm modal:

text
┌──────────────────────────────────────┐
│  Export Report                   ✕  │
├──────────────────────────────────────┤
│  Report: Lead Funnel Report          │
│  Rows to export: 2,400               │
│  Format: Excel                        │
│                                      │
│  Large export may take 30-60 seconds.│
│                                      │
│  [Cancel]  [Export]                  │
└──────────────────────────────────────┘
Limit: 100,000 rows. Beyond → error "Export limit exceeded. Narrow filters."

On success:

Log to report_export_history

Return file download

Response headers:

text
Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
Content-Disposition: attachment; filename="LeadFunnel_Jaipur_2026-12-23.xlsx"
Excel format:

Sheet 1: Summary (report metadata + filters + city)

Sheet 2: Data (table)

Sheet 3: Chart data (if applicable)

Filename: {ReportCode}_{CityName}_{YYYY-MM-DD}.xlsx

8.5 Saved Filters
GET /api/city/saved-report-filters?report_code=LEAD_FUNNEL

Response:

json
{
  "filters": [
    {
      "id": 1,
      "report_code": "LEAD_FUNNEL",
      "filter_name": "December leads",
      "filter_config": {
        "from": "2026-12-01",
        "to": "2026-12-31",
        "project_id": [25],
        "source": ["partner"]
      },
      "is_default": false,
      "created_at": "2026-12-10T10:00:00Z"
    }
  ]
}
POST /api/city/saved-report-filters

Request:

json
{
  "report_code": "LEAD_FUNNEL",
  "filter_name": "December leads",
  "filter_config": { "from": "2026-12-01", "to": "2026-12-31" },
  "is_default": false
}
Validation:

filter_name — unique per (user, report_code)

filter_config — valid JSON with valid filter fields

PATCH / DELETE — update / delete

8.6 Export History
GET /api/city/report-export-history

Query params:

text
?report_code=LEAD_FUNNEL
&format=excel
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
Role scoping: City Admin sees own exports + own city's users' exports (from CA-13)

Response:

json
{
  "data": [
    {
      "id": 50,
      "report_code": "LEAD_FUNNEL",
      "report_name": "Lead Funnel Report",
      "user": { "id": 5, "name": "City Admin" },
      "export_format": "excel",
      "filters": { "from": "2026-12-01", "to": "2026-12-31" },
      "row_count": 2400,
      "file_name": "LeadFunnel_Jaipur_2026-12-23.xlsx",
      "status": "completed",
      "created_at": "2026-12-23T10:00:00Z"
    }
  ],
  "pagination": { ... }
}
9. FRONTEND SCREENS
9.1 Reports Center Landing
URL: /reports

text
┌──────────────────────────────────────────────────────────────┐
│  Reports Center · Jaipur                                     │
├──────────────────────────────────────────────────────────────┤
│  [Search reports...]                                          │
├──────────────────────────────────────────────────────────────┤
│  📊 LEAD REPORTS                                             │
│  ┌───────────────────┐  ┌───────────────────┐               │
│  │ 📊 Lead Funnel    │  │ 📈 Lead Source    │               │
│  │ Stage conversion  │  │ Source analysis   │               │
│  └───────────────────┘  └───────────────────┘               │
│  ┌───────────────────┐  ┌───────────────────┐               │
│  │ 📋 Lead Detail    │  │ 🔍 Duplicate      │               │
│  └───────────────────┘  └───────────────────┘               │
│  ┌───────────────────┐                                      │
│  │ ⚠️ SLA Breach     │                                      │
│  └───────────────────┘                                      │
│                                                               │
│  💰 SALES REPORTS                                            │
│  ┌───────────────────┐  ┌───────────────────┐               │
│  │ 📅 Site Visit     │  │ ✅ Booking         │               │
│  └───────────────────┘  └───────────────────┘               │
│  ┌───────────────────┐                                      │
│  │ ❌ Cancellation   │                                      │
│  └───────────────────┘                                      │
│                                                               │
│  🤝 PARTNER REPORTS                                          │
│  ┌───────────────────┐  ┌───────────────────┐               │
│  │ ⭐ Performance    │  │ 💰 Commission     │               │
│  └───────────────────┘  └───────────────────┘               │
│  ┌───────────────────┐                                      │
│  │ 💸 Payout         │                                      │
│  └───────────────────┘                                      │
│                                                               │
│  🏗️ BUILDER REPORTS                                          │
│  ┌───────────────────┐  ┌───────────────────┐               │
│  │ ⭐ Performance    │  │ 💰 Commission     │               │
│  └───────────────────┘  └───────────────────┘               │
│                                                               │
│  📁 PROJECT REPORTS                                          │
│  ┌───────────────────┐  ┌───────────────────┐               │
│  │ ⭐ Performance    │  │ 📦 Inventory      │               │
│  └───────────────────┘  └───────────────────┘               │
│                                                               │
│  👥 EMPLOYEE REPORTS                                         │
│  ┌───────────────────┐                                      │
│  │ ⭐ Performance    │                                      │
│  └───────────────────┘                                      │
│                                                               │
│  🏙️ CITY REPORTS                                             │
│  ┌───────────────────┐                                      │
│  │ 📊 City Performance│                                      │
│  └───────────────────┘                                      │
│                                                               │
│  ℹ️ Financial reports are available in the Finance menu      │
│  (Accountant access only).                                    │
└──────────────────────────────────────────────────────────────┘
Features:

Search box (report name)

Categories collapsible

17 report cards (7 categories)

Info note about financial reports

Click card → opens report

9.2 Report View Screen (Generic)
URL: /reports/:reportSlug

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Reports    Lead Funnel Report · Jaipur            │
├──────────────────────────────────────────────────────────────┤
│  FILTERS                                                      │
│  Date: [Dec 1, 2026] → [Dec 31, 2026]  [Preset ▾]          │
│  Project: [All ▾]  Source: [All ▾]                           │
│  [Apply Filters]  [Save Filter]  [Saved ▾]                   │
├──────────────────────────────────────────────────────────────┤
│  SUMMARY                                                      │
│  ┌────────────┬────────────┬────────────┬────────────┐       │
│  │ Total Leads│ Assigned   │ Booking    │ Conversion │       │
│  │ 2,400      │ 2,100      │ 140        │ 5.83%      │       │
│  └────────────┴────────────┴────────────┴────────────┘       │
├──────────────────────────────────────────────────────────────┤
│  [📊 Chart] [📋 Table]  [Export ▾]   (toggle)               │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  CHART VIEW (when toggled)                                   │
│  ┌────────────────────────────────────────────────────┐      │
│  │                                                    │      │
│  │  Funnel Chart: Total Leads → Assigned → ...      │      │
│  │                                                    │      │
│  └────────────────────────────────────────────────────┘      │
│                                                               │
│  OR                                                           │
│                                                               │
│  TABLE VIEW (when toggled)                                   │
│  ┌──────────────┬────────────┬──────────┐                   │
│  │Stage         │Count       │%         │                   │
│  ├──────────────┼────────────┼──────────┤                   │
│  │Total Leads   │2400        │100.00%   │                   │
│  │Assigned      │2100        │87.50%    │                   │
│  │Interested    │900         │37.50%    │                   │
│  └──────────────┴────────────┴──────────┘                   │
│                                                               │
│  ◀ 1 2 ▶  Showing 1-20 of 6        20 per page ▾          │
└──────────────────────────────────────────────────────────────┘
Features:

Filter bar (date range + report-specific filters)

Save filter button

Saved filters dropdown

Summary cards

Chart/Table toggle

Export dropdown (Excel only)

Pagination (table view)

Loading skeleton

Cache indicator ("Fresh" / "Cached")

City name shown in header — e.g., "Lead Funnel Report · Jaipur"

9.3 Save Filter Modal
text
┌──────────────────────────────────────┐
│  Save Filter Preset              ✕  │
├──────────────────────────────────────┤
│  Filter Name *                        │
│  [December leads__________________]   │
│                                      │
│  ☐ Set as default for this report    │
│                                      │
│  Filters to save:                     │
│  • Date: Dec 1 - Dec 31, 2026        │
│  • Project: Green Valley              │
│  • Source: Partner                    │
│                                      │
│  [Cancel]  [Save]                    │
└──────────────────────────────────────┘
9.4 Export Confirm Modal (Large Exports)
text
┌──────────────────────────────────────┐
│  Export Report                   ✕  │
├──────────────────────────────────────┤
│  Report: Lead Detail Report          │
│  Rows to export: 2,400               │
│  Format: Excel                        │
│                                      │
│  ⚠️ Large export — may take 30-60s.  │
│                                      │
│  [Cancel]  [Export]                  │
└──────────────────────────────────────┘
Small exports (< 1,000 rows): Direct download (no modal).

9.5 Export History
URL: /admin/export-history

(Reused from CA-13 — own city's export history)

text
┌──────────────────────────────────────────────────────────────┐
│  Export History · Jaipur                                     │
├──────────────────────────────────────────────────────────────┤
│  [Search] [Report ▾] [Format ▾] [Date Range ▾]              │
├──────────────────────────────────────────────────────────────┤
│  ┌────────┬──────────┬──────────┬──────────┬──────────┐     │
│  │Date    │User      │Report    │Format    │Rows      │     │
│  ├────────┼──────────┼──────────┼──────────┼──────────┤     │
│  │Dec 23  │City Admin│Lead Det. │Excel     │2,400     │     │
│  │Dec 22  │City Admin│Lead Fnl. │Excel     │6         │     │
│  └────────┴──────────┴──────────┴──────────┴──────────┘     │
└──────────────────────────────────────────────────────────────┘
10. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city	Backend middleware
BR-2	City filter not shown (auto-scoped)	Frontend
BR-3	Financial reports not visible to City Admin	RBAC + catalog filter
BR-4	City comparison not available	RBAC + catalog filter
BR-5	Marketing reports not visible	RBAC + catalog filter
BR-6	Export Excel only (Phase 1)	Backend validation
BR-7	Export limit 100,000 rows	Error if exceeded
BR-8	Export logged to report_export_history	Every export
BR-9	Large export (> 1,000 rows) → confirm modal	Frontend
BR-10	Date range max 2 years	Validation
BR-11	Saved filters per user per report	DB constraint
BR-12	One default filter per (user, report)	App logic
BR-13	Cache TTL per report (60s–5min)	Backend
BR-14	Materialized views for heavy reports	Backend
BR-15	Chart types: bar, line, pie, funnel	Backend + frontend
BR-16	Table + chart views both supported	Frontend toggle
BR-17	Report URLs shareable (filters in query string)	URL persistence
BR-18	Drill-down links to source modules	Frontend
BR-19	Cross-city access blocked (403)	Backend scope
BR-20	Report-specific filters validated	Backend
BR-21	sort_by restricted to allowed columns	Validation
BR-22	Excel includes summary + data sheets	Excel generator
BR-23	Currency formatted INR (₹)	Frontend + Excel
BR-24	Timezone IST	Display
BR-25	All exports audit logged	audit_logs + report_export_history
BR-26	Report cache indicator shown	Frontend
BR-27	Empty state when no data	Frontend
BR-28	Export filename: {ReportCode}_{CityName}_{YYYY-MM-DD}.xlsx	Generator
BR-29	Financial reports redirect to Finance menu (Accountant only)	Info note only
BR-30	Partner/Builder commission views are read-only	Backend scope
11. AUDIT LOG EVENTS
Event	entity_type	action
Report exported	report_export	export
Filter saved	saved_filter	create
Filter updated	saved_filter	update
Filter deleted	saved_filter	delete
Report viewed	❌	Not logged
Catalog viewed	❌	Not logged
12. UI STATES
Loading states
Report catalog skeleton (categories + cards)

Report data skeleton (summary cards + table)

Chart loading spinner

Export generation spinner

Empty states
State	Display
No reports available	"No reports available. Contact Super Admin."
No data for filters	"No data found for selected filters" + "Clear Filters"
No saved filters	"No saved filters yet" + "Save current filters" CTA
No export history	"No exports yet"
Error states
API error → toast + retry button

Export limit exceeded → modal with message

Invalid filter → inline error

Forbidden (403) → "You don't have access to this report"

Cache timeout → retry

Success states
Report loaded → table/chart rendered

Filter saved → toast "Filter saved"

Export started → toast "Exporting... please wait"

Export complete → auto-download + toast

Filter deleted → toast

13. ACCEPTANCE CRITERIA
Report Catalog
□ Catalog loads — 17 reports (7 categories)
□ Categories collapsible
□ Search reports by name
□ Click report → opens report view
□ Financial reports NOT in catalog
□ City comparison NOT in catalog
□ Info note about financial reports shown
□ Role-based visibility (RBAC)
Report View (Generic)
□ Report loads with default filters (current month)
□ Date range filter works (max 2 years)
□ Report-specific filters work
□ City auto-scoped (no city filter shown)
□ Summary cards show correct numbers
□ Chart view renders (correct chart type)
□ Table view renders (correct columns)
□ Chart/Table toggle works
□ Pagination works (20 per page)
□ Sorting works on sortable columns
□ URL persists filters (shareable)
□ Drill-down links work
□ Cache indicator shown
□ Loading skeleton shown
□ Empty state for zero data
□ Error state + retry
Export
□ Excel export works — summary sheet + data sheet + chart data
□ Confirm modal for > 1,000 rows
□ Direct download for < 1,000 rows
□ 100,000 row limit enforced
□ Export logged to report_export_history
□ Filename format correct (ReportCode_CityName_Date.xlsx)
□ Currency formatted INR in export
□ Timezone IST in export
Saved Filters
□ Save filter → modal → saved
□ Saved filters dropdown shows list
□ Apply saved filter → filters populated + report reloads
□ Set as default → auto-applied on report open
□ Delete saved filter → removed
□ Unique name per user per report enforced
Export History
□ Export history page loads
□ Filters work (report, format, date)
□ City Admin sees own city's exports
□ Export entries show correct data
Data Scoping
□ All report data filtered to own city
□ No other city's data visible
□ Cross-city access blocked (403)
Security
□ Financial reports not accessible (403)
□ City comparison not accessible (403)
□ Marketing reports not accessible (403)
□ RBAC enforced on all endpoints
General
□ Data isolation respected (own city)
□ All exports audit logged
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ Empty / error / loading states
14. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/city/reports/catalog — role-filtered catalog (17 reports)
□ GET /api/city/reports/:reportCode — data endpoint (17 reports)
□ GET /api/city/reports/:reportCode/export — Excel
□ Saved filters CRUD (4 endpoints)
□ Export history endpoint
□ Report-specific query builders (17)
□ City scope middleware (via city_id)
□ Cache service integration (Redis + TTL)
□ Materialized view refresh cron (15 min)
□ Excel generator (multi-sheet, city-aware)
□ Export confirm logic (row count check)
□ RBAC check per report (report.<code>.view)
□ Block financial reports for City Admin (403)
□ Block city comparison for City Admin (403)
□ Block marketing reports for City Admin (403)
□ Date range validation (2 years max)
□ Pagination + sorting logic
□ Audit log on export
□ Cross-city block check
Frontend
□ Reports Center landing page (17 reports)
□ Category sections (collapsible)
□ Report cards (icon + name + description)
□ Search reports
□ Info note about financial reports
□ Report view page (generic template)
□ Filter bar (date range + report-specific)
□ Saved filters dropdown
□ Save filter modal
□ Summary cards
□ Chart component (bar/line/pie/funnel)
□ Table component (sortable, paginated)
□ Chart/Table toggle
□ Export dropdown (Excel only)
□ Export confirm modal (large exports)
□ Cache indicator
□ Drill-down links
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Export History page
□ Currency + date formatters
□ Responsive layout
Middleware / Scheduler
□ Materialized view refresh cron (15 min)
□ Report cache TTL management
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-12

text

---


