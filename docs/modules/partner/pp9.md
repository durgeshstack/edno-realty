# RESPONSIBILITY-PP-09 — Notifications (Partner Portal)

**Sequence:** PP-09 (Partner Portal #9 — Last Module)  
**Role:** Partner  
**Depends on:** #1 Auth, #8 Partner Approval, all PP modules (event sources)  
**Blocks:** Partner's awareness of account activity — status updates

---

## 1. OVERVIEW

Partner apni **notifications** dekh sakta hai — account activity ke updates. Lead status changes, booking confirmations, commission earned, payout updates, clawback alerts — sab ek jagah.

**Core principle:**
- **Auto-scoped to own partner** (`notifications.user_id = currentUser.partner_id` + `user_type = 'partner'`)
- **Notification center** — full page + header bell icon with badge
- **Mark as read / unread** — track read state
- **Mark all as read** — bulk action
- **Filters** — type, read status, date range
- **Pagination** — 20/page, newest first
- **No notification preferences** — Phase 2 (user can't toggle which notifications to receive)
- **Real-time?** — Manual refresh + polling optional (Phase 2); Phase 1: refresh on page load + manual

**What Partner sees:**
- Notification center (full list)
- Header bell icon with unread count badge
- Notification detail (click → navigate to relevant module)
- Mark individual as read/unread
- Mark all as read
- Filters (type, read status, date range)

**What Partner does NOT do:**
- Configure notification preferences (Phase 2)
- Delete notifications (auto-expire after 90 days)
- View other partners' notifications
- Send notifications
- Reply to notifications
- Mute specific notification types (Phase 2)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login
- [ ] #8 Partner Approval complete — partner approved
- [ ] All PP modules complete (PP-01 to PP-08) — event sources
- [ ] Phase 1 base tables: `notifications`, `partners`
- [ ] `notifications` table exists with: `id`, `user_type`, `user_id`, `type`, `title`, `message`, `reference_type`, `reference_id`, `is_read`, `read_at`, `created_at`
- [ ] Notification creation service (from #1 — used by all modules)
- [ ] Settings: `notification.auto_expire_days` (default 90)

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-scoped to own partner** |
| D-2 | Notification types | **10 event types** (Section 5) |
| D-3 | Read state | **Tracked** — unread badge in header |
| D-4 | Mark individual | **Read/unread toggle** |
| D-5 | Mark all | **Bulk read all** |
| D-6 | Filters | Type, read/unread, date range |
| D-7 | Pagination | **20/page**, newest first |
| D-8 | Polling | **Manual refresh** (Phase 1); real-time Phase 2 |
| D-9 | Bell icon | **Header** — unread count badge |
| D-10 | Click notification | **Navigate** to relevant module |
| D-11 | Delete notifications | **❌ Not allowed** — auto-expire after 90 days |
| D-12 | Notification preferences | **❌ Phase 2** |
| D-13 | Export | **❌ Not available** |
| D-14 | Auto-expire | **90 days** (configurable) |
| D-15 | Unread count | **Real-time on page load** — refreshes on navigation |
| D-16 | Badge cap | **99+** if more than 99 unread |
| D-17 | Filter default | **All notifications** (read + unread) |
| D-18 | Click behavior | **Mark as read + navigate** |
| D-19 | Bell icon click | **Opens notification dropdown** (5 most recent) + "View All" link |
| D-20 | Notification email | **Separate** — email also sent (from event sources) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Notification center** (full list page)
- **Header bell icon** with unread badge
- **Dropdown** (5 most recent notifications + View All)
- **Notification types** (10 types — Section 5)
- **Mark individual as read/unread**
- **Mark all as read**
- **Filters** (type, read/unread, date range)
- **Pagination** (20/page)
- **Click → navigate** to relevant module
- **Auto-expire** after 90 days
- **Unread count** in bell badge
- **Manual refresh**
- **Audit log** (not needed — notifications are view-only)

### ❌ OUT OF SCOPE

- Notification preferences — Phase 2
- Delete notifications — no (auto-expire only)
- Custom notification rules — Phase 2
- Email/push notification settings — Phase 2
- Real-time WebSocket — Phase 2
- Bulk select + mark read — Phase 2 (mark all read is only bulk)
- Notification sound — Phase 2
- Reply to notifications — no
- View other partners' notifications — blocked
- Export — Phase 1 no
- Scheduled digest emails — Phase 2

---

## 5. NOTIFICATION TYPES (10)

### Event Types for Partners

| # | Type | Trigger | Reference | Navigate To |
|---|---|---|---|---|
| 1 | `lead_submitted` | Lead submitted successfully | `lead` | `/partner/leads/:id` |
| 2 | `lead_status_changed` | Lead status updated (under review, contacted, interested, etc.) | `lead` | `/partner/leads/:id` |
| 3 | `lead_duplicate_flagged` | Lead flagged as duplicate (pending review) | `lead` | `/partner/leads/:id` |
| 4 | `lead_duplicate_resolved` | Duplicate reviewed (approved/rejected/merged) | `lead` | `/partner/leads/:id` |
| 5 | `booking_created` | Booking created from your lead | `booking` | `/partner/bookings/:id` |
| 6 | `booking_confirmed` | Booking confirmed (both verifications done) | `booking` | `/partner/bookings/:id` |
| 7 | `booking_cancelled` | Booking cancelled | `booking` | `/partner/bookings/:id` |
| 8 | `commission_earned` | Commission calculated for booking | `partner_commission` | `/partner/commission/by-booking/:id` |
| 9 | `payout_status_changed` | Payout approved / paid / cancelled / failed | `partner_payout` | `/partner/payouts/:id` |
| 10 | `clawback_created` | Clawback applied (booking cancelled after confirm) | `commission_clawback` | `/partner/commission/by-booking/:id` |
| 11 | `kyc_status_changed` | KYC approved / rejected / re-upload requested | `partner` | `/partner/profile#kyc` |
| 12 | `bank_verification_status` | Bank details verified / rejected | `partner` | `/partner/profile#bank` |
| 13 | `profile_change_required` | Admin requested profile update | `partner` | `/partner/profile` |

**Note:** 13 types — but grouped into 10 logical categories for filter dropdown (some combine).

### Grouped Filter Categories

| Category | Types Included |
|---|---|
| **Leads** | lead_submitted, lead_status_changed, lead_duplicate_flagged, lead_duplicate_resolved |
| **Bookings** | booking_created, booking_confirmed, booking_cancelled |
| **Commission** | commission_earned, clawback_created |
| **Payouts** | payout_status_changed |
| **Profile** | kyc_status_changed, bank_verification_status, profile_change_required |

---

## 6. NOTIFICATION CONTENT TEMPLATES

### Example Templates

**Lead submitted:**
Title: Lead submitted successfully
Message: Your lead for Rahul Sharma (Green Valley Residency) has been submitted. Company team will contact the customer.
Type: lead_submitted
Reference: lead_id = 500
Link: /partner/leads/500

text

**Lead status changed:**
Title: Lead status updated
Message: Lead LEAD0500 (Rahul Sharma) is now "Interested".
Type: lead_status_changed
Reference: lead_id = 500
Link: /partner/leads/500

text

**Lead duplicate flagged:**
Title: Duplicate lead detected
Message: Your lead for Rahul Sharma (Green Valley Residency) is a duplicate. Submitted for admin review.
Type: lead_duplicate_flagged
Reference: lead_id = 501
Link: /partner/leads/501

text

**Booking confirmed:**
Title: Booking confirmed!
Message: Your booking BOOK-2026-0001 (Rahul Sharma, Green Valley, A-101) is confirmed.
Type: booking_confirmed
Reference: booking_id = 100
Link: /partner/bookings/100

text

**Commission earned:**
Title: Commission earned: ₹65,625
Message: Commission calculated for BOOK-2026-0001 (Green Valley Residency).
Type: commission_earned
Reference: partner_commission_id = 75
Link: /partner/commission/by-booking/75

text

**Payout paid:**
Title: Payout paid: ₹1,37,200
Message: Your payout PAYOUT-2026-001 has been paid via NEFT.
Type: payout_status_changed
Reference: partner_payout_id = 25
Link: /partner/payouts/25

text

**Clawback created:**
Title: ⚠️ Clawback applied
Message: A clawback of ₹65,625 has been applied due to booking BOOK-2026-0001 cancellation.
Type: clawback_created
Reference: commission_clawback_id = 30
Link: /partner/commission/by-booking/75

text

**KYC rejected:**
Title: KYC document needs attention
Message: Your KYC document (PAN card) was rejected. Please re-upload.
Type: kyc_status_changed
Reference: partner_id = 10
Link: /partner/profile#kyc

text

---

## 7. DATABASE SCHEMA

### `notifications` table (from #1 — confirm)

```sql
CREATE TABLE notifications (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_type       VARCHAR(30) NOT NULL,           -- user | builder | partner | customer
    user_id         BIGINT NOT NULL,                -- partner_id for partner notifications
    type            VARCHAR(50) NOT NULL,           -- lead_submitted | booking_confirmed | ...
    title           VARCHAR(200) NOT NULL,
    message         TEXT,
    reference_type  VARCHAR(50),                    -- lead | booking | partner_commission | partner_payout | ...
    reference_id    BIGINT,
    is_read         BOOLEAN NOT NULL DEFAULT FALSE,
    read_at         TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notif_user      ON notifications(user_type, user_id, created_at DESC);
CREATE INDEX idx_notif_unread    ON notifications(user_type, user_id) WHERE is_read = FALSE;
CREATE INDEX idx_notif_type      ON notifications(type);
CREATE INDEX idx_notif_reference ON notifications(reference_type, reference_id);
No schema changes needed. Table exists from Phase 1.

Query for partner notifications
sql
SELECT
    id, type, title, message,
    reference_type, reference_id,
    is_read, read_at, created_at
FROM notifications
WHERE user_type = 'partner'
  AND user_id = :partnerId
ORDER BY created_at DESC
LIMIT :limit OFFSET :offset;
Query for unread count
sql
SELECT COUNT(*) AS unread_count
FROM notifications
WHERE user_type = 'partner'
  AND user_id = :partnerId
  AND is_read = FALSE;
Auto-expire cleanup (cron)
sql
-- Delete notifications older than 90 days
DELETE FROM notifications
WHERE created_at < NOW() - INTERVAL '90 days'
  AND is_read = TRUE;  -- only read notifications auto-expire; unread preserved longer?
Note: Auto-expire policy:

Read notifications: expire after 90 days

Unread notifications: expire after 180 days (or configurable)

OR: all notifications expire after 90 days regardless

Recommended: All notifications auto-expire after 90 days (simple). Cron runs daily.

8. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/partner/notifications	List notifications (filters + pagination)
2	GET	/api/partner/notifications/recent	Recent 5 notifications (for dropdown)
3	GET	/api/partner/notifications/unread-count	Unread count (for bell badge)
4	GET	/api/partner/notifications/:id	Notification detail (mark as read + return)
5	PATCH	/api/partner/notifications/:id/read	Mark individual as read
6	PATCH	/api/partner/notifications/:id/unread	Mark individual as unread
7	POST	/api/partner/notifications/mark-all-read	Mark all as read
8	GET	/api/partner/notifications/filters	Available filter options
9. API DETAILS
9.1 GET /api/partner/notifications — List
Query params:

text
?type=lead_submitted|booking_confirmed|commission_earned|payout_status_changed|clawback_created|kyc_status_changed|bank_verification_status|profile_change_required|all
&category=leads|bookings|commission|payouts|profile|all
&read_status=read|unread|all
&date_from=2026-12-01
&date_to=2026-12-31
&page=1&limit=20
&sort_order=desc
Role scoping: Middleware auto-filters user_type = 'partner' AND user_id = currentUser.partner_id

Response:

json
{
  "data": [
    {
      "id": 5001,
      "type": "booking_confirmed",
      "type_display": "Booking Confirmed",
      "title": "Booking confirmed!",
      "message": "Your booking BOOK-2026-0001 (Rahul Sharma, Green Valley, A-101) is confirmed.",
      "reference_type": "booking",
      "reference_id": 100,
      "link": "/partner/bookings/100",
      "is_read": false,
      "read_at": null,
      "created_at": "2026-12-24T10:00:00Z"
    },
    {
      "id": 5000,
      "type": "commission_earned",
      "type_display": "Commission Earned",
      "title": "Commission earned: ₹65,625",
      "message": "Commission calculated for BOOK-2026-0001 (Green Valley Residency).",
      "reference_type": "partner_commission",
      "reference_id": 75,
      "link": "/partner/commission/by-booking/75",
      "is_read": true,
      "read_at": "2026-12-24T09:00:00Z",
      "created_at": "2026-12-24T08:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 45,
    "total_pages": 3
  },
  "filters": {
    "type": "all",
    "category": "all",
    "read_status": "all"
  }
}
Note: type_display = human-readable label. link = frontend navigation path (computed from reference).

9.2 GET /api/partner/notifications/recent — Recent 5
Purpose: For header bell dropdown

Response:

json
{
  "notifications": [
    {
      "id": 5001,
      "type": "booking_confirmed",
      "type_display": "Booking Confirmed",
      "title": "Booking confirmed!",
      "message": "Your booking BOOK-2026-0001 is confirmed.",
      "link": "/partner/bookings/100",
      "is_read": false,
      "created_at": "2026-12-24T10:00:00Z"
    }
  ],
  "unread_count": 5,
  "total": 45
}
Limit: 5 most recent notifications.

9.3 GET /api/partner/notifications/unread-count
Purpose: For bell badge

Response:

json
{
  "unread_count": 5,
  "badge_display": "5"
}
Note: If unread_count > 99 → badge_display: "99+"

9.4 GET /api/partner/notifications/:id — Detail
Behavior:

Validates notification belongs to partner

Auto-marks as read (if not already read)

Returns notification detail

Response:

json
{
  "id": 5001,
  "type": "booking_confirmed",
  "type_display": "Booking Confirmed",
  "title": "Booking confirmed!",
  "message": "Your booking BOOK-2026-0001 (Rahul Sharma, Green Valley, A-101) is confirmed.",
  "reference_type": "booking",
  "reference_id": 100,
  "link": "/partner/bookings/100",
  "is_read": true,
  "read_at": "2026-12-24T10:05:00Z",
  "created_at": "2026-12-24T10:00:00Z"
}
Errors:

403 — cross-partner access

404 — not found

9.5 PATCH /api/partner/notifications/:id/read — Mark Read
Validation:

Notification belongs to partner

Not already read (idempotent — if already read, return success)

On success:

is_read = true

read_at = NOW()

Response:

json
{
  "id": 5001,
  "is_read": true,
  "read_at": "2026-12-24T10:05:00Z",
  "unread_count": 4
}
9.6 PATCH /api/partner/notifications/:id/unread — Mark Unread
Validation:

Notification belongs to partner

Was read

On success:

is_read = false

read_at = null

Response:

json
{
  "id": 5001,
  "is_read": false,
  "read_at": null,
  "unread_count": 5
}
9.7 POST /api/partner/notifications/mark-all-read — Mark All Read
Behavior:

Marks all unread notifications for this partner as read

Sets read_at = NOW() for all

Response:

json
{
  "marked_count": 5,
  "unread_count": 0,
  "message": "All notifications marked as read."
}
9.8 GET /api/partner/notifications/filters
Response:

json
{
  "types": [
    { "value": "lead_submitted", "label": "Lead Submitted", "category": "leads" },
    { "value": "lead_status_changed", "label": "Lead Status Changed", "category": "leads" },
    { "value": "lead_duplicate_flagged", "label": "Duplicate Lead", "category": "leads" },
    { "value": "lead_duplicate_resolved", "label": "Duplicate Resolved", "category": "leads" },
    { "value": "booking_created", "label": "Booking Created", "category": "bookings" },
    { "value": "booking_confirmed", "label": "Booking Confirmed", "category": "bookings" },
    { "value": "booking_cancelled", "label": "Booking Cancelled", "category": "bookings" },
    { "value": "commission_earned", "label": "Commission Earned", "category": "commission" },
    { "value": "clawback_created", "label": "Clawback Applied", "category": "commission" },
    { "value": "payout_status_changed", "label": "Payout Update", "category": "payouts" },
    { "value": "kyc_status_changed", "label": "KYC Status", "category": "profile" },
    { "value": "bank_verification_status", "label": "Bank Verification", "category": "profile" },
    { "value": "profile_change_required", "label": "Profile Update Required", "category": "profile" }
  ],
  "categories": [
    { "value": "leads", "label": "Leads" },
    { "value": "bookings", "label": "Bookings" },
    { "value": "commission", "label": "Commission" },
    { "value": "payouts", "label": "Payouts" },
    { "value": "profile", "label": "Profile" }
  ],
  "read_statuses": [
    { "value": "read", "label": "Read" },
    { "value": "unread", "label": "Unread" },
    { "value": "all", "label": "All" }
  ]
}
10. FRONTEND SCREENS
Screen 1: Notification Center (Full Page)
URL: /partner/notifications

text
┌──────────────────────────────────────────────────────────────┐
│  Notifications · Sharma Properties                           │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Category ▾] [Read Status ▾] [Date Range ▾] │
│                                          [Mark All Read]     │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────────┐    │
│  │ 🔵 Booking confirmed!                      2 min ago  │    │
│  │ Your booking BOOK-2026-0001 (Rahul Sharma, Green     │    │
│  │ Valley, A-101) is confirmed.                          │    │
│  │ [View Booking →]                                      │    │
│  ├──────────────────────────────────────────────────────┤    │
│  │ ⚪ Commission earned: ₹65,625              1 hour ago │    │
│  │ Commission calculated for BOOK-2026-0001 (Green      │    │
│  │ Valley Residency).                                    │    │
│  │ [View Commission →]                                   │    │
│  ├──────────────────────────────────────────────────────┤    │
│  │ 🔵 Lead status updated                     2 hours ago│    │
│  │ Lead LEAD0500 (Rahul Sharma) is now "Interested".    │    │
│  │ [View Lead →]                                         │    │
│  ├──────────────────────────────────────────────────────┤    │
│  │ ⚠️ Clawback applied                        1 day ago │    │
│  │ A clawback of ₹65,625 has been applied due to        │    │
│  │ booking BOOK-2026-0001 cancellation.                 │    │
│  │ [View Details →]                                      │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  ◀ 1 2 3 ▶   Showing 1–20 of 45      20 per page ▾        │
└──────────────────────────────────────────────────────────────┘
Features:

Filters: search, category, read status, date range

"Mark All Read" button (top right)

Notification cards:

🔵 Blue dot = unread (left indicator)

⚪ = read

Type icon

Title + relative time

Message preview

"View →" link (navigates to relevant module)

Click card → mark read + navigate

Pagination (20/page)

Empty state:

text
┌──────────────────────────────────────────────────────┐
│  No notifications yet                                 │
│                                                       │
│  You'll see updates about leads, bookings, commission│
│  and payouts here.                                    │
└──────────────────────────────────────────────────────┘
Screen 2: Header Bell Icon
Location: Top bar (always visible)

States:

0 unread:

text
┌─────────┐
│  🔔     │
└─────────┘
Unread count:

text
┌─────────┐
│  🔔  ⑤  │
└─────────┘
99+ unread:

text
┌─────────┐
│  🔔 99+ │
└─────────┘
Behavior:

Click → opens dropdown (recent 5 notifications)

Badge shows unread count

Real-time update on page navigation

Manual refresh on click

Screen 3: Bell Dropdown
Opens on: Bell icon click

text
┌──────────────────────────────────────────────┐
│  Notifications                                │
├──────────────────────────────────────────────┤
│  🔵 Booking confirmed!           2 min ago    │
│  Your booking BOOK-2026-0001 is confirmed.   │
│  [View →]                                     │
├──────────────────────────────────────────────┤
│  ⚪ Commission earned: ₹65,625   1 hour ago  │
│  Commission calculated for BOOK-2026-0001.   │
│  [View →]                                     │
├──────────────────────────────────────────────┤
│  🔵 Lead status updated          2 hours ago │
│  Lead LEAD0500 is now "Interested".          │
│  [View →]                                     │
├──────────────────────────────────────────────┤
│  ... 2 more ...                               │
├──────────────────────────────────────────────┤
│  [Mark All Read]      [View All →]            │
└──────────────────────────────────────────────┘
Features:

5 most recent notifications

Unread indicator (🔵)

Click notification → mark read + navigate

"Mark All Read" button

"View All" → navigates to /partner/notifications

Screen 4: Notification Detail (Click from List)
On click:

Notification marks as read (API call)

Navigates to relevant module via link field

Badge count updates

Toast: "Marked as read" (optional, may be confusing — skip)

Alternatively: Modal opens with full message + "Go to →" button

Recommended: Direct navigation (faster UX)

11. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to own partner	Backend middleware
BR-2	Notification types — 10+ types	Backend enum
BR-3	Read state tracked	is_read, read_at
BR-4	Mark individual read/unread	Backend endpoints
BR-5	Mark all read	Bulk endpoint
BR-6	Filters (type, category, read status, date)	Backend
BR-7	Pagination 20/page, newest first	Backend
BR-8	Bell badge count (unread)	Backend
BR-9	Badge cap at 99+	Frontend
BR-10	Click → mark read + navigate	Backend + frontend
BR-11	Auto-expire after 90 days	Cron (daily)
BR-12	No delete endpoint	No DELETE
BR-13	No notification preferences	No settings endpoint
BR-14	Cross-partner access blocked (403)	Backend scope
BR-15	Views not logged	No audit on view
BR-16	Notification creation via service (from event sources)	Backend service
BR-17	Links pre-computed in response	Backend
BR-18	Search on title + message	Backend
BR-19	No export	No export endpoint
BR-20	Bell refresh — page load + navigation	Frontend
12. AUDIT LOG EVENTS
Event	entity_type	action
Notification marked read	❌	Not logged (view-level)
Notification marked unread	❌	Not logged
Mark all read	❌	Not logged
Note: Notification actions are view-level — not audit-logged. (Only security/financial actions go to audit log.)

13. UI STATES
Loading states
Notification list skeleton (5-10 placeholder cards)

Bell dropdown skeleton

Mark read button loading

Empty states
State	Display
No notifications yet	"No notifications yet. You'll see updates here."
No unread	"All caught up! 🎉"
No filter results	"No notifications match filters" + "Clear Filters"
Bell dropdown empty	"No notifications yet"
Error states
API error → toast + retry

Cross-partner → 403

Not found → 404

Success states
Marked read → badge updates (no toast — subtle)

Marked all read → toast "All notifications marked as read"

Unread count updates in bell badge

14. ACCEPTANCE CRITERIA
Notification Center
□ Page loads with notification list
□ Only own notifications visible
□ Notification cards render correctly (title, message, time, type icon)
□ Unread indicator (🔵) shown for unread
□ Read indicator (⚪) shown for read
□ Filters work (search, category, read status, date range)
□ Pagination: 20/page, newest first
□ Click notification → marks read + navigates
□ "Mark All Read" button works
□ Empty state shown when no notifications
Bell Icon
□ Bell icon visible in header
□ Unread count badge shown
□ Badge caps at 99+
□ Badge updates on page navigation
□ Badge updates on mark read/unread
□ Badge updates on mark all read
□ Click → opens dropdown
Bell Dropdown
□ Shows 5 most recent notifications
□ Unread indicator shown
□ Click notification → navigates
□ "View All" → navigates to notification center
□ "Mark All Read" → marks all + badge updates
Mark Read/Unread
□ Mark single as read → badge decreases
□ Mark single as unread → badge increases
□ Mark all as read → badge → 0
□ Mark read via click → navigates + badge updates
Auto-Expire
□ Cron runs daily
□ Notifications > 90 days old removed
□ (Verify with test data)
Security
□ Cross-partner access blocked (403)
□ Cannot view other partners' notifications
□ No delete endpoint accessible
General
□ Data auto-scoped to own partner
□ Views not audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ No export button
15. IMPLEMENTATION CHECKLIST
Backend
□ Verify notifications table exists (Phase 1)
□ GET /api/partner/notifications — list (filters + pagination)
□ GET /api/partner/notifications/recent — recent 5 (for dropdown)
□ GET /api/partner/notifications/unread-count — unread count
□ GET /api/partner/notifications/:id — detail (auto-mark read)
□ PATCH /api/partner/notifications/:id/read — mark read
□ PATCH /api/partner/notifications/:id/unread — mark unread
□ POST /api/partner/notifications/mark-all-read — bulk
□ GET /api/partner/notifications/filters — filter options
□ Partner scope middleware (user_type = 'partner' AND user_id = partner_id)
□ Type display mapping (type → human label)
□ Link computation (reference_type + reference_id → URL)
□ Bell badge count query
□ Auto-expire cron (daily, >90 days)
□ Cross-partner block check
□ Notification creation service — used by event sources (PP-01 to PP-08)
Frontend
□ Notification center page (full list)
□ Notification card component
□ Filter bar (search, category, read status, date range)
□ Pagination
□ "Mark All Read" button
□ Header bell icon with badge
□ Bell dropdown (recent 5)
□ Click notification → mark read + navigate
□ Unread indicator (🔵 / ⚪)
□ Type icons (per notification type)
□ Relative time formatter ("2 min ago")
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications (for mark all read)
□ Responsive layout
□ Badge updates on navigation
16. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-PP-09

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-09-Partner-Notifications.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Auto-scoped to own partner |
| **Notification types** | 10+ types (leads, bookings, commission, payouts, profile) |
| **Bell icon** | Header with unread count badge |
| **Badge cap** | 99+ |
| **Dropdown** | Recent 5 notifications + View All |
| **Mark read** | Individual + bulk (mark all) |
| **Mark unread** | Individual toggle |
| **Click** | Marks read + navigates to module |
| **Filters** | Search, category, read status, date range |
| **Pagination** | 20/page, newest first |
| **Auto-expire** | 90 days (cron daily) |
| **Delete** | ❌ Not allowed |
| **Preferences** | ❌ Phase 2 |
| **Export** | ❌ Not available |

---

## 🎉 Partner Portal Phase 1 — COMPLETE!

**All 9 PP modules documented:**

| # | Module | Status |
|---|---|---|
| PP-01 | Partner Dashboard | ✅ |
| PP-02 | Leads Management | ✅ |
| PP-03 | Available Projects | ✅ |
| PP-04 | My Bookings | ✅ |
| PP-05 | My Commission | ✅ |
| PP-06 | My Payouts | ✅ |
| PP-07 | My Profile | ✅ |
| PP-08 | Security | ✅ |
| PP-09 | Notifications | ✅ |

**Partner Portal Phase 1 = 9 MD files complete.**

---


*

