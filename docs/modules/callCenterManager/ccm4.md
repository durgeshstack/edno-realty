# RESPONSIBILITY-CCM-04 — Reports Center (Call Center Manager)

**Sequence:** CCM-04 (Call Center Manager #4)  
**Role:** Call Center Manager (internal — created by City Admin)  
**Depends on:** #1 Auth, CA-02 Employee Management, CA-03 Leads Management, CCM-01 Dashboard, CCM-02 Leads Management, CCM-03 Team Management, #17 Leads Management  
**Blocks:** Call center performance reporting — team, leads, SLA, follow-ups

---

## 1. OVERVIEW

Call Center Manager apne **call center team** ke reports dekh sakta hai — lead funnel, source performance, team/executive performance, SLA breaches, follow-up compliance, call activity, conversion analysis, project-wise lead performance.

**Core principle:**
- **Auto-scoped to own city + own team** — `city_id = currentUser.city_id` + `manager_id = currentUser.id`
- **Call center queue only** — `assignment_queue = 'call_center'`
- **Read-only reports** — no data mutation
- **Excel export only** — no PDF (Phase 1)
- **No financial reports** — commission/payout hidden
- **No Sales team data** — only own CC team
- **No partner commission** — hidden
- **No other CC Manager teams** — blocked
- **Date range max 2 years**
- **Cache TTL 60s–5min**
- **Pagination 20/page**
- **Charts + tables** — bar/line/pie/funnel
- **Drill-down links** to leads/team/executive

**What Call Center Manager sees:**
- Reports Center landing (categorized)
- 10 reports (Section 5)
- Common filters + report-specific filters
- Summary cards + charts + tables
- Excel export
- Drill-down to filtered leads/team

**What Call Center Manager does NOT see:**
- Financial reports (Trial Balance, P&L, etc.)
- Partner commission reports
- Builder commission reports
- Sales team reports
- Other CC Manager teams
- Other cities
- Commission/payout data

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — CC Manager login
- [ ] CA-02 Employee Management complete — CC Manager + CC Executives under this manager
- [ ] CA-03 Leads Management complete — lead schema, assignment, statuses
- [ ] CCM-01 Dashboard complete — KPI query patterns
- [ ] CCM-02 Leads Management complete — lead list/detail filters
- [ ] CCM-03 Team Management complete — team/executive data
- [ ] Phase 1 base tables: `leads`, `lead_assignments`, `lead_followups`, `lead_status_history`, `communications`, `users`, `projects`, `customers`, `cities`, `audit_logs`
- [ ] `users` has: `manager_id`, `role_slug = 'call_center_executive'`, `city_id`
- [ ] `leads` has: `city_id`, `assignment_queue`, `current_assigned_to`, `status`, `source`, `created_at`
- [ ] `lead_assignments` has: `action_deadline`, `sla_breached`, `assigned_to`, `assigned_by`, `created_at`
- [ ] `lead_followups` has: `lead_id`, `user_id`, `type`, `outcome`, `next_followup_at`, `created_at`
- [ ] `communications` has: `entity_type`, `entity_id`, `channel`, `direction`, `duration`, `status`, `user_id`, `created_at`
- [ ] Redis cache configured
- [ ] Settings: SLA timings, `lead.max_per_executive`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Own city + own team + call center queue** |
| D-2 | Report catalog | **10 reports** (Section 5) |
| D-3 | Access | **Read-only** |
| D-4 | Financial reports | **❌ Hidden** |
| D-5 | Sales team data | **❌ Hidden** |
| D-6 | Partner commission | **❌ Hidden** |
| D-7 | Export | **Excel only** (Phase 1) |
| D-8 | Export limit | **100,000 rows** |
| D-9 | Pagination | **20/page**, newest first |
| D-10 | Date range max | **2 years** |
| D-11 | Charts | **Bar, Line, Pie, Funnel** |
| D-12 | Table + Chart toggle | **Yes** |
| D-13 | Cache TTL | **60s–5min** |
| D-14 | Report URLs | **Shareable** (filters in query string) |
| D-15 | Drill-down | **Yes** — to leads/team/executive |
| D-16 | Saved filters | **❌ Phase 2** |
| D-17 | Scheduled reports | **❌ Phase 2** |
| D-18 | Custom report builder | **❌ Phase 2** |
| D-19 | Partner info | **❌ Hidden** (source only) |
| D-20 | Employee names | **✅ Visible** (own team only) |
| D-21 | Cross-team / cross-city | **❌ Blocked (403)** |
| D-22 | Audit log | Exports logged; views not logged |

---

## 4. SCOPE

### ✅ IN SCOPE

- Reports Center landing (categorized)
- 10 reports (Section 5)
- Common filters (date range, executive, project, status, source, SLA)
- Report-specific filters
- Summary cards + charts + tables
- Excel export (filtered)
- Drill-down links
- Redis caching
- Pagination
- URL filter persistence

### ❌ OUT OF SCOPE

- Financial reports
- Partner/builder commission reports
- Sales team reports
- Cross-city reports
- Other CC Manager teams
- PDF export
- Saved filters
- Scheduled email reports
- Custom report builder
- Bulk export
- Real-time WebSocket updates

---

## 5. REPORT CATALOG (10 Reports)

### 5.1 Lead Reports (3)

| # | Code | Name | Purpose |
|---|---|---|---|
| 1 | `CC_LEAD_FUNNEL` | Call Center Lead Funnel | Stage-wise conversion for CC queue |
| 2 | `CC_LEAD_SOURCE` | Call Center Lead Source | Source-wise leads + conversion |
| 3 | `CC_LEAD_DETAIL` | Call Center Lead Detail | Filtered lead list (own team) |

### 5.2 Team & Executive Reports (3)

| # | Code | Name | Purpose |
|---|---|---|---|
| 4 | `CC_TEAM_PERFORMANCE` | Team Performance Report | Executive-wise leads, contacted, converted, SLA |
| 5 | `CC_EXECUTIVE_PERFORMANCE` | Executive Performance Report | Single executive deep-dive (select executive) |
| 6 | `CC_DAILY_ACTIVITY` | Daily Activity Report | Day-wise leads assigned, calls, follow-ups, conversions |

### 5.3 SLA & Follow-up Reports (2)

| # | Code | Name | Purpose |
|---|---|---|---|
| 7 | `CC_SLA_BREACH` | SLA Breach Report | Breached / at-risk / on-track by executive/project |
| 8 | `CC_FOLLOWUP_COMPLIANCE` | Follow-up Compliance Report | Scheduled vs completed, overdue, next follow-up |

### 5.4 Call & Conversion Reports (2)

| # | Code | Name | Purpose |
|---|---|---|---|
| 9 | `CC_CALL_ACTIVITY` | Call Activity Report | Calls made, duration, outcome, executive-wise |
| 10 | `CC_CONVERSION_ANALYSIS` | Conversion Analysis Report | Lead → contacted → interested → site visit → booking |

### 5.5 Report Categories for Landing

| Category | Reports |
|---|---|
| **Leads** | CC_LEAD_FUNNEL, CC_LEAD_SOURCE, CC_LEAD_DETAIL |
| **Team** | CC_TEAM_PERFORMANCE, CC_EXECUTIVE_PERFORMANCE, CC_DAILY_ACTIVITY |
| **SLA & Follow-ups** | CC_SLA_BREACH, CC_FOLLOWUP_COMPLIANCE |
| **Calls & Conversion** | CC_CALL_ACTIVITY, CC_CONVERSION_ANALYSIS |

---

## 6. COMMON FILTERS

| Filter | Type | Default | Notes |
|---|---|---|---|
| **Date Range** | Preset + custom | This Month | Max 2 years |
| **Executive** | Dropdown | All team | Own team only |
| **Project** | Dropdown | All | City projects |
| **Status** | Dropdown | All | Lead statuses |
| **Source** | Dropdown | All | Partner / Portal / Marketing / Walk-in |
| **SLA** | Dropdown | All | Breached / At-risk / On-track |
| **Follow-up Due** | Dropdown | All | Overdue / Today / Upcoming / None |
| **Search** | Text | — | Lead code / customer name |

**Validation:**
- Date range max 730 days
- Executive must be own team
- Project must be in own city

---

## 7. REPORT DETAILS

### 7.1 `CC_LEAD_FUNNEL`

**Summary:**
- Total leads in CC queue
- Assigned
- Contacted (first call completed or later)
- Interested
- Site visit scheduled
- Site visit completed
- Booking completed / verified
- Conversion %

**Chart:** Funnel (6 stages)

**Table:** Stage, Count, %, Delta vs previous period

**Cache:** 60s

**Drill-down:** stage click → CCM-02 filtered list

---

### 7.2 `CC_LEAD_SOURCE`

**Summary:**
- Total leads by source
- Top source
- Conversion % by source

**Chart:** Pie (source distribution) + Bar (conversion by source)

**Table:** Source, Leads, Contacted, Converted, Conversion %

**Cache:** 5 min

**Drill-down:** source row → CCM-02 filtered by source

---

### 7.3 `CC_LEAD_DETAIL`

**Summary:**
- Total leads
- Active / terminal
- SLA breached
- Follow-up overdue

**Table:** Lead list (paginated 20/page)
Columns: Lead Code, Customer, Project, Source, Status, Assigned To, SLA, Follow-up Due, Created At

**Cache:** none (real-time)

**Drill-down:** row → lead detail (CCM-02)

---

### 7.4 `CC_TEAM_PERFORMANCE`

**Summary:**
- Team size
- Total leads assigned
- Total contacted
- Total converted
- Avg conversion %
- Total SLA breaches

**Chart:** Bar (executive-wise conversions) + Line (daily trend)

**Table:** Executive, Leads Assigned, Contacted, Converted, Conversion %, SLA Breached, Active Leads, Capacity %

**Cache:** 5 min

**Drill-down:** executive row → CCM-03 executive detail

---

### 7.5 `CC_EXECUTIVE_PERFORMANCE`

**Report-specific filter:** Executive (required — single select)

**Summary:**
- Executive name/code
- Leads assigned
- Contacted
- Converted
- Conversion %
- SLA compliance %
- Active leads / capacity

**Chart:** Line (daily leads/conversions) + Pie (status distribution)

**Table:** Period, Leads Assigned, Contacted, Converted, SLA Breached

**Cache:** 5 min

**Drill-down:** view executive detail (CCM-03)

---

### 7.6 `CC_DAILY_ACTIVITY`

**Summary:**
- Total days in range
- Avg leads/day
- Avg calls/day
- Avg follow-ups/day
- Avg conversions/day

**Chart:** Line (daily leads assigned, calls, follow-ups, conversions)

**Table:** Date, Leads Assigned, Calls Made, Follow-ups Completed, Conversions, SLA Breaches

**Cache:** 5 min

---

### 7.7 `CC_SLA_BREACH`

**Summary:**
- Total breaches
- At-risk
- On-track
- SLA compliance %
- Avg breach delay

**Chart:** Bar (breaches by executive) + Pie (breached / at-risk / on-track)

**Table:** Lead Code, Customer, Project, Executive, Deadline, Breach Delay, Status

**Filters:** SLA (breached / at-risk / on-track), Executive

**Cache:** 5 min

**Drill-down:** lead row → lead detail

---

### 7.8 `CC_FOLLOWUP_COMPLIANCE`

**Summary:**
- Total follow-ups scheduled
- Completed
- Overdue
- Today
- Upcoming
- Compliance %

**Chart:** Bar (executive-wise compliance) + Line (daily due vs completed)

**Table:** Lead Code, Customer, Executive, Follow-up Type, Next Follow-up, Outcome, Status

**Filters:** Follow-up Due (overdue / today / upcoming / none), Executive

**Cache:** 5 min

**Drill-down:** lead row → lead detail

---

### 7.9 `CC_CALL_ACTIVITY`

**Summary:**
- Total calls
- Outbound / inbound
- Avg duration
- Connected / no answer / busy
- Calls per executive

**Chart:** Bar (calls by executive) + Line (daily call volume)

**Table:** Date, Executive, Lead Code, Customer, Duration, Outcome, Status

**Filters:** Executive, Call status, Date range

**Cache:** 5 min

**Drill-down:** lead row → lead detail

---

### 7.10 `CC_CONVERSION_ANALYSIS`

**Summary:**
- Lead → contacted %
- Contacted → interested %
- Interested → site visit %
- Site visit → booking %
- Overall lead → booking %

**Chart:** Funnel + Bar (executive-wise conversion)

**Table:** Executive, Leads, Contacted, Interested, Site Visit, Booking, Overall Conversion %

**Cache:** 5 min

---

## 8. DATABASE QUERIES (Reference)

### 8.1 Lead funnel

```sql
SELECT
    COUNT(*) AS total_leads,
    COUNT(*) FILTER (WHERE l.status IN ('assigned','first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS assigned,
    COUNT(*) FILTER (WHERE l.status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS contacted,
    COUNT(*) FILTER (WHERE l.status IN ('interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS interested,
    COUNT(*) FILTER (WHERE l.status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS site_visit,
    COUNT(*) FILTER (WHERE l.status IN ('booking_completed','booking_verified')) AS booking,
    COUNT(*) FILTER (WHERE l.status = 'booking_verified') AS verified
FROM leads l
WHERE l.city_id = :cityId
  AND l.assignment_queue = 'call_center'
  AND l.deleted_at IS NULL
  AND l.created_at BETWEEN :from AND :to
  AND (
      l.current_assigned_to IS NULL
      OR l.current_assigned_to IN (
          SELECT id FROM users WHERE manager_id = :managerId AND role_slug = 'call_center_executive'
      )
  );
8.2 Team performance
sql
SELECT
    u.id, u.employee_code,
    u.first_name || ' ' || u.last_name AS name,
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to) AS leads_assigned,
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to
        AND l.status IN ('first_call_completed','interested','follow_up','site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS contacted,
    COUNT(l.id) FILTER (WHERE l.created_at BETWEEN :from AND :to
        AND l.status IN ('site_visit_scheduled','site_visit_completed','booking_completed','booking_verified')) AS converted,
    COUNT(DISTINCT la.id) FILTER (WHERE la.sla_breached = TRUE
        AND la.created_at BETWEEN :from AND :to) AS sla_breached,
    COUNT(l.id) FILTER (WHERE l.status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified','partner_paid')) AS active_leads
FROM users u
LEFT JOIN leads l ON l.current_assigned_to = u.id
    AND l.city_id = :cityId
    AND l.assignment_queue = 'call_center'
LEFT JOIN lead_assignments la ON la.lead_id = l.id
WHERE u.manager_id = :managerId
  AND u.role_slug = 'call_center_executive'
  AND u.city_id = :cityId
GROUP BY u.id, u.employee_code, u.first_name, u.last_name
ORDER BY converted DESC;
8.3 SLA breach
sql
SELECT
    l.id, l.lead_code,
    c.first_name || ' ' || c.last_name AS customer_name,
    p.name AS project_name,
    u.first_name || ' ' || u.last_name AS executive_name,
    la.action_deadline,
    la.sla_breached,
    CASE
        WHEN la.sla_breached = TRUE THEN EXTRACT(EPOCH FROM (NOW() - la.action_deadline))/60
        ELSE 0
    END AS breach_delay_minutes
FROM leads l
JOIN lead_assignments la ON la.id = (
    SELECT id FROM lead_assignments WHERE lead_id = l.id ORDER BY created_at DESC LIMIT 1
)
JOIN customers c ON c.id = l.customer_id
JOIN projects p ON p.id = l.project_id
LEFT JOIN users u ON u.id = l.current_assigned_to
WHERE l.city_id = :cityId
  AND l.assignment_queue = 'call_center'
  AND (
      l.current_assigned_to IN (
          SELECT id FROM users WHERE manager_id = :managerId AND role_slug = 'call_center_executive'
      )
      OR l.current_assigned_to IS NULL
  )
  AND la.created_at BETWEEN :from AND :to
ORDER BY la.sla_breached DESC, la.action_deadline ASC;
8.4 Follow-up compliance
sql
SELECT
    COUNT(*) FILTER (WHERE lf.outcome IS NOT NULL) AS completed,
    COUNT(*) FILTER (WHERE lf.outcome IS NULL AND lf.next_followup_at < NOW()) AS overdue,
    COUNT(*) FILTER (WHERE lf.outcome IS NULL AND DATE(lf.next_followup_at) = CURRENT_DATE) AS today,
    COUNT(*) FILTER (WHERE lf.outcome IS NULL AND lf.next_followup_at > NOW()) AS upcoming
FROM lead_followups lf
JOIN leads l ON l.id = lf.lead_id
WHERE l.city_id = :cityId
  AND l.assignment_queue = 'call_center'
  AND l.current_assigned_to IN (
      SELECT id FROM users WHERE manager_id = :managerId AND role_slug = 'call_center_executive'
  )
  AND lf.created_at BETWEEN :from AND :to;
8.5 Call activity
sql
SELECT
    DATE(c.created_at) AS call_date,
    u.first_name || ' ' || u.last_name AS executive_name,
    COUNT(*) AS total_calls,
    COUNT(*) FILTER (WHERE c.status = 'completed') AS completed_calls,
    COUNT(*) FILTER (WHERE c.status = 'no_answer') AS no_answer_calls,
    AVG(c.duration) AS avg_duration_seconds
FROM communications c
JOIN users u ON u.id = c.user_id
JOIN leads l ON l.id = c.entity_id AND c.entity_type = 'lead'
WHERE l.city_id = :cityId
  AND l.assignment_queue = 'call_center'
  AND u.manager_id = :managerId
  AND u.role_slug = 'call_center_executive'
  AND c.channel = 'call'
  AND c.created_at BETWEEN :from AND :to
GROUP BY DATE(c.created_at), u.id, u.first_name, u.last_name
ORDER BY call_date DESC;
9. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/crm/cc-manager/reports/catalog	Available reports (role-filtered)
2	GET	/api/crm/cc-manager/reports/:reportCode	Report data (filters + pagination)
3	GET	/api/crm/cc-manager/reports/:reportCode/export	Excel export
4	GET	/api/crm/cc-manager/reports/filters	Common filter options
Query params (all report endpoints):

text
from=YYYY-MM-DD              (required, default current month start)
to=YYYY-MM-DD                (required, default today)
executive_id=25              (optional, own team only)
project_id=25                (optional)
status=...                   (optional, report-specific)
source=partner|customer_portal|marketing|walk_in|all
sla=breached|at_risk|on_track|all
followup_due=overdue|today|upcoming|none|all
search=...                   (optional)
page=1&limit=20
sort_by=...
sort_order=asc|desc
Export params: same + format=excel only.

10. API DETAILS
10.1 GET /api/crm/cc-manager/reports/catalog
Response:

json
{
  "categories": [
    {
      "category": "leads",
      "label": "Lead Reports",
      "reports": [
        { "code": "CC_LEAD_FUNNEL", "name": "Call Center Lead Funnel", "url": "/crm/cc-manager/reports/cc-lead-funnel", "supports_chart": true, "supports_export": ["excel"] },
        { "code": "CC_LEAD_SOURCE", "name": "Call Center Lead Source", "url": "/crm/cc-manager/reports/cc-lead-source", "supports_chart": true, "supports_export": ["excel"] },
        { "code": "CC_LEAD_DETAIL", "name": "Call Center Lead Detail", "url": "/crm/cc-manager/reports/cc-lead-detail", "supports_chart": false, "supports_export": ["excel"] }
      ]
    },
    {
      "category": "team",
      "label": "Team Reports",
      "reports": [
        { "code": "CC_TEAM_PERFORMANCE", "name": "Team Performance", "url": "/crm/cc-manager/reports/cc-team-performance", "supports_chart": true, "supports_export": ["excel"] },
        { "code": "CC_EXECUTIVE_PERFORMANCE", "name": "Executive Performance", "url": "/crm/cc-manager/reports/cc-executive-performance", "supports_chart": true, "supports_export": ["excel"] },
        { "code": "CC_DAILY_ACTIVITY", "name": "Daily Activity", "url": "/crm/cc-manager/reports/cc-daily-activity", "supports_chart": true, "supports_export": ["excel"] }
      ]
    },
    {
      "category": "sla_followup",
      "label": "SLA & Follow-up Reports",
      "reports": [
        { "code": "CC_SLA_BREACH", "name": "SLA Breach Report", "url": "/crm/cc-manager/reports/cc-sla-breach", "supports_chart": true, "supports_export": ["excel"] },
        { "code": "CC_FOLLOWUP_COMPLIANCE", "name": "Follow-up Compliance", "url": "/crm/cc-manager/reports/cc-followup-compliance", "supports_chart": true, "supports_export": ["excel"] }
      ]
    },
    {
      "category": "calls_conversion",
      "label": "Calls & Conversion Reports",
      "reports": [
        { "code": "CC_CALL_ACTIVITY", "name": "Call Activity Report", "url": "/crm/cc-manager/reports/cc-call-activity", "supports_chart": true, "supports_export": ["excel"] },
        { "code": "CC_CONVERSION_ANALYSIS", "name": "Conversion Analysis", "url": "/crm/cc-manager/reports/cc-conversion-analysis", "supports_chart": true, "supports_export": ["excel"] }
      ]
    }
  ]
}
10.2 GET /api/crm/cc-manager/reports/:reportCode
Example: CC_LEAD_FUNNEL

Request:

http
GET /api/crm/cc-manager/reports/CC_LEAD_FUNNEL?from=2026-12-01&to=2026-12-31
Authorization: Bearer <cc_manager_token>
Response:

json
{
  "report_code": "CC_LEAD_FUNNEL",
  "report_name": "Call Center Lead Funnel",
  "scope": {
    "city": { "id": 1, "name": "Jaipur" },
    "team_size": 8
  },
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "executive_id": null,
    "project_id": null,
    "source": "all"
  },
  "summary": {
    "total_leads": 120,
    "assigned": 108,
    "contacted": 95,
    "interested": 45,
    "site_visit": 18,
    "booking": 8,
    "verified": 6,
    "lead_to_booking_percent": 6.67
  },
  "chart": {
    "type": "funnel",
    "data": [
      { "stage": "Total Leads", "value": 120 },
      { "stage": "Assigned", "value": 108 },
      { "stage": "Contacted", "value": 95 },
      { "stage": "Interested", "value": 45 },
      { "stage": "Site Visit", "value": 18 },
      { "stage": "Booking", "value": 8 }
    ]
  },
  "table": {
    "columns": [
      { "key": "stage", "label": "Stage", "sortable": false },
      { "key": "count", "label": "Count", "sortable": true },
      { "key": "percent", "label": "%", "sortable": true }
    ],
    "rows": [
      { "stage": "Total Leads", "count": 120, "percent": 100.00 },
      { "stage": "Assigned", "count": 108, "percent": 90.00 }
    ]
  },
  "pagination": { "current_page": 1, "per_page": 20, "total": 6, "total_pages": 1 },
  "generated_at": "2026-12-25T10:00:00Z",
  "cache": { "source": "cache", "ttl_seconds": 60 }
}
10.3 GET /api/crm/cc-manager/reports/:reportCode/export
Query params: same as report + format=excel

Response: Excel file download
Filename: CC_Lead_Funnel_Jaipur_2026-12-25.xlsx

Excel format:

Sheet 1: Summary + filters

Sheet 2: Data table

Sheet 3: Chart data (optional)

Limit: 100,000 rows

Export logged to report_export_history and audit_logs.

10.4 GET /api/crm/cc-manager/reports/filters
Response:

json
{
  "executives": [
    { "id": 25, "name": "Amit Kumar", "employee_code": "EMP0025" },
    { "id": 26, "name": "Priya Singh", "employee_code": "EMP0026" }
  ],
  "projects": [
    { "id": 25, "name": "Green Valley Residency" },
    { "id": 26, "name": "Skyline Towers" }
  ],
  "statuses": [
    { "value": "new", "label": "New" },
    { "value": "assigned", "label": "Assigned" },
    { "value": "first_call_completed", "label": "First Call Completed" },
    { "value": "interested", "label": "Interested" },
    { "value": "follow_up", "label": "Follow-up" },
    { "value": "site_visit_scheduled", "label": "Site Visit Scheduled" },
    { "value": "site_visit_completed", "label": "Site Visit Completed" },
    { "value": "booking_completed", "label": "Booking Completed" },
    { "value": "booking_verified", "label": "Booking Verified" },
    { "value": "lost", "label": "Lost" },
    { "value": "not_interested", "label": "Not Interested" },
    { "value": "invalid", "label": "Invalid" }
  ],
  "sources": [
    { "value": "partner", "label": "Partner" },
    { "value": "customer_portal", "label": "Customer Portal" },
    { "value": "marketing", "label": "Marketing" },
    { "value": "walk_in", "label": "Walk-in" }
  ],
  "sla_options": [
    { "value": "breached", "label": "Breached" },
    { "value": "at_risk", "label": "At Risk" },
    { "value": "on_track", "label": "On Track" }
  ],
  "followup_options": [
    { "value": "overdue", "label": "Overdue" },
    { "value": "today", "label": "Today" },
    { "value": "upcoming", "label": "Upcoming" },
    { "value": "none", "label": "No Follow-up" }
  ]
}
11. FRONTEND SCREENS
Screen 1: Reports Center Landing
URL: /crm/cc-manager/reports

text
┌──────────────────────────────────────────────────────────────────────┐
│  Reports Center · Call Center · Jaipur                               │
├──────────────────────────────────────────────────────────────────────┤
│  [Search reports...]                                                  │
├──────────────────────────────────────────────────────────────────────┤
│  📊 LEAD REPORTS                                                      │
│  ┌───────────────────┐ ┌───────────────────┐ ┌───────────────────┐   │
│  │ 📊 Lead Funnel    │ │ 📈 Lead Source    │ │ 📋 Lead Detail    │   │
│  └───────────────────┘ └───────────────────┘ └───────────────────┘   │
│                                                                      │
│  👥 TEAM REPORTS                                                      │
│  ┌───────────────────┐ ┌───────────────────┐ ┌───────────────────┐   │
│  │ 🏆 Team Perf.     │ │ 👤 Executive Perf.│ │ 📅 Daily Activity │   │
│  └───────────────────┘ └───────────────────┘ └───────────────────┘   │
│                                                                      │
│  ⚠️ SLA & FOLLOW-UP REPORTS                                           │
│  ┌───────────────────┐ ┌───────────────────┐                        │
│  │ ⏱️ SLA Breach     │ │ 📞 Follow-up Comp.│                        │
│  └───────────────────┘ └───────────────────┘                        │
│                                                                      │
│  📞 CALLS & CONVERSION REPORTS                                        │
│  ┌───────────────────┐ ┌───────────────────┐                        │
│  │ ☎️ Call Activity  │ │ 🔄 Conversion     │                        │
│  └───────────────────┘ └───────────────────┘                        │
└──────────────────────────────────────────────────────────────────────┘
Features:

Search reports

Categories collapsible

10 report cards

Click card → report view

No financial reports

Screen 2: Report View (Generic)
URL: /crm/cc-manager/reports/:slug

text
┌──────────────────────────────────────────────────────────────────────┐
│  ← Back to Reports   Call Center Lead Funnel · Jaipur               │
├──────────────────────────────────────────────────────────────────────┤
│  FILTERS                                                              │
│  Date: [Dec 1, 2026] → [Dec 31, 2026]   [Preset ▾]                  │
│  Executive: [All ▾]  Project: [All ▾]  Source: [All ▾]  SLA: [All ▾] │
│  [Apply Filters]  [Clear Filters]                                     │
├──────────────────────────────────────────────────────────────────────┤
│  SUMMARY                                                              │
│  ┌────────────┬────────────┬────────────┬────────────┐               │
│  │ Total Leads│ Contacted  │ Site Visit │ Booking    │               │
│  │ 120        │ 95         │ 18         │ 8          │               │
│  └────────────┴────────────┴────────────┴────────────┘               │
├──────────────────────────────────────────────────────────────────────┤
│  [📊 Chart] [📋 Table]  [Export ▾]                                   │
├──────────────────────────────────────────────────────────────────────┤
│  CHART VIEW                                                           │
│  ┌──────────────────────────────────────────────────────────────┐    │
│  │  Funnel chart: Total Leads → Assigned → Contacted → ...      │    │
│  └──────────────────────────────────────────────────────────────┘    │
│                                                                      │
│  TABLE VIEW                                                           │
│  ┌──────────────┬────────────┬──────────┐                            │
│  │ Stage        │ Count      │ %        │                            │
│  ├──────────────┼────────────┼──────────┤                            │
│  │ Total Leads  │ 120        │ 100.00%  │                            │
│  │ Assigned     │ 108        │ 90.00%   │                            │
│  └──────────────┴────────────┴──────────┘                            │
│                                                                      │
│  ◀ 1 ▶   Showing 1–20 of 6        20 per page ▾                  │
└──────────────────────────────────────────────────────────────────────┘
Features:

Filters bar (common + report-specific)

Summary cards

Chart/table toggle

Export dropdown (Excel only)

Pagination

Drill-down links

Cache indicator

Loading/empty/error states

12. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city + own team + call center queue	Backend middleware
BR-2	Financial reports hidden	RBAC + catalog filter
BR-3	Sales team data hidden	Backend filter
BR-4	Partner commission hidden	Backend filter
BR-5	Partner info hidden — source only	Backend filter
BR-6	Excel export only	Backend validation
BR-7	Export limit 100,000 rows	Validation
BR-8	Date range max 2 years	Validation
BR-9	Pagination 20/page	Backend
BR-10	Cache TTL 60s–5min	Redis
BR-11	URL filter persistence	Frontend
BR-12	Drill-down links to leads/team/executive	Frontend
BR-13	Exports logged	report_export_history + audit_logs
BR-14	Views not logged	No audit on read
BR-15	Cross-team access blocked (403)	Backend scope
BR-16	Cross-city access blocked (403)	Backend scope
BR-17	Executive filter limited to own team	Backend validation
BR-18	Project filter limited to own city	Backend validation
BR-19	Reports read-only	No write endpoints
BR-20	No saved filters	Phase 2
BR-21	No scheduled reports	Phase 2
BR-22	No PDF export	Phase 1
BR-23	Chart types: bar, line, pie, funnel	Backend + frontend
BR-24	Table + chart toggle	Frontend
BR-25	Empty state when no data	Frontend
13. AUDIT LOG EVENTS
Event	entity_type	action
Report exported	report_export	export
Report viewed	❌	Not logged
Catalog viewed	❌	Not logged
14. UI STATES
Loading states
Catalog skeleton

Report summary skeleton

Chart skeleton

Table skeleton

Export spinner

Empty states
State	Display
No reports available	"No reports available. Contact Super Admin."
No data for filters	"No data found for selected filters" + "Clear Filters"
No team	"No team members assigned. Contact City Admin."
No leads in range	"No leads in selected date range."
Error states
API error → toast + retry

403 (cross-team / cross-city) → "You don't have access"

Export limit exceeded → modal with message

Validation error → inline

Success states
Report loaded → table/chart rendered

Export → auto-download + toast

15. ACCEPTANCE CRITERIA
Reports Center
□ Catalog loads with 10 reports (4 categories)
□ Categories collapsible
□ Search reports by name
□ Click report → report view
□ Financial reports NOT in catalog
□ Sales team reports NOT in catalog
Report View
□ Report loads with default filters (current month)
□ Common filters work (date, executive, project, status, source, SLA)
□ Report-specific filters work
□ Date range max 2 years enforced
□ Executive filter shows own team only
□ Project filter shows own city projects only
□ Summary cards show correct numbers
□ Chart view renders (bar/line/pie/funnel)
□ Table view renders (correct columns)
□ Chart/table toggle works
□ Pagination 20/page
□ URL filter persistence
□ Drill-down links work
□ Cache indicator shown
□ Loading/empty/error states
Export
□ Excel export works (filtered)
□ 100,000 row limit enforced
□ Export logged
□ Filename format correct
□ Currency INR in export
□ Timezone IST in export
Security
□ Cross-team access blocked (403)
□ Cross-city access blocked (403)
□ Executive filter limited to own team
□ Financial data hidden
□ Sales team data hidden
□ Partner commission hidden
General
□ Data auto-scoped to own city + own team + call center queue
□ Views not logged; exports logged
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
16. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/crm/cc-manager/reports/catalog
□ GET /api/crm/cc-manager/reports/:reportCode — 10 reports
□ GET /api/crm/cc-manager/reports/:reportCode/export — Excel
□ GET /api/crm/cc-manager/reports/filters
□ CC Manager scope middleware (city + team + call center queue)
□ Report-specific query builders (10)
□ Executive filter validation (own team only)
□ Project filter validation (own city only)
□ Redis cache (60s–5min per report)
□ Export limit 100k
□ Excel generator
□ Audit log on export
□ Data filtering (financial, sales team, partner commission hidden)
□ Cross-team / cross-city block check
□ Date range validation (2 years max)
Frontend
□ Reports Center landing (10 reports, 4 categories)
□ Report view page (generic template)
□ Filter bar (common + report-specific)
□ Summary cards
□ Chart component (bar/line/pie/funnel)
□ Table component (sortable, paginated)
□ Chart/table toggle
□ Export dropdown (Excel only)
□ Cache indicator
□ Drill-down links
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ URL persistence
□ Responsive layout
17. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CCM-04

text

---


