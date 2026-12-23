*Sequence:** CA-10 (City Admin #10)  
**Role:** City Admin (view only)  
**Depends on:** #1 Auth, #3 Cities, CA-05 Booking Verification, #12 Commission Rule Config, #13 Commission Calculation & Payout  
**Blocks:** No new operations — visibility only

---

## 1. OVERVIEW

City Admin apne city ke **commission data** ko **view** kar sakta hai — read-only. Commission rules, builder commission, partner commission, true-ups, campaign bonuses — sab dekh sakta hai but **modify nahi kar sakta**.

**Core principle:**
- **View only** — no create/edit/delete/approve/reject
- **Auto-scoped to own city** (via `project.city_id`)
- **Commission data = own city bookings only**
- **No config actions** — Super Admin controls rules
- **No financial actions** — Accountant manages payouts, clawbacks, builder commission entry
- **Transparency** — City Admin sees what his city's bookings generated

**What City Admin does:**
- View **Commission Rules** for own city's projects (read-only)
- View **Builder Commissions** for own city bookings (read-only)
- View **Partner Commissions** for own city bookings (read-only)
- View **Quarterly True-Ups** for own city (read-only)
- View **Campaign Bonuses** applicable to own city (read-only)
- Filter + pagination
- Excel export
- Stats

**What City Admin does NOT do:**
- Create/edit/deactivate commission rules (Super Admin)
- Enter builder commission received (Accountant)
- Reverse builder commission (Accountant)
- Process partner payout (Accountant)
- Approve/reject partner commission (Accountant)
- Create/edit campaign bonuses (Super Admin)
- Manually calculate commission (system auto)
- Any write operation on commission data

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] CA-05 Booking Verification complete — bookings exist in own city
- [ ] #12 Commission Rule Configuration complete — rules exist
- [ ] #13 Commission Calculation & Payout complete — commissions exist
- [ ] Phase 1 base tables: `commission_rules`, `commission_slabs`, `campaign_bonuses`, `partner_commissions`, `builder_commissions`, `quarterly_true_ups`, `partner_commission_ledger`, `bookings`, `projects`
- [ ] `projects.city_id` link exists (for city scoping)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Access type | **View only** — no create/edit/delete |
| D-2 | Data scope | **Auto-filtered to own city** (via `project.city_id`) |
| D-3 | Commission rules | **Own city projects' rules** (read-only) |
| D-4 | Builder commissions | **Own city bookings** (read-only) |
| D-5 | Partner commissions | **Own city bookings** (read-only) |
| D-6 | Quarterly true-ups | **Own city partners** (read-only) |
| D-7 | Campaign bonuses | **Applicable to own city** (read-only) |
| D-8 | Actions available | **None** — view only |
| D-9 | Financial details | **Visible** — received, payable, paid amounts |
| D-10 | Filters | Search, project, partner, builder, status, date range, rule |
| D-11 | Pagination | **20/page**, newest first |
| D-12 | Export | **Excel only** |
| D-13 | PII masking | Bank details masked; no partner bank details shown |
| D-14 | Audit log | **Views not logged**; exports logged |
| D-15 | Stats | **KPIs for dashboard** |

---

## 4. SCOPE

### ✅ IN SCOPE

#### Commission Rules View (Own City)
- Rules list (own city projects' rules)
- Rule detail (read-only) — slabs, base type, effective dates
- Slabs view
- Campaign bonuses view (applicable to own city)
- Filters + pagination
- Excel export

#### Builder Commission View (Own City)
- Builder commissions list (own city bookings)
- Detail view (read-only) — expected, received, pending
- Stats
- Filters + pagination
- Excel export

#### Partner Commission View (Own City)
- Partner commissions list (own city bookings)
- Detail view (read-only) — calculated, payable, paid, clawback
- Ledger entries view
- Quarterly true-ups view
- Stats
- Filters + pagination
- Excel export

### ❌ OUT OF SCOPE

- Commission rule creation/edit/deactivate — Super Admin (#12)
- Campaign bonus creation/edit/deactivate — Super Admin (#12)
- Builder commission received entry — Accountant (#13)
- Builder commission reversal — Accountant (#13)
- Partner payout request/approve/pay — Partner/Accountant (#13)
- Partner commission approval — Accountant (#13)
- Clawback creation/application — Accountant (#13)
- Manual commission calculation — system auto (#13)
- Any write operation — no POST/PATCH/DELETE endpoints

---

## 5. DATABASE SCHEMA

### Existing tables (from #12 + #13 — no changes needed)

```sql
-- commission_rules (already exists from #12)
-- commission_slabs (already exists from #12)
-- campaign_bonuses (already exists from #12)
-- partner_commissions (already exists from #13)
-- builder_commissions (already exists from #13)
-- quarterly_true_ups (already exists from #13)
-- partner_commission_ledger (already exists from #13)
-- partner_payouts (already exists from #13)
-- commission_clawbacks (already exists from #13)
City scoping queries
Commission Rules (own city):

sql
SELECT cr.*
FROM commission_rules cr
JOIN projects p ON p.id = cr.project_id
WHERE p.city_id = :currentUserCityId
Builder Commissions (own city):

sql
SELECT bc.*
FROM builder_commissions bc
JOIN bookings b ON b.id = bc.booking_id
JOIN projects p ON p.id = b.project_id
WHERE p.city_id = :currentUserCityId
Partner Commissions (own city):

sql
SELECT pc.*
FROM partner_commissions pc
JOIN bookings b ON b.id = pc.booking_id
JOIN projects p ON p.id = b.project_id
WHERE p.city_id = :currentUserCityId
Quarterly True-Ups (own city):

sql
SELECT qtu.*
FROM quarterly_true_ups qtu
JOIN commission_rules cr ON cr.id = qtu.commission_rule_id
JOIN projects p ON p.id = cr.project_id
WHERE p.city_id = :currentUserCityId
6. API ENDPOINTS
6.1 Commission Rules View
#	Method	Endpoint	Purpose
1	GET	/api/city/commission-rules	List rules for own city projects
2	GET	/api/city/commission-rules/:id	Rule detail (read-only)
3	GET	/api/city/commission-rules/export	Excel export
6.2 Builder Commission View
#	Method	Endpoint	Purpose
4	GET	/api/city/builder-commissions	List builder commissions (own city)
5	GET	/api/city/builder-commissions/:id	Detail (read-only)
6	GET	/api/city/builder-commissions/export	Excel export
7	GET	/api/city/builder-commissions/stats	KPIs
6.3 Partner Commission View
#	Method	Endpoint	Purpose
8	GET	/api/city/partner-commissions	List partner commissions (own city)
9	GET	/api/city/partner-commissions/:id	Detail (read-only)
10	GET	/api/city/partner-commissions/export	Excel export
11	GET	/api/city/partner-commissions/stats	KPIs
6.4 Quarterly True-Up & Campaign View
#	Method	Endpoint	Purpose
12	GET	/api/city/quarterly-true-ups	List true-ups (own city)
13	GET	/api/city/quarterly-true-ups/:id	Detail (read-only)
14	GET	/api/city/campaign-bonuses	List applicable campaigns
15	GET	/api/city/campaign-bonuses/:id	Detail (read-only)
Note: All endpoints are read-only GET. No POST/PATCH/DELETE for City Admin.

7. API DETAILS
7.1 GET /api/city/commission-rules — Commission Rules List
Query params:

text
?search=green valley              (rule_name, rule_code, project_name)
&project_id=25
&partner_category=professional|individual|any|all
&evaluation_period=monthly|quarterly|all
&slab_calculation_type=all_units|incremental|all
&status=active|inactive|expired|all
&effective_date=2026-12-23        (rules active on this date)
&page=1&limit=20
&sort_by=created_at|project|rule_name
&sort_order=asc|desc
Role scoping: Middleware auto-filters via projects.city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 1,
      "rule_code": "CR-2026-001",
      "rule_name": "Green Valley — Professional Monthly",
      "project": {
        "id": 25,
        "name": "Green Valley Residency",
        "project_code": "PRJ0025"
      },
      "partner_category": "professional",
      "commission_base_type": "agreement_value",
      "evaluation_period": "quarterly",
      "slab_calculation_type": "all_units",
      "effective_from": "2026-10-01",
      "effective_to": "2026-12-31",
      "is_active": true,
      "slabs_count": 5,
      "slabs_preview": [
        { "min_units": 1, "max_units": 2, "rate_percent": 1.00, "flat_bonus_amount": 0, "extra_rate_percent": 0 },
        { "min_units": 3, "max_units": 5, "rate_percent": 1.25, "flat_bonus_amount": 10000, "extra_rate_percent": 0 }
      ],
      "created_at": "2026-10-01T10:00:00Z",
      "updated_at": "2026-12-20T09:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 8,
    "total_pages": 1
  },
  "filters": { ... }
}
7.2 GET /api/city/commission-rules/:id — Rule Detail
Response:

json
{
  "id": 1,
  "rule_code": "CR-2026-001",
  "rule_name": "Green Valley — Professional Monthly",
  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
    "builder": { "id": 1, "name": "ABC Developers", "builder_commission_percent": 4.0 }
  },
  "partner_category": "professional",
  "commission_base_type": "agreement_value",
  "custom_commission_base": null,
  "evaluation_period": "quarterly",
  "slab_calculation_type": "all_units",
  "effective_from": "2026-10-01",
  "effective_to": "2026-12-31",
  "is_active": true,
  "notes": "Q4 2026 quarterly rule",

  "slabs": [
    {
      "id": 1,
      "min_units": 1,
      "max_units": 2,
      "rate_percent": 1.00,
      "flat_bonus_amount": 0,
      "extra_rate_percent": 0
    },
    {
      "id": 2,
      "min_units": 3,
      "max_units": 5,
      "rate_percent": 1.25,
      "flat_bonus_amount": 10000,
      "extra_rate_percent": 0
    },
    {
      "id": 3,
      "min_units": 6,
      "max_units": 10,
      "rate_percent": 1.50,
      "flat_bonus_amount": 25000,
      "extra_rate_percent": 0
    },
    {
      "id": 4,
      "min_units": 11,
      "max_units": 20,
      "rate_percent": 1.75,
      "flat_bonus_amount": 0,
      "extra_rate_percent": 0.25
    },
    {
      "id": 5,
      "min_units": 21,
      "max_units": null,
      "rate_percent": 2.00,
      "flat_bonus_amount": 50000,
      "extra_rate_percent": 0.50
    }
  ],

  "applicable_campaigns": [
    {
      "id": 5,
      "campaign_code": "CMP-2026-001",
      "name": "December Festive Push",
      "bonus_type": "flat",
      "bonus_value": 50000,
      "applicability": "once_per_partner",
      "min_units": 5,
      "start_date": "2026-12-01",
      "end_date": "2026-12-31"
    }
  ],

  "stats": {
    "active_bookings_count": 9,
    "calculated_commissions": 9,
    "total_commission_amount": 135000
  },

  "created_by": { "id": 1, "name": "Super Admin" },
  "created_at": "2026-10-01T10:00:00Z",
  "updated_at": "2026-12-20T09:00:00Z",

  "actions_available": {
    "can_edit": false,
    "can_deactivate": false,
    "can_delete": false,
    "can_clone": false,
    "can_simulate": true  // simulator may be allowed (no data write)
  }
}
Note: can_simulate = true — City Admin can use the test simulator (from #12) since it doesn't mutate data. All other actions disabled.

7.3 GET /api/city/builder-commissions — Builder Commission List
Query params:

text
?search=BOOK-2026-0001            (booking_code, builder name, project name)
&builder_id=1
&project_id=25
&status=pending|partial|received|reversed|all
&date_from=2026-12-01             (received_date range)
&date_to=2026-12-31
&page=1&limit=20
&sort_by=received_date|expected_amount|status
&sort_order=desc
Role scoping: Middleware auto-filters via projects.city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 50,
      "builder": {
        "id": 1,
        "builder_code": "BLD0001",
        "name": "ABC Developers"
      },
      "project": {
        "id": 25,
        "name": "Green Valley Residency",
        "project_code": "PRJ0025"
      },
      "booking": {
        "id": 100,
        "booking_code": "BOOK-2026-0001",
        "agreement_value": 4450000
      },
      "builder_commission_percent": 4.0,
      "expected_amount": 178000,
      "received_amount": 178000,
      "tds_deducted": 3560,
      "received_date": "2026-12-20",
      "payment_reference": "NEFT-20261220-0001",
      "status": "received",
      "entry_by": { "id": 3, "name": "Rajesh Accountant" },
      "created_at": "2026-12-14T16:00:00Z",
      "updated_at": "2026-12-20T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 45,
    "total_pages": 3
  },
  "filters": {
    "status": "all",
    "builder_id": null,
    "project_id": null
  }
}
7.4 GET /api/city/builder-commissions/:id — Detail
Response:

json
{
  "id": 50,
  "builder": {
    "id": 1,
    "builder_code": "BLD0001",
    "name": "ABC Developers"
  },
  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "city": { "id": 1, "name": "Jaipur" }
  },
  "booking": {
    "id": 100,
    "booking_code": "BOOK-2026-0001",
    "status": "confirmed",
    "booking_date": "2026-12-12",
    "agreement_value": 4450000
  },

  "calculation": {
    "builder_commission_percent": 4.0,
    "base_amount": 4450000,
    "expected_amount": 178000
  },

  "receipt": {
    "received_amount": 178000,
    "tds_deducted": 3560,
    "net_received": 174440,
    "received_date": "2026-12-20",
    "payment_reference": "NEFT-20261220-0001",
    "entry_by": { "id": 3, "name": "Rajesh Accountant" }
  },

  "status": "received",
  "created_at": "2026-12-14T16:00:00Z",
  "updated_at": "2026-12-20T10:00:00Z",

  "actions_available": {
    "can_edit": false,
    "can_reverse": false,
    "can_enter_received": false,
    "can_view_booking": true
  }
}
7.5 GET /api/city/builder-commissions/stats — KPIs
Response:

json
{
  "city_id": 1,
  "total_builder_commissions": 45,
  "by_status": {
    "pending": 5,
    "partial": 3,
    "received": 35,
    "reversed": 2
  },
  "total_expected": 8010000,
  "total_received": 6230000,
  "total_pending": 1780000,
  "total_tds_deducted": 124600,
  "by_builder": [
    {
      "builder_id": 1,
      "builder_name": "ABC Developers",
      "expected": 4500000,
      "received": 4000000,
      "pending": 500000
    }
  ]
}
7.6 GET /api/city/partner-commissions — Partner Commission List
Query params:

text
?search=BOOK-2026-0001            (booking_code, partner name, project name)
&partner_id=10
&project_id=25
&status=calculated|payable|paid|reversed|clawback_pending|all
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_by=calculated_at|total_amount|status
&sort_order=desc
Role scoping: Middleware auto-filters via projects.city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 75,
      "partner": {
        "id": 10,
        "partner_code": "PART0001",
        "name": "Sharma Properties",
        "category": "professional"
      },
      "project": {
        "id": 25,
        "name": "Green Valley Residency"
      },
      "booking": {
        "id": 100,
        "booking_code": "BOOK-2026-0001",
        "agreement_value": 4450000
      },
      "commission_rule": {
        "id": 1,
        "rule_code": "CR-2026-001"
      },
      "base_amount": 4450000,
      "applicable_rate": 1.25,
      "base_commission_amount": 55625,
      "flat_bonus_amount": 10000,
      "extra_rate_bonus_amount": 0,
      "campaign_bonus_amount": 0,
      "total_amount": 65625,
      "status": "payable",
      "calculated_at": "2026-12-14T16:00:00Z",
      "payable_at": "2026-12-14T16:00:00Z",
      "paid_at": null,
      "created_at": "2026-12-14T16:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 45,
    "total_pages": 3
  },
  "filters": { ... }
}
7.7 GET /api/city/partner-commissions/:id — Detail
Response:

json
{
  "id": 75,
  "partner": {
    "id": 10,
    "partner_code": "PART0001",
    "referral_code": "RAJESH10",
    "name": "Sharma Properties",
    "category": "professional"
  },
  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "city": { "id": 1, "name": "Jaipur" }
  },
  "booking": {
    "id": 100,
    "booking_code": "BOOK-2026-0001",
    "booking_date": "2026-12-12",
    "agreement_value": 4450000
  },

  "calculation_snapshot": {
    "commission_rule_id": 1,
    "commission_rule_code": "CR-2026-001",
    "rule_name": "Green Valley — Professional Monthly",
    "commission_base_type_snapshot": "agreement_value",
    "commission_base_amount_snapshot": 4450000,
    "rate_percent_snapshot": 1.25,
    "flat_bonus_snapshot": 10000,
    "extra_rate_bonus_snapshot": 0,
    "evaluation_period_snapshot": "quarterly",
    "slab_calculation_type_snapshot": "all_units",
    "campaign_bonuses_snapshot": [],
    "base_commission_amount": 55625,
    "flat_bonus_amount": 10000,
    "extra_rate_bonus_amount": 0,
    "campaign_bonus_amount": 0,
    "total_amount": 65625
  },

  "status": "payable",
  "calculated_at": "2026-12-14T16:00:00Z",
  "payable_at": "2026-12-14T16:00:00Z",
  "paid_at": null,

  "ledger_entries": [
    {
      "id": 1000,
      "entry_type": "monthly_advance",
      "entry_date": "2026-12-14",
      "amount": 10000,
      "rate_applied": 1.00,
      "notes": "Monthly advance at lowest slab rate"
    },
    {
      "id": 1001,
      "entry_type": "quarterly_true_up",
      "entry_date": "2027-01-01",
      "amount": 45625,
      "notes": "Q4 true-up: base delta + flat bonus"
    }
  ],

  "payout_info": {
    "status": "pending_payout",
    "payout_id": null,
    "paid_at": null
  },

  "actions_available": {
    "can_edit": false,
    "can_approve": false,
    "can_payout": false,
    "can_clawback": false,
    "can_view_booking": true,
    "can_view_partner": true
  }
}
7.8 GET /api/city/partner-commissions/stats — KPIs
Response:

json
{
  "city_id": 1,
  "total_partner_commissions": 45,
  "by_status": {
    "calculated": 5,
    "payable": 8,
    "paid": 28,
    "reversed": 2,
    "clawback_pending": 2
  },
  "total_calculated": 2950000,
  "total_payable": 525000,
  "total_paid": 2130000,
  "total_clawback_pending": 295000,
  "by_partner": [
    {
      "partner_id": 10,
      "partner_name": "Sharma Properties",
      "total_earned": 440000,
      "total_paid": 300000,
      "total_payable": 140000
    }
  ]
}
7.9 GET /api/city/quarterly-true-ups — Quarterly True-Up List
Query params:

text
?partner_id=10
&project_id=25
&period_year=2026
&period_quarter=4
&status=calculated|paid|reversed|all
&page=1&limit=20
&sort_by=calculated_at
&sort_order=desc
Response:

json
{
  "data": [
    {
      "id": 20,
      "partner": {
        "id": 10,
        "name": "Sharma Properties"
      },
      "commission_rule": {
        "id": 1,
        "rule_code": "CR-2026-001",
        "rule_name": "Green Valley — Professional Monthly"
      },
      "period": { "year": 2026, "quarter": 4 },
      "total_units": 9,
      "aggregate_base": 9000000,
      "slab_unlocked": {
        "min_units": 6,
        "max_units": 10,
        "rate_percent": 1.50,
        "flat_bonus": 25000,
        "extra_rate": 0
      },
      "base_commission_due": 135000,
      "flat_bonus_due": 25000,
      "extra_rate_bonus_due": 0,
      "campaign_bonuses_due": 50000,
      "total_commission_due": 210000,
      "advances_paid": 90000,
      "delta_amount": 120000,
      "status": "paid",
      "calculated_at": "2027-01-01T00:01:00Z",
      "paid_at": "2027-01-15T10:00:00Z"
    }
  ],
  "pagination": { ... }
}
7.10 GET /api/city/quarterly-true-ups/:id — Detail
Response:

json
{
  "id": 20,
  "partner": {
    "id": 10,
    "partner_code": "PART0001",
    "name": "Sharma Properties"
  },
  "commission_rule": {
    "id": 1,
    "rule_code": "CR-2026-001",
    "rule_name": "Green Valley — Professional Monthly"
  },
  "period": { "year": 2026, "quarter": 4 },

  "calculation": {
    "total_units": 9,
    "aggregate_base": 9000000,
    "slab_unlocked": {
      "min_units": 6,
      "max_units": 10,
      "rate_percent": 1.50,
      "flat_bonus": 25000,
      "extra_rate": 0
    },
    "components": {
      "base_commission_due": 135000,
      "flat_bonus_due": 25000,
      "extra_rate_bonus_due": 0,
      "campaign_bonuses_due": 50000,
      "total_commission_due": 210000
    },
    "advances_paid": 90000,
    "delta_amount": 120000
  },

  "status": "paid",
  "calculated_at": "2027-01-01T00:01:00Z",
  "paid_at": "2027-01-15T10:00:00Z",

  "actions_available": {
    "can_edit": false,
    "can_reverse": false,
    "can_view_partner": true
  }
}
7.11 GET /api/city/campaign-bonuses — Campaign Bonuses List
Query params:

text
?search=december festive          (name, campaign_code)
&project_id=25
&bonus_type=flat|extra_percent|all
&applicability=per_booking|once_per_partner|all
&is_active=true|false|all
&page=1&limit=20
Role scoping: Only campaigns applicable to own city (either project_id IS NULL or project_id in own city projects)

Response:

json
{
  "data": [
    {
      "id": 5,
      "campaign_code": "CMP-2026-001",
      "name": "December Festive Push",
      "description": "Flat ₹50,000 bonus if partner sells 5+ units in December",
      "start_date": "2026-12-01",
      "end_date": "2026-12-31",
      "project": {
        "id": 25,
        "name": "Green Valley Residency"
      },
      "partner_category": "professional",
      "property_type": null,
      "min_units": 5,
      "bonus_type": "flat",
      "bonus_value": 50000,
      "applicability": "once_per_partner",
      "is_active": true,
      "created_at": "2026-12-01T10:00:00Z"
    }
  ],
  "pagination": { ... }
}
7.12 GET /api/city/campaign-bonuses/:id — Detail
Response:

json
{
  "id": 5,
  "campaign_code": "CMP-2026-001",
  "name": "December Festive Push",
  "description": "Flat ₹50,000 bonus if partner sells 5+ units in December",
  "start_date": "2026-12-01",
  "end_date": "2026-12-31",
  "project": {
    "id": 25,
    "project_code": "PRJ0025",
    "name": "Green Valley Residency",
    "city": { "id": 1, "name": "Jaipur" }
  },
  "partner_category": "professional",
  "property_type": null,
  "min_units": 5,
  "bonus_type": "flat",
  "bonus_value": 50000,
  "applicability": "once_per_partner",
  "is_active": true,

  "stats": {
    "partners_qualified": 3,
    "total_bonus_paid": 150000
  },

  "actions_available": {
    "can_edit": false,
    "can_deactivate": false
  }
}
8. FRONTEND SCREENS
8.1 Commission Rules List
URL: /admin/commission-rules

text
┌──────────────────────────────────────────────────────────────┐
│  Commission Rules · Jaipur                 [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Project ▾] [Category ▾] [Period ▾]         │
│  [Status ▾]                                                   │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────────┬────────────┬────────┬──────┬───┐│
│  │Code  │Rule Name         │Project     │Period  │Status│Act││
│  ├──────┼──────────────────┼────────────┼────────┼──────┼───┤│
│  │CR001 │GreenVal — Prof.  │Green Valley│Quarterly│ 🟢  │[→]││
│  │CR002 │Skyline — Prof.   │Skyline     │Monthly │ 🟢  │[→]││
│  │CR003 │GreenVal — Indiv. │Green Valley│Quarterly│ 🟢  │[→]││
│  └──────┴──────────────────┴────────────┴────────┴──────┴───┘│
│                                                              │
│  ◀ 1 ▶   Showing 1–20 of 8         20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Info banner:

text
┌──────────────────────────────────────────────────────────┐
│  ℹ️ Commission rule configuration is managed by Super   │
│  Admin. You can view rules for Jaipur projects.          │
└──────────────────────────────────────────────────────────┘
Features:

View only — no Add/Edit/Delete buttons

Filters + pagination

Row click → detail

Export Excel

8.2 Commission Rule Detail
URL: /admin/commission-rules/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   CR-2026-001 · GreenVal — Prof.                     │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO (Read-Only)                                       │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Rule Code           │ CR-2026-001                    │    │
│  │ Rule Name           │ Green Valley — Professional    │    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Partner Category    │ Professional                   │    │
│  │ Base Type           │ Agreement Value                │    │
│  │ Evaluation Period   │ Quarterly                       │    │
│  │ Calculation Type    │ All Units                       │    │
│  │ Effective           │ Oct 1, 2026 → Dec 31, 2026    │    │
│  │ Status              │ 🟢 Active                       │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  SLABS                                                        │
│  ┌────┬────┬────────┬──────────┬──────────┐                  │
│  │Min │Max │Rate    │Flat Bonus│Extra %   │                  │
│  ├────┼────┼────────┼──────────┼──────────┤                  │
│  │1-2 │    │1.00%   │₹0        │0.00%     │                  │
│  │3-5 │    │1.25%   │₹10,000   │0.00%     │                  │
│  │6-10│    │1.50%   │₹25,000   │0.00%     │                  │
│  │11-20│   │1.75%   │₹0        │0.25%     │                  │
│  │21+ │    │2.00%   │₹50,000   │0.50%     │                  │
│  └────┴────┴────────┴──────────┴──────────┘                  │
│                                                               │
│  APPLICABLE CAMPAIGNS (1)                                    │
│  • December Festive Push · flat ₹50,000 · 5+ units · Dec      │
│                                                               │
│  STATS                                                        │
│  • 9 bookings calculated · Total commission: ₹1,35,000       │
│                                                               │
│  [Test Simulator]  (read-only — no data write)               │
└──────────────────────────────────────────────────────────────┘
8.3 Builder Commission List
URL: /admin/builder-commissions

text
┌──────────────────────────────────────────────────────────────┐
│  Builder Commissions · Jaipur              [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Builder ▾] [Project ▾] [Status ▾]          │
│  [Date Range ▾]                                               │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────┬────────────┬────────┬────────┬─────┐│
│  │Book. │Builder       │Project     │Expected│Received│Status│
│  ├──────┼──────────────┼────────────┼────────┼────────┼─────┤│
│  │B0001 │ABC Developers│Green Valley│₹1.78L  │₹1.78L  │🟢 Rec││
│  │B0002 │XYZ Builders  │Skyline     │₹2.20L  │₹1.00L  │🟡 Part││
│  │B0003 │ABC Developers│Green Valley│₹1.50L  │₹0      │⏳ Pend││
│  └──────┴──────────────┴────────────┴────────┴────────┴─────┘│
│                                                              │
│  ◀ 1 2 3 ▶   Showing 1–20 of 45      20 per page ▾        │
└──────────────────────────────────────────────────────────────┘
Info banner:

text
┌──────────────────────────────────────────────────────────┐
│  ℹ️ Builder commission entries are managed by Accountant │
│  and Commission rules by Super Admin. You can view        │
│  commission data for Jaipur bookings.                     │
└──────────────────────────────────────────────────────────┘
Status badges:

🟢 Received

🟡 Partial

⏳ Pending

🔴 Reversed

8.4 Builder Commission Detail
URL: /admin/builder-commissions/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Builder Commission · #50                           │
├──────────────────────────────────────────────────────────────┤
│  BUILDER & PROJECT                                            │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Builder             │ ABC Developers · BLD0001       │    │
│  │ Project             │ Green Valley Residency         │    │
│  │ City                │ Jaipur                         │    │
│  │ Booking             │ BOOK-2026-0001 · Confirmed     │    │
│  │ Agreement Value     │ ₹44,50,000                     │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  CALCULATION                                                  │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Commission %        │ 4.00%                          │    │
│  │ Base Amount         │ ₹44,50,000                     │    │
│  │ Expected Amount     │ ₹1,78,000                      │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  RECEIPT                                                      │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Received Amount     │ ₹1,78,000                      │    │
│  │ TDS Deducted        │ ₹3,560                         │    │
│  │ Net Received        │ ₹1,74,440                      │    │
│  │ Received Date       │ Dec 20, 2026                   │    │
│  │ Payment Reference   │ NEFT-20261220-0001             │    │
│  │ Entered By          │ Rajesh Accountant              │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  [View Booking →]                                             │
└──────────────────────────────────────────────────────────────┘
8.5 Partner Commission List
URL: /admin/partner-commissions

text
┌──────────────────────────────────────────────────────────────┐
│  Partner Commissions · Jaipur              [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Partner ▾] [Project ▾] [Status ▾]          │
│  [Date Range ▾]                                               │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────┬────────────┬─────────┬────────┬───┐│
│  │Book. │Partner       │Project     │Amount   │Status  │Act││
│  ├──────┼──────────────┼────────────┼─────────┼────────┼───┤│
│  │B0001 │Sharma Props. │Green Valley│₹65,625  │🟡 Pay. │[→]││
│  │B0002 │Royal Realty  │Skyline     │₹85,000  │🟢 Paid │[→]││
│  │B0003 │Rajesh Kumar  │Green Valley│₹45,000  │⏳ Calc.│[→]││
│  └──────┴──────────────┴────────────┴─────────┴────────┴───┘│
│                                                              │
│  ◀ 1 2 3 ▶   Showing 1–20 of 45      20 per page ▾        │
└──────────────────────────────────────────────────────────────┘
Status badges:

🟢 Paid

🟡 Payable

⏳ Calculated

🔴 Reversed

⚠️ Clawback Pending

8.6 Partner Commission Detail
URL: /admin/partner-commissions/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Partner Commission · #75                           │
├──────────────────────────────────────────────────────────────┤
│  PARTNER & PROJECT                                            │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Partner             │ Sharma Properties · PART0001   │    │
│  │ Category            │ Professional                   │    │
│  │ Project             │ Green Valley Residency         │    │
│  │ Booking             │ BOOK-2026-0001 · Confirmed     │    │
│  │ Agreement Value     │ ₹44,50,000                     │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  CALCULATION SNAPSHOT                                         │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Rule                │ CR-2026-001                    │    │
│  │ Base Type           │ Agreement Value                │    │
│  │ Rate                │ 1.25%                          │    │
│  │ Base Amount         │ ₹44,50,000                     │    │
│  │ Base Commission     │ ₹55,625                        │    │
│  │ Flat Bonus          │ ₹10,000                        │    │
│  │ Extra Rate Bonus    │ ₹0                             │    │
│  │ Campaign Bonus      │ ₹0                             │    │
│  │ Total               │ ₹65,625                        │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  LEDGER ENTRIES                                               │
│  ┌──────────────┬──────────┬───────────────┐                  │
│  │Date          │Type      │Amount         │                  │
│  ├──────────────┼──────────┼───────────────┤                  │
│  │Dec 14        │Advance   │₹10,000        │                  │
│  │Jan 1         │True-up   │₹45,625        │                  │
│  └──────────────┴──────────┴───────────────┘                  │
│                                                               │
│  PAYOUT INFO                                                  │
│  • Status: Pending Payout                                     │
│                                                               │
│  [View Booking →]  [View Partner →]                          │
└──────────────────────────────────────────────────────────────┘
8.7 Quarterly True-Up List
URL: /admin/quarterly-true-ups

text
┌──────────────────────────────────────────────────────────────┐
│  Quarterly True-Ups · Jaipur               [Export ▾]        │
├──────────────────────────────────────────────────────────────┤
│  [Partner ▾] [Project ▾] [Period ▾] [Status ▾]              │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────┬─────────┬──────┬─────────┬────────┐│
│  │Partner│Rule         │Period   │Units │Delta    │Status  ││
│  ├──────┼──────────────┼─────────┼──────┼─────────┼────────┤│
│  │Sharma│CR-2026-001   │Q4 2026  │  9   │+₹1.2L   │🟢 Paid ││
│  │Royal │CR-2026-001   │Q4 2026  │  6   │+₹75K    │🟡 Calc.││
│  └──────┴──────────────┴─────────┴──────┴─────────┴────────┘│
└──────────────────────────────────────────────────────────────┘
8.8 Campaign Bonuses List
URL: /admin/campaign-bonuses

text
┌──────────────────────────────────────────────────────────────┐
│  Campaign Bonuses · Jaipur                                   │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Type ▾] [Applicability ▾] [Status ▾]       │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────────┬──────────┬───────┬──────┬─────┐│
│  │Code  │Name              │Type      │Value  │Dates │Stat.││
│  ├──────┼──────────────────┼──────────┼───────┼──────┼─────┤│
│  │CMP001│December Festive  │Flat      │₹50,000│Dec   │🟢   ││
│  │CMP002│3BHK Special      │Extra %   │0.25%  │Q4    │🟢   ││
│  └──────┴──────────────────┴──────────┴───────┴──────┴─────┘│
└──────────────────────────────────────────────────────────────┘
9. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city (via project.city_id)	Backend middleware
BR-2	View only — no create/edit/delete endpoints	No POST/PATCH/DELETE
BR-3	Commission rules — own city projects only	Backend scope
BR-4	Builder commissions — own city bookings only	Backend scope
BR-5	Partner commissions — own city bookings only	Backend scope
BR-6	Quarterly true-ups — own city partners only	Backend scope
BR-7	Campaign bonuses — applicable to own city	Backend scope
BR-8	No rule creation/edit/deactivate	No such endpoints
BR-9	No builder commission entry/reversal	No such endpoints
BR-10	No partner payout processing	No such endpoints
BR-11	No clawback processing	No such endpoints
BR-12	Commission snapshot visible (immutable)	Read-only display
BR-13	Ledger entries visible (read-only)	Read-only display
BR-14	PII masking — no partner bank details in commission views	Backend response
BR-15	Pagination 20/page, newest first	Backend
BR-16	Export Excel only	Backend
BR-17	Views not logged; exports logged	audit_logs
BR-18	Cross-city access blocked (403)	Backend scope
BR-19	Simulator allowed (no data write)	Backend
BR-20	Info banner on rules + builder commissions	Frontend
10. AUDIT LOG EVENTS
Event	entity_type	action
Commission rules exported	report_export	export
Builder commissions exported	report_export	export
Partner commissions exported	report_export	export
Quarterly true-ups exported	report_export	export
Campaign bonuses exported	report_export	export
Commission data viewed	❌	Not logged
11. UI STATES
Loading states
List skeleton

Detail skeleton

Simulator spinner

Empty states
State	Display
No commission rules	"No commission rules configured for Jaipur projects yet"
No builder commissions	"No builder commission entries yet"
No partner commissions	"No partner commissions yet"
No true-ups	"No quarterly true-ups yet"
No campaigns	"No active campaign bonuses"
No filter results	"No data found matching filters" + "Clear Filters"
Error states
API error → toast

Forbidden (403) → "You don't have access"

Not found (404) → "Not found"

Success states
Export → auto-download + toast

12. ACCEPTANCE CRITERIA
Commission Rules View
□ Rules list loads with filters + pagination
□ Only own city projects' rules visible
□ No Add/Edit/Delete buttons
□ Rule detail loads (slabs, base type, effective dates)
□ Applicable campaigns shown
□ Simulator accessible (no data write)
□ Info banner shown
□ Excel export works
Builder Commission View
□ List loads with filters + pagination
□ Only own city bookings visible
□ Status badges correct
□ Detail loads (calculation, receipt)
□ No edit/reverse/enter-received buttons
□ Booking link works (drill-down)
□ Info banner shown
□ Excel export works
Partner Commission View
□ List loads with filters + pagination
□ Only own city bookings visible
□ Status badges correct
□ Detail loads (snapshot, ledger entries, payout info)
□ No approve/payout/clawback buttons
□ Booking + partner links work
□ Excel export works
Quarterly True-Up View
□ List loads with filters + pagination
□ Only own city partners visible
□ Detail loads (calculation, components, delta)
□ No edit/reverse buttons
Campaign Bonuses View
□ List loads (applicable to own city)
□ Detail loads (stats, bonus info)
□ No edit/deactivate buttons
Security
□ Cross-city access blocked (403)
□ No write endpoints accessible
□ No partner bank details leaked
□ No commission rule editing possible
General
□ Data auto-scoped to own city
□ Views not logged; exports logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ No write actions available anywhere
13. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/city/commission-rules — list (city scope)
□ GET /api/city/commission-rules/:id — detail
□ GET /api/city/commission-rules/export — Excel
□ GET /api/city/builder-commissions — list (city scope)
□ GET /api/city/builder-commissions/:id — detail
□ GET /api/city/builder-commissions/export — Excel
□ GET /api/city/builder-commissions/stats — KPIs
□ GET /api/city/partner-commissions — list (city scope)
□ GET /api/city/partner-commissions/:id — detail
□ GET /api/city/partner-commissions/export — Excel
□ GET /api/city/partner-commissions/stats — KPIs
□ GET /api/city/quarterly-true-ups — list (city scope)
□ GET /api/city/quarterly-true-ups/:id — detail
□ GET /api/city/campaign-bonuses — list (city scope)
□ GET /api/city/campaign-bonuses/:id — detail
□ City scope middleware (via project.city_id)
□ PII masking helper (partner bank details not shown)
□ Audit log for exports
□ Simulator endpoint (reuse from #12)
□ Cross-city block check
Frontend
□ Commission rules list page
□ Commission rule detail page
□ Builder commissions list page
□ Builder commission detail page
□ Partner commissions list page
□ Partner commission detail page
□ Quarterly true-ups list page
□ Quarterly true-up detail page
□ Campaign bonuses list page
□ Campaign bonus detail page
□ Filter bars
□ Pagination
□ Status badges
□ Info banners (rules + builder commissions)
□ Simulator access (on rule detail)
□ Export dropdowns (Excel)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
14. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-10

text


