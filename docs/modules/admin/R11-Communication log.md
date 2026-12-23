# RESPONSIBILITY-CA-11 — Communication Log (City Admin)

**Sequence:** CA-11 (City Admin #11)  
**Role:** City Admin (view only)  
**Depends on:** #1 Auth, #3 Cities, CA-03 Leads Management, CA-05 Booking Verification, CA-06 Customers Management, #19 Communication Log (Super Admin)  
**Blocks:** No new operations — compliance + dispute trail visibility

---

## 1. OVERVIEW

City Admin apne city ki **all communications** ko **view** kar sakta hai — read-only. Calls, SMS, WhatsApp, Email — sab channels. Compliance + dispute trail ke liye. Calls ka recording playback bhi possible (if URL exists).

**Core principle:**
- **View only** — no send, no configure
- **Auto-scoped to own city** (via lead's `city_id` OR booking's project's `city_id` OR customer's `city_id`)
- **All channels visible** — call, WhatsApp, SMS, email
- **Call recordings** — playback (if URL exists)
- **Entity context** — lead / customer / booking
- **Employee attribution** — who made the communication
- **Compliance trail** — no deletion, no modification

**What City Admin does:**
- View all communications (own city)
- View communication detail (content, duration, recording URL, provider ref)
- Play call recordings (if URL exists)
- Filter by date, channel, direction, employee, customer, entity
- View stats (by channel, today, employee-wise)
- Excel export

**What City Admin does NOT do:**
- Send communications (Sales Exec / CC Exec / system)
- Configure channels (Super Admin — #16)
- Delete communications (immutable)
- Edit communication content (immutable)
- View other cities' communications

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city active
- [ ] CA-03 Leads Management complete — leads exist in own city
- [ ] CA-05 Booking Verification complete — bookings exist
- [ ] CA-06 Customers Management complete — customers exist
- [ ] #19 Communication Log (Super Admin) complete — schema + base endpoints
- [ ] Phase 1 base tables: `communications`, `leads`, `customers`, `bookings`, `users`, `projects`
- [ ] `communications` table exists with: `id`, `entity_type`, `entity_id`, `channel`, `direction`, `content`, `provider_ref`, `duration`, `recording_url`, `status`, `user_id`, `created_at`
- [ ] Cloud calling / WhatsApp / SMS / Email integrations configured (via #16 settings)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Access type | **View only** — no send/configure/delete |
| D-2 | Data scope | **Auto-filtered to own city** (via entity's city_id) |
| D-3 | Channels | **All** — call, WhatsApp, SMS, email |
| D-4 | Directions | **Both** — inbound, outbound |
| D-5 | Recording playback | **Yes** — if URL exists |
| D-6 | Entity context | **Full** — lead / customer / booking link |
| D-7 | Employee attribution | **Full** — who made the communication |
| D-8 | Filters | Date range, channel, direction, employee, customer, entity |
| D-9 | Pagination | **20/page**, newest first |
| D-10 | Export | **Excel only** |
| D-11 | Stats | **Yes** — by channel, today, employee-wise |
| D-12 | Immutability | **Communications cannot be edited/deleted** |
| D-13 | PII masking | Mobile partial in list; full in detail |
| D-14 | Recording download | **Allowed** (if URL exists) — signed URL |
| D-15 | Audit log | **Views not logged**; exports logged |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Communication log list** (own city) — filter + pagination
- **Communication detail** — content, duration, recording URL, provider ref, entity context, employee
- **Call recording playback** — inline audio player (if URL exists)
- **Call recording download** — signed URL (5 min expiry)
- **Filters** — date range, channel, direction, employee, customer, entity, status
- **Stats** — by channel, today, employee-wise
- **Excel export**
- **Entity drill-down** — lead / customer / booking link
- **Employee drill-down** — employee link
- **Audit log** (exports only)

### ❌ OUT OF SCOPE

- **Send communications** — CC Exec / Sales Exec / system only
- **Configure channels** — Super Admin (#16)
- **Delete communications** — immutable (no DELETE endpoint)
- **Edit communication content** — immutable (no PATCH endpoint)
- **Cross-city access** — blocked
- **Bulk actions** — Phase 1
- **AI call transcription** — Phase 3
- **Sentiment analysis** — Phase 3

---

## 5. COMMUNICATION CHANNELS

| Channel | Direction | Fields | Notes |
|---|---|---|---|
| `call` | inbound / outbound | content, duration, recording_url, provider_ref | Cloud calling (Exotel/Twilio) |
| `whatsapp` | inbound / outbound | content, provider_ref, status | WhatsApp Business API |
| `sms` | outbound | content, provider_ref, status | SMS gateway (MSG91) |
| `email` | outbound | content, provider_ref, status | SMTP/SES |

### Entity Types

| Entity Type | Context |
|---|---|
| `lead` | Communication on a lead (call to customer, SMS to customer) |
| `customer` | Communication on a customer (post-booking follow-up) |
| `booking` | Communication on a booking (payment reminder, document request) |

### Statuses (delivery status)

| Status | Meaning |
|---|---|
| `initiated` | Started |
| `completed` | Completed successfully |
| `delivered` | Delivered (SMS/WhatsApp/Email) |
| `failed` | Failed to deliver |
| `busy` | Call busy |
| `no_answer` | Call no answer |
| `voicemail` | Call went to voicemail |

---

## 6. DATABASE SCHEMA

### Existing table (from #19 — no changes needed)

```sql
CREATE TABLE communications (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entity_type     VARCHAR(30) NOT NULL,           -- lead | customer | booking
    entity_id       BIGINT NOT NULL,
    channel         VARCHAR(20) NOT NULL,           -- call | whatsapp | sms | email
    direction       VARCHAR(10) NOT NULL,           -- inbound | outbound
    content         TEXT,
    provider_ref    VARCHAR(100),                   -- provider's reference
    duration        INT,                            -- seconds (for calls)
    recording_url   TEXT,                           -- S3 / provider URL (for calls)
    status          VARCHAR(20),                    -- initiated | completed | delivered | failed | busy | no_answer | voicemail
    user_id         BIGINT REFERENCES users(id),    -- who initiated (null for inbound/system)
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_comm_entity   ON communications(entity_type, entity_id);
CREATE INDEX idx_comm_channel  ON communications(channel);
CREATE INDEX idx_comm_created  ON communications(created_at DESC);
CREATE INDEX idx_comm_user     ON communications(user_id);
No schema changes needed.

City scoping query
Tricky part: communications has polymorphic entity_type + entity_id. City scoping depends on entity type.

Solution — UNION based on entity type:

sql
SELECT c.*
FROM communications c
WHERE (
  (c.entity_type = 'lead' AND c.entity_id IN (
    SELECT id FROM leads WHERE city_id = :currentUserCityId
  ))
  OR (c.entity_type = 'customer' AND c.entity_id IN (
    SELECT id FROM customers WHERE city_id = :currentUserCityId
  ))
  OR (c.entity_type = 'booking' AND c.entity_id IN (
    SELECT b.id FROM bookings b
    JOIN projects p ON p.id = b.project_id
    WHERE p.city_id = :currentUserCityId
  ))
)
ORDER BY c.created_at DESC
Alternative (faster): Denormalize city_id on communications table (add column, populate via trigger). Optional Phase 2 optimization.

Recommended approach (Phase 1): Use subqueries with indexes. If performance concern → add city_id column:

sql
-- Optional Phase 2 optimization
ALTER TABLE communications ADD COLUMN city_id BIGINT REFERENCES cities(id);
CREATE INDEX idx_comm_city ON communications(city_id);
7. API ENDPOINTS
7.1 Communication Log (City Admin)
#	Method	Endpoint	Purpose
1	GET	/api/city/communications	List (own city, filters + pagination)
2	GET	/api/city/communications/:id	Detail
3	GET	/api/city/communications/:id/recording	Get signed URL for recording
4	GET	/api/city/communications/export	Excel export
5	GET	/api/city/communications/stats	KPIs
7.2 Helper Endpoints (drill-down)
#	Method	Endpoint	Purpose
6	GET	/api/city/communications/entity/:entityType/:entityId	Communications for a specific entity
7	GET	/api/city/communications/employee/:userId	Communications by employee
Note: All endpoints are read-only GET. No POST/PATCH/DELETE for City Admin.

8. API DETAILS
8.1 GET /api/city/communications — Communication Log List
Query params:

text
?search=rahul                    (customer name/mobile, content snippet, provider_ref)
&channel=call|whatsapp|sms|email|all
&direction=inbound|outbound|all
&entity_type=lead|customer|booking|all
&entity_id=500                   (specific entity)
&user_id=15                      (employee who made communication — own city only)
&status=initiated|completed|delivered|failed|busy|no_answer|voicemail|all
&date_from=2026-12-01
&date_to=2026-12-31
&has_recording=true|false|all    (filter by recording availability)
&page=1&limit=20
&sort_by=created_at|duration|channel
&sort_order=desc                 (default: newest first)
Role scoping: Middleware auto-filters via entity's city_id (UNION query)

Response:

json
{
  "data": [
    {
      "id": 1000,
      "entity": {
        "type": "lead",
        "id": 500,
        "lead_code": "LEAD0500"
      },
      "customer": {
        "id": 250,
        "name": "Rahul Sharma",
        "mobile": "98765****0"
      },
      "channel": "call",
      "direction": "outbound",
      "content": "First call completed — customer interested in 2 BHK",
      "duration": 180,
      "duration_formatted": "3m 0s",
      "has_recording": true,
      "status": "completed",
      "user": {
        "id": 15,
        "name": "Amit Kumar",
        "role": "Sales Executive"
      },
      "provider_ref": "exotel-call-abc123",
      "created_at": "2026-12-05T10:10:00Z"
    },
    {
      "id": 1001,
      "entity": {
        "type": "customer",
        "id": 250,
        "customer_code": "CUST0250"
      },
      "customer": {
        "id": 250,
        "name": "Rahul Sharma",
        "mobile": "98765****0"
      },
      "channel": "whatsapp",
      "direction": "outbound",
      "content": "Sent project brochure + floor plan",
      "duration": null,
      "has_recording": false,
      "status": "delivered",
      "user": {
        "id": 15,
        "name": "Amit Kumar",
        "role": "Sales Executive"
      },
      "provider_ref": "wa-msg-xyz789",
      "created_at": "2026-12-06T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 156,
    "total_pages": 8
  },
  "filters": {
    "channel": "all",
    "direction": "all",
    "entity_type": "all",
    "date_from": "2026-12-01",
    "date_to": "2026-12-31"
  }
}
Note: customer.mobile is partially masked in list view. Full in detail.

8.2 GET /api/city/communications/:id — Detail
Response:

json
{
  "id": 1000,
  "entity": {
    "type": "lead",
    "id": 500,
    "lead_code": "LEAD0500",
    "status": "booking_verified",
    "view_link": "/admin/leads/500"
  },
  "customer": {
    "id": 250,
    "customer_code": "CUST0250",
    "name": "Rahul Sharma",
    "mobile": "9876543210",
    "email": "rahul@example.com",
    "view_link": "/admin/customers/250"
  },
  "channel": "call",
  "direction": "outbound",
  "content": "First call completed — customer interested in 2 BHK. Customer asked about parking details.",
  "duration": 180,
  "duration_formatted": "3m 0s",
  "has_recording": true,
  "recording_url": "https://s3.../call-1000.mp3",
  "recording_signed_url": "https://s3.../call-1000.mp3?X-Amz-Signature=...&expires=300",
  "recording_expires_in": 300,
  "provider_ref": "exotel-call-abc123",
  "status": "completed",
  "user": {
    "id": 15,
    "employee_code": "EMP0015",
    "name": "Amit Kumar",
    "role": "Sales Executive",
    "mobile": "9876543211",
    "email": "amit@company.com",
    "view_link": "/admin/employees/15"
  },
  "created_at": "2026-12-05T10:10:00Z",

  "actions_available": {
    "can_play_recording": true,
    "can_download_recording": true,
    "can_view_lead": true,
    "can_view_customer": true,
    "can_view_employee": true,
    "can_edit": false,
    "can_delete": false
  }
}
Note: recording_signed_url is generated server-side (5 min expiry). Client uses this for playback/download. recording_url is the raw S3 URL (not for direct access).

8.3 GET /api/city/communications/:id/recording — Get Recording (Signed URL)
Request: empty body

Validation:

Communication exists

City Admin scope

recording_url is not null

Response (200):

json
{
  "recording_signed_url": "https://s3.../call-1000.mp3?X-Amz-Signature=...&expires=300",
  "expires_in": 300,
  "file_name": "call-1000.mp3",
  "duration": 180
}
Errors:

404 — no recording available

403 — City Admin trying to access other city's communication

8.4 GET /api/city/communications/export — Excel
Query params: same as list

Response: Excel file download
Filename: Communications_Jaipur_2026-12-23.xlsx

Columns: ID, Date/Time, Channel, Direction, Entity, Customer Name, Customer Mobile, Content, Duration, Status, Employee, Provider Reference

8.5 GET /api/city/communications/stats — KPIs
Response:

json
{
  "city_id": 1,
  "today": {
    "total": 45,
    "calls": 25,
    "whatsapp": 12,
    "sms": 6,
    "email": 2
  },
  "this_month": {
    "total": 1560,
    "calls": 850,
    "whatsapp": 420,
    "sms": 220,
    "email": 70,
    "by_status": {
      "completed": 800,
      "delivered": 650,
      "failed": 60,
      "no_answer": 40,
      "busy": 10
    }
  },
  "by_employee": [
    {
      "user_id": 15,
      "name": "Amit Kumar",
      "role": "Sales Executive",
      "total": 350,
      "calls": 220,
      "whatsapp": 100,
      "sms": 25,
      "email": 5
    }
  ],
  "recordings_available": 850
}
8.6 GET /api/city/communications/entity/:entityType/:entityId — Entity Trail
Purpose: All communications for a specific lead / customer / booking

Query params: ?page=1&limit=20

Response:

json
{
  "entity_type": "lead",
  "entity_id": 500,
  "entity_label": "LEAD0500",
  "total_communications": 15,
  "data": [
    {
      "id": 1000,
      "channel": "call",
      "direction": "outbound",
      "content": "First call completed — customer interested in 2 BHK",
      "duration": 180,
      "has_recording": true,
      "status": "completed",
      "user": { "id": 15, "name": "Amit Kumar" },
      "created_at": "2026-12-05T10:10:00Z"
    }
  ],
  "pagination": { ... }
}
8.7 GET /api/city/communications/employee/:userId — Employee Communications
Purpose: All communications by a specific employee (own city)

Validation:

Employee must be in own city (internal role)

Response:

json
{
  "user_id": 15,
  "employee_code": "EMP0015",
  "name": "Amit Kumar",
  "role": "Sales Executive",
  "total_communications": 350,
  "data": [ ... ],
  "pagination": { ... }
}
9. FRONTEND SCREENS
9.1 Communication Log (Main)
URL: /admin/communications

text
┌──────────────────────────────────────────────────────────────┐
│  Communications · Jaipur                    [Export ▾]       │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Channel ▾] [Direction ▾] [Entity ▾]        │
│  [Employee ▾] [Date Range ▾] [Status ▾] [Recording ☐]       │
├──────────────────────────────────────────────────────────────┤
│  ┌─────────────┬──────────┬──────────┬─────────────┬────────┐│
│  │Date/Time    │Channel   │Entity    │Customer     │Employee││
│  ├─────────────┼──────────┼──────────┼─────────────┼────────┤│
│  │Dec 5 10:10  │📞 Call   │LEAD0500  │Rahul Sharma │Amit    ││
│  │Dec 6 10:00  │💬 WhatsApp│CUST0250 │Rahul Sharma │Amit    ││
│  │Dec 7 14:30  │✉️ Email  │BOOK0001  │Rahul Sharma │Priya   ││
│  │Dec 8 09:00  │📞 Call   │LEAD0501  │Priya Singh  │Amit    ││
│  └─────────────┴──────────┴──────────┴─────────────┴────────┘│
│                                                              │
│  ◀ 1 2 3 ... 8 ▶   Showing 1–20 of 156   20/page ▾        │
└──────────────────────────────────────────────────────────────┘
Channel icons:

📞 Call

💬 WhatsApp

✉️ SMS

📧 Email

Direction indicators:

⬆️ Outbound

⬇️ Inbound

Recording indicator:

🎵 icon if has_recording = true

Row click → detail modal (or detail page)

Info banner:

text
┌──────────────────────────────────────────────────────────┐
│  ℹ️ Communications are created by system integrations    │
│  (call platform, WhatsApp API, SMS, Email). Channel      │
│  configuration is managed by Super Admin.                 │
└──────────────────────────────────────────────────────────┘
9.2 Communication Detail Modal
text
┌──────────────────────────────────────────────────────┐
│  Communication · #1000                           ✕  │
├──────────────────────────────────────────────────────┤
│  CHANNEL & DIRECTION                                  │
│  📞 Call · ⬆️ Outbound                                │
│  Status: ✅ Completed                                  │
│  Duration: 3m 0s                                      │
│                                                       │
│  DATE & TIME                                          │
│  Dec 5, 2026 · 10:10 AM                               │
│                                                       │
│  ENTITY & CUSTOMER                                    │
│  Lead: LEAD0500 · Rahul Sharma · 9876543210          │
│  [View Lead →]  [View Customer →]                    │
│                                                       │
│  EMPLOYEE                                             │
│  Amit Kumar (Sales Executive)                         │
│  [View Employee →]                                    │
│                                                       │
│  CONTENT                                              │
│  ┌────────────────────────────────────────────────┐  │
│  │ First call completed — customer interested in  │  │
│  │ 2 BHK. Customer asked about parking details.   │  │
│  └────────────────────────────────────────────────┘  │
│                                                       │
│  RECORDING                                            │
│  ┌────────────────────────────────────────────────┐  │
│  │ ▶ ━━━━━━━━●━━━━━━━━━━ 3:00        [⬇️ Download]│  │
│  └────────────────────────────────────────────────┘  │
│                                                       │
│  PROVIDER REFERENCE                                   │
│  exotel-call-abc123                                   │
└──────────────────────────────────────────────────────┘
Features:

Inline audio player (if recording exists)

Download button (signed URL)

Entity drill-down links

Employee drill-down link

No edit/delete buttons

9.3 Entity Communications Trail
URL: /admin/leads/:id/communications (or similar)

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Communications · LEAD0500                          │
├──────────────────────────────────────────────────────────────┤
│  TOTAL: 15 communications                                     │
│  • Calls: 8  • WhatsApp: 4  • SMS: 2  • Email: 1             │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 📞 Dec 5, 10:10 · Outbound · Amit Kumar · 3m 0s       │    │
│  │ "First call completed — customer interested"          │    │
│  │ [🎵 Play]  [View Detail]                              │    │
│  ├──────────────────────────────────────────────────────┤    │
│  │ 💬 Dec 6, 10:00 · Outbound · Amit Kumar              │    │
│  │ "Sent project brochure + floor plan"                  │    │
│  │ [View Detail]                                         │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Note: This view is embedded in CA-03 (Lead Detail), CA-05 (Booking Detail), CA-06 (Customer Detail). Reuse the same endpoint /api/city/communications/entity/:entityType/:entityId.

10. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own city (via entity's city_id)	Backend middleware
BR-2	View only — no create/edit/delete endpoints	No POST/PATCH/DELETE
BR-3	No send communication endpoints	No such endpoints
BR-4	No channel config endpoints	No such endpoints (Super Admin only)
BR-5	Communications immutable — no edit/delete	DB trigger (from #15)
BR-6	All channels visible (call, WhatsApp, SMS, email)	Backend query
BR-7	Both directions (inbound, outbound) visible	Backend query
BR-8	Recording playback — signed URL (5 min expiry)	Backend
BR-9	Recording download — allowed via signed URL	Backend
BR-10	Entity context resolved (lead/customer/booking)	Backend join
BR-11	Employee attribution shown	Backend
BR-12	PII masking — mobile partial in list, full in detail	Backend response
BR-13	Pagination 20/page, newest first	Backend
BR-14	Export Excel only	Backend
BR-15	Views not logged; exports logged	audit_logs
BR-16	Cross-city access blocked (403)	Backend scope
BR-17	Employee drill-down — own city employees only	Backend validation
BR-18	Entity drill-down — own city entities only	Backend validation
BR-19	Recording URL not exposed in list view (only in detail)	Backend response
BR-20	No bulk actions	Phase 1
11. AUDIT LOG EVENTS
Event	entity_type	action
Communications exported	report_export	export
Recording downloaded	communication	recording_download
Communication viewed	❌	Not logged
Note: Recording download is logged (sensitive data access — audit trail).

12. UI STATES
Loading states
List skeleton

Detail skeleton

Recording player loading

Export spinner

Empty states
State	Display
No communications yet	"No communications in your city yet"
No filter results	"No communications found matching filters" + "Clear Filters"
No recording	"No recording available for this call"
No entity communications	"No communications yet for this lead/customer/booking"
Error states
API error → toast

Recording URL expired → "Recording link expired. Reload to get new link."

Forbidden (403) → "You don't have access"

Not found (404) → "Not found"

Success states
Export → auto-download + toast

Recording download → auto-download + toast

13. ACCEPTANCE CRITERIA
List
□ List loads with filters + pagination
□ Only own city communications visible
□ Filter by search, channel, direction, entity, employee, status, date range, recording availability
□ Channel icons/badges correct
□ Direction indicators correct
□ Recording indicator (🎵) shown
□ PII masked (mobile partial)
□ Pagination: 20/page, newest first
□ Info banner shown
□ Excel export works
Detail
□ Detail modal/page loads
□ Channel, direction, status, duration shown
□ Date/time shown
□ Entity link works (lead / customer / booking)
□ Customer info shown (full mobile in detail)
□ Employee link works
□ Content shown
□ Recording player (if exists)
□ Recording download works (signed URL)
□ Provider reference shown
□ No edit/delete buttons
Recording
□ Audio player plays recording
□ Download button works
□ Signed URL expiry handled (reload if expired)
□ Recording download logged to audit
Entity Trail
□ Entity communications trail loads (from lead/customer/booking detail)
□ Pagination works
□ Channel breakdown shown
□ Drill-down links work
Stats
□ Today counts by channel
□ Month counts by channel + status
□ Employee-wise breakdown
□ Recordings available count
Security
□ Cross-city access blocked (403)
□ Recording signed URL expires in 5 min
□ No send/configure actions available
□ No edit/delete possible
General
□ Data auto-scoped to own city
□ Views not logged; exports + recording downloads logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ No write actions available anywhere
14. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/city/communications — list (city scope, filters, pagination)
□ GET /api/city/communications/:id — detail
□ GET /api/city/communications/:id/recording — signed URL
□ GET /api/city/communications/export — Excel
□ GET /api/city/communications/stats — KPIs
□ GET /api/city/communications/entity/:entityType/:entityId — entity trail
□ GET /api/city/communications/employee/:userId — employee communications
□ City scope middleware (via entity's city_id — UNION query)
□ PII masking helper (list vs detail)
□ Recording signed URL generator (S3 presigned, 5 min expiry)
□ Entity context resolver (lead / customer / booking → link + label)
□ Employee attribution resolver
□ Audit log for exports + recording downloads
□ Cross-city block check
□ Optional: denormalize city_id on communications table (Phase 2 optimization)
Frontend
□ Communications list page
□ Filter bar (channel, direction, entity, employee, status, date range, recording)
□ Pagination
□ Channel icons/badges
□ Direction indicators
□ Recording indicator
□ Detail modal (or detail page)
□ Inline audio player
□ Recording download button
□ Entity drill-down links
□ Employee drill-down link
□ Entity trail component (reusable in lead/customer/booking detail)
□ Info banner
□ Export dropdown (Excel)
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-11

text

