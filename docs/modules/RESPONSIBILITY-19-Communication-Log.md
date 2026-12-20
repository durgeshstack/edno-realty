# RESPONSIBILITY #19 — Communication Log (Super Admin Read-Only Oversight)

**Sequence:** #19  
**Role:** Super Admin (full read + export) + City Admin (own city read) + Managers (team read)  
**Depends on:** #1 Auth, #4 Roles & Permissions, #15 Audit Logs, #16 Settings & Configuration (channel integrations), #17 Leads Management  
**Blocks:** Compliance dispute trail, embedded communication tabs in Leads (#17) and Invoice email tracking (#20)

---

## 1. OVERVIEW

Communication Log platform par hone wale sabhi customer/partner/builder communications — **Call, WhatsApp, SMS, aur Email** — ka centralized, read-only compliance aur dispute trail hai. Super Admin har channel ke messages, delivery statuses, call durations, aur cloud-calling recordings review kar sakta hai aur channel integration settings (#16) par directly jump kar sakta hai.

**Core principle:** Communications **system aur integrations dwara create** hoti hain. Super Admin panel strictly **read-only oversight + Excel export + Channel Settings link** provide karta hai.

---

## 2. PREREQUISITES

Before implementing this responsibility:

- [ ] #1 Auth complete
- [ ] #4 Roles & Permissions complete — `communication.view`, `communication.export` seeded
- [ ] #15 Audit Logs complete (export logging + sensitive read logging for call recordings)
- [ ] #16 Settings & Configuration complete (`integrations.email_*`, `integrations.sms_*`, `integrations.whatsapp_*`, `integrations.calling_*` at `/admin/settings/integrations`)
- [ ] Phase 1 `communications` table exists (from migration `20260101000023_create_leads_and_sales_tables.ts`)
- [ ] Signed URL generator ready for private S3 call recording playback

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Super Admin access | **Read-only oversight + Excel export** (no compose/send/delete in this screen) |
| D-2 | Channels supported | **4 channels:** `call`, `whatsapp`, `sms`, `email` |
| D-3 | Directions | `inbound` \| `outbound` |
| D-4 | Polymorphic entity links | `entity_type` (`lead`, `customer`, `booking`, `partner`, `builder`, `invoice`) + `entity_id` |
| D-5 | Recording playback | Private **signed URL** (short TTL, e.g., 15 min) via HTML5 `<audio>` player; playback/access audit logged |
| D-6 | Sensitive masking | OTP codes, reset tokens, and temporary passwords in email/SMS content **must be redacted** (`***REDACTED***`) before persistence and on API read |
| D-7 | Pagination & sorting | **20 per page**, default sort `created_at DESC` |
| D-8 | Export format | **Excel (`.xlsx`) only**, audit logged; strips raw recording URLs if outside authorized scope |
| D-9 | Channel configuration | Link directly to **`/admin/settings/integrations`** (reuses [RESPONSIBILITY-16-Settings-Configuration.md](./RESPONSIBILITY-16-Settings-Configuration.md)) |
| D-10 | Timezone | Stored UTC (`TIMESTAMPTZ`), displayed IST (`Asia/Kolkata`) |

---

## 4. SCOPE

### ✅ IN SCOPE (Phase 1)

- Communication log list page (`/admin/communications`) with channel KPI strip, filters, and 20/page pagination
- Communication detail modal (or drawer) displaying full content (sanitized), direction, delivery status, provider reference ID, duration, linked entity drill-down, and timestamp
- Inline call recording audio player when `recording_url` is present (fetches short-lived signed URL)
- Filters: date range, channel, direction, employee (`user_id`), customer/entity (`entity_type` + `entity_id`), delivery status
- Quick link button: `[Channel Settings →]` pointing to `/admin/settings/integrations`
- Channel stats endpoint (today's volume & failure count by channel)
- Excel export (`.xlsx`) respecting active filters + role scope

### ❌ OUT OF SCOPE (Phase 1)

- Composing / replying to WhatsApp, SMS, or Email from the oversight screen
- Editing or deleting historical communication records (append-only compliance log)
- AI call transcription / sentiment analysis — Phase 2
- Bulk audio recording ZIP download — Phase 2

---

## 5. DATABASE SCHEMA

### Existing Table (from migration `20260101000023_create_leads_and_sales_tables.ts`)

Already provisioned — **do not recreate**:
`communications` (`id`, `entity_type`, `entity_id`, `channel`, `direction`, `content`, `provider_ref`, `duration`, `recording_url`, `status`, `user_id`, `created_at`)

### Schema Hardening Migration (Recommended Additions)

```sql
ALTER TABLE communications
  ADD COLUMN IF NOT EXISTS city_id           BIGINT REFERENCES cities(id),
  ADD COLUMN IF NOT EXISTS recipient         VARCHAR(200),
  ADD COLUMN IF NOT EXISTS subject           VARCHAR(255),
  ADD COLUMN IF NOT EXISTS failure_reason    TEXT,
  ADD COLUMN IF NOT EXISTS is_redacted       BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS metadata          JSONB;

ALTER TABLE communications DROP CONSTRAINT IF EXISTS chk_comm_channel;
ALTER TABLE communications ADD CONSTRAINT chk_comm_channel
  CHECK (channel IN ('call', 'whatsapp', 'sms', 'email'));

ALTER TABLE communications DROP CONSTRAINT IF EXISTS chk_comm_direction;
ALTER TABLE communications ADD CONSTRAINT chk_comm_direction
  CHECK (direction IN ('inbound', 'outbound'));

ALTER TABLE communications DROP CONSTRAINT IF EXISTS chk_comm_entity_type;
ALTER TABLE communications ADD CONSTRAINT chk_comm_entity_type
  CHECK (entity_type IN ('lead', 'customer', 'booking', 'partner', 'builder', 'invoice'));

ALTER TABLE communications DROP CONSTRAINT IF EXISTS chk_comm_status;
ALTER TABLE communications ADD CONSTRAINT chk_comm_status
  CHECK (status IS NULL OR status IN ('queued', 'sent', 'delivered', 'completed', 'failed', 'missed', 'busy', 'no_answer'));

CREATE INDEX IF NOT EXISTS idx_comm_user_created
  ON communications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_comm_city_created
  ON communications (city_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_comm_channel_status
  ON communications (channel, status, created_at DESC);

-- Compliance: prevent updates/deletes on historical communication logs
CREATE OR REPLACE FUNCTION forbid_communication_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'communications log is append-only and cannot be modified or deleted.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_forbid_comm_mutation ON communications;
CREATE TRIGGER trg_forbid_comm_mutation
  BEFORE UPDATE OR DELETE ON communications
  FOR EACH ROW EXECUTE FUNCTION forbid_communication_mutation();
```

---

## 6. API ENDPOINTS

All endpoints require Bearer JWT auth and apply RBAC scoping.

| # | Method | Endpoint | Permission | Purpose |
|---|---|---|---|---|
| 1 | `GET` | `/api/communications` | `communication.view` | Paginated communication log with filters |
| 2 | `GET` | `/api/communications/stats` | `communication.view` | Volume & failure counts by channel (today + selected range) |
| 3 | `GET` | `/api/communications/export` | `communication.export` | Export filtered log to Excel (`.xlsx`) |
| 4 | `GET` | `/api/communications/:id` | `communication.view` | Detail with sanitized content & signed recording URL |

---

## 7. API DETAILS

### 7.1 `GET /api/communications` — List Communications

**Query params:**
```text
?from=2026-12-01
&to=2026-12-31
&channel=call,whatsapp,sms,email
&direction=outbound
&status=completed,failed
&user_id=18
&entity_type=lead
&entity_id=4501
&city_id=1
&search=9876543210              (recipient, subject, provider_ref)
&page=1
&limit=20                       (default 20, max 100)
```

**Response (`200 OK`):**
```json
{
  "data": [
    {
      "id": 7710,
      "entity_type": "lead",
      "entity_id": 4501,
      "entity_label": "LEAD04501 — Rohan Verma",
      "channel": "call",
      "direction": "outbound",
      "recipient": "9876543210",
      "subject": null,
      "content_preview": "Discussed 3 BHK availability and confirmed site visit...",
      "provider_ref": "EXOTEL-8841209",
      "duration": 245,
      "has_recording": true,
      "status": "completed",
      "user": { "id": 18, "name": "Priya Singh", "role_slug": "call_center_executive" },
      "created_at": "2026-12-10T10:22:00Z"
    }
  ],
  "pagination": { "current_page": 1, "per_page": 20, "total": 12450, "total_pages": 623 }
}
```

### 7.2 `GET /api/communications/:id` — Detail

**Response (`200 OK`):**
```json
{
  "id": 7710,
  "entity_type": "lead",
  "entity_id": 4501,
  "entity_label": "LEAD04501 — Rohan Verma",
  "channel": "call",
  "direction": "outbound",
  "recipient": "9876543210",
  "subject": null,
  "content": "Discussed 3 BHK availability and confirmed site visit for Saturday 11:00 AM.",
  "is_redacted": false,
  "provider_ref": "EXOTEL-8841209",
  "duration": 245,
  "recording_url": "https://s3.ap-south-1.amazonaws.com/edno-media/recordings/7710.mp3?X-Amz-Expires=900&X-Amz-Signature=...",
  "recording_url_expires_in_seconds": 900,
  "status": "completed",
  "failure_reason": null,
  "user": { "id": 18, "name": "Priya Singh", "role_slug": "call_center_executive" },
  "city": { "id": 1, "name": "Jaipur" },
  "metadata": { "provider": "exotel", "ring_duration": 14 },
  "created_at": "2026-12-10T10:22:00Z"
}
```

> Accessing a record with `recording_url` logs a sensitive read audit event via `logSensitiveRead()` (`entity_type = 'communication_recording'`).

### 7.3 `GET /api/communications/stats` — By Channel (Today)

**Response (`200 OK`):**
```json
{
  "today": {
    "total": 428,
    "failed": 6,
    "by_channel": {
      "call":     { "total": 185, "completed": 142, "failed": 2, "avg_duration_seconds": 198 },
      "whatsapp": { "total": 120, "delivered": 116, "failed": 1 },
      "sms":      { "total": 78,  "delivered": 75,  "failed": 2 },
      "email":    { "total": 45,  "sent": 44,       "failed": 1 }
    }
  }
}
```

### 7.4 `GET /api/communications/export` — Excel Export

Columns: `Timestamp (IST)`, `Channel`, `Direction`, `Entity Type`, `Entity`, `Recipient`, `Subject`, `Employee`, `Duration (s)`, `Status`, `Provider Ref`, `Failure Reason`, `Content (Redacted)`. Filename: `Communication-Log_YYYY-MM-DD.xlsx`. Hard cap: 100,000 rows. Audit logged (`entity_type = 'export'`).

---

## 8. FRONTEND SCREENS

### Screen 1: Communication Log Page (`/admin/communications`)

```text
┌───────────────────────────────────────────────────────────────────────────┐
│  Communication Log             [Channel Settings →]  [Export Excel]       │
├───────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌──────────────────┐  │
│  │ Calls Today  │ │  WhatsApp    │ │     SMS      │ │   Email (Sent)   │  │
│  │ 185 (2 fail) │ │ 120 (1 fail) │ │ 78 (2 fail)  │ │   45 (1 fail)    │  │
│  └──────────────┘ └──────────────┘ └──────────────┘ └──────────────────┘  │
├───────────────────────────────────────────────────────────────────────────┤
│  [Search recipient/ref__] [Date Range ▾] [Channel ▾] [Direction ▾]        │
│  [Status ▾] [Employee ▾] [Entity Type ▾] [City ▾]         [Clear Filters] │
├───────────────────────────────────────────────────────────────────────────┤
│  Time (IST)   │ Channel  │ Dir │ Entity        │ Employee    │ Status     │
│  ─────────────┼──────────┼─────┼───────────────┼─────────────┼────────────│
│  20 Dec 15:52 │ Call 🎙  │ OUT │ LEAD04501 →   │ Priya Singh │ Completed  │
│               │ 4m 05s   │     │ Rohan Verma   │             │ [View]     │
│  ─────────────┼──────────┼─────┼───────────────┼─────────────┼────────────│
│  20 Dec 15:40 │ Email    │ OUT │ INV-2026-0301 │ System      │ Sent       │
│               │ Invoice  │     │ Sunrise Bldrs │             │ [View]     │
├───────────────────────────────────────────────────────────────────────────┤
│  ◀  1  2  ...  623  ▶      Showing 1–20 of 12,450 communications          │
└───────────────────────────────────────────────────────────────────────────┘
```

### Screen 2: Communication Detail Modal (with Recording Player)

```text
┌──────────────────────────────────────────────────────────┐
│  Call Detail · OUTBOUND · COMPLETED                  ✕   │
├──────────────────────────────────────────────────────────┤
│  Entity:    LEAD04501 — Rohan Verma [Open Lead →]        │
│  Employee:  Priya Singh (Call Center Executive)          │
│  Recipient: 9876543210 · Provider Ref: EXOTEL-8841209    │
│  Duration:  4m 05s · Time: 10 Dec 2026, 03:52 PM IST     │
├──────────────────────────────────────────────────────────┤
│  CALL RECORDING (link expires in 15 min)                 │
│  [▶ ━━━━━━━━━━━━──────────  01:12 / 04:05  🔊]           │
├──────────────────────────────────────────────────────────┤
│  Notes / Transcript Summary:                             │
│  Discussed 3 BHK availability and confirmed site visit.  │
├──────────────────────────────────────────────────────────┤
│                                                [Close]   │
└──────────────────────────────────────────────────────────┘
```

---

## 9. BUSINESS RULES

| # | Rule | Enforcement |
|---|---|---|
| BR-1 | `communications` is strictly **append-only** — no update/delete allowed | DB trigger `trg_forbid_comm_mutation` |
| BR-2 | OTPs, reset tokens, and plaintext secrets redacted before display/export | Redaction helper + `is_redacted` flag |
| BR-3 | Call recording URLs served exclusively as short-lived signed URLs (15 min TTL) | Backend S3 presigner |
| BR-4 | Accessing a call recording logs a sensitive read audit entry | `logSensitiveRead()` |
| BR-5 | City Admin scoped to assigned cities; Super Admin sees all | Repository query scoping |
| BR-6 | `[Channel Settings →]` navigates to `/admin/settings/integrations` (#16) | Frontend route link |
| BR-7 | Pagination default 20/page, max 100 | Zod validation |
| BR-8 | Excel export capped at 100,000 rows and audit logged | Query count pre-check + `logAudit()` |
| BR-9 | Entity drill-down links encode numeric IDs (`encodeRouteId`) | Next.js routing convention |
| BR-10 | All timestamps displayed in IST (`Asia/Kolkata`) | Frontend formatter |

---

## 10. AUDIT LOG EVENTS

| Event | `entity_type` | `action` | Logged Data |
|---|---|---|---|
| Call recording URL accessed | `communication_recording` | `sensitive_read` | `communication_id`, `channel`, `entity_type`, `entity_id` |
| Communication log exported | `export` | `export` | `report_type: 'communications'`, filters, `row_count` |
| List / non-recording detail viewed | ❌ | — | Not logged |

---

## 11. UI STATES

- **Loading:** 4 channel stat card skeletons + 20-row table skeleton + audio loading indicator.
- **Empty (no logs yet):** "No communications logged yet" + CTA link `[Configure Channels →]`.
- **Empty (filtered):** "No communications match your filters" + `[Clear Filters]`.
- **Error:** Inline table banner / modal error if signed recording URL expires (includes `[Reload Audio]`).

---

## 12. ACCEPTANCE CRITERIA

- [ ] List loads with 20/page pagination and newest-first ordering across all 4 channels (`call`, `whatsapp`, `sms`, `email`)
- [ ] All 7 filters work together: date range, channel, direction, status, employee, entity type/id, city
- [ ] Channel KPI strip accurately displays today's total and failed counts per channel
- [ ] Detail modal renders full sanitized content, provider reference, failure reason (when failed), and linked entity drill-down
- [ ] Call recording HTML5 audio player streams via short-lived signed URL and handles expired-URL reload
- [ ] Sensitive content (OTPs / tokens) is redacted on read and in exports
- [ ] Accessing a call recording writes a `sensitive_read` entry to `audit_logs`
- [ ] `[Channel Settings →]` navigates directly to `/admin/settings/integrations` (#16)
- [ ] DB trigger blocks `UPDATE` and `DELETE` on `communications`
- [ ] City Admin cannot read out-of-city records (HTTP 403)
- [ ] Excel export applies filters + RBAC scope, enforces 100k row cap, and logs to `audit_logs`
- [ ] Loading, empty, filtered-empty, and error/retry states render properly across desktop and tablet

---

## 13. IMPLEMENTATION CHECKLIST

### Backend (`apps/api/src/modules/communications/`)
- [ ] Hardening migration (`city_id`, `recipient`, `subject`, `failure_reason`, `is_redacted`, `metadata`, CHECK constraints, indexes, `trg_forbid_comm_mutation`)
- [ ] Shared types & redaction helper + Zod schemas (`communications.ts`)
- [ ] Read/stats/detail (with S3 signed recording URL)/export service & repository
- [ ] Fastify routes mounted under `/api/communications` (`communication.view`, `communication.export`)
- [ ] Unit + integration tests (OTP redaction, immutable trigger, signed URL TTL, recording `sensitive_read` audit, city scoping)

### Frontend (`apps/web/src/features/communications/`)
- [ ] App Router page: `/admin/communications`
- [ ] `CommunicationLogPage`, `CommunicationDetailModal`, `AudioRecordingPlayer`
- [ ] Sidebar links added under **Communication** (`Communication Log`, `Channel Settings`) — see [RESPONSIBILITY-02-SuperAdmin-Dashboard.md](./RESPONSIBILITY-02-SuperAdmin-Dashboard.md)

---

## 14. OPEN QUESTIONS

None — all Phase 1 requirements are confirmed.

**Estimated effort:** 2–3 days (backend + frontend).

---

END OF RESPONSIBILITY #19
