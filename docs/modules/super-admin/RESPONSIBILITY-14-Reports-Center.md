# RESPONSIBILITY #14 — Reports Center (All Roles — RBAC)

**Sequence:** #14  
**Role:** All roles (role-based access via RBAC)  
**Depends on:** #1 Auth, #4 Roles & Permissions, #2-#13 (all business modules — data sources)  
**Blocks:** Executive reporting, compliance reporting

---

## 1. OVERVIEW

Centralized reporting hub — all reports at one place, role-based visibility, common filters, PDF + Excel exports, caching for performance.

**Core principle:**
- **Core 20 reports Phase 1** (leads, sales, partner, builder, project, employee, city, financial)
- **Role-based access** via RBAC (`report.<code>.view` permission)
- **Common filters** across reports (date, city, builder, project, partner, employee)
- **PDF + Excel exports**
- **Hybrid caching** — real-time small reports; cached large reports
- **Saved filters** — user presets per report
- **Table + Chart views** (bar/line/pie/funnel)
- **Dedicated URL** per report (shareable)

**Financial reports:** link to Finance menu (#13) — no duplication.

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #4 Roles & Permissions complete — `report.<code>.view` permissions configured
- [ ] #2-#13 all modules complete (data sources for reports)
- [ ] Redis cache configured (for hybrid caching)
- [ ] Materialized views created (for heavy reports)
- [ ] PDF generator + Excel generator services (from #2 dashboard)
- [ ] New tables (Section 6): `saved_report_filters`, `report_export_history`

---

## 3. CONFIRMED DECISIONS (Recommended Applied)

| # | Decision | Value |
|---|---|---|
| Q1 | Phase 1 report catalog | **Core 20 reports** |
| Q2 | Report permissions | **Role-based matrix** + RBAC `report.<code>.view` |
| Q3 | Common filters | **6 common filters + per-report specific** |
| Q3a | Date range max | **2 years** |
| Q4 | Export formats | **PDF + Excel both** |
| Q4a | CSV | **No** |
| Q5 | Real-time vs cached | **Hybrid** — real-time small; cached large |
| Q6 | Scheduled reports | **Phase 2** — not in Phase 1 |
| Q7 | Custom report builder | **Filter-based customization** (no drag-drop) |
| Q8 | Caching strategy | **Redis + Materialized views** |
| Q9 | Saved filters | **Yes** — user presets per report |
| Q10 | Charts vs tables | **Both** (table + chart toggle) |
| Q10a | Chart types | **Bar, Line, Pie, Funnel** |
| Q11 | Financial reports | **Linked to Finance menu** (no duplicate) |
| Q12 | Audit reports | **Audit Log + Export History** shortcuts |
| Q13 | Report list UI | **Categorized + search** |
| Q14 | Report detail screen | **Dedicated URL** per report |
| Q15 | Data volume | **Paginated 20/page**; export max 100k |
| Q15a | Export limit | **100,000 rows**; async beyond (Phase 2) |
| Q16 | Report access log | **Export logged only** |
| Q17 | Multi-entity comparison | **City comparison only Phase 1** |
| Q18 | Report naming | **Descriptive code** (`LEAD_FUNNEL`, `PARTNER_PERFORMANCE`) |
| Q19 | Report access config | **Via RBAC** (permission-based) |
| Q20 | Export preview | **Confirm dialog** for large exports (row count shown) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Reports Center landing** — categorized list + search
- **20 core reports** (Section 5)
- **Common filters** + per-report filters
- **Table + Chart views** (toggle)
- **PDF + Excel export** (with confirm dialog)
- **Saved filters** (user presets)
- **Redis caching** + materialized views
- **RBAC permissions** for report access
- **Export history tracking**
- **Financial reports** — links to Finance menu
- **Audit Log + Export History** shortcuts
- **City comparison** report
- **Pagination** (20/page)
- **Drill-down links** to source modules

### ❌ OUT OF SCOPE

- Scheduled email reports — Phase 2
- Full custom report builder — Phase 2
- CSV export — no
- Multi-entity comparison (beyond cities) — Phase 2
- Heatmap charts — Phase 2
- Real-time WebSocket updates — Phase 2
- View-level access logging — only exports
- Financial report duplication — linked only

---

## 5. REPORT CATALOG (Phase 1 — Core 20)

### 5.1 Lead Reports (5)

| # | Code | Name | Purpose | Filters |
|---|---|---|---|---|
| 1 | `LEAD_FUNNEL` | Lead Funnel Report | Stage-wise conversion | Date, City, Project, Source |
| 2 | `LEAD_SOURCE` | Lead Source Report | Source-wise lead count + conversion | Date, City, Source, Campaign |
| 3 | `LEAD_DETAIL` | Lead Detail Report | All leads with filters | Date, City, Project, Status, Source, Employee, Partner |
| 4 | `DUPLICATE_ANALYSIS` | Duplicate Lead Analysis | Duplicate count + resolution | Date, City, Project, Status |
| 5 | `SLA_BREACH` | SLA Breach Report | Leads that breached SLA | Date, City, Employee, Severity |

### 5.2 Sales Reports (3)

| # | Code | Name | Purpose | Filters |
|---|---|---|---|---|
| 6 | `SITE_VISIT` | Site Visit Report | Scheduled vs completed | Date, City, Project, Executive, Status |
| 7 | `BOOKING` | Booking Report | Bookings with status | Date, City, Project, Builder, Partner, Status |
| 8 | `BOOKING_CANCELLATION` | Booking Cancellation Report | Cancel reasons + pattern | Date, City, Project, Category |

### 5.3 Partner Reports (3)

| # | Code | Name | Purpose | Filters |
|---|---|---|---|---|
| 9 | `PARTNER_PERFORMANCE` | Partner Performance | Leads, bookings, conversion | Date, City, Partner, Category |
| 10 | `PARTNER_COMMISSION` | Partner Commission | Earned, payable, paid | Date, Partner, Status |
| 11 | `PARTNER_PAYOUT` | Partner Payout Report | Payout history | Date, Partner, Status |

### 5.4 Builder Reports (2)

| # | Code | Name | Purpose | Filters |
|---|---|---|---|---|
| 12 | `BUILDER_PERFORMANCE` | Builder Performance | Projects, bookings, revenue | Date, City, Builder, Type |
| 13 | `BUILDER_COMMISSION` | Builder Commission Report | Receivable, received, pending | Date, Builder, Project, Status |

### 5.5 Project Reports (2)

| # | Code | Name | Purpose | Filters |
|---|---|---|---|---|
| 14 | `PROJECT_PERFORMANCE` | Project Performance | Leads, bookings, units | Date, City, Builder, Project, Type |
| 15 | `INVENTORY_STATUS` | Inventory Status Report | Unit status across projects | Date, City, Builder, Project, Status |

### 5.6 Employee Reports (1)

| # | Code | Name | Purpose | Filters |
|---|---|---|---|---|
| 16 | `EMPLOYEE_PERFORMANCE` | Employee Performance | CC + Sales performance | Date, City, Role, Employee |

### 5.7 City Reports (2)

| # | Code | Name | Purpose | Filters |
|---|---|---|---|---|
| 17 | `CITY_PERFORMANCE` | City Performance | Leads, bookings, revenue | Date, City |
| 18 | `CITY_COMPARISON` | City Comparison | Side-by-side city metrics | Date, Cities (multi) |

### 5.8 Financial Reports (linked — 2 entries)

| # | Code | Name | Links To |
|---|---|---|---|
| 19 | `TRIAL_BALANCE` | Trial Balance | → `/finance/reports/trial-balance` |
| 20 | `PROFIT_LOSS` | Profit & Loss | → `/finance/reports/profit-loss` |

**Note:** Financial reports open in Finance menu (#13). Reports Center shows **link/shortcut** only.

### 5.9 Additional Shortcuts (not counted in 20)

| Shortcut | Links To |
|---|---|
| `BALANCE_SHEET` | → `/finance/reports/balance-sheet` |
| `PARTY_LEDGER` | → `/finance/reports/party-ledger` |
| `AUDIT_LOG` | → `/admin/audit-logs` |
| `EXPORT_HISTORY` | → `/admin/export-history` (new) |

---

## 6. DATABASE SCHEMA

### 6.1 `saved_report_filters` — User Saved Filter Presets

```sql
CREATE TABLE saved_report_filters (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id         BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    report_code     VARCHAR(50) NOT NULL,                    -- e.g., 'LEAD_FUNNEL'
    filter_name     VARCHAR(100) NOT NULL,                   -- e.g., "My monthly leads"
    filter_config   JSONB NOT NULL,                          -- { from, to, city_id, ... }
    is_default      BOOLEAN NOT NULL DEFAULT FALSE,          -- auto-apply on report open
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (user_id, report_code, filter_name)
);

CREATE INDEX idx_srf_user   ON saved_report_filters(user_id);
CREATE INDEX idx_srf_report ON saved_report_filters(report_code);
6.2 report_export_history — Export Tracking
sql
CREATE TABLE report_export_history (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_code     VARCHAR(50) NOT NULL,
    user_id         BIGINT NOT NULL REFERENCES users(id),
    export_format   VARCHAR(20) NOT NULL,                    -- pdf | excel
    filters         JSONB,                                   -- filters applied
    row_count       INT,                                     -- rows exported
    file_name       VARCHAR(255),
    file_size_bytes BIGINT,
    status          VARCHAR(20) NOT NULL DEFAULT 'completed',-- pending | completed | failed
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reh_user    ON report_export_history(user_id);
CREATE INDEX idx_reh_report  ON report_export_history(report_code);
CREATE INDEX idx_reh_created ON report_export_history(created_at DESC);
6.3 Materialized Views (for heavy reports)
To be created (from earlier dashboard discussion):

sql
-- Example MVs used by reports (created in #2 dashboard + extended here)
-- mv_city_daily_stats (from #2)
-- mv_partner_performance (from #2)
-- mv_employee_performance (from #2)

-- New MVs for reports
CREATE MATERIALIZED VIEW mv_lead_source_stats AS
SELECT
    DATE_TRUNC('month', l.created_at) AS month,
    l.source,
    l.city_id,
    COUNT(*) AS total_leads,
    COUNT(*) FILTER (WHERE l.status IN ('booking_completed','booking_verified')) AS conversions
FROM leads l
WHERE l.deleted_at IS NULL
GROUP BY DATE_TRUNC('month', l.created_at), l.source, l.city_id;

CREATE INDEX idx_mv_lss_month  ON mv_lead_source_stats(month);
CREATE INDEX idx_mv_lss_city   ON mv_lead_source_stats(city_id);
Refresh: cron every 15 minutes (REFRESH MATERIALIZED VIEW CONCURRENTLY).

7. API ENDPOINTS
7.1 Reports Center — Catalog
#	Method	Endpoint	Purpose
1	GET	/api/reports/catalog	List all available reports (role-filtered)
2	GET	/api/reports/:reportCode	Get report data (filters via query)
3	GET	/api/reports/:reportCode/export	Export report (PDF + Excel)
7.2 Saved Filters
#	Method	Endpoint	Purpose
4	GET	/api/saved-report-filters	List user's saved filters
5	POST	/api/saved-report-filters	Save new filter preset
6	PATCH	/api/saved-report-filters/:id	Update filter preset
7	DELETE	/api/saved-report-filters/:id	Delete filter preset
7.3 Export History
#	Method	Endpoint	Purpose
8	GET	/api/report-export-history	Export history (user's own + admin view)
8. API DETAILS
8.1 GET /api/reports/catalog — Report Catalog
Role scoping: Returns only reports user has permission to view.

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
          "supports_export": ["pdf", "excel"]
        },
        {
          "code": "LEAD_SOURCE",
          "name": "Lead Source Report",
          "url": "/reports/lead-source",
          "supports_chart": true,
          "supports_export": ["pdf", "excel"]
        }
        // ... more lead reports
      ]
    },
    {
      "category": "sales",
      "label": "Sales Reports",
      "reports": [ ... ]
    },
    {
      "category": "partner",
      "label": "Partner Reports",
      "reports": [ ... ]
    },
    {
      "category": "builder",
      "label": "Builder Reports",
      "reports": [ ... ]
    },
    {
      "category": "project",
      "label": "Project Reports",
      "reports": [ ... ]
    },
    {
      "category": "employee",
      "label": "Employee Reports",
      "reports": [ ... ]
    },
    {
      "category": "city",
      "label": "City Reports",
      "reports": [ ... ]
    },
    {
      "category": "finance",
      "label": "Financial Reports (Linked)",
      "reports": [
        {
          "code": "TRIAL_BALANCE",
          "name": "Trial Balance",
          "url": "/finance/reports/trial-balance",
          "linked": true
        },
        {
          "code": "PROFIT_LOSS",
          "name": "Profit & Loss",
          "url": "/finance/reports/profit-loss",
          "linked": true
        }
      ]
    },
    {
      "category": "shortcuts",
      "label": "Shortcuts",
      "reports": [
        { "code": "BALANCE_SHEET", "name": "Balance Sheet", "url": "/finance/reports/balance-sheet", "linked": true },
        { "code": "AUDIT_LOG", "name": "Audit Log", "url": "/admin/audit-logs", "linked": true },
        { "code": "EXPORT_HISTORY", "name": "Export History", "url": "/admin/export-history", "linked": true }
      ]
    }
  ]
}
8.2 GET /api/reports/:reportCode — Report Data
Common query params (all reports):

text
from=2026-01-01              (required, default current month start)
to=2026-12-31                (required, default today)
city_id=1,2                  (optional, multi-select)
builder_id=5,8               (optional)
project_id=10,11             (optional)
partner_id=15,20             (optional)
employee_id=8,10             (optional)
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

cities=1,2,3 (city comparison)

Validation:

Date range max: 2 years (730 days)

From ≤ To

Response format (standard):

json
{
  "report_code": "LEAD_FUNNEL",
  "report_name": "Lead Funnel Report",
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "city_id": null,
    "source": null
  },
  "summary": {
    "total_leads": 5400,
    "assigned": 4800,
    "interested": 2100,
    "site_visit": 800,
    "booking": 320,
    "verified": 280,
    "conversion_percent": 5.93
  },
  "chart": {
    "type": "funnel",
    "data": [
      { "stage": "Total Leads", "value": 5400 },
      { "stage": "Assigned", "value": 4800 },
      { "stage": "Interested", "value": 2100 },
      { "stage": "Site Visit", "value": 800 },
      { "stage": "Booking", "value": 320 },
      { "stage": "Verified", "value": 280 }
    ]
  },
  "table": {
    "columns": [
      { "key": "stage", "label": "Stage", "sortable": false },
      { "key": "count", "label": "Count", "sortable": true },
      { "key": "percent", "label": "%", "sortable": true }
    ],
    "rows": [
      { "stage": "Total Leads", "count": 5400, "percent": 100.00 },
      { "stage": "Assigned", "count": 4800, "percent": 88.89 }
    ]
  },
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 6,
    "total_pages": 1
  },
  "generated_at": "2026-12-21T10:00:00Z",
  "cache": {
    "source": "cache",           // cache | db | mv
    "ttl_seconds": 60
  }
}
8.3 Report-Specific Details
LEAD_FUNNEL
Summary: funnel stages + conversion %

Chart: funnel type

Table: 6 rows (stages)

Cache: 60s

LEAD_SOURCE
Summary: total leads, top source, conversion %

Chart: pie (source distribution) + bar (conversion)

Table: source-wise rows

Cache: 5 min (or materialized view)

Filters: source, campaign

LEAD_DETAIL
Summary: total leads, active, lost, converted

Table: full lead list (paginated)

Cache: none (real-time)

Filters: status, source, employee, partner

Drill-down: lead detail links

DUPLICATE_ANALYSIS
Summary: total duplicates, pending review, approved, rejected, merged

Chart: pie (resolution distribution)

Table: duplicate pairs

Cache: 5 min

Filters: status, city, project

SLA_BREACH
Summary: total breaches, avg delay, severity split

Chart: bar (by severity) + line (trend)

Table: breached leads

Cache: 5 min

Filters: employee, severity

Drill-down: lead detail

SITE_VISIT
Summary: scheduled, completed, cancelled, no-show, feedback score

Chart: bar (status) + line (trend)

Table: site visits

Cache: 5 min

Filters: executive, status

Drill-down: lead detail

BOOKING
Summary: total bookings, confirmed, cancelled, total value

Chart: bar (status) + line (trend)

Table: bookings

Cache: 5 min

Filters: builder, partner, status

Drill-down: booking detail

BOOKING_CANCELLATION
Summary: total cancellations, total value lost, category split

Chart: pie (category) + bar (monthly)

Table: cancelled bookings

Cache: 5 min

Filters: category, city, project

PARTNER_PERFORMANCE
Summary: total partners, active, top partner, avg conversion

Chart: bar (top partners) + pie (category)

Table: partner-wise rows

Cache: 5 min (MV)

Filters: category, city

Drill-down: partner detail

PARTNER_COMMISSION
Summary: total earned, payable, paid, clawback

Chart: bar (partner-wise)

Table: partner commission list

Cache: 5 min

Filters: status, partner

Drill-down: partner detail, commission ledger

PARTNER_PAYOUT
Summary: total paid, pending, count

Chart: line (monthly trend)

Table: payout history

Cache: 5 min

Filters: status, partner

Drill-down: payout detail

BUILDER_PERFORMANCE
Summary: total builders, projects, bookings, revenue

Chart: bar (builder-wise) + pie (type)

Table: builder-wise rows

Cache: 5 min

Filters: type, city

Drill-down: builder detail

BUILDER_COMMISSION
Summary: total receivable, received, pending, aging

Chart: bar (builder-wise) + pie (status)

Table: builder commission list

Cache: 5 min

Filters: status, builder, project

Drill-down: builder commission detail

PROJECT_PERFORMANCE
Summary: total projects, leads, bookings, units sold

Chart: bar (project-wise) + line (monthly)

Table: project-wise rows

Cache: 5 min

Filters: type, builder

Drill-down: project detail

INVENTORY_STATUS
Summary: total units, available, on_hold, booked, sold, blocked

Chart: pie (status distribution)

Table: unit list

Cache: 5 min

Filters: status, project

Drill-down: unit detail

EMPLOYEE_PERFORMANCE
Summary: total employees, top performer, avg metrics

Chart: bar (top performers) + line (trend)

Table: employee-wise rows

Cache: 5 min (MV)

Filters: role

Drill-down: employee detail

CITY_PERFORMANCE
Summary: total cities, leads, bookings, revenue

Chart: bar (city-wise) + line (trend)

Table: city-wise rows

Cache: 5 min (MV)

Filters: city (single)

Drill-down: city detail

CITY_COMPARISON
Summary: N/A (comparison view)

Chart: bar (side-by-side) + line (trend)

Table: cities × metrics matrix

Cache: 5 min

Filters: cities (multi-select, 2-5)

Drill-down: city detail

8.4 GET /api/reports/:reportCode/export — Export
Query params: same as report + format=pdf|excel

Confirm dialog (frontend): For exports > 1,000 rows, show confirm modal:

text
┌──────────────────────────────────────┐
│  Export Report                   ✕  │
├──────────────────────────────────────┤
│  Report: Lead Funnel Report          │
│  Rows to export: 5,400               │
│  Format: Excel                        │
│                                      │
│  Large export may take 30-60 seconds.│
│                                      │
│  [Cancel]  [Export]                  │
└──────────────────────────────────────┘
Limit: 100,000 rows. Beyond → error "Export limit exceeded. Narrow filters." (Phase 2: async export).

On success:

Log to report_export_history

Return file download

Response headers:

text
Content-Type: application/pdf | application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
Content-Disposition: attachment; filename="LeadFunnel_2026-12-21.xlsx"
PDF format:

Company header + logo

Report name + filters applied

Summary section

Chart (if applicable)

Table data

Generated timestamp + page numbers

Excel format:

Sheet 1: Summary (report metadata + filters)

Sheet 2: Data (table)

Sheet 3: Chart data (if applicable)

8.5 Saved Filters
GET /api/saved-report-filters?report_code=LEAD_FUNNEL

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
        "city_id": [1, 2],
        "source": ["partner"]
      },
      "is_default": false,
      "created_at": "2026-12-10T10:00:00Z"
    }
  ]
}
POST /api/saved-report-filters

Request:

json
{
  "report_code": "LEAD_FUNNEL",
  "filter_name": "December leads",
  "filter_config": { "from": "2026-12-01", "to": "2026-12-31", ... },
  "is_default": false
}
Validation:

filter_name — unique per (user, report_code)

filter_config — valid JSON with valid filter fields

PATCH /api/saved-report-filters/:id — update name / config / default

DELETE /api/saved-report-filters/:id — delete

8.6 Export History
GET /api/report-export-history

Query params:

text
?report_code=LEAD_FUNNEL
&user_id=8                  (admin only)
&format=pdf|excel|all
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
Role scoping:

Super Admin: all users' exports

City Admin: own city's users' exports

Others: own exports only

Response:

json
{
  "data": [
    {
      "id": 50,
      "report_code": "LEAD_FUNNEL",
      "report_name": "Lead Funnel Report",
      "user": { "id": 8, "name": "Amit Kumar" },
      "export_format": "excel",
      "filters": { "from": "2026-12-01", "to": "2026-12-31" },
      "row_count": 5400,
      "file_name": "LeadFunnel_2026-12-21.xlsx",
      "status": "completed",
      "created_at": "2026-12-21T10:00:00Z"
    }
  ],
  "pagination": { ... }
}
9. FRONTEND SCREENS
9.1 Reports Center Landing
URL: /reports

text
┌──────────────────────────────────────────────────────────────┐
│  Reports Center                                               │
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
│  ... more categories                                          │
│                                                               │
│  💰 FINANCIAL REPORTS (LINKED)                               │
│  ┌───────────────────┐  ┌───────────────────┐               │
│  │ 📊 Trial Balance  │  │ 📈 Profit & Loss  │               │
│  │ → Finance menu    │  │ → Finance menu    │               │
│  └───────────────────┘  └───────────────────┘               │
└──────────────────────────────────────────────────────────────┘
Features:

Search box (report name)

Categories collapsible

Cards with icon + name + description

Click → opens report

Financial reports = linked (external arrow icon)

9.2 Report View Screen (Generic Template)
URL: /reports/:reportSlug

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back to Reports    Lead Funnel Report                     │
├──────────────────────────────────────────────────────────────┤
│  FILTERS                                                      │
│  Date: [Dec 1, 2026] → [Dec 31, 2026]  [Preset ▾]          │
│  City: [All ▾]  Project: [All ▾]  Source: [All ▾]            │
│  [Apply Filters]  [Save Filter]  [Saved ▾]                   │
├──────────────────────────────────────────────────────────────┤
│  SUMMARY                                                      │
│  ┌────────────┬────────────┬────────────┬────────────┐       │
│  │ Total Leads│ Assigned   │ Booking    │ Conversion │       │
│  │ 5,400      │ 4,800      │ 320        │ 5.93%      │       │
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
│  │Total Leads   │5400        │100.00%   │                   │
│  │Assigned      │4800        │88.89%    │                   │
│  │Interested    │2100        │38.89%    │                   │
│  └──────────────┴────────────┴──────────┘                   │
│                                                               │
│  ◀ 1 2 ▶  Showing 1-20 of 6        20 per page ▾          │
└──────────────────────────────────────────────────────────────┘
Features:

Filter bar (report-specific filters)

Save filter button

Saved filters dropdown

Summary cards

Chart/Table toggle

Export dropdown (PDF / Excel)

Pagination (table view)

Loading skeleton

"Last updated" + cache indicator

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
│  • City: Jaipur, Delhi                │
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
│  Rows to export: 15,400              │
│  Format: Excel                        │
│                                      │
│  ⚠️ Large export — may take 30-60s.  │
│                                      │
│  [Cancel]  [Export]                  │
└──────────────────────────────────────┘
Small exports (< 1,000 rows): Direct download (no modal).

9.5 Export History
URL: /admin/export-history

text
┌──────────────────────────────────────────────────────────────┐
│  Export History                                               │
├──────────────────────────────────────────────────────────────┤
│  [Search] [User ▾] [Report ▾] [Format ▾] [Date Range ▾]     │
├──────────────────────────────────────────────────────────────┤
│  ┌────────┬──────────┬──────────┬──────────┬──────────┐     │
│  │Date    │User      │Report    │Format    │Rows      │     │
│  ├────────┼──────────┼──────────┼──────────┼──────────┤     │
│  │Dec 21  │Amit      │Lead Det. │Excel     │15,400    │     │
│  │Dec 20  │Super     │Lead Fnl. │PDF       │6         │     │
│  └────────┴──────────┴──────────┴──────────┴──────────┘     │
└──────────────────────────────────────────────────────────────┘
10. BUSINESS RULES
#	Rule	Enforcement
BR-1	Report access via RBAC (report.<code>.view)	Backend check per endpoint
BR-2	Date range max 2 years	Validation
BR-3	Pagination default 20, max 100	Validation
BR-4	Export limit 100,000 rows	Error if exceeded
BR-5	Export logged to report_export_history	Every export
BR-6	Large export (> 1,000 rows) → confirm modal	Frontend
BR-7	Saved filters per user per report (unique name)	DB constraint
BR-8	One default filter per (user, report)	App logic
BR-9	Cache TTL per report (60s–5min)	Backend
BR-10	Materialized views for heavy reports	Backend
BR-11	Refresh cache on data mutation (optional)	Phase 2
BR-12	Chart types: bar, line, pie, funnel	Backend + frontend
BR-13	Table + chart views both supported	Frontend toggle
BR-14	Financial reports linked (not duplicated)	URL redirect
BR-15	Report URLs shareable (filters in query string)	URL persistence
BR-16	Drill-down links to source modules	Frontend
BR-17	Export History: admin sees all; others own	RBAC scoping
BR-18	Report-specific filters validated	Backend
BR-19	sort_by restricted to allowed columns	Validation
BR-20	PDF includes company header + filters	PDF generator
BR-21	Excel includes summary + data sheets	Excel generator
BR-22	Currency formatted INR (₹)	Frontend + PDF
BR-23	Timezone IST	Display
BR-24	All reports respect data isolation (city admin = own city)	Backend scope filter
BR-25	Partner sees own data only	Backend scope
BR-26	Builder sees own projects only	Backend scope
BR-27	All exports audit logged	audit_logs + report_export_history
BR-28	Report cache indicator shown (fresh vs cached)	Frontend
BR-29	Empty state when no data for filters	Frontend
BR-30	Export filename: {ReportName}_{YYYY-MM-DD}.{ext}	Generator
11. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Report exported	report_export	export	report_code, format, filters, row_count
Filter saved	saved_filter	create	report_code, filter_name
Filter updated	saved_filter	update	old vs new
Filter deleted	saved_filter	delete	filter_name
Report viewed	❌	—	Not logged
Report catalog viewed	❌	—	Not logged
Note: Report views not logged (heavy). Exports always logged.

12. UI STATES
Loading states
Report catalog skeleton (categories + cards)

Report data skeleton (summary cards + table)

Chart loading spinner

Export generation spinner

Empty states
State	Display
No reports available	"No reports available for your role. Contact admin."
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
□ Catalog loads — all reports user has access to
□ Categories collapsible
□ Search reports by name
□ Click report → opens report view
□ Financial reports → linked (redirect to Finance menu)
□ Role-based visibility (only permitted reports shown)
Report View (Generic)
□ Report loads with default filters (current month)
□ Common filters work (date, city, builder, project, partner, employee)
□ Report-specific filters work
□ Date range max 2 years enforced
□ Summary cards show correct numbers
□ Chart view renders (correct chart type)
□ Table view renders (correct columns)
□ Chart/Table toggle works
□ Pagination works (20 per page)
□ Sorting works on sortable columns
□ URL persists filters (shareable)
□ Drill-down links work
□ Cache indicator shown ("Fresh" vs "Cached")
□ Loading skeleton shown while fetching
□ Empty state for zero data
□ Error state + retry
Export
□ PDF export works — header, filters, summary, chart, table
□ Excel export works — summary sheet + data sheet + chart data
□ Confirm modal for > 1,000 rows
□ Direct download for < 1,000 rows
□ 100,000 row limit enforced
□ Export logged to report_export_history
□ Filename format correct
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
□ Filters work (user, report, format, date)
□ Super Admin sees all; others own only
□ Export entries show correct data
Financial Reports
□ Trial Balance link → opens /finance/reports/trial-balance
□ P&L link → opens /finance/reports/profit-loss
□ Balance Sheet shortcut → /finance/reports/balance-sheet
□ Party Ledger shortcut works
□ Audit Log shortcut → /admin/audit-logs
Caching
□ Small reports (Lead Detail) — real-time (no cache)
□ Large reports (Lead Source, City Performance) — cached (60s–5min)
□ Materialized views refreshed every 15 min
□ Cache indicator shows source (cache / db / mv)
General
□ RBAC enforced on all endpoints
□ Data isolation respected (city/partner/builder scope)
□ All exports audit logged
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ Empty / error / loading states
14. IMPLEMENTATION CHECKLIST
Backend
□ Create saved_report_filters table
□ Create report_export_history table
□ Create materialized views (per report as needed)
□ Cron: refresh materialized views every 15 min
□ GET /api/reports/catalog — role-filtered catalog
□ GET /api/reports/:reportCode — data endpoint (20 reports)
□ GET /api/reports/:reportCode/export — PDF/Excel
□ Saved filters CRUD (4 endpoints)
□ Export history endpoint
□ Report-specific query builders (20)
□ Cache service integration (Redis + TTL)
□ Materialized view refresh cron
□ PDF generator (report-specific)
□ Excel generator (multi-sheet)
□ Export confirm logic (row count check)
□ RBAC check per report (report.<code>.view)
□ Data scope filters (city/partner/builder)
□ Date range validation (2 years max)
□ Pagination + sorting logic
□ Audit log on export
Frontend
□ Reports Center landing page
□ Category sections (collapsible)
□ Report cards (icon + name + description)
□ Search reports
□ Report view page (generic template)
□ Filter bar (common + specific)
□ Saved filters dropdown
□ Save filter modal
□ Summary cards
□ Chart component (bar/line/pie/funnel)
□ Table component (sortable, paginated)
□ Chart/Table toggle
□ Export dropdown (PDF/Excel)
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

END OF RESPONSIBILITY #14

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-14-Reports-Center.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Reports Phase 1** | 20 core reports |
| **Access** | RBAC (`report.<code>.view`) |
| **Filters** | 6 common + per-report specific |
| **Date range** | Max 2 years |
| **Export** | PDF + Excel; 100k row limit |
| **Export confirm** | Modal for > 1,000 rows |
| **Caching** | Hybrid — Redis + materialized views |
| **Saved filters** | Per user per report (unique name) |
| **Charts** | Bar, Line, Pie, Funnel + Table toggle |
| **Financial reports** | Linked to Finance menu (not duplicated) |
| **URL** | Dedicated per report (shareable) |
| **Pagination** | 20/page; max 100 |
| **Export history** | Tracked (user/format/row count) |
| **Multi-entity comparison** | City comparison only Phase 1 |
| **Report codes** | Descriptive (`LEAD_FUNNEL`, etc.) |

---


