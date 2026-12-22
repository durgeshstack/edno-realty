## 1. OVERVIEW

City Admin apne city ke **internal employees** create + manage karta hai. 4 roles only:

- **Call Center Manager** — call center operations
- **Call Center Executive** — assigned leads, calling, follow-up
- **Sales Manager** — sales team management
- **Sales Executive** — assigned customers, site visits, sales

**Invite-based creation** — employee email click kare → set password → account active. Same flow as Super Admin (#5/#6) but scoped to own city.

**Critical boundary (D-26):**
- City Admin **only creates** internal roles (4 roles)
- **Cannot create**: Super Admin, City Admin, Accountant, Marketing, HR Manager
- **Only own city** employees (`city_id = currentUser.city_id`)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — City Admin login
- [ ] #3 Cities setup complete — city exists + active
- [ ] #4 Roles & Permissions complete — internal roles seeded
- [ ] #5 City Admin Creation complete — invite infra (`user_invite_tokens`, `user_backup_codes`, `impersonation_sessions`)
- [ ] `users` table exists with `role_slug`, `role_category`, `city_id` columns
- [ ] Email service configured

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Creation flow | **Invite-based** (same as #5/#6) |
| D-2 | Invite validity | **48h default**, single-use |
| D-3 | 2FA | **Optional** for internal roles (can enable from profile) |
| D-4 | Allowed roles | **4 only** — CC Manager, CC Executive, Sales Manager, Sales Executive |
| D-5 | City assignment | **Auto-locked** to own city (`city_id = currentUser.city_id`) |
| D-6 | Employee list | **Own city only** |
| D-7 | Reports manager | Optional (Sales Manager / CC Manager) |
| D-8 | Edit fields | Name, email, mobile, manager |
| D-9 | Status change | **Allowed** — deactivate/suspend anytime (auto-revoke sessions) |
| D-10 | Delete | **Blocked** if assigned leads/bookings; else soft delete |
| D-11 | Force logout | **Allowed** |
| D-12 | Impersonation | **Allowed** (own city team only) |
| D-13 | Password reset | **Same as #5** — user uses forgot-password; City Admin uses impersonation |
| D-14 | Export | **Excel only** |
| D-15 | Bulk actions | **No** (Phase 1) |
| D-16 | Performance metrics | Optional widget on detail page |

---

## 4. SCOPE

### ✅ IN SCOPE

- Employee list (own city) — filter + pagination
- Create employee (invite-based) — 4 roles
- Invite email with login URL + invite link
- Public invite flow (reuse from #5/#6 — password + optional 2FA)
- Edit employee (name, email, mobile, manager)
- Status change (active/inactive/suspended)
- Delete (soft, with block check)
- Resend invite
- Force logout
- Impersonation (own city team only)
- Employee detail + performance metrics
- Excel export
- Audit log

### ❌ OUT OF SCOPE

- Create Super Admin, City Admin, Accountant, Marketing, HR Manager — Super Admin only
- Create internal roles — Super Admin (#4) seeds them
- Change employee's role — locked
- Change employee's city — locked (own city)
- Bulk actions — Phase 1
- Multi-city employee assignment — never
- HRMS fields (department, attendance, payroll) — Phase 2
- Password reset by City Admin — not allowed (forgot-password + impersonation)

---

## 5. EMPLOYEE FIELDS

### Standard fields

| Field | Required | Notes |
|---|---|---|
| `first_name` | ✅ | 2–100 chars |
| `last_name` | ❌ | Optional |
| `email` | ✅ | Unique globally |
| `mobile` | ✅ | Unique globally, 10 digits |
| `role_id` | ✅ | One of 4 internal roles |
| `city_id` | ✅ | **Auto-locked** to `currentUser.city_id` |
| `manager_id` | ❌ | Optional — Sales Manager or CC Manager |
| `employee_code` | ✅ | Auto-generated (`EMP####`) |
| `status` | ✅ | `pending_setup` → `active` → `inactive` / `suspended` |
| `twofa_enabled` | — | Optional — user can enable from profile |
| `created_by` | ✅ | City Admin |

**Role validation:**
- `role_slug IN ('call_center_manager', 'call_center_executive', 'sales_manager', 'sales_executive')`
- `role_category = 'internal'` (enforced)

---

## 6. DATABASE SCHEMA

### Existing tables (from #5/#6 — no changes needed)

```sql
-- users (already exists)
-- user_invite_tokens (already exists from #5)
-- user_backup_codes (already exists from #5)
-- impersonation_sessions (already exists from #5)
-- audit_logs (already exists)
users table — confirm schema
sql
-- Key columns (from #5/#6):
--   id, employee_code, first_name, last_name, email, mobile,
--   password_hash, role_id, role_slug, role_category,
--   city_id, manager_id, status, twofa_enabled, twofa_secret,
--   email_verified_at, mobile_verified_at, last_login_at, last_login_ip,
--   failed_login_attempts, locked_until, password_changed_at,
--   created_by, updated_by, created_at, updated_at, deleted_at
No schema changes needed.

Role-specific behavior
Role	Created by	Editable by	Deletable by	City Admin Access
Call Center Manager	City Admin	City Admin	City Admin (with block check)	Full
Call Center Executive	City Admin	City Admin	City Admin (with block check)	Full
Sales Manager	City Admin	City Admin	City Admin (with block check)	Full
Sales Executive	City Admin	City Admin	City Admin (with block check)	Full
7. API ENDPOINTS
7.1 Employee Management (City Admin)
#	Method	Endpoint	Purpose
1	GET	/api/employees	List (own city, filter + pagination)
2	POST	/api/employees	Create + send invite
3	GET	/api/employees/:id	Employee detail + performance
4	PATCH	/api/employees/:id	Update (name, email, mobile, manager)
5	PATCH	/api/employees/:id/status	Deactivate / reactivate / suspend
6	DELETE	/api/employees/:id	Soft delete (block check)
7	POST	/api/employees/:id/resend-invite	Resend invite
8	POST	/api/employees/:id/force-logout	Revoke all sessions
9	GET	/api/employees/export	Excel export
7.2 Impersonation (own city team only)
#	Method	Endpoint	Purpose
10	POST	/api/impersonation/start	Same as #5 — target must be own city employee
11	POST	/api/impersonation/end	Same as #5
12	GET	/api/impersonation/active	Same as #5
7.3 Public Invite Flow (reused from #5/#6)
#	Method	Endpoint	Purpose
13	POST	/api/invite/verify	Verify invite token
14	POST	/api/invite/set-password	Set password → 2FA setup (optional)
15	POST	/api/invite/verify-2fa	Verify 2FA code
16	POST	/api/invite/complete	Finalize account
Note: Public invite endpoints are reused from #5/#6. City Admin does not implement these — they're already built. This document only defines the City Admin-side creation flow.

8. API DETAILS
8.1 GET /api/employees — List
Query params:

text
?search=rahul                    (name, email, mobile)
&role=call_center_manager|call_center_executive|sales_manager|sales_executive|all
&status=active|inactive|suspended|pending_setup|all
&show_deleted=false
&page=1&limit=20
&sort_by=name|created_at|last_login_at
&sort_order=asc|desc
Role scoping: Middleware auto-filters city_id = currentUser.city_id

Response:

json
{
  "data": [
    {
      "id": 15,
      "employee_code": "EMP0015",
      "first_name": "Amit",
      "last_name": "Kumar",
      "email": "amit@company.com",
      "mobile": "9876543210",
      "role": { "id": 6, "slug": "sales_executive", "name": "Sales Executive" },
      "manager": { "id": 12, "name": "Suresh Manager" },
      "city": { "id": 1, "name": "Jaipur" },
      "status": "active",
      "twofa_enabled": false,
      "last_login_at": "2026-12-20T09:00:00Z",
      "created_at": "2026-12-01T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 30,
    "total_pages": 2
  },
  "filters": {
    "search": null,
    "role": "all",
    "status": "all",
    "show_deleted": false
  }
}
8.2 POST /api/employees — Create + Send Invite
Request:

json
{
  "first_name": "Amit",
  "last_name": "Kumar",
  "email": "amit@company.com",
  "mobile": "9876543210",
  "role": "sales_executive",
  "manager_id": 12,
  "invite_expiry_hours": 48
}
Validation:

first_name — required, 2–100 chars

last_name — optional

email — required, valid, unique in users (excluding deleted)

mobile — required, 10 digits, unique in users (excluding deleted)

role — required, must be one of 4 internal roles:

call_center_manager

call_center_executive

sales_manager

sales_executive

Cannot be: super_admin, city_admin, accountant, marketing, hr_manager, or any other role

manager_id — optional; if given, must be manager role in own city (CC Manager for CC Executive, Sales Manager for Sales Executive)

invite_expiry_hours — optional, 24–168, default 48

City auto-lock:

javascript
// Middleware enforces:
user.city_id = currentUser.city_id  // Auto-set to own city
On success:

Create user with:

role_id = role ID (4 internal roles)

role_slug = role slug

role_category = 'internal'

city_id = currentUser.city_id (auto-locked)

status = 'pending_setup'

twofa_enabled = false

password_hash = NULL

created_by = currentUser.id

employee_code = auto-generated

Generate invite token → send invite email

Audit log

Success (201):

json
{
  "id": 15,
  "employee_code": "EMP0015",
  "first_name": "Amit",
  "last_name": "Kumar",
  "email": "amit@company.com",
  "mobile": "9876543210",
  "role": { "id": 6, "slug": "sales_executive", "name": "Sales Executive" },
  "city": { "id": 1, "name": "Jaipur" },
  "status": "pending_setup",
  "invite": {
    "sent_to": "amit@company.com",
    "expires_at": "2026-12-23T10:00:00Z"
  },
  "created_at": "2026-12-21T10:00:00Z"
}
Errors:

400 — validation error

403 — trying to create non-internal role / other city employee

409 — duplicate email or mobile

8.3 GET /api/employees/:id — Detail + Performance
Response:

json
{
  "id": 15,
  "employee_code": "EMP0015",
  "first_name": "Amit",
  "last_name": "Kumar",
  "email": "amit@company.com",
  "mobile": "9876543210",
  "role": { "id": 6, "slug": "sales_executive", "name": "Sales Executive" },
  "manager": { "id": 12, "name": "Suresh Manager" },
  "city": { "id": 1, "name": "Jaipur" },
  "status": "active",
  "twofa_enabled": false,
  "email_verified_at": "2026-12-01T11:00:00Z",
  "last_login_at": "2026-12-20T09:00:00Z",
  "last_login_ip": "1.2.3.4",
  "created_by": { "id": 5, "name": "City Admin" },
  "created_at": "2026-12-01T10:00:00Z",
  "updated_at": "2026-12-20T09:00:00Z",
  "invite_status": {
    "sent_at": "2026-12-01T10:00:00Z",
    "completed_at": "2026-12-01T11:00:00Z",
    "resends": 0
  },
  "active_sessions": 2,
  "performance": {
    "leads_assigned": 45,
    "leads_converted": 12,
    "site_visits_scheduled": 20,
    "site_visits_completed": 18,
    "bookings_confirmed": 5,
    "conversion_percent": 11.11
  }
}
Performance metrics vary by role:

Call Center Executive: leads_assigned, leads_converted, calls_made, follow_ups_completed

Call Center Manager: team_leads_handled, team_conversions

Sales Executive: leads_assigned, site_visits, bookings

Sales Manager: team_bookings, team_conversions

8.4 PATCH /api/employees/:id — Update
Request:

json
{
  "first_name": "Amit",
  "last_name": "Kumar",
  "email": "amit.new@company.com",
  "mobile": "9876543211",
  "manager_id": 12
}
Editable fields:

first_name, last_name, email, mobile

manager_id — optional; must be valid manager in own city

Locked (cannot edit):

role_id / role_slug

city_id

employee_code

Validation:

Email/mobile unique check (excluding current user)

Cannot set manager_id to non-manager role

manager_id must be from own city

Response (200): Updated user object

8.5 PATCH /api/employees/:id/status — Change Status
Request:

json
{
  "status": "inactive",           // active | inactive | suspended
  "reason": "Left company"        // optional
}
Logic:

No active-data block (unlike City Admin #5)

Always allowed

Revoke all sessions on transition to inactive/suspended

Audit log

Success (200):

json
{
  "id": 15,
  "status": "inactive",
  "sessions_revoked": 2,
  "updated_at": "2026-12-21T10:00:00Z"
}
8.6 DELETE /api/employees/:id — Soft Delete
Block check:

javascript
// Block if employee has assigned leads or bookings
const leadsAssigned = await count(`SELECT COUNT(*) FROM leads WHERE current_assigned_to = :id AND status NOT IN ('lost','not_interested','cancelled','invalid','booking_verified')`);
const bookingsHandled = await count(`SELECT COUNT(*) FROM bookings WHERE (sales_exec_id = :id OR call_center_exec_id = :id) AND status NOT IN ('cancelled','rejected')`);

if (leadsAssigned > 0 || bookingsHandled > 0) {
  return 409 "Cannot delete: employee has active leads/bookings. Reassign first or deactivate instead.";
}
On success:

deleted_at = NOW(), deleted_by, status = 'deleted'

Revoke all sessions

Audit log

Block (409):

json
{
  "error": "has_active_assignments",
  "message": "Cannot delete: employee has 12 active leads and 3 active bookings. Reassign or deactivate instead.",
  "details": {
    "active_leads": 12,
    "active_bookings": 3
  }
}
8.7 POST /api/employees/:id/resend-invite
Same as #5 — invalidate old tokens, send new email.

Error (409): if already active (invite already completed)

8.8 POST /api/employees/:id/force-logout
Same as #5 — revoke all sessions.

8.9 GET /api/employees/export — Excel
Query params: same as list

Response: Excel download
Filename: Employees_2026-12-21.xlsx

Columns: Employee Code, Name, Email, Mobile, Role, Manager, Status, 2FA, Last Login, Created At

8.10 Impersonation (own city team only)
POST /api/impersonation/start — same as #5 with extra validation:

javascript
// City Admin can only impersonate own city employees
const target = await getUser(target_user_id);
if (target.city_id !== currentUser.city_id) {
  return 403 "Cannot impersonate employees from other cities";
}
if (!['call_center_manager','call_center_executive','sales_manager','sales_executive'].includes(target.role_slug)) {
  return 403 "Can only impersonate own city team members";
}
Everything else: same as #5 — password re-enter, 30 min max, read-only default, banner, audit both IDs, silent notification.

9. FRONTEND SCREENS
9.1 Employees List
URL: /admin/employees

text
┌──────────────────────────────────────────────────────────────┐
│  Employees · Jaipur                [Export ▾] [+ Add Employee]│
├──────────────────────────────────────────────────────────────┤
│  [Search______] [Role ▾] [Status ▾] [Show 🗑️]              │
├──────────────────────────────────────────────────────────────┤
│  ┌───────────┬─────────────┬────────────┬───────┬──────┬────┐│
│  │Code       │Name         │Role        │Status │2FA   │Last││
│  ├───────────┼─────────────┼────────────┼───────┼──────┼────┤│
│  │EMP0015    │Amit Kumar   │Sales Exec  │ 🟢    │ —    │2h  ││
│  │EMP0016    │Priya Singh  │CC Exec     │ 🟢    │ —    │1d  ││
│  │EMP0017    │Suresh Mgr   │Sales Mgr   │ 🟢    │ —    │3h  ││
│  │EMP0018    │Anil Verma   │CC Exec     │ ⏳    │ —    │Never││
│  └───────────┴─────────────┴────────────┴───────┴──────┴────┘│
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 30       20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Role badges:

🟦 CC Manager / Sales Manager

🟩 CC Executive / Sales Executive

Row actions:

View

Edit

Impersonate

Force Logout

Deactivate / Activate

Resend Invite (if pending_setup)

Delete

9.2 Add Employee Modal
text
┌──────────────────────────────────────┐
│  Add Employee                    ✕  │
├──────────────────────────────────────┤
│  Role *          [Dropdown ▾]       │
│    • Call Center Manager             │
│    • Call Center Executive           │
│    • Sales Manager                   │
│    • Sales Executive                 │
│  First Name *    [____________]     │
│  Last Name       [____________]     │
│  Email *         [____________]     │
│  Mobile *        [____________]     │
│  Manager         [Dropdown ▾]       │
│                  (Optional)         │
│  City            Jaipur (auto-locked)│
│                                      │
│  ℹ️ Invite email will be sent to      │
│  this email. Employee will set       │
│  password during setup.               │
├──────────────────────────────────────┤
│           [Cancel]  [Send Invite]   │
└──────────────────────────────────────┘
Role dropdown: 4 internal roles only. Cannot see Super Admin, City Admin, Accountant, Marketing, HR Manager.

Manager dropdown: filtered by role:

If CC Executive → CC Manager of own city

If Sales Executive → Sales Manager of own city

If Manager roles → optional (no manager)

City: auto-locked, displayed as read-only badge

9.3 Employee Detail
URL: /admin/employees/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Amit Kumar · EMP0015                [Edit] [⋮]    │
├──────────────────────────────────────────────────────────────┤
│  BASIC INFO                                                   │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Employee Code       │ EMP0015                        │    │
│  │ Email               │ amit@company.com               │    │
│  │ Mobile              │ 9876543210                     │    │
│  │ Role                │ Sales Executive                │    │
│  │ Manager             │ Suresh Manager                 │    │
│  │ City                │ Jaipur                         │    │
│  │ Status              │ 🟢 Active                       │    │
│  │ 2FA                 │ Not enabled                    │    │
│  │ Last Login          │ 2 hours ago · 1.2.3.4         │    │
│  │ Created             │ Dec 1, 2026 · by City Admin   │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  PERFORMANCE (Last 30 days)                                   │
│  ┌────────────┬────────────┬────────────┬────────────────┐   │
│  │Leads       │Site Visits │Bookings    │Conversion      │   │
│  │   45       │    20      │     5      │   11.11%       │   │
│  └────────────┴────────────┴────────────┴────────────────┘   │
│                                                               │
│  ACTIVE SESSIONS (2)                     [Force Logout All]   │
│  • Chrome on macOS · 1.2.3.4 · Last active 2 min ago         │
│  • Safari on iPhone · 5.6.7.8 · Last active 1 hour ago       │
│                                                               │
│  RECENT AUDIT LOG                                             │
│  [View full →]                                                │
└──────────────────────────────────────────────────────────────┘
Performance metrics — role-specific:

Sales Executive: leads_assigned, site_visits, bookings, conversion %

CC Executive: leads_assigned, calls_made, follow_ups, conversion %

Managers: team_bookings, team_conversion, team_size

9.4 Impersonation Banner
Same as #5 — persistent banner when impersonating:

text
┌────────────────────────────────────────────────────────────┐
│  👁 You are impersonating Amit Kumar (Sales Executive)     │
│  Mode: Read-only                    [End Impersonation] ⏱  │
└────────────────────────────────────────────────────────────┘
10. BUSINESS RULES
#	Rule	Enforcement
BR-1	City Admin creates only 4 internal roles	Backend validation
BR-2	Cannot create Super Admin / City Admin / Accountant / Marketing / HR Manager	Backend validation
BR-3	Employee city = auto-locked to currentUser.city_id	Backend (middleware)
BR-4	Only own city employees visible	Backend scope filter
BR-5	Cannot edit role / city / employee_code	Backend validation
BR-6	Invite-based creation only	No direct password
BR-7	Invite single-use, expires after TTL (48h default)	user_invite_tokens
BR-8	2FA optional for internal roles	Not enforced
BR-9	Deactivate — allowed anytime, auto-revoke sessions	No block
BR-10	Delete — blocked if active leads/bookings	Pre-check
BR-11	Cannot delete self	Validation
BR-12	Cannot delete last manager of a role	Validation (optional)
BR-13	Impersonation — own city team only	Backend validation
BR-14	Impersonation — password re-enter, 30 min, banner, audit	From #5
BR-15	Email/mobile unique globally	DB + validation
BR-16	Manager must be valid role in own city	Validation
BR-17	Force logout — revoke all sessions	user_sessions
BR-18	Resend invite — only for pending_setup	Validation
BR-19	No bulk actions	Phase 1
BR-20	Excel export — filtered	Export endpoint
BR-21	All writes audit logged	audit_logs
BR-22	Accountant / Marketing / HR cannot see City Admin's employee management	RBAC
11. AUDIT LOG EVENTS
Event	entity_type	action
Employee created	user	create
Invite sent	user	invite_sent
Invite resent	user	invite_resent
Invite completed	user	invite_completed
Employee updated	user	update
Status changed	user	status_change
Employee deleted	user	delete
Force logout	user	force_logout
Impersonation start	impersonation	start
Impersonation end	impersonation	end
Action during impersonation	varies	varies (with impersonator_id)
12. UI STATES
Loading states
List skeleton

Detail skeleton

Button loading

Empty states
State	Display
No employees yet	"No employees yet" + "Add Employee" CTA
No filter results	"No employees found matching filters" + "Clear Filters"
No performance data	"No activity yet"
Error states
API error → toast

Block error (409) → modal with details

Validation error → inline

Forbidden (403) → "You don't have access"

Success states
Created → toast "Invite sent to email"

Updated → toast

Status changed → toast

Deleted → toast + row removed

Force logout → toast

13. ACCEPTANCE CRITERIA
List
□ Employee list loads with filters + pagination
□ Only own city employees visible
□ Filter by search, role, status, show deleted
□ Role badges correct
□ Pagination: 20/page
Create
□ Add Employee modal — only 4 roles in dropdown
□ City auto-locked to own city
□ Invite email sent
□ Optimistic add to list (pending_setup)
□ Cannot create Super Admin / City Admin / Accountant / Marketing / HR Manager (403)
Detail
□ Employee detail loads
□ Performance metrics shown (role-specific)
□ Active sessions shown
□ Audit log link works
Edit
□ Name, email, mobile editable
□ Manager editable (validated)
□ Role locked (cannot edit)
□ City locked (cannot edit)
Status Change
□ Deactivate works anytime
□ Sessions revoked
□ Reactivate works
Delete
□ Blocked if active leads/bookings (with details)
□ Allowed otherwise (soft delete)
□ Cannot delete self
Impersonation
□ Own city team only
□ Other city employee → 403
□ Password re-enter required
□ 30 min auto-expire
□ Banner shown
□ Audit both IDs
Export
□ Excel export works (filtered)
General
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
14. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/employees — list (own city scope)
□ POST /api/employees — create + invite (4 roles only)
□ GET /api/employees/:id — detail + performance
□ PATCH /api/employees/:id — update (locked fields)
□ PATCH /api/employees/:id/status — status change
□ DELETE /api/employees/:id — soft delete (block check)
□ POST /api/employees/:id/resend-invite
□ POST /api/employees/:id/force-logout
□ GET /api/employees/export — Excel
□ City scope middleware (auto-filter city_id)
□ Role validation (4 internal roles only)
□ Block check for delete (active leads/bookings)
□ Impersonation validation (own city team only)
□ Email template: employee invite
□ Audit log integration
Frontend
□ Employees list page
□ Filter bar
□ Pagination
□ Add Employee modal (4 roles only)
□ Manager dropdown (role-filtered)
□ Detail page + performance widget
□ Edit modal
□ Deactivate confirmation
□ Delete confirmation (with block case)
□ Resend invite
□ Force logout
□ Impersonation modal + banner (reused from #5)
□ Export dropdown (Excel)
□ Optimistic UI
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Responsive layout
15. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-CA-02

text

---

## 🎯 Next: RESPONSIBILITY-CA-03 — Leads Management

