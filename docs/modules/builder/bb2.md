# RESPONSIBILITY-BB-02 — Projects (Builder Portal)

**Sequence:** BB-02 (Builder Portal #2)

**Role:** Builder (external — single login)

**Depends on:** #1 Auth, #7 Builder Onboarding, #9 Project Approval, #10 Inventory Verification, #11 Booking Verification

**Blocks:** BB-03 Inventory, BB-04 Bookings — projects are the foundation

## 1. OVERVIEW

Builder apne **projects** manage karta hai — create draft, **map se exact location (lat/long) select**, edit, **upload multiple images & media**, add units, submit for approval. Published project edit karna ho toh **auto-unpublish** ho jaata hai (re-approval needed).

**Core principle:**

* **Auto-scoped to own builder** (`projects.builder_id = currentUser.builder_id`)

* **Map-based location picker** — builder selects exact project location via map/autocomplete (**Ola Maps**), storing `latitude` & `longitude` so **customer portal can run nearby project search**

* **Multiple images per project** — builder can upload multiple project images at once (gallery), set a cover/primary image (`is_primary`), and reorder them (`sort_order`)

* **Create draft** → edit → add media/units → **submit for approval**

* **Admin approves** → published (customer/partner visible & searchable by lat/long)

* **Edit while draft/rejected** → free

* **Edit published** → **auto-unpublish → draft** → must resubmit

* **Archive** — admin only (builder requests via support)

* **Delete** — only draft/rejected (never published)

* **Post-publish unit changes** → BB-03 Inventory (verification flow)

* **Initial units** → part of project approval

* **Media** — multiple images, videos, floor plans, brochures, price lists

**What Builder does:**

* View project list (own — all statuses)

* View project detail (full context + map preview + image gallery)

* Create new project (draft) with **interactive map pin & address autocomplete**

* Edit draft project (fields, **map location / lat-long**, media, units)

* Upload/delete **multiple images** and other media files (up to 20 total per project)

* Add/edit/delete initial units (while draft/rejected)

* **Submit for approval** (draft → pending_approval)

* View rejection reason (after admin rejects)

* Resubmit after rejection

* Edit published project → auto-unpublish → draft → resubmit

* View review history (status timeline)

* Delete draft/rejected project (not published)

**What Builder does NOT do:**

* Approve own project (admin only)

* Unpublish manually (admin only, or via edit-triggered auto-unpublish)

* Archive project (admin only)

* Edit published project without auto-unpublish

* Edit post-publish unit price/status directly (BB-03 verification)

* Add units to published project directly (BB-03 verification)

* View internal admin notes

* View reviewer name (only "Reviewer" shown)

* View other builders' projects

## 2. PREREQUISITES

* \[ \] #1 Auth complete — Builder login

* \[ \] #7 Builder Onboarding complete — builder active, 2FA enabled

* \[ \] Builder has ≥1 active city mapping (`builder_city_mappings`)

* \[ \] #9 Project Approval complete — approval workflow + `project_review_history`

* \[ \] #10 Inventory Verification complete — `unit_change_requests`

* \[ \] Phase 1 base tables: `projects`, `project_media`, `units`, `builders`, `builder_city_mappings`, `project_review_history`, `audit_logs`

* \[ \] S3 / file storage configured (for media)

* \[ \] **Ola Maps environment variables configured** on backend (`.env`):
  * `OLA_MAP_API_KEY` *(if using API Key auth)*
  * `OLA_MAP_CLIENT_ID` *(if using OAuth2 client credentials)*
  * `OLA_MAP_CLIENT_SECRET` *(added in `.env` — backend only, never exposed to frontend)*

* \[ \] `projects` table has: `status`, `latitude`, `longitude`, `place_id`, `approved_at`, `approved_by`, `reviewed_by`, `rejected_reason`, `unpublished_by`, `archived_by`, `internal_notes`

* \[ \] `project_media` table supports multiple images per project (`is_primary`, `sort_order`)

## 3. CONFIRMED DECISIONS

| \# | Decision | Value | 
| ----- | ----- | ----- | 
| D-1 | Data scope | **Auto-filtered to own builder** | 
| D-2 | Create project | **Allowed** — saves as `draft` | 
| D-3 | Submit for approval | **Explicit action** — draft → `pending_approval` | 
| D-4 | Edit while draft | **Allowed** — free | 
| D-5 | Edit while rejected | **Allowed** — free → back to draft | 
| D-6 | Edit while pending_approval | **❌ Blocked** — must wait for admin action | 
| D-7 | Edit while published | **Auto-unpublish** → draft → resubmit needed | 
| D-8 | Edit while archived | **❌ Blocked** — permanent (contact admin) | 
| D-9 | Delete project | **Only draft/rejected** — never published/archived | 
| D-10 | Media upload | **Allowed** — while draft/rejected (auto-unpublish on published) | 
| D-11 | Media types | **Multiple images**, videos, floor plans, brochures, price lists | 
| D-12 | Media limit | **Max 20 files** per project (configurable; multiple images allowed in one project) | 
| D-13 | File size limit | **Max 5 MB** per image (10 MB PDFs, 50 MB videos) | 
| D-14 | Initial units | **Allowed** — while draft/rejected | 
| D-15 | Bulk unit add | **Allowed** — CSV-like form or manual | 
| D-16 | Unit fields | unit_number, floor, unit_type, area_sqft, price, status | 
| D-17 | Unit status (initial) | available / on_hold / blocked (builder sets) | 
| D-18 | Post-publish unit changes | **BB-03 Inventory** — verification flow | 
| D-19 | Rejection reason | **Visible** to builder (mandatory by admin) | 
| D-20 | Reviewer name | **❌ Hidden** — "Reviewer" only | 
| D-21 | Internal notes | **❌ Hidden** | 
| D-22 | Review history | **Visible** (status timeline) | 
| D-23 | City selection | **Mapped cities only** (dropdown) | 
| D-24 | Filters | Status, project type, city | 
| D-25 | Pagination | **20/page**, newest first | 
| D-26 | Export | **❌ Not available** | 
| D-27 | Project detail | **Separate page** (tabbed) | 
| D-28 | Auto-unpublish trigger | Builder PATCH on published project | 
| D-29 | Confirmation before edit published | **Yes** — modal warns "will unpublish" | 
| D-30 | Cannot publish directly | Admin approval needed always | 
| D-31 | **Location selection** | **Map Picker + Address Autocomplete** (Ola Maps) — required for exact pin | 
| D-32 | **Geolocation storage** | Store `latitude` (DECIMAL 10,8), `longitude` (DECIMAL 11,8), and optional `place_id` in `projects` table | 
| D-33 | **Nearby customer search** | Customer portal queries published projects using stored `latitude` & `longitude` (radius / Haversine / PostGIS) | 
| D-34 | **Ola Maps Auth Secrets** | `OLA_MAP_CLIENT_SECRET` (and client ID / API key) stored strictly in backend `.env` | 
| D-35 | **Multiple images per project** | One project supports multiple images (multi-select upload, gallery view, `is_primary` cover photo, `sort_order`) | 

## 4. SCOPE

### ✅ IN SCOPE

* **Project list** (own — all statuses)

* **Project detail** — tabbed (Basic Info + **Map Preview**, Media Gallery, Units, History)

* **Create project** — full form (draft) with **interactive map location picker**

* **Edit project** — while draft/rejected/published (auto-unpublish), including **re-pinning map location**

* **Location autocomplete & reverse geocoding** — backend proxy using Ola Maps credentials (`OLA_MAP_CLIENT_SECRET`)

* **Multiple image & media upload** — one project can have multiple images, videos, floor plans, brochures, price lists

* **Media delete** — while draft/rejected

* **Initial unit creation** — single + bulk

* **Unit edit** — while draft/rejected

* **Unit delete** — while draft/rejected

* **Submit for approval** — draft/rejected → pending_approval (validates `latitude` & `longitude` present)

* **View rejection reason** — after admin rejects

* **Resubmit** — after rejection

* **View review history** — status timeline

* **Delete draft/rejected project**

* **Filters + pagination**

* **Audit log**

### ❌ OUT OF SCOPE

* Approve own project — admin only

* Archive project — admin only

* Edit while pending_approval — blocked

* Edit while archived — blocked

* Post-publish unit price/status change — BB-03

* Post-publish new unit — BB-03

* Post-publish unit removal — BB-03

* View internal admin notes

* View reviewer name

* View other builders' projects

* Customer-facing nearby search UI (covered in Customer Portal module — consumes `latitude` & `longitude` stored here)

* Export — Phase 1 no

* Bulk project upload — Phase 2

* Project templates — Phase 2

## 5. PROJECT STATUSES & TRANSITIONS

### Statuses

| Status | Meaning | Editable? | Deletable? | 
| ----- | ----- | ----- | ----- | 
| `draft` | Builder working | ✅ Yes | ✅ Yes | 
| `pending_approval` | Submitted — admin reviewing | ❌ No | ❌ No | 
| `published` | Approved — live & **searchable by lat/long** | ⚠️ Yes (auto-unpublish) | ❌ No | 
| `rejected` | Admin rejected | ✅ Yes | ✅ Yes | 
| `archived` | Permanently removed | ❌ No | ❌ No | 

### Transition matrix (builder actions)

| From → To | Trigger | Notes | 
| ----- | ----- | ----- | 
| (new) → `draft` | Create project | Builder action | 
| `draft` → `pending_approval` | Submit for approval | Builder action | 
| `draft` → (deleted) | Delete | Builder action | 
| `rejected` → `draft` | Edit (any field) | Auto-transition on edit | 
| `rejected` → `pending_approval` | Resubmit | Builder action (after edits) | 
| `rejected` → (deleted) | Delete | Builder action | 
| `pending_approval` → `published` | Admin approves | Admin only | 
| `pending_approval` → `rejected` | Admin rejects | Admin only | 
| `published` → `draft` | Builder edits any field | **Auto-unpublish** | 
| `published` → `archived` | Admin archives | Admin only | 
| `draft` → `archived` | Admin archives | Admin only | 

**Note:** Builder CANNOT directly transition to `published`, `rejected`, or `archived`. Those are admin actions.

## 6. PROJECT FIELDS

### Required fields

| Field | Type | Required | Validation | 
| ----- | ----- | ----- | ----- | 
| **Name** | Text | ✅ | 2–200 chars | 
| **City** | Dropdown | ✅ | Mapped cities only | 
| **Project Type** | Dropdown | ✅ | residential / commercial | 
| **Location** | Text (Map-synced) | ✅ | 5–500 chars (auto-filled from map/autocomplete, editable for landmark/plot details) | 
| **Latitude** | Decimal (`DECIMAL(10,8)`) | ✅ | `-90.0` to `90.0` (set via map pin / autocomplete) | 
| **Longitude** | Decimal (`DECIMAL(11,8)`) | ✅ | `-180.0` to `180.0` (set via map pin / autocomplete) | 
| **Description** | Textarea | ✅ | 10–2000 chars | 

### Optional fields

| Field | Type | Required | Validation | 
| ----- | ----- | ----- | ----- | 
| **Place ID** | Text (`VARCHAR(255)`) | ❌ | Saved from map provider autocomplete response (if available) | 
| **RERA Number** | Text | ❌ | Max 50 chars | 
| **Total Floors** | Number | ❌ | 1–100 | 
| **Amenities** | Textarea | ❌ | Max 500 chars | 
| **Parking** | Text | ❌ | Max 100 chars | 

### Auto-filled (not editable by builder)

| Field | Value | 
| ----- | ----- | 
| `builder_id` | currentUser.builder_id | 
| `city_id` | selected city | 
| `project_code` | auto-generated (`PRJ####`) | 
| `status` | `draft` (on create) | 
| `created_by` | currentUser.builder_id | 
| `created_at` | NOW() | 

## 7. CREATE PROJECT FLOW

### Step 1: Create Draft (with Map Location Selection)

```
Builder clicks "+ Create Project" button
→ Modal/page opens with form
→ Builder fills:
   - Name, City, Project Type, Description
   - Location Selection (Map Picker):
     1. Builder types address/landmark in Location search bar (debounced 300ms)
     2. Backend proxy calls Ola Maps Autocomplete (using OLA_MAP_CLIENT_SECRET / OAuth token or API key)
     3. Builder selects suggestion → Map centers & drops draggable pin
     4. OR Builder drags pin / clicks anywhere on map to adjust exact gate/plot spot
     5. Reverse Geocoding auto-fills readable address text (builder can tweak landmark text)
     6. Hidden/read-only coordinates update: latitude & longitude (+ place_id)
   - Optional: RERA, Total Floors, Amenities, Parking
→ Click "Save as Draft"
→ POST /api/builder/projects (includes location, latitude, longitude, place_id)
→ Server creates project with status='draft', project_code auto-generated
→ Response → redirect to project detail (edit mode)
→ Now builder can add multiple images, other media + units
```

**Success (201):**

```json
{
  "id": 25,
  "project_code": "PRJ0025",
  "name": "Green Valley Residency",
  "status": "draft",
  "city": { "id": 1, "name": "Jaipur" },
  "project_type": "residential",
  "location": "Ajmer Road, Near Bhankrota, Jaipur",
  "latitude": 26.86891234,
  "longitude": 75.71234567,
  "place_id": "ola:place:123456",
  "description": "Luxury residential project...",
  "rera_number": "RJ/RERA/2026/001",
  "media_count": 0,
  "units_count": 0,
  "created_at": "2026-12-24T10:00:00Z",
  "message": "Project created as draft. Add media and units, then submit for approval."
}
```

### Step 2: Add Multiple Images & Media

Builder uploads multiple images and other media via Media tab:

```
1. In project detail → Media tab
2. Click "Upload Media" → modal
3. Select media type (image / video / floor_plan / brochure / price_list)
4. Choose multiple files at once (e.g., 5–10 project images in one upload)
5. Click "Upload"
6. POST /api/builder/projects/:id/media (multipart/form-data with files[])
7. All files uploaded to S3; stored in `project_media` linked to `project_id`
8. First uploaded image is automatically marked `is_primary = true` (if no primary exists)
9. Media gallery updates with all uploaded images
```

Media validation:

* **Images:** JPG, PNG, WEBP — max **5 MB each** — **multiple images allowed per project**
* **Videos:** MP4, MOV — max 50 MB
* **Floor plans:** PDF, JPG, PNG — max 10 MB
* **Brochures:** PDF — max 10 MB
* **Price lists:** PDF, XLSX — max 10 MB
* **Max 20 files total** per project (across all media types, configurable)
* Min 1 image recommended before submit (warn if missing)

### Step 3: Add Initial Units

Builder adds units via units tab:

**Option A — Single unit form:**

```
1. Units tab → "Add Unit" button
2. Modal opens with form:
   - Unit Number * (e.g., A-101)
   - Floor (optional)
   - Unit Type * (2 BHK / 3 BHK / Villa / Plot / Commercial)
   - Area (sqft) *
   - Price (₹) *
   - Status (available / on_hold / blocked)
3. Save → POST /api/builder/projects/:id/units
4. Unit added to list
```

**Option B — Bulk add (multiple rows):**

```
1. Units tab → "Bulk Add" button
2. Modal opens with table:
   | Unit # | Floor | Type | Area | Price | Status | [×] |
3. Add rows (click "+ Add Row")
4. Click "Save All"
5. POST /api/builder/projects/:id/units/bulk
6. All units created
```

Unit validation:

* `unit_number` — required, unique per project
* `unit_type` — required, one of predefined
* `area_sqft` — required, 100–10000
* `price` — required, > 0
* `status` — required, one of available / on_hold / blocked
* Min 1 unit required before submit
* Max 500 units per project (configurable)

### Step 4: Submit for Approval

```
1. Project detail → click "Submit for Approval" button
2. Pre-submit validation:
   - Name, city, type, location, latitude, longitude, description filled ✅
   - At least 1 image uploaded ⚠️ (warn, not block)
   - At least 1 unit added ✅
3. Confirmation modal:
   "Once submitted, you cannot edit the project until admin reviews it."
4. Confirm → POST /api/builder/projects/:id/submit
5. Status → pending_approval
6. Admin notified (email + in-app)
7. Toast: "Project submitted for approval. You'll be notified once reviewed."
8. Project becomes read-only
```

## 8. ENVIRONMENT CONFIGURATION (`.env`)

Backend environment variables required for Ola Maps proxy endpoints:

```env
# Ola Maps (Backend Only — NEVER expose in frontend bundle)
OLA_MAP_CLIENT_SECRET=your_client_secret_here
OLA_MAP_CLIENT_ID=your_client_id_here        # optional if using OAuth2 client credentials
OLA_MAP_API_KEY=your_api_key_here            # optional if using API key auth
```

## 9. DATABASE SCHEMA

### Migration: Add Geolocation Columns to `projects`

```sql
ALTER TABLE projects
ADD COLUMN IF NOT EXISTS latitude DECIMAL(10, 8),
ADD COLUMN IF NOT EXISTS longitude DECIMAL(11, 8),
ADD COLUMN IF NOT EXISTS place_id VARCHAR(255);

-- Index for fast bounding-box / nearby customer search
CREATE INDEX IF NOT EXISTS idx_projects_lat_lng
ON projects (latitude, longitude)
WHERE status = 'published' AND deleted_at IS NULL;
```

### `project_media` — Multiple Images Support per Project

A single `project_id` has a **one-to-many** relationship with `project_media`, allowing multiple images, floor plans, videos, brochures, and price lists per project:

```sql
-- Existing table columns:
-- id, project_id, media_type, url, sort_order, file_name,
-- file_size_bytes, mime_type, uploaded_by, uploaded_at

-- Optional helper column for cover photo in gallery:
ALTER TABLE project_media
ADD COLUMN IF NOT EXISTS is_primary BOOLEAN DEFAULT FALSE;
```

### Query for Customer Nearby Project Search (Reference for Customer Portal)

```sql
SELECT
    p.id, p.project_code, p.name, p.location,
    p.latitude, p.longitude,
    ROUND(
      (6371 * acos(
        cos(radians(:customerLat)) * cos(radians(p.latitude)) *
        cos(radians(p.longitude) - radians(:customerLng)) +
        sin(radians(:customerLat)) * sin(radians(p.latitude))
      ))::numeric, 2
    ) AS distance_km
FROM projects p
WHERE p.status = 'published'
  AND p.deleted_at IS NULL
  AND p.latitude IS NOT NULL
  AND p.longitude IS NOT NULL
  AND p.latitude  BETWEEN :customerLat - (:radiusKm / 111.0)
                      AND :customerLat + (:radiusKm / 111.0)
  AND p.longitude BETWEEN :customerLng - (:radiusKm / (111.0 * cos(radians(:customerLat))))
                      AND :customerLng + (:radiusKm / (111.0 * cos(radians(:customerLat))))
HAVING (6371 * acos(
    cos(radians(:customerLat)) * cos(radians(p.latitude)) *
    cos(radians(p.longitude) - radians(:customerLng)) +
    sin(radians(:customerLat)) * sin(radians(p.latitude))
  )) <= :radiusKm
ORDER BY distance_km ASC
LIMIT 20;
```

## 10. API ENDPOINTS

| \# | Method | Endpoint | Purpose | 
| ----- | ----- | ----- | ----- | 
| 1 | GET | `/api/builder/projects` | List (own, filters + pagination) | 
| 2 | POST | `/api/builder/projects` | Create draft (with `latitude`, `longitude`) | 
| 3 | GET | `/api/builder/projects/:id` | Detail (tabbed data + coordinates + media array) | 
| 4 | PATCH | `/api/builder/projects/:id` | Edit (draft/rejected/published→auto-unpublish) | 
| 5 | POST | `/api/builder/projects/:id/submit` | Submit for approval | 
| 6 | DELETE | `/api/builder/projects/:id` | Delete draft/rejected | 
| 7 | POST | `/api/builder/projects/:id/media` | Upload **multiple images/files** (`multipart/form-data`, `files[]`) | 
| 8 | DELETE | `/api/builder/projects/:id/media/:mediaId` | Delete single media item | 
| 9 | POST | `/api/builder/projects/:id/units` | Add single unit | 
| 10 | POST | `/api/builder/projects/:id/units/bulk` | Bulk add units | 
| 11 | PATCH | `/api/builder/projects/:id/units/:unitId` | Edit unit (draft/rejected only) | 
| 12 | DELETE | `/api/builder/projects/:id/units/:unitId` | Delete unit (draft/rejected only) | 
| 13 | GET | `/api/builder/projects/:id/history` | Review history | 
| 14 | GET | `/api/builder/projects/filters` | Filter options | 
| 15 | GET | `/api/builder/projects/stats` | KPI counts | 
| 16 | GET | `/api/maps/autocomplete?q=...` | Backend proxy for Ola Maps Autocomplete (uses `OLA_MAP_CLIENT_SECRET`) | 
| 17 | GET | `/api/maps/reverse-geocode?lat=...&lng=...` | Backend proxy for Ola Maps Reverse Geocoding on pin drag | 

## 11. BUSINESS RULES (Map & Media Additions)

| \# | Rule | Enforcement | 
| ----- | ----- | ----- | 
| **BR-33** | `latitude` and `longitude` are required on project create and submit | Backend validation | 
| **BR-34** | Valid coordinate bounds: `lat` ∈ `[-90, 90]`, `lng` ∈ `[-180, 180]` | Backend validation | 
| **BR-35** | Maps API calls (Autocomplete & Reverse Geocode) must go through backend proxy using `OLA_MAP_CLIENT_SECRET` (never exposed in browser) | Backend proxy | 
| **BR-36** | Updating `latitude` or `longitude` on a `published` project triggers auto-unpublish (`status → draft`) | Backend trigger | 
| **BR-37** | Only `published` projects with non-null `latitude`/`longitude` appear in customer nearby search | DB index + query filter | 
| **BR-38** | One project supports **multiple images** (multi-select upload via `files[]`, gallery view, up to max 20 total media files per project) | Backend + S3 | 
| **BR-39** | First uploaded image defaults to `is_primary = true` if the project has no existing primary image | Backend | 

## 12. ACCEPTANCE CRITERIA (Map & Media Additions)

* \[ \] `OLA_MAP_CLIENT_SECRET` is configured in backend `.env` and never exposed to the frontend
* \[ \] Map picker renders inside Create/Edit Project form and centers on selected city
* \[ \] Autocomplete search returns location suggestions via `/api/maps/autocomplete`
* \[ \] Dragging/clicking the map pin updates `latitude`, `longitude`, and triggers reverse geocoding
* \[ \] `latitude`, `longitude`, and `place_id` are saved in `projects` table
* \[ \] Builder can upload **multiple images** to a single project in one request (`files[]`)
* \[ \] Project Detail → Media tab displays all uploaded images in a gallery with delete support
* \[ \] Basic Info tab on Project Detail shows coordinates + read-only map preview
* \[ \] Editing map location on a published project shows auto-unpublish warning modal
* \[ \] Submit for approval blocks if `latitude` or `longitude` is missing
* \[ \] Published projects with coordinates are immediately queryable by customer nearby search (radius/distance)

**END OF RESPONSIBILITY-BB-02**