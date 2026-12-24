# RESPONSIBILITY-PP-01 — Partner Dashboard

**Sequence:** PP-01 (Partner Portal #1)  
**Role:** Partner (self-register → admin approved)  
**Depends on:** #1 Auth, #8 Partner Approval, #13 Commission Calculation, #11 Booking Verification  
**Blocks:** Main landing screen for partner — supporting modules PP-02 to PP-09

---

## 1. OVERVIEW

Partner ka main landing screen — **own performance ka snapshot**. Sab data auto-filtered to own partner (`partner_id = currentUser.partner_id`).

**Core principle:**
- **Auto-scoped to own partner** — no partner filter
- **Own data only** — leads, bookings, commission, payouts
- **No other partners' data visible**
- **Real API calls** — dynamic data from DB
- **Manual refresh** — no polling
- **Redis cache** with TTL
- **Delta %** vs previous period
- **Payout CTA** — conditional on payable amount

**What Partner sees:**
- Total leads submitted, approved, duplicate pending
- Total bookings (from own leads)
- Total commission earned, payable, paid, clawback
- Recent activity (own leads, bookings, payouts) — last 10
- Top projects (own leads by project) — top 5
- Mapped cities
- Referral code + quick share
- Lead funnel (own)
- Payout CTA (if payable > 0)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login (email/mobile + password + optional 2FA)
- [ ] #8 Partner Approval complete — partner approved, password set
- [ ] #13 Commission Calculation complete — commission records exist
- [ ] PP-02 to PP-09 complete — supporting modules
- [ ] `partners` table exists with partner's data
- [ ] `partner_city_mappings` exists (mapped cities)
- [ ] Redis cache configured
- [ ] Settings configured: `booking.min_payout_amount` (default ₹1,000)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own partner** (`partner_id = currentUser.partner_id`) |
| D-2 | Refresh | **Manual** — Refresh button, no polling |
| D-3 | Date range | Default: current month; max **2 years** |
| D-4 | Delta % | **Yes** — previous period comparison |
| D-5 | Activity feed | **Last 10 events** (own) |
| D-6 | Top projects | **Top 5** (own leads by project) |
| D-7 | Export | **❌ Not available** (dashboard is view-only) |
| D-8 | Cache TTL | **60s–5min** (widget-specific) |
| D-9 | Referral code widget | **Visible** + copy button |
| D-10 | Payout CTA | **Visible** if payable > 0 |
| D-11 | Lead funnel stages | **4 stages** — Submitted → Approved → Booking → Verified |
| D-12 | Mapped cities | **Active mappings only** |
| D-13 | Activity feed sources | **8 event types** (lead, booking, commission, payout) |
| D-14 | Commission available | `payable - clawback pending` |
| D-15 | Min payout threshold | Checked — message if below threshold |

---

## 4. SCOPE

### ✅ IN SCOPE

- Dashboard with 6 widget sections (partner-scoped)
- Date range filter (only)
- Delta % vs previous period
- Manual refresh (bypass cache)
- Recent activity feed (last 10)
- Top projects widget (top 5)
- Mapped cities widget
- Referral code quick-share widget (copy buttons)
- Commission summary widget
- Payout CTA (conditional)
- Lead funnel widget (4 stages)
- KPI cards (5)
- Redis caching

### ❌ OUT OF SCOPE

- Partner filter (auto-scoped)
- City filter (mapped cities shown as info)
- Other partners' data
- Financial reports (Accountant only)
- Export (no dashboard export for partners)
- Real-time polling — Phase 2
- Custom dashboard widgets — Phase 2
- Widget-level filtering

---

## 5. DASHBOARD LAYOUT
┌──────────────────────────────────────────────────────────────────────┐
│ Partner Dashboard · Sharma Properties · PART0001 │
│ [Date Range: This Month ▾] [Refresh] [Last updated: 2 min ago] │
├──────────────────────────────────────────────────────────────────────┤
│ │
│ ROW 1 — KPI CARDS (5 cards) │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐ │
│ │Leads │ │Approved│ │Bookings│ │Commission│ │Paid │ │
│ │ 45 │ │ 40 │ │ 8 │ │ ₹4,40,000│ │ ₹3,00,000│ │
│ │ +12.5% │ │ +10.0% │ │ +8.3% │ │ +15.2% │ │ +10.0% │ │
│ └────────┘ └────────┘ └────────┘ └────────┘ └────────┘ │
│ │
│ ROW 2 — COMMISSION BREAKDOWN + PAYOUT CTA │
│ ┌──────────────────────────┐ ┌──────────────────────────────┐ │
│ │ COMMISSION SUMMARY │ │ PAYOUT │ │
│ │ Earned: ₹4,40,000 │ │ Payable: ₹1,40,000 │ │
│ │ Paid: ₹3,00,000 │ │ [Request Payout →] │ │
│ │ Payable: ₹1,40,000 │ │ (shows if payable > 0) │ │
│ │ Clawback: ₹0 │ │ │ │
│ └──────────────────────────┘ └──────────────────────────────┘ │
│ │
│ ROW 3 — LEAD FUNNEL + TOP PROJECTS │
│ ┌────────────────────────────┐ ┌────────────────────────────┐ │
│ │ LEAD FUNNEL (own) │ │ TOP PROJECTS (own) │ │
│ │ Submitted → Approved │ │ Top 5 by leads │ │
│ │ → Booking → Verified │ │ │ │
│ └────────────────────────────┘ └────────────────────────────┘ │
│ │
│ ROW 4 — MAPPED CITIES + REFERRAL CODE │
│ ┌────────────────────────────┐ ┌────────────────────────────┐ │
│ │ MAPPED CITIES (2) │ │ YOUR REFERRAL CODE │ │
│ │ • Jaipur (RJ) │ │ RAJESH10 [Copy] │ │
│ │ • Delhi (DL) │ │ Share link: │ │
│ │ │ │ app.company.com?ref=RAJESH10│ │
│ └────────────────────────────┘ └────────────────────────────┘ │
│ │
│ ROW 5 — ACTIVITY FEED (last 10 events) │
│ ┌─────────────────────────────────────────────────────────────┐ │
│ │ • Lead submitted: Rahul Sharma (2 min ago) │ │
│ │ • Booking confirmed: BOOK-2026-0001 (1 hour ago) │ │
│ │ • Commission earned: ₹65,625 (2 hours ago) │ │
│ │ • Payout paid: ₹3,00,000 (Dec 26) │ │
│ └─────────────────────────────────────────────────────────────┘ │
│ │
└──────────────────────────────────────────────────────────────────────┘

text

---

## 6. FILTERS

**Only 2 filters:**

| Filter | Type | Default | Notes |
|---|---|---|---|
| **Date Range** | Preset + custom | This Month | Max 2 years (730 days) |
| **Refresh** | Button | — | Bypass cache |

**Presets:** Today, This Week, This Month, This Quarter, This Year, Custom

**URL persistence:**
/partner/dashboard?from=2026-12-01&to=2026-12-31

text

**Filter validation:**
- `from` ≤ `to`
- `to - from` ≤ 730 days → else 400 "Date range cannot exceed 2 years"

---

## 7. PREVIOUS PERIOD & DELTA LOGIC

### Previous period calculation

```javascript
function getPreviousPeriod(from, to) {
  const currentRangeDays = daysBetween(from, to) + 1;
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(currentRangeDays - 1));
  return { prevFrom, prevTo };
}

// Example: Current 2026-12-01 to 2026-12-31 (31 days)
// Previous: 2026-10-31 to 2026-11-30 (31 days)
Delta % formula
javascript
function calcDelta(current, previous) {
  if (previous === 0 && current === 0) return 0;
  if (previous === 0) return null;  // UI shows "New"
  return ((current - previous) / previous) * 100;
}
UI display
Delta value	Display
> 0	+12.5% green ↑
< 0	-8.2% red ↓
= 0	0% gray
null (previous = 0)	New badge
Which widgets get delta?
Widget	Delta
KPI cards (5)	✅
Commission summary	✅ (earned + paid)
Lead funnel (stages)	✅ (each stage)
Top projects	❌
Mapped cities	❌
Referral code	❌
Activity feed	❌
8. WIDGET SPECIFICATIONS
A. KPI Cards (5 cards)
All queries auto-filtered by source_partner_id = :partnerId (leads) OR partner_id = :partnerId (bookings, commissions):

Card	SQL
Leads	COUNT(*) FROM leads WHERE source_partner_id = :partnerId AND deleted_at IS NULL AND created_at BETWEEN :from AND :to
Approved Leads	COUNT(*) FROM leads WHERE source_partner_id = :partnerId AND duplicate_status != 'rejected' AND status NOT IN ('duplicate','invalid') AND created_at BETWEEN :from AND :to
Bookings	COUNT(*) FROM bookings WHERE partner_id = :partnerId AND status = 'confirmed' AND booking_date BETWEEN :from AND :to
Commission Earned	COALESCE(SUM(total_amount), 0) FROM partner_commissions WHERE partner_id = :partnerId AND status IN ('payable','paid') AND calculated_at BETWEEN :from AND :to
Paid	COALESCE(SUM(total_amount), 0) FROM partner_commissions WHERE partner_id = :partnerId AND status = 'paid' AND paid_at BETWEEN :from AND :to
Delta calculation: Same period length immediately before current range.

Click behavior:

Leads card → /partner/leads

Approved Leads card → /partner/leads?status=approved

Bookings card → /partner/bookings

Commission Earned card → /partner/commission

Paid card → /partner/commission?status=paid

Currency formatting: INR with Indian numbering (₹4,40,000 = four lakh forty thousand)

B. Commission Summary Widget
All-time values (not date-range filtered — lifetime totals):

Value	SQL
Earned (all-time)	COALESCE(SUM(total_amount), 0) FROM partner_commissions WHERE partner_id = :partnerId AND status IN ('calculated','payable','paid')
Paid (all-time)	COALESCE(SUM(total_amount), 0) FROM partner_commissions WHERE partner_id = :partnerId AND status = 'paid'
Payable	COALESCE(SUM(total_amount), 0) FROM partner_commissions WHERE partner_id = :partnerId AND status = 'payable'
Clawback pending	COALESCE(SUM(clawback_amount), 0) FROM commission_clawbacks WHERE partner_id = :partnerId AND status = 'pending'
Available for payout	Payable - Clawback pending
Note: Commission summary is all-time (not date-range filtered) — partner needs lifetime view for payout planning. KPI cards show period-wise data; summary widget shows all-time.

Display:

text
┌──────────────────────────────────────┐
│  COMMISSION SUMMARY (All-time)       │
├──────────────────────────────────────┤
│  Earned        ₹4,40,000             │
│  Paid          ₹3,00,000             │
│  Payable       ₹1,40,000             │
│  Clawback      ₹0                    │
│  ─────────────────────────────       │
│  Available     ₹1,40,000             │
│                                      │
│  [View Details →]  (PP-05)           │
└──────────────────────────────────────┘
C. Payout CTA Widget
Conditional display:

Case 1: Payable > 0 and payable ≥ min_payout_amount:

text
┌──────────────────────────────────────┐
│  PAYOUT                              │
├──────────────────────────────────────┤
│  Available for Payout: ₹1,40,000     │
│                                      │
│  [Request Payout →]                  │
└──────────────────────────────────────┘
Case 2: Payable > 0 but payable < min_payout_amount:

text
┌──────────────────────────────────────┐
│  PAYOUT                              │
├──────────────────────────────────────┤
│  Available: ₹500                     │
│  Minimum payout: ₹1,000              │
│  Need ₹500 more for next payout      │
│                                      │
│  [Request Payout] (disabled)         │
└──────────────────────────────────────┘
Case 3: Payable = 0:

text
┌──────────────────────────────────────┐
│  PAYOUT                              │
├──────────────────────────────────────┤
│  No payable amount yet.              │
│  Keep submitting leads!              │
└──────────────────────────────────────┘
Case 4: Pending clawback > 0:

text
┌──────────────────────────────────────┐
│  PAYOUT                              │
├──────────────────────────────────────┤
│  Payable: ₹80,000                    │
│  Clawback deduction: -₹55,625        │
│  Net Available: ₹24,375              │
│                                      │
│  [Request Payout →]                  │
└──────────────────────────────────────┘
Click CTA → /partner/payouts (PP-06)

D. Lead Funnel Widget (Own)
4 stages:

Stage	SQL
Submitted	COUNT(*) FROM leads WHERE source_partner_id = :partnerId AND deleted_at IS NULL AND created_at BETWEEN :from AND :to
Approved	Same as "Approved Leads" KPI
Booking	COUNT(*) FROM bookings WHERE partner_id = :partnerId AND status IN ('builder_confirmed','crm_verified','confirmed') AND booking_date BETWEEN :from AND :to
Verified	COUNT(*) FROM bookings WHERE partner_id = :partnerId AND status = 'confirmed' AND booking_date BETWEEN :from AND :to
Conversion %:

text
submitted_to_booking_percent = booking / submitted * 100
booking_to_verified_percent = verified / booking * 100
Chart: Funnel visualization (4 horizontal bars or actual funnel)

Delta per stage: vs previous period

E. Top Projects Widget (Top 5)
Top 5 projects by leads (own):

sql
SELECT
    p.id,
    p.name AS project_name,
    p.city_id,
    c.name AS city_name,
    COUNT(l.id) AS leads,
    COUNT(b.id) AS bookings
FROM leads l
JOIN projects p ON p.id = l.project_id
JOIN cities c ON c.id = p.city_id
LEFT JOIN bookings b ON b.lead_id = l.id AND b.status = 'confirmed'
WHERE l.source_partner_id = :partnerId
  AND l.created_at BETWEEN :from AND :to
  AND l.deleted_at IS NULL
GROUP BY p.id, p.name, p.city_id, c.name
ORDER BY leads DESC
LIMIT 5;
Display:

text
┌──────────────────────────────────────┐
│  TOP PROJECTS (Top 5)                │
├──────────────────────────────────────┤
│  1. Green Valley Residency           │
│     Jaipur · 25 leads · 6 bookings   │
│                                      │
│  2. Skyline Towers                    │
│     Delhi · 12 leads · 2 bookings    │
│                                      │
│  3. Sunrise Villas                    │
│     Jaipur · 5 leads · 0 bookings    │
│                                      │
│  4. ...                               │
│  5. ...                               │
└──────────────────────────────────────┘
Click project → /partner/projects/:id (PP-03 read-only project detail)

F. Mapped Cities Widget
List of active mapped cities:

sql
SELECT
    c.id,
    c.name AS city_name,
    c.state AS state_name
FROM partner_city_mappings pcm
JOIN cities c ON c.id = pcm.city_id
WHERE pcm.partner_id = :partnerId
  AND pcm.status = 'active'
  AND c.status = 'active'
ORDER BY c.name;
Display:

text
┌──────────────────────────────────────┐
│  MAPPED CITIES (2)                   │
├──────────────────────────────────────┤
│  • Jaipur (RJ)                       │
│  • Delhi (DL)                        │
└──────────────────────────────────────┘
Empty state: "No cities mapped yet. Contact Super Admin."

No actions — info only.

G. Referral Code Widget
Data:

Partner's referral_code (e.g., RAJESH10)

Share link: https://app.company.com?ref=RAJESH10

Display:

text
┌──────────────────────────────────────┐
│  YOUR REFERRAL CODE                  │
├──────────────────────────────────────┤
│  Code: RAJESH10        [Copy]        │
│                                      │
│  Share Link:                         │
│  app.company.com?ref=RAJESH10 [Copy] │
│                                      │
│  [Customize Code →]  (PP-07 Profile) │
└──────────────────────────────────────┘
Behavior:

"Copy" on code → copies RAJESH10 to clipboard → toast "Code copied!"

"Copy" on link → copies full URL → toast "Link copied!"

"Customize Code" → navigates to /partner/profile#referral-code

H. Activity Feed (Last 10 Events)
Sources (merge + sort by timestamp DESC + LIMIT 10):

Event Type	Source Query
lead_submitted	leads WHERE source_partner_id = :partnerId ORDER BY created_at DESC LIMIT 3
lead_approved	leads WHERE source_partner_id = :partnerId AND duplicate_status = 'none' AND status != 'new' ORDER BY updated_at DESC LIMIT 2
lead_duplicate_rejected	leads WHERE source_partner_id = :partnerId AND duplicate_status = 'rejected' ORDER BY updated_at DESC LIMIT 2
booking_created	bookings WHERE partner_id = :partnerId ORDER BY created_at DESC LIMIT 2
booking_confirmed	bookings WHERE partner_id = :partnerId AND status = 'confirmed' ORDER BY updated_at DESC LIMIT 2
commission_calculated	partner_commissions WHERE partner_id = :partnerId ORDER BY created_at DESC LIMIT 2
payout_paid	partner_payouts WHERE partner_id = :partnerId AND status = 'paid' ORDER BY payout_date DESC LIMIT 2
clawback_created	commission_clawbacks WHERE partner_id = :partnerId ORDER BY created_at DESC LIMIT 2
Response item format:

json
{
  "type": "lead_submitted",
  "title": "Lead submitted: Rahul Sharma",
  "description": "Green Valley Residency · LEAD0500",
  "timestamp": "2026-12-23T10:00:00Z",
  "link": "/partner/leads/500",
  "icon": "user-plus"
}
Relative time display: "2 min ago", "1 hour ago", "Yesterday", "2 days ago"

Empty state: "No recent activity"

9. API ENDPOINTS
#	Method	Endpoint	Purpose	Cache TTL
1	GET	/api/partner/dashboard/summary	KPI cards + commission summary	60s
2	GET	/api/partner/dashboard/lead-funnel	Funnel data	60s
3	GET	/api/partner/dashboard/top-projects	Top 5 projects	5m
4	GET	/api/partner/dashboard/mapped-cities	Mapped cities	5m
5	GET	/api/partner/dashboard/referral-code	Referral code + share link	5m
6	GET	/api/partner/dashboard/activity-feed	Last 10 events	30s
Common query params (all endpoints):

text
from=YYYY-MM-DD              (required, default current month start)
to=YYYY-MM-DD                (required, default today)
bypass_cache=true|false      (optional, default false)
Role scoping: Middleware auto-filters by partner_id = currentUser.partner_id

10. REQUEST / RESPONSE EXAMPLES
Example 1: /summary
Request:

http
GET /api/partner/dashboard/summary?from=2026-12-01&to=2026-12-31
Authorization: Bearer <partner_token>
Response:

json
{
  "partner": {
    "id": 10,
    "partner_code": "PART0001",
    "name": "Sharma Properties",
    "category": "professional",
    "referral_code": "RAJESH10"
  },
  "filters": {
    "from": "2026-12-01",
    "to": "2026-12-31",
    "previous_period": { "from": "2026-10-31", "to": "2026-11-30" }
  },
  "kpi": {
    "total_leads": {
      "total": 45,
      "previous_total": 40,
      "delta_percent": 12.50
    },
    "approved_leads": {
      "total": 40,
      "previous_total": 36,
      "delta_percent": 11.11
    },
    "total_bookings": {
      "total": 8,
      "previous_total": 7,
      "delta_percent": 14.29
    },
    "commission_earned": {
      "total": 440000,
      "previous_total": 382000,
      "delta_percent": 15.18
    },
    "commission_paid": {
      "total": 300000,
      "previous_total": 272727,
      "delta_percent": 10.00
    }
  },
  "commission_summary": {
    "earned_all_time": 440000,
    "paid_all_time": 300000,
    "payable": 140000,
    "clawback_pending": 0,
    "available_for_payout": 140000,
    "min_payout_amount": 1000,
    "can_request_payout": true
  },
  "generated_at": "2026-12-23T10:00:00Z",
  "cache_ttl_seconds": 60,
  "refreshed_manually": false
}
Example 2: /lead-funnel
Response:

json
{
  "stages": {
    "submitted": 45,
    "approved": 40,
    "booking": 8,
    "verified": 8
  },
  "previous_period": {
    "submitted": 40,
    "approved": 36,
    "booking": 7,
    "verified": 7
  },
  "delta_percent": {
    "submitted": 12.50,
    "approved": 11.11,
    "booking": 14.29,
    "verified": 14.29
  },
  "conversion": {
    "submitted_to_booking_percent": 17.78,
    "booking_to_verified_percent": 100.00
  }
}
Example 3: /top-projects
Response:

json
{
  "projects": [
    {
      "id": 25,
      "project_name": "Green Valley Residency",
      "city": { "id": 1, "name": "Jaipur" },
      "leads": 25,
      "bookings": 6
    },
    {
      "id": 26,
      "project_name": "Skyline Towers",
      "city": { "id": 2, "name": "Delhi" },
      "leads": 12,
      "bookings": 2
    }
  ]
}
Example 4: /mapped-cities
Response:

json
{
  "cities": [
    { "id": 1, "name": "Jaipur", "state_code": "RJ" },
    { "id": 2, "name": "Delhi", "state_code": "DL" }
  ]
}
Example 5: /referral-code
Response:

json
{
  "referral_code": "RAJESH10",
  "share_link": "https://app.company.com?ref=RAJESH10",
  "customize_link": "/partner/profile#referral-code"
}
Example 6: /activity-feed
Response:

json
{
  "events": [
    {
      "type": "lead_submitted",
      "title": "Lead submitted: Rahul Sharma",
      "description": "Green Valley Residency · LEAD0500",
      "timestamp": "2026-12-23T10:00:00Z",
      "link": "/partner/leads/500",
      "icon": "user-plus"
    },
    {
      "type": "booking_confirmed",
      "title": "Booking confirmed: BOOK-2026-0001",
      "description": "Green Valley Residency · A-101",
      "timestamp": "2026-12-23T09:00:00Z",
      "link": "/partner/bookings/100",
      "icon": "check-circle"
    },
    {
      "type": "commission_calculated",
      "title": "Commission earned: ₹65,625",
      "description": "From BOOK-2026-0001",
      "timestamp": "2026-12-23T08:00:00Z",
      "link": "/partner/commission/75",
      "icon": "dollar-sign"
    },
    {
      "type": "payout_paid",
      "title": "Payout paid: ₹3,00,000",
      "description": "PAYOUT-2026-001",
      "timestamp": "2026-12-22T10:00:00Z",
      "link": "/partner/payouts/25",
      "icon": "credit-card"
    }
  ],
  "total": 10
}
11. FRONTEND SCREENS
Screen 1: Partner Dashboard
URL: /partner/dashboard

Layout:

text
┌──────────────────────────────────────────────────────────────────────┐
│  Partner Dashboard · Sharma Properties · PART0001                    │
│  [Date Range: This Month ▾]    [Refresh] [Last updated: 2 min ago]  │
├──────────────────────────────────────────────────────────────────────┤
│  [5 KPI cards with delta %]                                          │
├──────────────────────────────────────────────────────────────────────┤
│  [Commission Summary]  [Payout CTA]                                  │
├──────────────────────────────────────────────────────────────────────┤
│  [Lead Funnel]  [Top Projects]                                       │
├──────────────────────────────────────────────────────────────────────┤
│  [Mapped Cities]  [Referral Code]                                    │
├──────────────────────────────────────────────────────────────────────┤
│  [Activity Feed (last 10)]                                           │
└──────────────────────────────────────────────────────────────────────┘
Features:

Header: partner name + code badge

Date range filter (preset + custom)

Refresh button (bypass cache)

"Last updated: X min ago" (client-side timer, updates every 30s)

5 KPI cards (delta % display)

Commission summary widget (all-time totals)

Payout CTA widget (conditional — 4 cases)

Lead funnel widget (chart + conversion)

Top projects widget (top 5)

Mapped cities widget (list)

Referral code widget (copy buttons)

Activity feed widget (last 10 events, relative time)

Behavior:

On load → fetch all 6 endpoints in parallel

Date change → re-fetch all 6

Refresh button → re-fetch with ?bypass_cache=true

All clicks → drill-down to modules

Payout CTA → navigates to /partner/payouts

Screen 2: Referral Code Copy Toast
On copy action:

text
┌──────────────────────────────────────┐
│  ✅ Code copied to clipboard!        │
└──────────────────────────────────────┘
Toast auto-dismisses after 2 seconds.

12. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own partner	Backend middleware
BR-2	No partner filter shown	Frontend
BR-3	Date range max 2 years	Validation (400)
BR-4	Delta % vs previous period (same length)	Backend
BR-5	Manual refresh bypasses cache	bypass_cache=true
BR-6	Cache TTL — 60s to 5min (widget-specific)	Redis
BR-7	Activity feed — last 10 events (own)	Backend
BR-8	Top projects — own leads only	Backend
BR-9	Mapped cities — active mappings only	Backend
BR-10	Referral code — own code + share link	Backend
BR-11	Payout CTA — shown if payable > 0	Backend + frontend
BR-12	Min payout threshold checked	Backend
BR-13	Commission available = payable - clawback pending	Backend
BR-14	Commission summary is all-time (not date-filtered)	Backend
BR-15	KPI cards are date-range filtered	Backend
BR-16	Drill-down links — correct module routes	Frontend
BR-17	Empty state — friendly message + CTA	Frontend
BR-18	No export from dashboard	No export endpoint
BR-19	Partner name + code in header	Frontend
BR-20	Relative time formatter ("2 min ago")	Frontend
13. AUDIT LOG EVENTS
None — dashboard views are not logged (per #15 decision — read-only dashboard).

Note: Exports not available, so no export audit either.

14. UI STATES
Loading states
KPI cards skeleton (5 placeholders)

Commission summary skeleton

Payout CTA skeleton

Funnel chart skeleton

Top projects skeleton (5 rows)

Mapped cities skeleton

Referral code skeleton

Activity feed skeleton (5 rows)

Refresh spinner on button

Empty states
State	Display
No leads yet	"You haven't submitted any leads yet" + "Submit Lead" CTA (→ PP-02)
No bookings	"No bookings yet from your leads"
No commission	"No commission earned yet"
No payouts	"No payouts yet"
No activity	"No recent activity"
No mapped cities	"No cities mapped yet. Contact Super Admin."
No top projects	"No projects to show yet"
Payable = 0	"No payable amount yet. Keep submitting leads!"
Below min payout	"Minimum payout: ₹1,000. Current: ₹X. Need ₹Y more."
Error states
API error → toast + retry button per widget

Cache failure → fallback to DB (transparent)

Widget-level error boundary — one widget fails, others still render

401 (session expired) → redirect to login

Success states
Refresh complete → toast "Data refreshed"

Copy referral code → toast "Code copied!"

Copy share link → toast "Link copied!"

15. ACCEPTANCE CRITERIA
Dashboard Load
□ Dashboard loads < 2 sec (with cache)
□ Partner name + code shown in header
□ All 5 KPI cards show correct counts + delta %
□ Commission summary widget shows earned/paid/payable/clawback (all-time)
□ Available for payout = payable - clawback pending
□ Payout CTA shown if payable ≥ min threshold
□ Payout CTA shows "need more" message if payable < threshold
□ Payout CTA shows "No payable amount yet" if payable = 0
□ Lead funnel shows 4 stages + conversion %
□ Top projects shows top 5 (own leads)
□ Mapped cities widget shows active cities
□ Referral code widget shows code + copy button
□ Share link shown + copy button
□ Activity feed shows last 10 events
Filters
□ Date range filter works (default: current month)
□ Date range max 2 years enforced
□ Refresh button bypasses cache
□ "Last updated" shows correctly (updates every 30s)
□ Filter state in URL
□ Date change re-fetches all widgets
Data Scoping
□ All data filtered to own partner
□ No other partner's data visible
□ Partner name shown in top bar
Drill-downs
□ Leads KPI click → /partner/leads
□ Bookings KPI click → /partner/bookings
□ Commission KPI click → /partner/commission
□ Paid KPI click → /partner/commission?status=paid
□ Payout CTA click → /partner/payouts
□ Top project click → /partner/projects/:id
□ Referral "Customize" → /partner/profile#referral-code
□ Activity item click → relevant entity
Commission Summary
□ All-time totals (not date-range filtered)
□ Earned = calculated + payable + paid
□ Available = payable - clawback pending
□ View Details link → /partner/commission
Copy Actions
□ Copy code → clipboard + toast
□ Copy link → clipboard + toast
General
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Currency INR, timezone IST
□ No export button
□ Cache indicator (optional — "Last updated")
16. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/partner/dashboard/summary — KPI + commission summary
□ GET /api/partner/dashboard/lead-funnel
□ GET /api/partner/dashboard/top-projects
□ GET /api/partner/dashboard/mapped-cities
□ GET /api/partner/dashboard/referral-code
□ GET /api/partner/dashboard/activity-feed
□ Partner scope middleware (partner_id = currentUser.partner_id)
□ Redis cache with TTL per widget
□ Cache bypass (bypass_cache=true)
□ Previous period calculation
□ Delta % calculation
□ Activity feed merge + sort + limit 10
□ Min payout threshold check (from settings)
□ Commission available = payable - clawback pending
□ Referral code + share link generator
□ Date range validation (max 2 years)
Frontend
□ Dashboard page component
□ Date range filter (preset + custom)
□ Refresh button + last updated indicator
□ 5 KPI cards with delta display
□ Commission summary widget
□ Payout CTA widget (4 conditional cases)
□ Lead funnel component (chart + conversion)
□ Top projects widget (top 5)
□ Mapped cities widget
□ Referral code widget (copy buttons + toast)
□ Activity feed component (last 10, relative time)
□ Drill-down links
□ Loading skeletons (per widget)
□ Empty states (per widget)
□ Error states + retry (per widget)
□ Toast notifications
□ URL persistence (filters)
□ Responsive layout (desktop + tablet)
□ Currency formatter (₹ Indian numbering)
□ Delta formatter (green/red/gray/New)
□ Relative time formatter
17. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-PP-01

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-01-Partner-Dashboard.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-filtered to own partner |
| **KPI cards** | 5 cards with delta % |
| **Commission summary** | All-time totals (not date-filtered) |
| **Payout CTA** | Conditional (4 cases) |
| **Lead funnel** | 4 stages (submitted/approved/booking/verified) |
| **Top projects** | Top 5 by leads |
| **Mapped cities** | Active mappings list |
| **Referral code** | Code + share link + copy buttons |
| **Activity feed** | Last 10 events (8 event types) |
| **Filters** | Date range only (max 2 years) |
| **Refresh** | Manual (bypass cache) |
| **Cache TTL** | 60s–5min (widget-specific) |
| **Export** | ❌ Not available |
| **Audit log** | Views not logged |


