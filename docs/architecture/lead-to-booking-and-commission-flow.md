# Edno Realty — Lead to Booking & Commission Revenue Flow

> Complete architecture & business-logic guide covering **Lead Creation → Lead Pool → Call Center → Sales → Site Visit → Dual-Verified Booking → Builder Commission → Partner Commission → Net Revenue**.

![Edno Realty — Lead to Booking & Revenue Flow](./lead-to-booking-and-revenue-flow.jpg)

---

## 1. End-to-End Lifecycle Overview

```mermaid
flowchart TD
    A["1. Lead Created (Customer Portal / Partner / Admin)"] --> B{"Duplicate Check<br/>(same customer + project)"}
    B -- "Yes (duplicate)" --> B1["duplicate_status = 'pending_review'<br/>current_assigned_to = NULL<br/>Held out of Lead Pool"]
    B1 --> B2["Notify City Admin<br/>(Duplicate Queue Review)"]

    B -- "No (unique lead)" --> C["Auto Round-Robin Assignment (city_round_robin_cursors FOR UPDATE)<br/>Picks next active CCE covering lead.city_id (via user_cities)<br/>status = 'assigned' · assignment_type = 'auto_round_robin'<br/>(Fallback: unassigned + notify CCM/Super Admin if 0 active CCEs)"]
    C --> C1["Notify Assigned CCE directly<br/>(Optional: CCM manual reassign -> 'manager_reassign')"]
    C1 --> D["2. CCE Processes Lead & Logs Outbound Call<br/>(unmasked mobile + Notes >= 10 chars)"]

    D --> E["3. CCE Logs Outbound Call<br/>(unmasked mobile + Notes >= 10 chars)"]
    E --> E1{"Outcome / Sub-Outcome"}
    E1 -- "Wrong Number" --> T1["status = 'invalid' (Terminal)"]
    E1 -- "Not Interested" --> T2["status = 'not_interested' (Terminal)"]
    E1 -- "No Answer / Busy / Follow-up" --> E2["status = 'follow_up'<br/>(optional next follow-up IST)"]
    E1 -- "Interested" --> E3["status = 'interested'"]
    E1 -- "Site Visit Requested" --> E4["status = 'interested'<br/>Notify CCM for Sales Handoff"]

    E3 --> F["4. Transfer to Sales Queue<br/>(by Call Center Manager or Super Admin)<br/>queue = 'sales'"]
    E4 --> F

    F --> G["5. Sales Manager & Sales Executive<br/>Approve/Assign Site Visit -> 'completed'<br/>SE marks 'ready_for_booking'"]
    G --> H["6. SE Creates Booking<br/>status = 'pending'<br/>(Builder Action Deadline starts)"]

    H --> I["7. Builder Confirms Booking<br/>status = 'builder_confirmed'"]
    I --> J["8. Sales Manager / Admin CRM Verification<br/>status = 'confirmed'<br/>unit.status = 'booked'<br/>lead.status = 'booking_verified'"]

    J --> K["9. Auto Commission Generator<br/>(generateCommissionsForConfirmedBooking)"]
    K --> L["Builder Commission Receivable<br/>(builder_commissions)"]
    K --> M{"Lead has source_partner_id?"}
    M -- "No (Direct Lead)" --> M1["Partner Commission SKIPPED<br/>Edno keeps 100% of Builder Commission"]
    M -- "Yes (Partner Referral)" --> N["Partner Commission Calculated<br/>(partner_commissions)"]
    L --> O["Revenue Recognized:<br/>Net Revenue = Builder Received - Partner Payout"]
    N --> O
```

---

## 2. Stage-by-Stage Role & Status Matrix

| Stage                    | Actor / Role                                         | Portal Route                                                          | Primary DB Changes                                                                                                                        | Next Status                                               |
| :----------------------- | :--------------------------------------------------- | :-------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------- |
| **1. Lead Creation**     | Customer (OTP) / Partner / Admin                     | `/`                                                                   | `leads`, `customers`, `lead_status_history`, optional `site_visits` (`requested`)                                                         | `new` (`call_center` pool)                                |
| **2. Pick from Pool**    | Call Center Executive (`call_center_executive` · System Role, Multi-City) | `/crm/cc-executive/leads` → **Lead Pool** tab                         | `leads` (`FOR UPDATE`), `lead_assignments` (`pool_claim`), `lead_status_history`, `audit_logs`                                            | `assigned` (30m SLA)                                      |
| **3. Qualify Call**      | Call Center Executive (`call_center_executive` · System Role, Multi-City) | `/crm/cc-executive/leads` → **Call**                                  | `communications`, `leads`, `lead_status_history`, `lead_followups`, `notifications`                                                       | `interested` / `follow_up` / `not_interested` / `invalid` |
| **4. Transfer to Sales** | CC Manager (`call_center_manager` · System Role, Multi-City) or Super Admin | `/crm/cc-manager/leads` or `/super-admin/leads`                       | `leads` (`assignment_queue = 'sales'`), `lead_assignments`, `notifications`                                                               | `sales` queue                                             |
| **5. Site Visit**        | Sales Manager (approve) → Sales Executive (complete) | `/crm/sales-manager/site-visits` → `/crm/sales-executive/site-visits` | `site_visits` (`requested` → scheduled → `completed`), `site_visit_status_history`                                                        | `site_visit_completed`                                    |
| **6. Ready for Booking** | Sales Executive (`sales_executive`)                  | `/crm/sales-executive/leads` → **Call** / **Status**                  | `leads.status = 'ready_for_booking'`, `lead_status_history`                                                                               | `ready_for_booking`                                       |
| **7. Create Booking**    | Sales Executive                                      | `/crm/sales-executive/leads` → **Book**                               | `bookings` (`status = 'pending'`), `booking_status_history`                                                                               | `pending`                                                 |
| **8. Builder Confirm**   | Builder (`builder`)                                  | `/builder/bookings`                                                   | `bookings` (`builder_confirmed_at`, `builder_confirmed_by`)                                                                               | `builder_confirmed`                                       |
| **9. CRM Verify**        | Sales Manager / City Admin / Super Admin             | `/crm/sales-manager/bookings`                                         | `bookings` (`confirmed`), `units` (`booked`), `leads` (`booking_verified`), **`builder_commissions`**, optional **`partner_commissions`** | `confirmed`                                               |

---

## 3. Sequence Diagram — Dual Verification & Commission Trigger

```mermaid
sequenceDiagram
    participant SE as Sales Executive
    participant API as Fastify API
    participant DB as PostgreSQL
    participant BLD as Builder Portal
    participant SM as Sales Manager
    participant CG as Commission Generator

    SE->>API: POST /crm/sales-executive/leads/:id/bookings
    API->>DB: INSERT bookings (status = 'pending')
    API-->>SE: 201 Created (BOOK-2026-XXXX)

    BLD->>API: POST /builder/bookings/:id/confirm
    API->>DB: UPDATE bookings SET status = 'builder_confirmed'
    API->>DB: INSERT booking_status_history & audit_logs
    API-->>BLD: 200 OK (Notifies City/Super Admins)

    SM->>API: POST /crm/sales-manager/bookings/:id/verify
    API->>DB: BEGIN TRANSACTION
    API->>DB: UPDATE bookings SET status = 'confirmed', crm_verified_at = NOW()
    API->>DB: UPDATE units SET status = 'booked'
    API->>DB: UPDATE leads SET status = 'booking_verified'
    API->>CG: generateCommissionsForConfirmedBooking(trx, { bookingId, entryBy })
    CG->>DB: INSERT builder_commissions (idempotent, receivable, pending)
    alt lead.source_partner_id IS NOT NULL
        CG->>DB: Lookup active commission_rules & commission_slabs
        CG->>DB: INSERT partner_commissions (idempotent, calculated)
    else Direct Lead (no partner)
        CG-->>API: Skip partner_commissions
    end
    API->>DB: COMMIT
    API-->>SM: 200 OK (Booking confirmed + commissions created)
```

---

## 4. Builder Commission Flow (Platform Receivable)

Triggered inside the same database transaction when a booking transitions to **`confirmed`** via:
- `apps/api/src/modules/sales-manager-bookings/sales-manager-bookings.routes.ts` (`POST /:id/verify`)
- `apps/api/src/modules/bookings/bookings.routes.ts` (`handleCrmVerify` / `nextStatus === 'confirmed'`)
- `apps/api/src/modules/crm-workspace/crm-workspace.service.ts` (`nextStatus === 'confirmed'`)

Implemented in: `apps/api/src/modules/bookings/booking-commission-generator.ts`

```mermaid
flowchart LR
    B["Confirmed Booking<br/>(bookings.id)"] --> CHK{"Row already in<br/>builder_commissions?"}
    CHK -- "Yes" --> SKIP["Reuse existing ID<br/>(Idempotent - no duplicate)"]
    CHK -- "No" --> BASE["Base Amount Snapshot:<br/>agreement_value > 0 ? agreement_value : total_value"]
    BASE --> PCT["Rate Percent:<br/>projects.builder_commission_percent ?? 0"]
    PCT --> CALC["Expected Receivable:<br/>round2(base * pct / 100)"]
    CALC --> INS["INSERT builder_commissions<br/>type = 'receivable'<br/>status = 'pending'<br/>received_amount = 0<br/>tds_deducted = 0"]
    INS --> REC["Finance collects payment from Builder:<br/>received_amount, received_date, tds_deducted<br/>status -> 'partial' / 'received'"]
```

### Builder Commission Formula

$$\text{base\_amount\_snapshot} = \begin{cases} \text{agreement\_value} & \text{if } \text{agreement\_value} > 0 \\ \text{total\_value} & \text{otherwise} \end{cases}$$

$$\text{expected\_amount} = \text{round}_2\!\left(\frac{\text{base\_amount\_snapshot} \times \text{builder\_commission\_percent}}{100}\right)$$

> **Important Note:** If `projects.builder_commission_percent` is `NULL` when a booking is confirmed (as with `Greeen Building` for `BOOK-2026-0001`), the row is still created with `expected_amount = 0.00` and a note indicating the percentage was not configured yet. Always configure `builder_commission_percent` on each project before confirming bookings.

---

## 5. Partner Commission Flow (Channel Partner Payout)

Runs **immediately after** the `builder_commissions` step inside the same transaction, **only if `leads.source_partner_id` is NOT NULL**.

```mermaid
flowchart TD
    S["lead.source_partner_id != NULL?"] -- "No (Direct Lead)" --> X["Skip partner_commissions<br/>100% of Builder Commission stays with Edno Realty"]
    S -- "Yes (Partner Referred)" --> D{"Row already in<br/>partner_commissions?"}
    D -- "Yes" --> Reuse["Reuse existing ID (Idempotent)"]
    D -- "No" --> R["Find Active commission_rules for project_id<br/>effective_from <= booking_date <= effective_to<br/>Prefer exact partner_category over 'any'"]
    R --> RF{"Rule found?"}
    RF -- "No" --> L1["Log info & skip safely<br/>(Booking confirmation still succeeds)"]
    RF -- "Yes" --> SL["Load matching commission_slabs<br/>(ordered by min_units ASC)"]
    SL --> SF{"Slab found?"}
    SF -- "No" --> L2["Log info & skip safely"]
    SF -- "Yes" --> BS["Pick Commission Base:<br/>• total_value<br/>• custom_commission_base<br/>• agreement_value (default, fallback total_value)"]
    BS --> C["Calculate:<br/>base_commission = base * rate_percent / 100<br/>flat_bonus = slab.flat_bonus_amount<br/>extra_rate_bonus = base * extra_rate_percent / 100<br/>total_amount = base_commission + flat_bonus + extra_rate_bonus"]
    C --> INSP["INSERT partner_commissions<br/>linked to builder_commission_id<br/>status = 'calculated'<br/>calculation_snapshot = JSONB"]
    INSP --> PAY["After builder funds received:<br/>calculated -> payable -> paid"]
```

### Partner Commission Formulas

$$\text{base\_commission\_amount} = \text{round}_2\!\left(\frac{\text{partner\_base\_amount} \times \text{rate\_percent}}{100}\right)$$

$$\text{extra\_rate\_bonus\_amount} = \text{round}_2\!\left(\frac{\text{partner\_base\_amount} \times \text{extra\_rate\_percent}}{100}\right)$$

$$\text{bonus\_amount} = \text{round}_2(\text{flat\_bonus\_amount} + \text{extra\_rate\_bonus\_amount})$$

$$\text{total\_amount} = \text{round}_2(\text{base\_commission\_amount} + \text{bonus\_amount})$$

---

## 6. How Booking Connects to Revenue (Entity Relationship)

```mermaid
erDiagram
    PROJECTS ||--o{ BOOKINGS : "has"
    PROJECTS ||--o{ COMMISSION_RULES : "defines"
    COMMISSION_RULES ||--o{ COMMISSION_SLABS : "has tiers"
    LEADS ||--o| BOOKINGS : "converts to"
    PARTNERS ||--o{ LEADS : "refers (source_partner_id)"
    UNITS ||--o| BOOKINGS : "locked as booked"
    BOOKINGS ||--o| BUILDER_COMMISSIONS : "generates receivable"
    BUILDER_COMMISSIONS ||--o{ PARTNER_COMMISSIONS : "funds payout"
    PARTNERS ||--o{ PARTNER_COMMISSIONS : "earns"
```

### Platform Net Revenue Formula

$$\text{Gross Revenue (Expected)} = \sum \text{builder\_commissions.expected\_amount}$$

$$\text{Gross Revenue (Collected)} = \sum \text{builder\_commissions.received\_amount}$$

$$\text{Partner Payout Obligation} = \sum \text{partner\_commissions.total\_amount}$$

$$\text{Edno Realty Net Revenue} = \text{Builder Commission Received} - \text{Partner Commission Paid}$$

---

## 7. Worked Examples

### Example A — Direct Customer Portal Booking (`source_partner_id = NULL`)
- **Total Value:** ₹45,00,000
- **Agreement Value:** ₹40,00,000
- **Project `builder_commission_percent`:** `3%`
- **Builder Commission (`builder_commissions`):** `₹40,00,000 × 3% = ₹1,20,000` (Receivable from Builder)
- **Partner Commission (`partner_commissions`):** *Not created* (`₹0`)
- **Edno Realty Net Revenue:** **`₹1,20,000`** *(100% retained)*

### Example B — Partner-Referred Booking (`source_partner_id` set)
- **Total Value:** ₹45,00,000
- **Agreement Value:** ₹40,00,000
- **Project `builder_commission_percent`:** `3%`
- **Active Partner Rule:** base = `agreement_value`, `rate_percent = 1.5%`, `flat_bonus = ₹10,000`, `extra_rate_percent = 0.25%`
- **Builder Commission (`builder_commissions`):** `₹40,00,000 × 3% = ₹1,20,000`
- **Partner Commission (`partner_commissions`):**
  - Base commission: `₹40,00,000 × 1.5% = ₹60,000`
  - Extra rate bonus: `₹40,00,000 × 0.25% = ₹10,000`
  - Flat bonus: `₹10,000`
  - Total partner payout: `₹60,000 + ₹10,000 + ₹10,000 = ₹80,000`
- **Edno Realty Net Revenue:** `₹1,20,000 − ₹80,000` = **`₹40,000`**

---

## 8. Where Each Role Views Commissions

| Role            | Portal URL                                 | What They See                                                    |
| :-------------- | :----------------------------------------- | :--------------------------------------------------------------- |
| **Super Admin** | `/super-admin/finance/builder-commissions` | All builder receivables across all cities & projects             |
| **Super Admin** | `/super-admin/commission-rules`            | Manage `commission_rules` and `commission_slabs`                 |
| **City Admin**  | `/city-admin/commissions`                  | City-scoped builder & partner commission tracking                |
| **Builder**     | `/builder/commissions`                     | Commission payables owed to Edno Realty for their projects       |
| **Partner**     | `/partner/commissions`                     | Their own earned commissions (`calculated` / `payable` / `paid`) |
