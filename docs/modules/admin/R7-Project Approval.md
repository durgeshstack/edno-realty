# RESPONSIBILITY-CA-07 — Project Approval (City Admin)

**Sequence:** CA-07 (City Admin #7)  
**Role:** City Admin  
**Depends on:** #1 Auth, #3 Cities, #9 Builders & Projects (Super Admin), CA-02 Employee Management  
**Blocks:** Lead creation against projects (CA-03), Site Visits (CA-04), Bookings (CA-05)

---

## 1. OVERVIEW

City Admin apne city ke **all projects** aur **project approval queue** manage karta hai — builder-submitted projects ko review, approve (publish), reject, unpublish, aur archive karne ke liye.

**Core principle:**
- **Auto-scoped to own city** (`projects.city_id = currentUser.city_id`)
- **Approve / Reject** — `pending_approval` projects ko review karna (parallel to Super Admin #9)
- **Unpublish / Archive** — live projects ko unpublish ya archive karna with mandatory reason
- **Internal notes** — City Admin review notes save karna
- **Excel export** — filtered project list export
- **Audit logged** — har write action `audit_logs` aur `project_review_history` mein record hota hai

**What City Admin does:**
- View all projects in own city (list + detail)
- View pending approval queue (`pending_approval`)
- Approve project → `published`
- Reject project → `rejected` (mandatory reason)
- Unpublish project → `unpublished` (mandatory reason)
- Archive project → `archived` (mandatory reason)
- Update internal review notes
- Export Excel

**What City Admin does NOT do:**
- Create projects directly (Builders submit / Super Admin creates)
- View or approve projects in other cities
- Delete projects (business data preserved)

---

## 2. PREREQUISITES

- [x] #1 Auth complete — City Admin login
- [x] #3 Cities setup complete — city active
- [x] #9 Projects module complete — `projects`, `project_media`, `project_review_history`, `units` tables
- [x] Builders mapped to own city

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Auto-filtered to own city** (`projects.city_id`) |
| D-2 | Approval | **Approve / Reject** `pending_approval` projects in own city |
| D-3 | Lifecycle actions | **Unpublish / Archive** with mandatory reason |
| D-4 | Create project | **❌ Not allowed** for City Admin |
| D-5 | Delete project | **❌ Not allowed** (archive only) |
| D-6 | Export | **Excel only** |
| D-7 | Audit & History | **Both `project_review_history` and `audit_logs`** |

---

## 4. SCOPE

### ✅ IN SCOPE
- Projects list (own city) — search, status, builder, project type filters
- Pending approval queue (`/city-admin/projects/approvals`)
- Project detail (`/city-admin/projects/:id`, `/city-admin/projects/approvals/:id`)
- Approve, Reject, Unpublish, Archive actions
- Internal notes update
- Review history timeline
- Excel export
- Stats KPIs

### ❌ OUT OF SCOPE
- Create project (`POST /api/projects` restricted to Super Admin)
- Cross-city project visibility or approval
- Hard delete project

---

## 5. PROJECT STATUSES

| Status | Meaning |
|---|---|
| `pending_approval` | Builder submitted — awaiting City Admin / Super Admin review |
| `published` | Approved and live for leads, site visits, and bookings |
| `rejected` | Rejected with reason |
| `unpublished` | Temporarily taken offline with reason |
| `archived` | Permanently archived |

---

## 6. DATABASE SCHEMA

Uses existing `projects`, `project_media`, `project_review_history`, and `units` tables (no schema changes needed).

City scoping:
```sql
WHERE projects.city_id = :currentUserCityId
  AND projects.deleted_at IS NULL
```

---

## 7. API ENDPOINTS

| # | Method | Endpoint | Purpose |
|---|---|---|---|
| 1 | GET | `/api/projects` | List projects (auto-scoped to own city for City Admin) |
| 2 | GET | `/api/projects/stats` | Project KPIs for own city |
| 3 | GET | `/api/projects/export` | Excel export |
| 4 | GET | `/api/projects/:id` | Project detail (city-scoped) |
| 5 | GET | `/api/projects/:id/history` | Review history timeline |
| 6 | POST | `/api/projects/:id/approve` | Approve & publish project |
| 7 | POST | `/api/projects/:id/reject` | Reject project with reason |
| 8 | POST | `/api/projects/:id/unpublish` | Unpublish project with reason |
| 9 | POST | `/api/projects/:id/archive` | Archive project with reason |
| 10 | PATCH | `/api/projects/:id/notes` | Update internal notes |

---

## 8. BUSINESS RULES

| # | Rule | Enforcement |
|---|---|---|
| BR-1 | All data auto-filtered to own city (`projects.city_id`) | Backend middleware/scope |
| BR-2 | City Admin cannot create projects (`POST /api/projects`) | `requireRoles('super_admin')` |
| BR-3 | Reject, Unpublish, Archive require reason | Zod validation |
| BR-4 | All review actions record `project_review_history` + `audit_logs` | Transaction |
| BR-5 | Cross-city project access returns 403 | `assertProjectCityScope` |

---

## 9. AUDIT LOG EVENTS

| Event | `entity_type` | `action` |
|---|---|---|
| Project approved | `project` | `approve` |
| Project rejected | `project` | `reject` |
| Project unpublished | `project` | `unpublish` |
| Project archived | `project` | `archive` |
| Project notes updated | `project` | `update_notes` |
| Projects exported | `report_export` | `export` |

---

## 10. IMPLEMENTATION CHECKLIST

### Backend
- [x] City scope resolution & cross-city guard on `/api/projects`
- [x] `GET /api/projects/stats`
- [x] `GET /api/projects/export`
- [x] `GET /api/projects/:id` & `GET /api/projects/:id/history`
- [x] Approve / Reject / Unpublish / Archive / Notes enabled for `city_admin` (own city)
- [x] Audit log integration

### Frontend
- [x] `/city-admin/projects` — All projects list
- [x] `/city-admin/projects/approvals` — Pending approval queue
- [x] `/city-admin/projects/:id` & `/city-admin/projects/approvals/:id` — Detail & review actions

END OF RESPONSIBILITY-CA-07
