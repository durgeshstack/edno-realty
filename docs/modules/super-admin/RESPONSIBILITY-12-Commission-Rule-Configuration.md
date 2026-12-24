# RESPONSIBILITY #12 — Commission Rule Configuration (Super Admin)

**Sequence:** #12  
**Role:** Super Admin (configurer) + Accountant (view-only)  
**Depends on:** #1 Auth, #3 Cities, #4 Roles, #7 Builder Onboarding, #9 Project Approval, #11 Booking Verification  
**Blocks:** #13 Commission Calculation & Payout (partner commission engine)

---

## 1. OVERVIEW

Super Admin **project-wise commission rules** configure karta hai — partner commission calculation ke liye. Isme:

- **Commission rules** (per project, per partner category)
- **Slabs** — quantity-wise rates + optional bonuses
- **Configurable base** — 6 options (agreement value, unit price, GST variations, custom)
- **Calculation type** — all-units OR incremental
- **Evaluation period** — monthly OR quarterly (with true-up)
- **Campaign bonuses** — time-bound, project-specific, booking-based incentives

**Core principle:**
- Commission rules = **Super Admin only** (config)
- Accountant = view + calc (no config)
- Rules are **snapshotted per booking** (immutable calc)
- **Monthly advance + Quarterly true-up** model (for quarterly rules)
- **All 5 gaps covered** (PRD Section 9 — 100% satisfied)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #3 Cities setup complete
- [ ] #4 Roles & Permissions complete — `commission_rule.configure` = Super Admin only
- [ ] #7 Builder Onboarding complete — builders with `default_commission_percent`
- [ ] #9 Project Approval complete — at least 1 published project
- [ ] #11 Booking Verification complete — booking flow triggers calculation
- [ ] Phase 1 base tables: `commission_rules`, `commission_slabs`, `partner_commissions`, `bookings`, `projects`, `partners`, `audit_logs`
- [ ] New tables (Section 6): `campaign_bonuses`, `partner_commission_ledger`
- [ ] Updated columns on `commission_rules`, `commission_slabs`, `partner_commissions`
- [ ] Settings table ready (for global defaults)

---

## 3. CONFIRMED DECISIONS — All 5 Gaps

### Gap #1 — Quarterly True-Up Model

| # | Decision | Value |
|---|---|---|
| G1-1 | Model | **Base Advance (monthly) + Quarterly True-Up** |
| G1-2 | Monthly advance rate | **Lowest slab rate** (e.g., 1%) |
| G1-3 | True-up calculation | **All-units** (highest slab applies to all units) |
| G1-4 | Zero delta handling | **No entry** if delta = 0 |
| G1-5 | Cancellation reversal | **Reverse advance + recalc true-up** |
| G1-6 | True-up payable trigger | **When all quarter's builder commissions received** |
| G1-7 | Quarter definition | **Calendar quarters** (Q1 Jan-Mar, Q2 Apr-Jun, Q3 Jul-Sep, Q4 Oct-Dec) |

### Gap #2 — Slab Bonuses

| # | Decision | Value |
|---|---|---|
| G2-1 | Schema change | **2 columns** on `commission_slabs`: `flat_bonus_amount`, `extra_rate_percent` |
| G2-2 | Payment components | **3 components**: base commission + flat bonus + extra rate bonus |
| G2-3 | Ledger entries | **Separate entries** per component (audit/GST clear) |
| G2-4 | Monthly advance | Only base rate component (no bonus in advance) |
| G2-5 | True-up | Base delta + flat bonus + extra rate bonus (at quarter end) |
| G2-6 | Flat bonus | Once per slab reached (fixed ₹ amount) |
| G2-7 | Extra rate bonus | Base × extra_rate_percent (applied once slab reached) |

### Gap #3 — Configurable Commission Base

| # | Decision | Value |
|---|---|---|
| G3-1 | Schema change | **2 columns** on `commission_rules`: `commission_base_type`, `custom_commission_base` |
| G3-2 | Base type enum | 6 options: `agreement_value`, `unit_price`, `agreement_plus_gst`, `agreement_minus_gst`, `agreement_minus_discount`, `custom_flat_amount` |
| G3-3 | Custom base | `custom_commission_base` used only when type = `custom_flat_amount` |
| G3-4 | Helper function | `resolveCommissionBase(booking, rule)` — centralized |
| G3-5 | Booking snapshot | 3 values frozen at confirmation: `commission_base_type_snapshot`, `commission_base_amount_snapshot`, `rate_percent_snapshot` |
| G3-6 | Snapshot purpose | Legal/audit safety — old bookings unaffected by rule changes |

### Gap #4 — Incremental Slab Calculation

| # | Decision | Value |
|---|---|---|
| G4-1 | Schema change | **1 column** on `commission_rules`: `slab_calculation_type` |
| G4-2 | Values | `all_units` (default) OR `incremental` |
| G4-3 | All-units | Highest slab rate applies to **all** units |
| G4-4 | Incremental | Each unit gets its **own slab's** rate |
| G4-5 | Flat bonus (incremental) | Per slab reached (once per slab) |
| G4-6 | Snapshot | `slab_calculation_type_snapshot` added to `partner_commissions` |

### Gap #5 — Campaign Bonuses

| # | Decision | Value |
|---|---|---|
| G5-1 | New table | `campaign_bonuses` — time-bound, project-specific bonuses |
| G5-2 | Bonus types | `flat` OR `extra_percent` |
| G5-3 | Applicability | `per_booking` OR `once_per_partner` |
| G5-4 | Validity window | `start_date` → `end_date` |
| G5-5 | Filters | Optional: project, partner_category, property_type |
| G5-6 | Min units | Optional threshold for `once_per_partner` |
| G5-7 | Stacking | **All applicable campaigns stack** (no conflict) |
| G5-8 | Evaluation point | `per_booking` at booking confirm; `once_per_partner` at quarter end |
| G5-9 | Snapshot | `campaign_bonuses_snapshot` (JSON) added to `partner_commissions` |
| G5-10 | Ledger entries | `CAMPAIGN_FLAT_BONUS`, `CAMPAIGN_EXTRA_RATE` |

### Common Rules

| # | Decision | Value |
|---|---|---|
| C-1 | Max rules per (project, category) | **2** (one active at a time per effective range) |
| C-2 | Multiple rules per project | ✅ Yes — up to 2 (e.g., professional + individual) |
| C-3 | Rule overlap | **Strictly forbidden (HTTP 409)** — no overlapping active effective-date ranges per project + conflicting category (`any` conflicts with `professional` and `individual`). Adjacent ranges (e.g., ending `2026-12-31` and starting `2027-01-01`) are allowed. |
| C-4 | Rule edit | Structural fields locked; rates editable only if not yet applied |
| C-5 | Rule deactivation | Manual + auto-expire after `effective_to` |
| C-6 | Deletion | ❌ No — deactivate only |
| C-7 | No versioning | Snapshot per booking covers it |
| C-8 | Builder commission % | Project-wise fixed (builder default + project override) |
| C-9 | Auto-calculate | On booking confirmed (#11) |
| C-10 | Calculation freeze | At booking confirmation (no retroactive recalc) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Commission rules CRUD** (Super Admin only)
- **Slab editor** — rate + flat bonus + extra rate %
- **Base type configuration** — 6 options
- **Calculation type configuration** — all-units / incremental
- **Evaluation period configuration** — monthly / quarterly
- **Campaign bonuses CRUD** — new table
- **Rule list** — filters, pagination
- **Rule detail** — full view + slabs + campaigns
- **Test simulator** — sample calculation before save
- **Rule validation** — hard errors + soft warnings
- **Effective dates** — from/to, auto-expire
- **Deactivation** — manual + auto
- **Builder commission % config** — project-level override
- **Excel export** — rules, slabs, campaigns
- **Audit log** — all writes
- **Settings** — global defaults (slab period, calc type, base)
- **Rule clone** — copy existing rule
- **Rule copy from project** — template

### ❌ OUT OF SCOPE

- Commission calculation — #13 (separate responsibility)
- Monthly advance + quarterly true-up execution — #13
- Partner payout — #13
- Clawback execution — #13
- Ledger entry creation — #13 (cron/scheduler)
- Builder commission entry — #13
- Rule versioning — not needed (snapshot)
- Bulk rule creation — no
- Multiple rules per category (beyond 2) — no
- Custom base formula (JSON) — fixed options only
- Complex bonus stacking — simple stacking (all apply)
- Approval flow — Super Admin is authority

---

## 5. COMMISSION CALCULATION FORMULA

### Complete Formula
Resolve commission base (Gap #3 — **per booking**; `custom_flat_amount` is per booking = per unique unit)
booking_commission_base = resolveCommissionBase(booking, rule)
// Frozen on partner_commissions.commission_base_amount_snapshot at confirmation

Monthly advance (Gap #1 — single booking only)
On booking confirmed:
advance = booking_commission_base × lowest_slab_rate / 100
ledger: 'monthly_advance' entry (no slab bonus or once_per_partner campaign bonus)

Period calculation (Gap #2 + #4 — eligible status='confirmed' bookings only)
total_units = COUNT(eligible confirmed bookings in period)
total_commission_base = SUM(commission_base_amount_snapshot for eligible bookings)

IF slab_calculation_type = 'all_units':
  selected_slab = findSlab(total_units)   // strictly unique; throws on overlap/gap
  base_commission = total_commission_base × selected_slab.rate_percent / 100
  slab_flat_bonus = selected_slab.flat_bonus_amount
  slab_extra_bonus = total_commission_base × selected_slab.extra_rate_percent / 100
ELSE (incremental):
  Sort eligible bookings by (confirmed_at, booking_id) -> unit ordinal 1..N
  Each unit's snapshot base uses its own slab's rate_percent & extra_rate_percent
  slab_flat_bonus = SUM(flat_bonus_amount once per distinct slab reached)

Campaign bonuses (Gap #5 — counted exactly once, all matching stack)
campaign_flat_bonus + campaign_extra_bonus

Total due (single unambiguous formula — NO bonus double counting):
total_commission_due = base_commission + slab_flat_bonus + slab_extra_bonus + campaign_flat_bonus + campaign_extra_bonus

Quarterly true-up (Gap #1 — idempotent per partner/project/year/quarter):
advances_already_paid = SUM(valid non-reversed monthly advances)
true_up_delta = total_commission_due - advances_already_paid
  - delta > 0  -> create payable component ledger entries (base delta + slab bonuses + campaign bonuses)
  - delta == 0 -> NO ledger entry created
  - delta < 0  -> create immutable negative clawback/adjustment entry (never silently discarded)

text

### resolveCommissionBase Function

```typescript
function resolveCommissionBase(booking, rule): number {
  switch (rule.commission_base_type) {
    case 'unit_price':
      return booking.listed_unit_price;
    case 'agreement_value':
      return booking.agreement_value;
    case 'agreement_plus_gst':
      return booking.agreement_value + booking.gst_amount;
    case 'agreement_minus_gst':
      return booking.agreement_value - booking.gst_amount;
    case 'agreement_minus_discount':
      return booking.agreement_value - booking.discount_amount;
    case 'custom_flat_amount':
      return rule.custom_commission_base ?? booking.agreement_value;
    default:
      return booking.agreement_value;
  }
}
Example Calculation — All 5 Gaps Combined
Setup:

Project: Green Valley Residency (Jaipur)

Rule: Professional Partner, Quarterly, All-units

Base: agreement_value

Slabs:

Units	Rate	Flat Bonus	Extra %
1-2	1.00%	₹0	0.00%
3-5	1.25%	₹10,000	0.00%
6-10	1.50%	₹25,000	0.00%
11-20	1.75%	₹0	0.25%
21+	2.00%	₹50,000	0.50%
Campaign: "December Festive Push" — flat ₹50,000, once_per_partner, min 5 units

Q4 2026 (Oct-Dec) bookings: 9 units, total agreement value ₹90L

Monthly Advance (paid Oct, Nov, Dec):

text
Each booking confirmed → advance = agreement_value × 1.00% (lowest slab)
Example: Booking ₹10L → advance ₹10,000
Total advances paid: ₹90,000
Q4 True-Up (Dec 31, 2026):

text
Total units: 9 → slab 6-10 → rate 1.50%, flat bonus ₹25,000

Base Commission Due:  ₹90L × 1.50% = ₹1,35,000
Advance Already Paid:                  ₹90,000
Base True-Up Delta:                    +₹45,000

Flat Bonus:                            +₹25,000
Extra Rate Bonus:                       ₹0

Campaign "Festive Push" (9 ≥ 5):        +₹50,000

Total Q4 True-Up:                      +₹1,20,000
Ledger entries:

text
QUARTERLY_SLAB_TRUE_UP   | Q4 2026 | +₹45,000
SLAB_FLAT_BONUS          | Q4 2026 | +₹25,000
CAMPAIGN_FLAT_BONUS      | Q4 2026 | +₹50,000  ("December Festive Push")
6. DATABASE SCHEMA
commission_rules (final — all gaps)
sql
CREATE TABLE commission_rules (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rule_code               VARCHAR(30) NOT NULL UNIQUE,        -- CR-2026-001
    rule_name               VARCHAR(200) NOT NULL,
    project_id              BIGINT NOT NULL REFERENCES projects(id),
    partner_category        VARCHAR(20) NOT NULL,               -- professional | individual | any
    
    -- Gap #3: Configurable base
    commission_base_type    VARCHAR(30) NOT NULL DEFAULT 'agreement_value',
    custom_commission_base  DECIMAL(15,2),
    
    -- Gap #1: Evaluation period
    evaluation_period       VARCHAR(20) NOT NULL DEFAULT 'monthly',  -- monthly | quarterly
    
    -- Gap #4: Calculation type
    slab_calculation_type   VARCHAR(20) NOT NULL DEFAULT 'all_units', -- all_units | incremental
    
    effective_from          DATE NOT NULL,
    effective_to            DATE,
    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    notes                   TEXT,
    created_by              BIGINT REFERENCES users(id),
    updated_by              BIGINT REFERENCES users(id),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_cr_project   ON commission_rules(project_id);
CREATE INDEX idx_cr_category  ON commission_rules(partner_category);
CREATE INDEX idx_cr_active    ON commission_rules(is_active, effective_from, effective_to);
commission_slabs (final — Gap #2)
sql
CREATE TABLE commission_slabs (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    commission_rule_id      BIGINT NOT NULL REFERENCES commission_rules(id) ON DELETE CASCADE,
    min_units               INT NOT NULL,
    max_units               INT,                                -- NULL = unlimited
    rate_percent            DECIMAL(5,2) NOT NULL,
    
    -- Gap #2: Bonuses
    flat_bonus_amount       DECIMAL(15,2) NOT NULL DEFAULT 0,
    extra_rate_percent      DECIMAL(5,2) NOT NULL DEFAULT 0,
    
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (commission_rule_id, min_units)
);

CREATE INDEX idx_cs_rule ON commission_slabs(commission_rule_id);
campaign_bonuses (Gap #5 — new table)
sql
CREATE TABLE campaign_bonuses (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    campaign_code       VARCHAR(30) NOT NULL UNIQUE,        -- CMP-2026-001
    name                VARCHAR(200) NOT NULL,              -- "December Festive Push"
    description         TEXT,
    start_date          DATE NOT NULL,
    end_date            DATE NOT NULL,
    project_id          BIGINT REFERENCES projects(id),     -- optional filter
    partner_category    VARCHAR(20),                        -- optional filter
    property_type       VARCHAR(50),                        -- optional filter (e.g., "3BHK")
    min_units           INT NOT NULL DEFAULT 0,             -- threshold (0 = no min)
    bonus_type          VARCHAR(20) NOT NULL,               -- flat | extra_percent
    bonus_value         DECIMAL(15,2) NOT NULL,             -- 10000 or 0.25
    applicability       VARCHAR(30) NOT NULL,               -- per_booking | once_per_partner
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          BIGINT REFERENCES users(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_cb_active   ON campaign_bonuses(is_active, start_date, end_date);
CREATE INDEX idx_cb_project  ON campaign_bonuses(project_id);
partner_commission_ledger (Gap #1 + #2 + #5 — new table)
sql
CREATE TABLE partner_commission_ledger (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    partner_id          BIGINT NOT NULL REFERENCES partners(id),
    booking_id          BIGINT REFERENCES bookings(id),        -- NULL for true-up / aggregate entries
    entry_type          VARCHAR(30) NOT NULL,
    -- Values:
    --   'monthly_advance'      — per-booking advance (Gap #1)
    --   'quarterly_true_up'    — Q-end base delta (Gap #1)
    --   'base_commission'      — base rate commission
    --   'slab_flat_bonus'      — fixed bonus (Gap #2)
    --   'extra_rate_bonus'     — extra % (Gap #2)
    --   'campaign_flat_bonus'  — flat campaign bonus (Gap #5)
    --   'campaign_extra_rate'  — extra % campaign bonus (Gap #5)
    --   'reversal'             — cancel/reverse
    --   'clawback'             — clawback
    entry_date          DATE NOT NULL,
    period_type         VARCHAR(20),                           -- monthly | quarterly
    period_year         INT,
    period_quarter      INT,                                   -- 1-4
    period_month        INT,                                   -- 1-12
    base_amount         DECIMAL(15,2) NOT NULL,
    rate_applied        DECIMAL(5,2),
    amount              DECIMAL(15,2) NOT NULL,
    slab_info           JSONB,                                 -- { min_units, max_units, rate, flat_bonus, extra_rate }
    campaign_id         BIGINT REFERENCES campaign_bonuses(id), -- for campaign entries
    cumulative_units    INT,                                   -- running count
    notes               TEXT,
    is_immutable        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pcl_partner ON partner_commission_ledger(partner_id);
CREATE INDEX idx_pcl_booking ON partner_commission_ledger(booking_id);
CREATE INDEX idx_pcl_period  ON partner_commission_ledger(partner_id, period_year, period_quarter);
CREATE INDEX idx_pcl_type    ON partner_commission_ledger(entry_type);
partner_commissions (updated — snapshot fields)
sql
ALTER TABLE partner_commissions
    ADD COLUMN commission_base_type_snapshot VARCHAR(30),
    ADD COLUMN commission_base_amount_snapshot DECIMAL(15,2),
    ADD COLUMN rate_percent_snapshot DECIMAL(5,2),
    ADD COLUMN flat_bonus_snapshot DECIMAL(15,2) DEFAULT 0,
    ADD COLUMN extra_rate_bonus_snapshot DECIMAL(15,2) DEFAULT 0,
    ADD COLUMN evaluation_period_snapshot VARCHAR(20),
    ADD COLUMN slab_calculation_type_snapshot VARCHAR(20),
    ADD COLUMN campaign_bonuses_snapshot JSONB DEFAULT '[]';
builders + projects — builder commission %
sql
ALTER TABLE builders
    ADD COLUMN default_commission_percent DECIMAL(5,2) DEFAULT 0;

ALTER TABLE projects
    ADD COLUMN builder_commission_percent DECIMAL(5,2);
    -- NULL → use builders.default_commission_percent
Settings (global defaults)
sql
-- In settings table (from Phase 1)
INSERT INTO settings (category, key, value, description) VALUES
    ('commission', 'commission.default_evaluation_period',  '"monthly"',  'Default evaluation period'),
    ('commission', 'commission.default_base_type',          '"agreement_value"', 'Default base type'),
    ('commission', 'commission.default_slab_calc_type',     '"all_units"', 'Default slab calculation type'),
    ('commission', 'commission.auto_calculate_on_confirm',  'true',       'Auto-calculate on booking confirm'),
    ('commission', 'commission.clawback_window_days',       '30',         'Clawback window in days');
7. API ENDPOINTS
7.1 Commission Rules (Super Admin)
#	Method	Endpoint	Purpose
1	GET	/api/commission-rules	List all rules (filter + pagination)
2	POST	/api/commission-rules	Create rule + slabs
3	GET	/api/commission-rules/:id	Rule detail (with slabs)
4	PATCH	/api/commission-rules/:id	Update rule (limited fields)
5	DELETE	/api/commission-rules/:id	Soft delete / deactivate
6	PATCH	/api/commission-rules/:id/status	Activate / deactivate
7	POST	/api/commission-rules/:id/clone	Clone rule
8	POST	/api/commission-rules/:id/simulate	Test calculation
9	GET	/api/commission-rules/export	Excel export
7.2 Campaign Bonuses (Super Admin)
#	Method	Endpoint	Purpose
10	GET	/api/campaign-bonuses	List all campaigns
11	POST	/api/campaign-bonuses	Create campaign
12	GET	/api/campaign-bonuses/:id	Campaign detail
13	PATCH	/api/campaign-bonuses/:id	Update campaign
14	DELETE	/api/campaign-bonuses/:id	Deactivate campaign
15	GET	/api/campaign-bonuses/export	Excel export
7.3 Builder Commission % Config (Project-level)
#	Method	Endpoint	Purpose
16	PATCH	/api/projects/:id/builder-commission	Set project-level builder commission %
17	PATCH	/api/builders/:id/default-commission	Set builder default commission %
7.4 Settings
#	Method	Endpoint	Purpose
18	GET	/api/settings/commission	Get commission defaults
19	PATCH	/api/settings/commission	Update commission defaults
8. API DETAILS
8.1 GET /api/commission-rules — List
Query params:

text
?search=green valley                (rule name, rule code, project name)
&project_id=25
&partner_category=professional|individual|any|all
&evaluation_period=monthly|quarterly|all
&slab_calculation_type=all_units|incremental|all
&status=active|inactive|expired|all
&effective_date=2026-12-20          (rules active on this date)
&page=1&limit=20
&sort_by=created_at|project|rule_name
&sort_order=asc|desc
Role scope: Super Admin + Accountant (view-only for accountant)

Response:

json
{
  "data": [
    {
      "id": 1,
      "rule_code": "CR-2026-001",
      "rule_name": "Green Valley — Professional Monthly",
      "project": { "id": 25, "name": "Green Valley Residency", "project_code": "PRJ0025" },
      "partner_category": "professional",
      "commission_base_type": "agreement_value",
      "custom_commission_base": null,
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
      "campaigns_count": 1,
      "created_at": "2026-10-01T10:00:00Z",
      "updated_at": "2026-12-20T09:00:00Z"
    }
  ],
  "pagination": { "current_page": 1, "per_page": 20, "total": 8, "total_pages": 1 }
}
8.2 POST /api/commission-rules — Create Rule
Request:

json
{
  "rule_name": "Green Valley — Professional Monthly",
  "project_id": 25,
  "partner_category": "professional",
  "commission_base_type": "agreement_value",
  "custom_commission_base": null,
  "evaluation_period": "quarterly",
  "slab_calculation_type": "all_units",
  "effective_from": "2026-10-01",
  "effective_to": "2026-12-31",
  "notes": "Q4 2026 quarterly rule",
  "slabs": [
    { "min_units": 1, "max_units": 2, "rate_percent": 1.00, "flat_bonus_amount": 0, "extra_rate_percent": 0 },
    { "min_units": 3, "max_units": 5, "rate_percent": 1.25, "flat_bonus_amount": 10000, "extra_rate_percent": 0 },
    { "min_units": 6, "max_units": 10, "rate_percent": 1.50, "flat_bonus_amount": 25000, "extra_rate_percent": 0 },
    { "min_units": 11, "max_units": 20, "rate_percent": 1.75, "flat_bonus_amount": 0, "extra_rate_percent": 0.25 },
    { "min_units": 21, "max_units": null, "rate_percent": 2.00, "flat_bonus_amount": 50000, "extra_rate_percent": 0.50 }
  ]
}
Validation:

rule_name — required, 2–200 chars

project_id — required, must exist, published

partner_category — required: professional / individual / any

commission_base_type — required, one of 6 enum values

custom_commission_base — required if commission_base_type = 'custom_flat_amount'; must be > 0

evaluation_period — required: monthly / quarterly

slab_calculation_type — required: all_units / incremental

effective_from — required, date

effective_to — optional; if provided, must be ≥ effective_from

Slabs validation:

At least 1 slab

Slabs continuous: min_units of next = max_units of previous + 1

No overlap

First slab min_units = 1 (hard block)

Only final slab max_units = null (hard block; warn if capped)

No gaps allowed (min_units = prev.max_units + 1 — hard block)

rate_percent 0.1–10

flat_bonus_amount ≥ 0

extra_rate_percent ≥ 0

Overlap check:

No other active rule for same (project_id, partner_category) with overlapping effective range

If existing → 409 with existing rule details

On success:

Create rule + slabs (transaction)

Generate rule_code (CR-YYYY-XXX)

Audit log

Success (201):

json
{
  "id": 1,
  "rule_code": "CR-2026-001",
  "rule_name": "Green Valley — Professional Monthly",
  "project": { "id": 25, "name": "Green Valley Residency" },
  "partner_category": "professional",
  "commission_base_type": "agreement_value",
  "evaluation_period": "quarterly",
  "slab_calculation_type": "all_units",
  "effective_from": "2026-10-01",
  "effective_to": "2026-12-31",
  "is_active": true,
  "slabs": [ ... ],
  "created_at": "2026-12-20T10:00:00Z"
}
Errors:

400 — validation error

409 — overlap with existing rule

8.3 GET /api/commission-rules/:id — Detail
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
    "city": { "id": 1, "name": "Jaipur" },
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
      "min_units": 1, "max_units": 2,
      "rate_percent": 1.00, "flat_bonus_amount": 0, "extra_rate_percent": 0
    },
    {
      "id": 2,
      "min_units": 3, "max_units": 5,
      "rate_percent": 1.25, "flat_bonus_amount": 10000, "extra_rate_percent": 0
    },
    // ... more slabs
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
  "can_edit": true
}
8.4 PATCH /api/commission-rules/:id — Update
Request (limited fields):

json
{
  "rule_name": "Green Valley — Professional (Q4 2026)",
  "notes": "Extended to Dec 31, 2026",
  "effective_to": "2026-12-31",
  "slabs": [
    // Only rate/bonus editable if rule not yet applied
    { "id": 1, "rate_percent": 1.00, "flat_bonus_amount": 0, "extra_rate_percent": 0 },
    { "id": 2, "rate_percent": 1.30, "flat_bonus_amount": 10000, "extra_rate_percent": 0 }
  ]
}
Editable fields:

Field	Editable	Condition
rule_name	✅	Always
notes	✅	Always
effective_to	✅	Always (extend/close)
slab rate_percent	✅	Only if no bookings calculated yet OR effective_from in future
slab flat_bonus_amount	✅	Same
slab extra_rate_percent	✅	Same
add new slab	✅	Same
remove slab	✅	Same
commission_base_type	❌	Locked after creation
custom_commission_base	❌	Locked
evaluation_period	❌	Locked
slab_calculation_type	❌	Locked
partner_category	❌	Locked
effective_from	❌	Locked
project_id	❌	Locked
On success:

Update fields

Audit log (old vs new)

If slabs edited → validate again

Errors:

400 — locked field attempted

409 — cannot edit slabs if bookings already calculated (use clone + new rule)

8.5 DELETE /api/commission-rules/:id — Deactivate
Request:

json
{
  "reason": "Q4 rule ended — new rule for Q1"
}
On success:

is_active = false

deactivated_by, deactivated_at, deactivation_reason

Audit log

Block check:

If active bookings pending calculation → warn but allow deactivate (they keep snapshot)

Note: No hard delete. Soft deactivate only.

8.6 PATCH /api/commission-rules/:id/status — Toggle Active
Request:

json
{
  "is_active": false
}
Logic:

If reactivating → check overlap with existing rules

If deactivating → simple

8.7 POST /api/commission-rules/:id/clone — Clone Rule
Request:

json
{
  "rule_name": "Green Valley — Professional (Q1 2027)",
  "effective_from": "2027-01-01",
  "effective_to": "2027-03-31"
}
On success:

Create new rule with same slabs + config

New rule_code

New effective dates

Audit log

Errors:

409 — overlap check

8.8 POST /api/commission-rules/:id/simulate — Test Calculation
Request:

json
{
  "units": [
    { "base_amount": 1000000 },
    { "base_amount": 1000000 },
    { "base_amount": 1000000 },
    { "base_amount": 1000000 },
    { "base_amount": 1000000 }
  ],
  "evaluation_period_context": "quarterly"
}
On success:

Calculate commission using rule's config

Return breakdown

Success (200):

json
{
  "input": {
    "units_count": 5,
    "total_base_amount": 5000000
  },
  "applied_config": {
    "commission_base_type": "agreement_value",
    "evaluation_period": "quarterly",
    "slab_calculation_type": "all_units"
  },
  "calculation": {
    "slab_unlocked": { "min_units": 3, "max_units": 5, "rate_percent": 1.25, "flat_bonus_amount": 10000, "extra_rate_percent": 0 },
    "base_commission": 62500,
    "flat_bonus": 10000,
    "extra_rate_bonus": 0,
    "total_commission": 72500
  },
  "monthly_advance_simulation": {
    "lowest_rate": 1.00,
    "advance_per_unit": 10000,
    "total_advance": 50000
  },
  "true_up_simulation": {
    "due_total": 72500,
    "already_advanced": 50000,
    "delta": 22500
  }
}
Note: Simulator also shows monthly advance + true-up breakdown — useful for understanding.

8.9 GET /api/commission-rules/export — Excel
Response: CommissionRules_2026-12-20.xlsx
Sheets:

Rules (all fields)

Slabs (per rule)

Campaigns (applicable)

8.10 Campaign Bonuses — CRUD
GET /api/campaign-bonuses — list with filters
POST /api/campaign-bonuses — create
GET /api/campaign-bonuses/:id — detail
PATCH /api/campaign-bonuses/:id — update
DELETE /api/campaign-bonuses/:id — deactivate

Create Request:

json
{
  "name": "December Festive Push",
  "description": "Flat ₹50,000 bonus if partner sells 5+ units in December",
  "start_date": "2026-12-01",
  "end_date": "2026-12-31",
  "project_id": 25,
  "partner_category": "professional",
  "property_type": null,
  "min_units": 5,
  "bonus_type": "flat",
  "bonus_value": 50000,
  "applicability": "once_per_partner"
}
Validation:

name — required, 2–200 chars

start_date, end_date — required, end_date > start_date

bonus_type — flat or extra_percent

bonus_value — > 0

applicability — per_booking or once_per_partner

If applicability = 'once_per_partner' and min_units = 0 → warn (no threshold → applies to everyone)

Success (201):

json
{
  "id": 5,
  "campaign_code": "CMP-2026-001",
  "name": "December Festive Push",
  "start_date": "2026-12-01",
  "end_date": "2026-12-31",
  "bonus_type": "flat",
  "bonus_value": 50000,
  "applicability": "once_per_partner",
  "min_units": 5,
  "is_active": true,
  "created_at": "2026-12-01T10:00:00Z"
}
8.11 Builder Commission % — Config
PATCH /api/projects/:id/builder-commission

json
{
  "builder_commission_percent": 4.0
}
Validation:

0.1–10 (percent range)

Only Super Admin

PATCH /api/builders/:id/default-commission

json
{
  "default_commission_percent": 3.5
}
8.12 Settings — Commission Defaults
GET /api/settings/commission

json
{
  "default_evaluation_period": "monthly",
  "default_base_type": "agreement_value",
  "default_slab_calc_type": "all_units",
  "auto_calculate_on_confirm": true,
  "clawback_window_days": 30
}
PATCH /api/settings/commission — update defaults

9. FRONTEND SCREENS
9.1 Commission Rules List
URL: /admin/commission-rules

text
┌──────────────────────────────────────────────────────────────┐
│  Commission Rules                  [Export ▾] [+ Add Rule]  │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Project ▾] [Category ▾] [Period ▾]         │
│  [Status ▾] [Effective Date ▾]                                │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────────┬────────────┬────────┬──────┬───┐│
│  │Code  │Rule Name         │Project     │Period  │Status│Act││
│  ├──────┼──────────────────┼────────────┼────────┼──────┼───┤│
│  │CR001 │GreenVal — Prof.  │Green Valley│Quarterly│ 🟢  │[⋮]││
│  │CR002 │Skyline — Prof.   │Skyline     │Monthly │ 🟢  │[⋮]││
│  │CR003 │GreenVal — Indiv. │Green Valley│Quarterly│ 🟢  │[⋮]││
│  └──────┴──────────────────┴────────────┴────────┴──────┴───┘│
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 8        20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Row actions:

View / Edit

Clone

Toggle Active

Deactivate

Simulate (test calc)

9.2 Rule Editor (Create / Edit)
URL: /admin/commission-rules/new or /admin/commission-rules/:id/edit

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Create Commission Rule                              │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  Rule Name *         [_____________________________]         │
│  Project *           [Dropdown ▾]                             │
│  Partner Category *  ⦿ Professional  ○ Individual  ○ Any    │
│                                                               │
│  COMMISSION BASE                                              │
│  Base Type *         [Dropdown ▾]                             │
│    • Agreement Value (default)                                │
│    • Unit Price (listed)                                       │
│    • Agreement + GST                                          │
│    • Agreement - GST                                          │
│    • Agreement - Discount                                     │
│    • Custom Flat Amount                                       │
│  [Custom Base Amount] — if type = custom                      │
│  [____________]                                                │
│                                                               │
│  CALCULATION SETTINGS                                         │
│  Evaluation Period * ⦿ Monthly  ○ Quarterly                  │
│  Slab Calculation *  ⦿ All Units  ○ Incremental              │
│                                                               │
│  EFFECTIVE DATES                                              │
│  Effective From *    [Date picker]                            │
│  Effective To        [Date picker] (optional)                 │
│                                                               │
│  SLABS                                                        │
│  ┌────┬────┬────┬────┬────┬────┬────────┐                    │
│  │Min │Max │Rate│Flat│Extr│[X] │        │                    │
│  ├────┼────┼────┼────┼────┼────┼────────┤                    │
│  │ 1  │ 2  │1.0%│ ₹0 │0.0%│[×] │        │                    │
│  │ 3  │ 5  │1.25│10k │0.0%│[×] │        │                    │
│  │ 6  │ 10 │1.5%│25k │0.0%│[×] │        │                    │
│  │ 11 │ 20 │1.75│ ₹0 │0.25│[×] │        │                    │
│  │ 21 │ ∞  │2.0%│50k │0.50│[×] │        │                    │
│  └────┴────┴────┴────┴────┴────┴────────┘                    │
│  [+ Add Slab]                                                 │
│                                                               │
│  Notes        [_____________________________]                │
│                                                               │
│  ┌──────────────────────────────────────────────────┐        │
│  │  [Test Calculation]  [Cancel]  [Save Rule]       │        │
│  └──────────────────────────────────────────────────┘        │
└──────────────────────────────────────────────────────────────┘
Simulator panel (opens on Test Calculation):

text
┌──────────────────────────────────────────────┐
│  Test Calculation                        ✕  │
├──────────────────────────────────────────────┤
│  Number of units: [5]                         │
│  Base amount per unit: [₹10,00,000]          │
│  Total base: ₹50,00,000                       │
├──────────────────────────────────────────────┤
│  SLAB UNLOCKED                                │
│  3-5 units → 1.25% | flat ₹10,000             │
│                                               │
│  Base Commission:    ₹62,500                  │
│  Flat Bonus:         ₹10,000                  │
│  Extra Rate Bonus:   ₹0                       │
│  ─────────────────────────────────────        │
│  Total Commission:   ₹72,500                  │
│                                               │
│  MONTHLY ADVANCE (simulated)                  │
│  Advance @ 1.00%:    ₹50,000                  │
│  True-up delta:      ₹22,500                  │
└──────────────────────────────────────────────┘
9.3 Rule Detail
URL: /admin/commission-rules/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   CR-2026-001 · GreenVal — Prof.   [Edit] [Clone]   │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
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
│  AUDIT LOG                                                    │
│  [View →]                                                     │
└──────────────────────────────────────────────────────────────┘
9.4 Campaign Bonuses List
URL: /admin/campaign-bonuses

text
┌──────────────────────────────────────────────────────────────┐
│  Campaign Bonuses                  [Export ▾] [+ Add Campaign]│
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Project ▾] [Type ▾] [Status ▾]             │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────────┬──────────┬───────┬──────┬─────┐│
│  │Code  │Name              │Type      │Value  │Dates │Status││
│  ├──────┼──────────────────┼──────────┼───────┼──────┼─────┤│
│  │CMP001│December Festive  │Flat      │₹50,000│Dec   │ 🟢  ││
│  │CMP002│3BHK Special      │Extra %   │0.25%  │Q4    │ 🟢  ││
│  └──────┴──────────────────┴──────────┴───────┴──────┴─────┘│
└──────────────────────────────────────────────────────────────┘
9.5 Campaign Editor
text
┌──────────────────────────────────────────────┐
│  Add Campaign                            ✕  │
├──────────────────────────────────────────────┤
│  Campaign Name *  [________________________] │
│  Description      [________________________] │
│  Start Date *     [Date picker]              │
│  End Date *       [Date picker]              │
│                                               │
│  FILTERS (optional)                           │
│  Project          [Dropdown ▾]                │
│  Partner Category [Dropdown ▾]                │
│  Property Type    [Dropdown ▾]                │
│                                               │
│  BONUS CONFIG                                 │
│  Bonus Type *     ⦿ Flat  ○ Extra %          │
│  Bonus Value *    [____________]              │
│  Applicability *  ⦿ Per Booking ○ Once/Partner│
│  Min Units        [____________]              │
│                                               │
│  ┌─────────────────────────────────────┐     │
│  │  [Cancel]  [Create Campaign]         │     │
│  └─────────────────────────────────────┘     │
└──────────────────────────────────────────────┘
9.6 Builder Commission % Config (Project Detail)
In project detail page — new section:

text
┌──────────────────────────────────────────────┐
│  BUILDER COMMISSION                           │
│  ┌─────────────────────┬────────────────┐    │
│  │ Builder Default     │ 3.50%          │    │
│  │ Project Override    │ [4.00%] ✏️     │    │
│  │ Effective           │ 4.00%          │    │
│  └─────────────────────┴────────────────┘    │
│  [Save]                                       │
└──────────────────────────────────────────────┘
10. VALIDATION RULES
Validation	Block or Warn
effective_from ≤ effective_to	❌ Block
Slab continuous (min = prev max + 1)	❌ Block
Slab overlap	❌ Block
Slab gap	❌ Block (strictly contiguous ranges)
First slab min_units = 1	❌ Block
Last slab max_units = null	⚠️ Warn
rate_percent 0.1 – 10	❌ Block
flat_bonus_amount < 0	❌ Block
extra_rate_percent < 0	❌ Block
Rule overlap (same project + category)	❌ Block (with existing rule details)
custom_commission_base missing when type = custom	❌ Block
bonus_value ≤ 0	❌ Block
applicability = once_per_partner + min_units = 0	⚠️ Warn
end_date ≤ start_date	❌ Block
Edit locked fields	❌ Block
11. BUSINESS RULES
#	Rule	Enforcement
BR-1	Commission rules — Super Admin only	RBAC (commission_rule.configure)
BR-2	Accountant — view only	RBAC
BR-3	Max 2 rules per (project, category)	Validation
BR-4	No overlap between active rules for same project & conflicting category (`any` conflicts with `professional`/`individual`)	DB exclusion + advisory lock trigger + HTTP 409
BR-5	Single unique active rule per booking (zero-overlap policy; adjacent ranges allowed)	Runtime conflict check (throws on ambiguity)
BR-6	Structural fields locked after creation	Backend validation
BR-7	Slab rate/bonus editable only if not yet applied	Backend check
BR-8	Deactivate only (no hard delete)	No DELETE endpoint
BR-9	Auto-expire after effective_to	Runtime check
BR-10	Rule snapshotted per booking	partner_commissions snapshot
BR-11	Calculation freeze at booking confirm	No retroactive recalc
BR-12	Monthly advance = lowest slab rate	Backend
BR-13	Quarterly true-up at quarter end	Cron/scheduler
BR-14	All-units calculation — highest slab applies to all	Backend
BR-15	Incremental — each unit gets own slab rate	Backend
BR-16	Flat bonus = once per slab reached	Backend
BR-17	Extra rate bonus = base × extra_rate_percent	Backend
BR-18	Campaign bonuses — all applicable stack	Backend
BR-19	per_booking campaign → immediate	Backend
BR-20	once_per_partner campaign → quarter end	Backend
BR-21	min_units threshold for once_per_partner	Backend
BR-22	Builder commission % — project override OR builder default	Backend
BR-23	Builder commission % range — 0.1–10	Validation
BR-24	Settings — global defaults	Settings table
BR-25	All writes audit logged	audit_logs
BR-26	Excel export — filtered	Export endpoint
BR-27	Test simulator — no side effects	No data mutation
BR-28	Clone rule → new rule with same slabs	Backend
BR-29	Clone → new effective dates (overlap check)	Validation
BR-30	No campaign stacking limit — all apply	Backend
12. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Rule created	commission_rule	create	name, project, category, slabs
Rule updated	commission_rule	update	old vs new
Rule deactivated	commission_rule	deactivate	reason
Rule reactivated	commission_rule	activate	—
Rule cloned	commission_rule	clone	source_rule_id, new_rule_id
Slab added	commission_slab	create	slab data
Slab updated	commission_slab	update	old vs new
Slab removed	commission_slab	delete	slab data
Campaign created	campaign_bonus	create	name, type, value, dates
Campaign updated	campaign_bonus	update	old vs new
Campaign deactivated	campaign_bonus	deactivate	reason
Builder commission % changed	project	update	old vs new %
Builder default % changed	builder	update	old vs new %
Settings updated	setting	update	old vs new
View / list	❌	—	Not logged
Simulator run	❌	—	Not logged (optional)
13. UI STATES
Loading states
Rule list skeleton

Rule detail skeleton

Simulator calculation spinner

Save button loading

Empty states
State	Display
No rules yet	"No commission rules yet" + "Add Rule" CTA
No filter results	"No rules found matching filters" + "Clear Filters"
No slabs	"Add at least one slab"
No campaigns	"No active campaigns" + "Add Campaign"
No applicable campaigns	"No campaigns apply to this rule"
Error states
Validation error → inline + toast

Overlap error → modal with conflicting rule details

Locked field attempt → inline warning

API error → toast

Forbidden → "You don't have access"

Success states
Rule created → toast + redirect to detail

Rule updated → toast

Rule deactivated → toast

Campaign created → toast

Settings saved → toast

Simulator → inline result panel

14. ACCEPTANCE CRITERIA
Commission Rules
□ Rules list loads with filters + pagination
□ Create rule works — all fields validated
□ Slabs validated (continuous, no overlap, rates in range)
□ Overlap check blocks duplicate active rules
□ Rule code auto-generated (CR-YYYY-XXX)
□ Base type enum — 6 options work
□ Custom base requires custom_commission_base
□ Evaluation period — monthly/quarterly
□ Slab calc type — all-units/incremental
□ Effective dates validated
□ Rule detail shows slabs + applicable campaigns + stats
□ Edit — structural fields locked
□ Edit — slab rates editable only if not applied
□ Clone rule — new dates + overlap check
□ Deactivate — soft only (no hard delete)
□ Auto-expire after effective_to
□ Excel export works
Campaign Bonuses
□ Campaigns list loads with filters
□ Create campaign — all fields validated
□ Bonus types — flat / extra_percent
□ Applicability — per_booking / once_per_partner
□ Min units threshold
□ Date range validated
□ Campaign appears in rule detail (applicable list)
□ Deactivate — soft only
□ Multiple campaigns stack (no conflict)
□ Excel export works
Simulator
□ Simulator accepts units + base amount
□ Returns slab unlocked + breakdown
□ Shows monthly advance simulation
□ Shows true-up delta
□ No side effects (no data mutation)
Builder Commission %
□ Project-level override editable
□ Builder default editable
□ Range 0.1–10% validated
□ Effective % shown (override > default)
Settings
□ Global defaults readable/editable
□ Default evaluation period
□ Default base type
□ Default calc type
□ Auto-calc toggle
□ Clawback window days
General
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Accountant view-only (no edit buttons)
□ Super Admin full access
15. IMPLEMENTATION CHECKLIST
Backend
□ ALTER commission_rules (all fields for 5 gaps)
□ ALTER commission_slabs (flat_bonus_amount, extra_rate_percent)
□ ALTER partner_commissions (snapshot fields)
□ ALTER builders (default_commission_percent)
□ ALTER projects (builder_commission_percent)
□ CREATE campaign_bonuses table
□ CREATE partner_commission_ledger table
□ Settings seed (commission defaults)
□ GET /api/commission-rules — list + filters
□ POST /api/commission-rules — create + slabs + validation
□ GET /api/commission-rules/:id — detail
□ PATCH /api/commission-rules/:id — update (locked fields check)
□ DELETE /api/commission-rules/:id — deactivate
□ PATCH /api/commission-rules/:id/status — toggle
□ POST /api/commission-rules/:id/clone
□ POST /api/commission-rules/:id/simulate
□ GET /api/commission-rules/export — Excel
□ Campaign CRUD endpoints (5)
□ GET /api/campaign-bonuses/export
□ PATCH /api/projects/:id/builder-commission
□ PATCH /api/builders/:id/default-commission
□ Settings endpoints (2)
□ Rule code generator (CR-YYYY-XXX)
□ Campaign code generator (CMP-YYYY-XXX)
□ resolveCommissionBase helper function
□ Slab validation helper
□ Overlap check helper
□ Rule simulator (no DB write)
□ Audit log integration
□ RBAC check (Super Admin only for writes)
Frontend — Commission Rules
□ Rules list page
□ Filter bar
□ Pagination
□ Create rule page (form + slab editor)
□ Slab editor (dynamic table with add/remove)
□ Base type dropdown (6 options)
□ Custom base input (conditional)
□ Evaluation period radio
□ Slab calc type radio
□ Effective dates picker
□ Simulator button + panel
□ Rule detail page
□ Slabs table display
□ Applicable campaigns section
□ Edit mode (locked fields)
□ Clone modal
□ Deactivate modal
□ Export dropdown (Excel)
□ Status badges
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
Frontend — Campaigns
□ Campaigns list page
□ Filter bar
□ Create campaign modal
□ Edit campaign modal
□ Deactivate confirmation
□ Campaign detail
□ Export dropdown
Frontend — Builder Commission %
□ Project detail section (override %)
□ Builder detail section (default %)
□ Inline edit + save
Frontend — Settings
□ Commission defaults page
□ Toggle + save
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #12

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-12-Commission-Rule-Configuration.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Rule config** | Super Admin only; Accountant view-only |
| **Base types** | 6 options (agreement/unit price/GST variants/custom) |
| **Evaluation period** | Monthly OR quarterly |
| **Calculation type** | All-units OR incremental |
| **Slabs** | Rate + flat bonus + extra % |
| **Campaign bonuses** | Time-bound, stacked, per-booking OR once-per-partner |
| **Builder commission %** | Project override + builder default |
| **Snapshot** | Per-booking immutable (8 snapshot fields) |
| **Monthly advance** | Lowest slab rate |
| **Quarterly true-up** | At quarter end, base delta + bonuses |
| **Overlap resolution** | Strictly forbidden (HTTP 409, incl. `any` conflicts); DB exclusion + advisory lock |
| **Edit rules** | Structural locked; rates editable if not applied |
| **Delete** | ❌ No — deactivate only |
| **Simulator** | Built-in test calculation |
| **Export** | Excel only |
| **PRD coverage** | 100% (all 5 gaps satisfied) |



