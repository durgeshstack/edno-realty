# Edno Realty — Project-Wise Lead Sale (`lead_sale`) Billing Plan

> **Status:** Saved for future implementation (no code or DB changes yet).
> Supports projects where Edno Realty **sells qualified leads to the Builder** instead of charging a booking commission.

---

## 1. Core Concept: Project-Wise `billing_model`

Configured **strictly at the project level** (no changes needed to `builders` table). One builder can have both types:
- **Project A** → `billing_model = 'commission'` (e.g. `3.5%` on confirmed booking)
- **Project B** → `billing_model = 'lead_sale'` (e.g. `₹1,000` per qualified lead delivered)

### Confirmed Decisions
1. **Payment Style:** **Postpaid** (mirrors `builder_commissions` — Accountant / Super Admin records payment as `received` with NEFT/RTGS/UPI/Cheque ref & TDS).
2. **Billable Trigger:** When **CCE qualifies the lead and transfers it directly to the Builder** (not on raw form submit, and not to a Sales Executive).
3. **Invalid / Duplicate / Wrong-Number Leads:** Never billed.
4. **Booking Confirmation on `lead_sale` projects:** Skips `builder_commissions` (no double charging).

---

## 2. Database Schema Changes (Future Migration)

### A. Extend `projects` table
- `billing_model VARCHAR(20) NOT NULL DEFAULT 'commission'` (`'commission' | 'lead_sale'`)
- `lead_price NUMERIC(12,2)` (nullable; required `> 0` when `billing_model = 'lead_sale'`)
- *(No `partner_lead_payout` column — Option B confirmed: no partner payout on `lead_sale` projects.)*

### B. New table `builder_lead_sales`
- `id` (PK)
- `builder_id` (FK → `builders.id`)
- `project_id` (FK → `projects.id`)
- `lead_id` (FK → `leads.id`, **`UNIQUE`** so a lead is never billed twice)
- `unit_price_snapshot` (`NUMERIC(12,2)` — immutable snapshot from `projects.lead_price` at delivery time)
- `status` (`'pending' | 'partial' | 'received' | 'credited' | 'disputed'`)
- `received_amount` (`NUMERIC(12,2)` default `0`)
- `tds_deducted` (`NUMERIC(12,2)` default `0`)
- `received_date` (`DATE`, nullable)
- `payment_reference` (`VARCHAR(120)`, nullable)
- `delivered_by` (FK → `users.id`, the CCE who transferred the lead)
- `delivered_at` (`TIMESTAMPTZ`)
- `notes` (`TEXT`)
- `created_at`, `updated_at`

---

## 3. Flow Differences: `commission` vs `lead_sale`

| Stage | `commission` (Existing) | `lead_sale` (Future) |
| :--- | :--- | :--- |
| **Super Admin Project Approval** | Requires `builder_commission_percent > 0` | Requires **`lead_price > 0`** |
| **Lead Creation → CCE Call** | Auto round-robin CCE → logs call | Same: CCE qualifies lead |
| **CCE Transfer Action** | Transfers to Sales Executive (`assignment_queue = 'sales'`) | **Transfers directly to Builder** (`assignment_queue = 'builder'`) & inserts `builder_lead_sales` |
| **Booking Confirmed** | Creates `builder_commissions` | **Skips `builder_commissions`** |
| **Builder Portal** | *My Commission Payable* (read-only) | *My Lead Charges* (read-only) + delivered leads list |
| **Finance / Accountant** | Records receipt on `builder_commissions` | Records receipt on `builder_lead_sales` |

---

## 4. Partner Payout Options (To Confirm When Implementing)

Suppose `lead_price = ₹1,000` per qualified lead:

- **Option A — Fixed ₹ Per Qualified Lead (Recommended if partners refer to `lead_sale` projects):**
  - Builder billed: **`₹1,000`** (`builder_lead_sales`)
  - Partner payout: e.g. **`₹300`** (`partner_commissions`, flat per lead; held as `pending_rate` if `> lead_price`)
  - Edno Net Revenue: **`₹700`** (immediate on delivery)
  - Direct lead (`source_partner_id = NULL`): Partner gets `₹0`, Edno keeps **`₹1,000`**
- **Option B — No Partner Payout on `lead_sale` Projects (Simplest):**
  - Builder billed: **`₹1,000`**
  - Partner payout: **`₹0`** (skipped)
  - Edno Net Revenue: **`₹1,000`**
