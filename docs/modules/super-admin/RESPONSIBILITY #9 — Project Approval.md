# RESPONSIBILITY #9 — Project Approval (Super Admin + City Admin)

**Sequence:** #9  
**Role:** City Admin (primary — own city) + Super Admin (parallel/override access)  
**Depends on:** #1 Auth, #3 Cities, #4 Roles & Permissions, #7 Builder Onboarding  
**Blocks:** #10 Inventory Verification, #11 Booking, customer portal visibility, partner project access

---

## 1. OVERVIEW

Builder Portal (#7) se builder projects create karta hai (draft) → submit for approval → **pending_approval** queue mein aata hai. City Admin (own city) ya Super Admin (parallel access) review karta hai → Approve / Reject.

**Core principle:** 
- City Admin **primary approver** for own city's projects
- Super Admin **parallel access** — can approve any project (oversight)
- If city has no City Admin assigned → Super Admin must approve
- **No admin edits** on project content — only approve/reject/unpublish/archive actions
- Any edit on published project → **auto-unpublish → draft** (builder fixes + resubmits)

---

## 2. PREREQUISITES

- [ ] #1 Auth complete
- [ ] #3 Cities setup complete — city has City Admin assigned (or Super Admin will approve)
- [ ] #4 Roles & Permissions complete — `project.approve` permission configured
- [ ] #7 Builder Onboarding complete — builders can create projects via Builder Portal
- [ ] Phase 1 base tables: `projects`, `project_media`, `units`, `builders`, `builder_city_mappings`, `audit_logs`, `notifications`
- [ ] New columns on `projects` table (Section 6)
- [ ] Email service configured
- [ ] Notification infra (from #1) configured

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| Q1 | Approval authority | **A** — City Admin (own city) primary; Super Admin parallel/override |
| Q2 | Approval workflow | **A** — Single approval (tabbed review → Approve/Reject) |
| Q3 | Rejection reason | **A** — Mandatory |
| Q4 | Edits after publish | **A** — Auto-unpublish → draft; builder fixes + resubmits |
| Q5 | Statuses | 5 statuses + unpublish action (Section 5) |
| Q6 | Admin edit on project | **A** — No edit; approve/reject/comment only |
| Q7 | RERA verification | **A — Store only, no verification** |
| Q8 | Media verification | **A** — Bulk review (part of project approval) |
| Q9 | Unit verification | **A** — Initial units part of project approval |
| Q10 | Bulk approve | **A** — No bulk approve |
| Q11 | SLA / time limits | **A — No SLA** (no auto-approve, no reminders from this module) |
| Q12 | Notifications | All 5 events (Section 10) |
| Q13 | City selection consistency | Builder must be city-mapped; no admin → Super Admin approves |
| Q14 | Super Admin direct project create | **A** — No (builder creates only) |
| Q15 | Builder visibility of feedback | Sees rejection reasons, not reviewer name |
| Q16 | Admin archive | **A** — Allowed with reason |
| Q17 | Initial unit approval | **B** — Builder sets initial unit status |
| Q18 | Project RERA | Optional |
| Q19 | Export | Excel only |
| Q20 | Filters / columns | Section 11.1 |
| Q21 | Re-publish after archive | **A** — No (create new) |
| Q22 | Unpublish vs archive | **C** — Both actions (unpublish = temporary, archive = permanent) |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Approval queue** (pending projects list, filtered by city for City Admin)
- **Review screen** — tabbed view: Basic Info | Media | Units | History
- **Approve** — publish project
- **Reject** — with mandatory reason → builder fixes + resubmits
- **Unpublish** — published → draft (builder fixes + resubmits)
- **Archive** — any state → archived (permanent)
- **Internal notes** — reviewer-only comments (not visible to builder)
- **Review history** — audit trail of approvals/rejections/unpublishes
- **Notifications** — 5 events (Section 10)
- **Excel export** — filtered list
- **Audit log** — all actions
- **Filters + pagination** — list view

### ❌ OUT OF SCOPE

- Project creation — Builder Portal (#7)
- Media upload/editing — Builder Portal
- Unit creation/editing — Builder Portal
- Inventory verification (post-publish unit changes) — Responsibility #10
- Admin field edits on project — not allowed (Q6=A)
- Bulk approve — Phase 1 no
- SLA / auto-approve / reminder emails — Phase 1 no
- RERA verification — store only (Q7=A)
- Re-publish after archive — no (create new) (Q21=A)
- Builder re-verification — not needed

---

## 5. PROJECT STATUSES & TRANSITIONS

### Statuses

| Status | Meaning | Customer visible? | Partner visible? |
|---|---|---|---|
| `draft` | Builder working — not submitted | ❌ | ❌ |
| `pending_approval` | Submitted — in approval queue | ❌ | ❌ |
| `published` | Approved — live | ✅ | ✅ (mapped cities) |
| `rejected` | Reviewer rejected — builder must fix | ❌ | ❌ |
| `archived` | Permanently removed from active use | ❌ | ❌ |

### Transition matrix

| From → To | Trigger | Who |
|---|---|---|
| `draft` → `pending_approval` | Builder submits for approval | Builder |
| `pending_approval` → `published` | Approve | City Admin / Super Admin |
| `pending_approval` → `rejected` | Reject (with reason) | City Admin / Super Admin |
| `published` → `draft` | Auto-unpublish on builder edit | System |
| `published` → `draft` | Admin unpublish (with reason) | City Admin / Super Admin |
| `published` → `archived` | Admin archive (with reason) | City Admin / Super Admin |
| `rejected` → `pending_approval` | Builder fixes + resubmits | Builder |
| `draft` → `pending_approval` | Builder submits | Builder |
| `archived` → * | ❌ (permanent — no exit) | — |

**Auto-unpublish rule (Q4=A):**
Builder edits a published project (name, description, media, etc.)
↓
System: project.status = 'draft' (auto-unpublished)
↓
Builder finishes edits → submits → 'pending_approval'
↓
Admin reviews → 'published' or 'rejected'

text

**Note:** During the draft / pending_approval phase, project is hidden from customers and partners. Previous published state is not preserved (Phase 1 simplicity).

---

## 6. DATABASE SCHEMA

### ALTER `projects` table

```sql
ALTER TABLE projects
    ADD COLUMN reviewed_by BIGINT REFERENCES users(id),          -- reviewer who approved/rejected
    ADD COLUMN reviewed_at TIMESTAMPTZ,
    ADD COLUMN unpublished_by BIGINT REFERENCES users(id),
    ADD COLUMN unpublished_at TIMESTAMPTZ,
    ADD COLUMN unpublished_reason TEXT,
    ADD COLUMN archived_by BIGINT REFERENCES users(id),
    ADD COLUMN archived_at TIMESTAMPTZ,
    ADD COLUMN archived_reason TEXT,
    ADD COLUMN internal_notes TEXT;

CREATE INDEX idx_projects_status     ON projects(status);
CREATE INDEX idx_projects_city       ON projects(city_id);
CREATE INDEX idx_projects_builder    ON projects(builder_id);
CREATE INDEX idx_projects_submitted  ON projects(created_at) WHERE status = 'pending_approval';
New table: project_review_history
Purpose: Audit-friendly review trail per project (approval, rejection, unpublish, archive, resubmit).

sql
CREATE TABLE project_review_history (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id      BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    from_status     VARCHAR(30) NOT NULL,
    to_status       VARCHAR(30) NOT NULL,
    action          VARCHAR(30) NOT NULL,           -- submitted | approved | rejected | unpublished | archived | resubmitted | auto_unpublished
    actor_type      VARCHAR(20) NOT NULL,           -- builder | city_admin | super_admin | system
    actor_id        BIGINT,                          -- user id (or builder id for builder actions)
    reason          TEXT,                            -- rejection / unpublish / archive reason
    internal_notes  TEXT,                            -- reviewer-only notes (null for builder actions)
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_prh_project ON project_review_history(project_id);
CREATE INDEX idx_prh_created ON project_review_history(created_at DESC);
Existing columns (from Phase 1 — confirm)
sql
-- projects table already has:
--   id, project_code, builder_id, city_id, name, description,
--   project_type, location, rera_number, status, created_by,
--   approved_by, approved_at, rejection_reason, created_at, updated_at, deleted_at
Reused columns:

approved_by — kept for backward compat; but reviewed_by now covers approve/reject

approved_at — same

rejection_reason — used for reject action reason

Note: reviewed_by / reviewed_at is the canonical reviewer field going forward. approved_by / approved_at remain populated on approve for backward compat.

7. API ENDPOINTS
7.1 Approval Queue (Admin side)
#	Method	Endpoint	Purpose
1	GET	/api/projects/pending-approval	Pending approval queue
2	GET	/api/projects/pending-approval/:id	Review detail (tabbed data)
3	POST	/api/projects/:id/approve	Approve → publish
4	POST	/api/projects/:id/reject	Reject (mandatory reason)
5	POST	/api/projects/:id/unpublish	Unpublish (published → draft)
6	POST	/api/projects/:id/archive	Archive (any → archived)
7	POST	/api/projects/:id/internal-notes	Save internal notes
7.2 Project List / Export (Admin side)
#	Method	Endpoint	Purpose
8	GET	/api/projects	Full project list (filter + pagination)
9	GET	/api/projects/:id	Project detail (admin view)
10	GET	/api/projects/export	Excel export
7.3 Builder side (cross-responsibility — reused from #7)
#	Method	Endpoint	Purpose
—	(Builder Portal)	/api/builder/projects/:id/submit	Builder submits draft → pending_approval
—	(Builder Portal)	/api/builder/projects/:id (PATCH)	Builder edit → triggers auto-unpublish
Note: Builder side endpoints are part of Builder Portal (#7 infrastructure). This responsibility only defines the approval side.

8. API DETAILS
8.1 GET /api/projects/pending-approval — Approval Queue
Query params:

text
?city_id=1                  (optional — for super_admin; city_admin auto-scoped to own city)
&builder_id=5               (optional)
&project_type=residential   (optional — residential | commercial)
&page=1                     (default 1)
&limit=20                   (default 20, max 100)
&sort_by=created_at         (created_at | name | city | builder)
&sort_order=asc             (default asc — oldest first)
Role scoping:

City Admin — auto-filtered to city_id = own city

Super Admin — all cities (or filtered by city_id param)

Response:

json
{
  "data": [
    {
      "id": 25,
      "project_code": "PRJ0025",
      "name": "Green Valley Residency",
      "builder": { "id": 1, "name": "ABC Developers" },
      "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
      "project_type": "residential",
      "location": "Ajmer Road, Jaipur",
      "rera_number": "RJ/RERA/2026/001",
      "units_count": 100,
      "media_count": 12,
      "submitted_at": "2026-12-20T09:00:00Z",
      "status": "pending_approval"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 5,
    "total_pages": 1
  }
}
8.2 GET /api/projects/pending-approval/:id — Review Detail
Response:

json
{
  "id": 25,
  "project_code": "PRJ0025",
  "name": "Green Valley Residency",
  "description": "Luxury residential project...",
  "project_type": "residential",
  "location": "Ajmer Road, Jaipur",
  "rera_number": "RJ/RERA/2026/001",
  "status": "pending_approval",
  "builder": {
    "id": 1,
    "builder_code": "BLD0001",
    "name": "ABC Developers",
    "type": "national",
    "contact_email": "info@abcdev.com",
    "contact_mobile": "9876543210"
  },
  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "media": [
    { "id": 101, "type": "image", "url": "https://s3.../img1.jpg", "sort_order": 0 },
    { "id": 102, "type": "video", "url": "https://s3.../vid1.mp4", "sort_order": 1 },
    { "id": 103, "type": "floor_plan", "url": "https://s3.../fp1.pdf", "sort_order": 2 },
    { "id": 104, "type": "brochure", "url": "https://s3.../brochure.pdf", "sort_order": 3 },
    { "id": 105, "type": "price_list", "url": "https://s3.../prices.pdf", "sort_order": 4 }
  ],
  "units": {
    "total": 100,
    "by_status": {
      "available": 85,
      "on_hold": 10,
      "blocked": 5
    },
    "sample": [
      { "id": 1001, "unit_number": "A-101", "floor": "1", "unit_type": "2 BHK", "area_sqft": 1000, "price": 4500000, "status": "available" },
      { "id": 1002, "unit_number": "A-102", "floor": "1", "unit_type": "3 BHK", "area_sqft": 1400, "price": 6500000, "status": "available" }
    ]
  },
  "submitted_at": "2026-12-20T09:00:00Z",
  "internal_notes": null,
  "review_history": [
    {
      "action": "submitted",
      "from_status": "draft",
      "to_status": "pending_approval",
      "actor_type": "builder",
      "actor_id": 1,
      "created_at": "2026-12-20T09:00:00Z"
    }
  ],
  "can_approve": true,
  "can_reject": true
}
Access rules:

City Admin: only own city projects (else 403)

Super Admin: any project

8.3 POST /api/projects/:id/approve — Approve
Request:

json
{
  "internal_notes": "Looks good"  // optional
}
Validation:

Project status must be pending_approval

Reviewer is City Admin (own city) or Super Admin

Project city must match reviewer's city (if City Admin)

On success:

projects.status = 'published'

projects.reviewed_by = current_user

projects.reviewed_at = NOW()

projects.approved_by = current_user (backward compat)

projects.approved_at = NOW()

Insert project_review_history row (action = 'approved')

Send notifications:

Builder — project approved

Partners (in project's city) — new project available

Audit log

Success (200):

json
{
  "id": 25,
  "status": "published",
  "reviewed_by": { "id": 5, "name": "Rahul Sharma" },
  "reviewed_at": "2026-12-20T10:00:00Z",
  "message": "Project approved and published."
}
Errors:

400 — project not in pending_approval status

403 — City Admin trying to approve other city's project

404 — project not found

8.4 POST /api/projects/:id/reject — Reject
Request:

json
{
  "reason": "Missing RERA certificate and 2 floor plans"  // REQUIRED per Q3=A
}
Validation:

Project status = pending_approval

reason — required, 10–1000 chars

Reviewer is City Admin (own city) or Super Admin

On success:

projects.status = 'rejected'

projects.reviewed_by = current_user

projects.reviewed_at = NOW()

projects.rejection_reason = reason

Insert project_review_history row (action = 'rejected')

Send notification to Builder (with reason)

Audit log

Success (200):

json
{
  "id": 25,
  "status": "rejected",
  "reason": "Missing RERA certificate and 2 floor plans",
  "message": "Project rejected. Builder notified."
}
Builder can then:

Edit project (stays rejected while editing? or goes to draft?) — Recommendation: editing a rejected project → draft → builder submits → pending_approval

Resubmit → back in queue

8.5 POST /api/projects/:id/unpublish — Unpublish
Request:

json
{
  "reason": "RERA compliance issue — needs correction"  // REQUIRED
}
Validation:

Project status = published

reason — required, 10–1000 chars

Reviewer is City Admin (own city) or Super Admin

On success:

projects.status = 'draft'

projects.unpublished_by = current_user

projects.unpublished_at = NOW()

projects.unpublished_reason = reason

Insert project_review_history row (action = 'unpublished')

Send notification to Builder (with reason)

Audit log

Success (200):

json
{
  "id": 25,
  "status": "draft",
  "reason": "RERA compliance issue — needs correction",
  "message": "Project unpublished. Builder notified to fix and resubmit."
}
Builder can then: edit → submit → pending_approval

8.6 POST /api/projects/:id/archive — Archive
Request:

json
{
  "reason": "RERA expired — project discontinued"  // REQUIRED
}
Validation:

Project status in pending_approval | published | rejected | draft

reason — required, 10–1000 chars

Reviewer is City Admin (own city) or Super Admin

Block if active bookings exist?

Block check:

If any active bookings (bookings.status IN ('pending','builder_confirmed','crm_verified','confirmed') for this project) → block ("Complete or cancel active bookings first")

On success:

projects.status = 'archived'

projects.archived_by = current_user

projects.archived_at = NOW()

projects.archived_reason = reason

Insert project_review_history row (action = 'archived')

Send notification to Builder (with reason)

Audit log

Success (200):

json
{
  "id": 25,
  "status": "archived",
  "reason": "RERA expired — project discontinued",
  "message": "Project archived."
}
Block (409):

json
{
  "error": "active_bookings_exist",
  "message": "Cannot archive: project has 3 active bookings",
  "details": { "active_bookings_count": 3 }
}
Note: Archive is permanent — no unarchive action (Q21=A).

8.7 POST /api/projects/:id/internal-notes
Request:

json
{
  "internal_notes": "Follow up with builder about parking details"
}
Validation:

Reviewer is City Admin (own city) or Super Admin

Project exists

On success:

Update projects.internal_notes

Audit log (internal note change)

Internal notes not visible to builder

Success (200):

json
{
  "id": 25,
  "internal_notes": "Follow up with builder about parking details",
  "updated_at": "2026-12-20T10:00:00Z"
}
Note: Internal notes are cumulative — each update appends to history (or replaces?). Recommend: append to review_history as separate entries with internal_notes field. Main projects.internal_notes = latest note only.

8.8 GET /api/projects — Full List
Query params:

text
?search=green valley              (name, project_code)
&city_id=1
&builder_id=5
&project_type=residential|commercial|all
&status=draft|pending_approval|published|rejected|archived|all
&show_archived=false              (default false — exclude archived)
&page=1&limit=20
&sort_by=name|created_at|updated_at|status
&sort_order=asc|desc
Role scoping:

City Admin: only own city

Super Admin: all cities

Response:

json
{
  "data": [
    {
      "id": 25,
      "project_code": "PRJ0025",
      "name": "Green Valley Residency",
      "builder": { "id": 1, "name": "ABC Developers" },
      "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
      "project_type": "residential",
      "units_count": 100,
      "status": "published",
      "rera_number": "RJ/RERA/2026/001",
      "submitted_at": "2026-12-20T09:00:00Z",
      "reviewed_by": { "id": 5, "name": "Rahul Sharma" },
      "reviewed_at": "2026-12-20T10:00:00Z",
      "published_at": "2026-12-20T10:00:00Z"
    }
  ],
  "pagination": { ... }
}
8.9 GET /api/projects/:id — Detail
Same as 8.2 but for any status (not just pending). Includes full review history.

8.10 GET /api/projects/export — Excel Export
Query params: same as list

Response: Excel file download
Filename: Projects_2026-12-20.xlsx

Columns: Project Code, Name, Builder, City, Type, Units Count, Status, RERA, Submitted At, Reviewed By, Reviewed At, Published At, Archived At

9. FRONTEND SCREENS
9.1 Approval Queue
URL: /admin/projects/pending-approval

text
┌──────────────────────────────────────────────────────────────┐
│  Projects Pending Approval (5)                                │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [City ▾] [Builder ▾] [Type ▾]               │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────────┬────────────┬───────┬────┬────┐ │
│  │Code  │Name              │Builder     │City   │Unit│Sub.│ │
│  ├──────┼──────────────────┼────────────┼───────┼────┼────┤ │
│  │PRJ025│Green Valley      │ABC Dev.    │Jaipur │100 │2h  │ │
│  │PRJ026│Skyline Towers    │XYZ Builders│Delhi  │ 80 │1d  │ │
│  └──────┴──────────────────┴────────────┴───────┴────┴────┘ │
│                                                              │
│  ◀ 1 2 ▶   Showing 1–20 of 5        20 per page ▾         │
└──────────────────────────────────────────────────────────────┘
Row click → Review detail page

Note: City Admin sees only own city's pending projects. Super Admin sees all.

9.2 Review Detail
URL: /admin/projects/pending-approval/:id

text
┌──────────────────────────────────────────────────────────────┐
│  ← Back   Review: Green Valley Residency · PRJ0025           │
├──────────────────────────────────────────────────────────────┤
│  [Basic Info] [Media (12)] [Units (100)] [History]           │
├──────────────────────────────────────────────────────────────┤
│                                                               │
│  TAB: BASIC INFO                                              │
│  ┌─────────────────────┬────────────────────────────────┐    │
│  │ Project Name        │ Green Valley Residency         │    │
│  │ Builder             │ ABC Developers · BLD0001       │    │
│  │ Builder Type        │ National                       │    │
│  │ City                │ Jaipur (RJ)                    │    │
│  │ Type                │ Residential                    │    │
│  │ Location            │ Ajmer Road, Jaipur             │    │
│  │ RERA Number         │ RJ/RERA/2026/001               │    │
│  │ Submitted           │ Dec 20, 2026 · 2h ago         │    │
│  │ Description         │ Luxury residential project...  │    │
│  └─────────────────────┴────────────────────────────────┘    │
│                                                               │
│  INTERNAL NOTES (not visible to builder)                      │
│  [____________________________________________]              │
│  [Save Notes]                                                 │
│                                                               │
├──────────────────────────────────────────────────────────────┤
│  BOTTOM ACTION BAR (sticky)                                   │
│  ┌──────────────────────────────────────────────────────┐    │
│  │             [Reject]  [Approve & Publish]            │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
Tabs:

Tab: Media — grid of images/videos/floor plans/brochures/price lists with preview

Tab: Units — table of units with status (available/on_hold/blocked), area, price. Summary at top.

Tab: History — review history timeline (submitted, rejected, approved, etc.)

Actions:

Approve — confirmation modal → approve → success toast → redirect to project list

Reject — modal with mandatory reason field → reject → success toast → redirect back to queue

9.3 Reject Modal
text
┌──────────────────────────────────────┐
│  Reject Project                  ✕  │
├──────────────────────────────────────┤
│  "Green Valley Residency" · PRJ0025  │
│                                      │
│  Reason * (mandatory)                │
│  ┌──────────────────────────────────┐│
│  │ Missing RERA certificate,        ││
│  │ 2 floor plans, and price list    ││
│  │                                  ││
│  └──────────────────────────────────┘│
│  10–1000 characters                  │
│                                      │
│  ⚠️ Builder will see this reason.   │
├──────────────────────────────────────┤
│           [Cancel]  [Reject]         │
└──────────────────────────────────────┘
9.4 Approve Confirmation
text
┌──────────────────────────────────────┐
│  Approve & Publish Project       ✕  │
├──────────────────────────────────────┤
│  "Green Valley Residency" · PRJ0025  │
│                                      │
│  Once approved:                      │
│  ✅ Project will be visible on        │
│     customer portal                   │
│  ✅ Partners in Jaipur can submit     │
│     leads for this project            │
│  ✅ Inventory becomes bookable        │
│                                      │
│  [Cancel]  [Approve & Publish]       │
└──────────────────────────────────────┘
9.5 All Projects List (Admin view)
URL: /admin/projects

text
┌──────────────────────────────────────────────────────────────┐
│  Projects                          [Export ▾]                 │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [City ▾] [Builder ▾] [Type ▾] [Status ▾]    │
│  [Show Archived ☐]                                            │
├──────────────────────────────────────────────────────────────┤
│  ┌──────┬──────────────────┬────────────┬───────┬──────┬───┐ │
│  │Code  │Name              │Builder     │City   │Status│Act│ │
│  ├──────┼──────────────────┼────────────┼───────┼──────┼───┤ │
│  │PRJ025│Green Valley      │ABC Dev.    │Jaipur │ 🟢   │[⋮]│ │
│  │PRJ026│Skyline Towers    │XYZ Builders│Delhi  │ 🟡   │[⋮]│ │
│  │PRJ027│Sunrise Villas    │ABC Dev.    │Jaipur │ 🔴   │[⋮]│ │
│  └──────┴──────────────────┴────────────┴───────┴──────┴───┘ │
└──────────────────────────────────────────────────────────────┘
Row actions:

View / Review (if pending_approval)

Unpublish (if published)

Archive (any non-archived)

View History

Status badges:

🟢 Published

🟡 Pending Approval

🔴 Rejected

⚪ Draft

⚫ Archived

9.6 Unpublish / Archive Modals
Unpublish modal:

text
┌──────────────────────────────────────┐
│  Unpublish Project               ✕  │
├──────────────────────────────────────┤
│  "Green Valley Residency" · PRJ0025  │
│                                      │
│  ⚠️ This will:                       │
│  • Hide project from customer portal  │
│  • Block partner lead submissions     │
│  • Move to draft — builder must      │
│    fix and resubmit                   │
│                                      │
│  Reason * (mandatory)                 │
│  [________________________________]  │
├──────────────────────────────────────┤
│           [Cancel]  [Unpublish]      │
└──────────────────────────────────────┘
Archive modal: similar, but warns "permanent — cannot be undone"

10. NOTIFICATIONS
Event	Notify	Channel
Project submitted for approval	City Admin (of project's city) + Super Admin	Email + in-app
Project approved	Builder	Email + in-app
Project rejected	Builder (with reason)	Email + in-app
Project published	Partners in project's city	Email (digest)
Project archived	Builder (with reason)	Email + in-app
Note: "Project published" notification to partners — use a digest (daily/weekly summary) or instant? Phase 1: instant email to partners mapped to project's city.

11. LIST FILTERS & COLUMNS
11.1 Filters
Filter	Type
Search	Text (name, project_code)
City	Dropdown (multi-select)
Builder	Dropdown (multi-select)
Project Type	Dropdown (residential / commercial / all)
Status	Dropdown (draft / pending_approval / published / rejected / archived / all)
Show Archived	Toggle (default OFF)
11.2 Columns
Column	Details
Project Code	Auto-generated
Name	—
Builder	Name
City	Name + state code
Type	Residential / Commercial
Units Count	Total units
Status	Badge
RERA	Number (or "—")
Submitted At	Timestamp (if submitted)
Reviewed By	Name (if reviewed)
Actions	Dropdown
12. EMAIL TEMPLATES
Project Submitted (to City Admin / Super Admin)
text
Subject: New project pending approval — [Project Name]

Hi [Reviewer Name],

A new project has been submitted for approval:

Project: [Project Name]
Builder: [Builder Name]
City: [City Name]
Type: [Residential/Commercial]
Units: [Total Units]

Review it here: [Review Link]

Thanks,
[Company Name]
Project Approved (to Builder)
text
Subject: Project approved — [Project Name]

Hi [Builder Contact Name],

Great news! Your project has been approved and published:

Project: [Project Name]
Code: [Project Code]
City: [City Name]

It is now visible on the customer portal and to partners in [City].

Thanks,
[Company Name]
Project Rejected (to Builder)
text
Subject: Project needs changes — [Project Name]

Hi [Builder Contact Name],

Your project submission needs changes before it can be published:

Project: [Project Name]
Reason: [Rejection Reason]

Please update the project in your Builder Portal and resubmit.

[Open Project Link]

Thanks,
[Company Name]
Project Unpublished (to Builder)
text
Subject: Project unpublished — [Project Name]

Hi [Builder Contact Name],

Your published project has been unpublished and requires changes:

Project: [Project Name]
Reason: [Unpublish Reason]

Please update the project in your Builder Portal and resubmit.

[Open Project Link]

Thanks,
[Company Name]
Project Archived (to Builder)
text
Subject: Project archived — [Project Name]

Hi [Builder Contact Name],

Your project has been archived:

Project: [Project Name]
Reason: [Archive Reason]

This action is permanent. The project cannot be republished.

Thanks,
[Company Name]
Project Published (to Partners)
text
Subject: New project available — [Project Name]

Hi [Partner Name],

A new project is now available for lead submission:

Project: [Project Name]
Builder: [Builder Name]
City: [City Name]
Location: [Project Location]

Submit leads from your Partner Portal: [Partner Portal Link]

Thanks,
[Company Name]
13. BUSINESS RULES
#	Rule	Enforcement
BR-1	City Admin approves own city's projects	Backend scope filter
BR-2	Super Admin approves any project (parallel/override)	Backend access
BR-3	If city has no City Admin → Super Admin must approve	Validation (or not needed — Super Admin always has access)
BR-4	Approval requires pending_approval status	Backend check
BR-5	Rejection reason mandatory (10–1000 chars)	Validation
BR-6	Unpublish reason mandatory	Validation
BR-7	Archive reason mandatory	Validation
BR-8	Auto-unpublish on builder edit of published project	Backend trigger on PATCH
BR-9	Archive is permanent — no unarchive	No endpoint
BR-10	Archive blocked if active bookings exist	Pre-check
BR-11	No admin field edits (approve/reject/comment only)	No PATCH endpoint on project fields for admin
BR-12	Internal notes not visible to builder	API filter + separate field
BR-13	Builder sees rejection/unpublish/archive reasons, not reviewer name	Response filter
BR-14	Bulk approve not supported	No endpoint
BR-15	No SLA / auto-approve	No timer
BR-16	RERA store-only (no verification flag)	No verification field
BR-17	Media verification is bulk (part of approval)	No per-media tracking
BR-18	Initial units verified with project	Part of approval flow
BR-19	Builder sets initial unit status	Builder side (Q17=B)
BR-20	Builder must be city-mapped for project's city	Validation on project create (builder side)
BR-21	Project city must be active	Validation
BR-22	Notifications sent for all 5 events	Backend
BR-23	Project published = visible to customer portal + partners	Backend flag
BR-24	Project unpublished/draft/rejected/archived = not visible	Backend flag
BR-25	All writes audit logged	audit_logs + project_review_history
BR-26	Excel export filtered list	Export endpoint
BR-27	Rejected project → builder edit → draft → resubmit	State machine
BR-28	No re-publish after archive	No endpoint
14. AUDIT LOG EVENTS
Event	entity_type	action	Logged data
Project approved	project	approve	reviewed_by, status change
Project rejected	project	reject	reason, reviewed_by
Project unpublished	project	unpublish	reason, unpublished_by
Project archived	project	archive	reason, archived_by
Internal notes updated	project	internal_notes_update	old vs new
Auto-unpublish (builder edit)	project	auto_unpublish	triggered_by = builder
Project submitted	project	submit	actor_type = builder (from #7)
Builder resubmitted after rejection	project	resubmit	from_status, to_status
View / list	❌	—	Not logged
15. UI STATES
Loading states
Queue list skeleton

Review detail skeleton

Tab switch loading

Action button loading

Empty states
State	Display
No pending approvals	"All caught up! No pending projects." 🎉
No projects yet	"No projects yet"
No filter results	"No projects found matching filters" + "Clear Filters"
No media	"No media uploaded"
No units	"No units added"
No history	"No review history yet"
Error states
API error → toast

Optimistic failure → rollback + toast

Block error (409) → modal with details

Validation error → inline error

Forbidden (403) → "You don't have access to this project"

Success states
Approved → toast "Project approved and published"

Rejected → toast "Project rejected. Builder notified."

Unpublished → toast "Project unpublished. Builder notified."

Archived → toast "Project archived."

Internal notes saved → toast

16. ACCEPTANCE CRITERIA
Approval Queue
□ Queue list loads with filters + pagination
□ City Admin sees only own city's pending projects
□ Super Admin sees all pending projects
□ Search by name / project code works
□ Filter by city, builder, type works
□ Sort by submitted time works (oldest first default)
Review Detail
□ Tabbed view works: Basic Info | Media | Units | History
□ Basic Info tab shows all fields + builder info
□ Media tab shows grid of images/videos/floor plans/brochures
□ Units tab shows unit summary + sample
□ History tab shows review history timeline
□ Internal notes editable + saved
□ Internal notes NOT visible to builder
Approve
□ Approve button → confirmation modal
□ Confirm → status = published
□ Builder notified (email + in-app)
□ Partners in project's city notified
□ Review history entry added
□ Audit log entry created
□ Project visible on customer portal
□ Partners can submit leads
Reject
□ Reject button → modal with mandatory reason
□ Reason validation (10–1000 chars)
□ Confirm → status = rejected
□ Builder notified with reason
□ Review history entry added
□ Builder can edit + resubmit
Unpublish
□ Unpublish action available on published projects
□ Reason mandatory
□ Confirm → status = draft
□ Builder notified with reason
□ Project hidden from customer + partners
□ Builder must fix + resubmit
Archive
□ Archive action available on any non-archived project
□ Reason mandatory
□ Blocked if active bookings exist (with count)
□ Confirm → status = archived
□ Builder notified with reason
□ No unarchive option available
Auto-Unpublish
□ Builder edit on published project → status = draft
□ History entry (auto_unpublish) created
□ Project hidden from customer/partner during edit phase
Notifications
□ Submitted → City Admin + Super Admin notified
□ Approved → Builder notified
□ Rejected → Builder notified with reason
□ Published → Partners notified
□ Archived → Builder notified
□ Unpublished → Builder notified
Export
□ Excel export works (filtered list)
General
□ All writes audit logged
□ Empty / error / loading states
□ Responsive (desktop + tablet)
□ Status badges consistent across screens
17. IMPLEMENTATION CHECKLIST
Backend
□ ALTER projects table (reviewer/unpublish/archive/notes fields)
□ Create project_review_history table
□ GET /api/projects/pending-approval — queue list
□ GET /api/projects/pending-approval/:id — review detail
□ POST /api/projects/:id/approve — approve
□ POST /api/projects/:id/reject — reject
□ POST /api/projects/:id/unpublish — unpublish
□ POST /api/projects/:id/archive — archive (block check)
□ POST /api/projects/:id/internal-notes — save notes
□ GET /api/projects — full list
□ GET /api/projects/:id — detail (any status)
□ GET /api/projects/export — Excel
□ City Admin scope filter middleware
□ Active booking check helper (for archive)
□ Review history helper
□ Notification triggers (5 events)
□ Email templates (6)
□ Audit log integration
□ Auto-unpublish trigger (from builder PATCH side)
□ Status transition validation
Frontend — Super Admin / City Admin
□ Approval queue page
□ Filter bar (search + city + builder + type)
□ Pagination
□ Review detail page with tabs
□ Basic Info tab
□ Media tab (grid + preview)
□ Units tab (table + summary)
□ History tab (timeline)
□ Internal notes editor
□ Approve button + confirmation modal
□ Reject button + reason modal
□ Unpublish button + reason modal
□ Archive button + reason modal
□ All Projects list page (with status filter)
□ Row actions (unpublish, archive, view history)
□ Export dropdown (Excel)
□ Status badges
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Optimistic UI updates
□ Responsive layout
Frontend — Builder Portal side (cross-responsibility)
□ Builder edit on published project → shows warning "editing will unpublish"
□ Resubmit after rejection/unpublish
□ View review history (with reasons, not reviewer names)
□ View internal notes? ❌ (not visible)
18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY #9

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-09-Project-Approval.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| Approver | City Admin (own city) + Super Admin (parallel) |
| Approval workflow | Single approval (tabbed review → 1 action) |
| Rejection reason | Mandatory (10–1000 chars) |
| Edit after publish | Auto-unpublish → draft → builder fixes → resubmit |
| Statuses | `draft`, `pending_approval`, `published`, `rejected`, `archived` |
| Admin field edit | ❌ No (approve/reject/notes only) |
| RERA verification | Store only (no verification flag) |
| Media verification | Bulk (part of approval) |
| Unit verification | Initial units part of approval; later changes = #10 |
| Bulk approve | ❌ No |
| SLA | ❌ No |
| Archive | Permanent; blocked if active bookings |
| Re-publish after archive | ❌ No (create new) |
| Unpublish vs archive | Both actions (temporary vs permanent) |
| Builder visibility | Reasons visible, reviewer name hidden |
| Export | Excel only |
| Bulk approve | ❌ No |
| Auto-unpublish trigger | Builder edit on published → draft |

---
