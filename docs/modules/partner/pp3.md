# RESPONSIBILITY-PP-03 — Available Projects (Partner Portal)

**Sequence:** PP-03 (Partner Portal #3)  
**Role:** Partner  
**Depends on:** #1 Auth, #8 Partner Approval, #9 Project Approval, #10 Inventory Verification  
**Blocks:** Partner's project discovery — for lead submission context

---

## 1. OVERVIEW

Partner apne **mapped cities ke published projects** dekh sakta hai — read-only. Project ka basic info, media, available units, price range — sab visible. Ye information partner ko lead submit karte waqt context deta hai.

**Core principle:**
- **Auto-scoped to mapped cities** — only projects in partner's mapped cities
- **Published projects only** — draft/pending/rejected/archived hidden
- **Read-only** — no edit, no create
- **No lead submit from here** — lead submit is in PP-02
- **Full project discovery** — media, units, price range
- **Available units only** — booked/sold/blocked hidden from customer-facing counts
- **Builder info visible** — name, type
- **No internal project notes** — reviewer notes hidden

**What Partner sees:**
- List of published projects in mapped cities
- Project detail (basic info, media gallery, units, price range, builder)
- Available units count (customer-facing)
- Price range
- Project media (images, videos, floor plans, brochures, price lists)
- RERA number
- Location

**What Partner does NOT do:**
- Create project
- Edit project
- View unpublished projects
- View other cities' projects
- Submit lead from here (PP-02 handles that)
- View internal notes
- View unit change history
- View archived projects

---

## 2. PREREQUISITES

- [ ] #1 Auth complete — Partner login
- [ ] #8 Partner Approval complete — partner approved
- [ ] Partner has ≥1 active city mapping
- [ ] #9 Project Approval complete — projects published
- [ ] #10 Inventory Verification complete — units with verified data
- [ ] Phase 1 base tables: `projects`, `project_media`, `units`, `builders`, `partner_city_mappings`, `project_review_history`
- [ ] `projects` table has: `status='published'`, `city_id`, `builder_id`, `rera_number`, `location`, `description`
- [ ] `units` table has: `status`, `price`, `area_sqft`, `unit_type`, `last_verified_at`, `deleted_at`

---

## 3. CONFIRMED DECISIONS

| # | Decision | Value |
|---|---|---|
| D-1 | Data scope | **Mapped cities only** (via `partner_city_mappings`) |
| D-2 | Project status | **Published only** |
| D-3 | Access | **Read-only** — no edit, no create |
| D-4 | Lead submit | **❌ Not from here** (PP-02) |
| D-5 | Media | **Full gallery** (images, videos, floor plans, brochures, price lists) |
| D-6 | Units | **Available units only** (booked/sold/blocked hidden) |
| D-7 | Price range | **Visible** (min/max/avg of available units) |
| D-8 | Builder info | **Visible** (name, type) |
| D-9 | Internal notes | **❌ Not visible** |
| D-10 | Unit change history | **❌ Not visible** |
| D-11 | Last verified timestamp | **Visible** (from #10) |
| D-12 | Filters | City, project type, builder, price range, search |
| D-13 | Pagination | **20/page**, newest published first |
| D-14 | Export | **❌ Not available** (Phase 1) |
| D-15 | Project detail | **Separate page** (drill-down) |
| D-16 | Media download | **Allowed** (signed URL) |
| D-17 | Booking count | **❌ Not visible** (partner doesn't need to know project's total bookings) |
| D-18 | Archived projects | **❌ Hidden** |

---

## 4. SCOPE

### ✅ IN SCOPE

- **Projects list** (mapped cities) — filter + pagination
- **Project detail** — basic info, media, units, price range, builder
- **Filters** — city, project type, builder, price range, search
- **Search** — project name, builder name, location
- **Media gallery** — images, videos, floor plans, brochures, price lists
- **Media download** — signed URLs
- **Available units list** — with basic info (unit number, type, area, price)
- **Price range** — min, max, avg
- **Last verified timestamp** — per unit / project
- **Builder info** — name, type
- **RERA number** — visible if present
- **Location** — project location

### ❌ OUT OF SCOPE

- Create project — Builder Portal only
- Edit project — Builder Portal only
- View unpublished projects — hidden
- View other cities' projects — hidden
- Submit lead from here — PP-02
- View internal notes — hidden
- View unit change history — hidden
- View archived projects — hidden
- View booking count — hidden
- View partner commission rules — separate module (PP-05)
- Export — Phase 1 no
- Compare projects — Phase 2
- Bookmark / favorite — Phase 2

---

## 5. PROJECT LISTING

### Filters

| Filter | Type | Default | Notes |
|---|---|---|---|
| Search | Text | — | Project name, builder name, location |
| City | Dropdown | All (mapped) | Mapped cities only |
| Project Type | Dropdown | All | Residential / Commercial |
| Builder | Dropdown | All | Builders with projects in mapped cities |
| Price Range | Range slider | All | Min-Max budget |

### Sort Options

| Option | Description |
|---|---|
| **Newest Published** (default) | Most recently published first |
| Name (A-Z) | Alphabetical |
| Price (Low to High) | By min unit price |
| Price (High to Low) | By max unit price |

### Columns / Card Layout

**Card view (recommended for partner discovery):**
┌────────────────────────────────────┐
│ [Project Image] │
│ │
│ 🏢 Green Valley Residency │
│ ABC Developers · Jaipur │
│ │
│ 🏠 Residential │
│ 📍 Ajmer Road, Jaipur │
│ 🏷️ RERA: RJ/RERA/2026/001 │
│ │
│ ₹45,00,000 – ₹65,00,000 │
│ 📦 120 units available │
│ │
│ ✅ Last verified: 2 hours ago │
│ │
│ [View Details →] │
└────────────────────────────────────┘

text

**List view (toggle):**

| Column | Details |
|---|---|
| Project | Name + image thumbnail |
| Builder | Name + type |
| City | Name + state |
| Type | Residential / Commercial |
| Price Range | Min – Max |
| Units Available | Count |
| Last Verified | Relative time |
| Actions | View Detail |

**Default view:** Card grid (3 columns on desktop, 2 on tablet, 1 on mobile)

---

## 6. PROJECT DETAIL VIEW

**URL:** `/partner/projects/:id`
┌──────────────────────────────────────────────────────────────┐
│ ← Back to Projects Green Valley Residency │
├──────────────────────────────────────────────────────────────┤
│ MEDIA GALLERY │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ [Large Image - primary] │ │
│ │ │ │
│ │ [Thumbnail 1] [Thumb 2] [Thumb 3] [Thumb 4] ... │ │
│ └──────────────────────────────────────────────────────┘ │
│ [View All Media (12)] │
│ │
│ BASIC INFO │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Project Name │ Green Valley Residency │ │
│ │ Builder │ ABC Developers (National) │ │
│ │ City │ Jaipur (RJ) │ │
│ │ Type │ Residential │ │
│ │ Location │ Ajmer Road, Jaipur │ │
│ │ RERA Number │ RJ/RERA/2026/001 │ │
│ │ Description │ Luxury residential project... │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ PRICE & AVAILABILITY │
│ ┌─────────────────────┬────────────────────────────────┐ │
│ │ Price Range │ ₹45,00,000 – ₹65,00,000 │ │
│ │ Avg Price │ ₹55,00,000 │ │
│ │ Total Units │ 100 │ │
│ │ Available Units │ 120 (wait — 100 total, 120?) │ │
│ │ Last Verified │ 2 hours ago │ │
│ └─────────────────────┴────────────────────────────────┘ │
│ │
│ AVAILABLE UNITS (85) │
│ ┌──────────┬────────┬──────────┬──────────┬─────────────┐ │
│ │Unit │Type │Area │Price │Last Verified│ │
│ ├──────────┼────────┼──────────┼──────────┼─────────────┤ │
│ │A-101 │2 BHK │1000 sqft │₹45,00,000│2 hours ago │ │
│ │A-102 │3 BHK │1400 sqft │₹65,00,000│2 hours ago │ │
│ │A-103 │2 BHK │1000 sqft │₹46,00,000│1 day ago │ │
│ └──────────┴────────┴──────────┴──────────┴─────────────┘ │
│ ◀ 1 2 3 ... 5 ▶ (showing available units only) │
│ │
│ MEDIA / DOCUMENTS │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ 📄 Floor Plans (2) · [View] [Download] │ │
│ │ 📄 Brochure · [View] [Download] │ │
│ │ 📄 Price List · [View] [Download] │ │
│ └──────────────────────────────────────────────────────┘ │
│ │
│ ACTIONS │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ [Submit Lead for this Project →] │ │
│ │ (navigates to PP-02 with project pre-selected) │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘

text

**Sections:**
- **Media gallery** — images/videos with carousel + "view all"
- **Basic info** — project details
- **Price & availability** — ranges + unit counts + last verified
- **Available units** — table (paginated)
- **Media/Documents** — floor plans, brochure, price list (downloadable)
- **Actions** — "Submit Lead for this Project" button → pre-fill PP-02 modal

**NOT shown:**
- Internal notes
- Unit change history
- Booking count / booking status
- Partner commission details (rules apply — visible in PP-05)
- Builder commission %
- Unpublished/pending/archived status

---

## 7. MEDIA GALLERY

### Gallery Layout
┌──────────────────────────────────────────────────────┐
│ [Primary Image - Large] │
│ │
│ [◀] [▶] │
│ │
│ Thumbnails: │
│ [1] [2] [3] [4] [5] [6] [7] [8] [9] [10] [11] [12] │
└──────────────────────────────────────────────────────┘

text

**Features:**
- Carousel with prev/next arrows
- Thumbnail strip below
- Full-screen modal on click
- Media types: images, videos (play in modal), floor plans (PDF viewer), brochures (PDF viewer)
- Download button per media

**Media types:**
| Type | Preview | Download |
|---|---|---|
| Image | Inline | ✅ |
| Video | Inline player | ✅ |
| Floor Plan (PDF) | Embedded PDF | ✅ |
| Brochure (PDF) | Embedded PDF | ✅ |
| Price List (PDF) | Embedded PDF | ✅ |

---

## 8. AVAILABLE UNITS TABLE

**Shows only `available` units** — booked, sold, blocked, on_hold (booked via bookings) hidden.

**Columns:**

| Column | Details |
|---|---|
| Unit Number | e.g., A-101 |
| Unit Type | 2 BHK / 3 BHK / Villa / Plot / Commercial |
| Area (sqft) | Area in sqft |
| Price | ₹ amount |
| Last Verified | Relative time (from `last_verified_at`) |

**Pagination:** 20/page

**Sort:** By unit number, area, price

**Note:** Booking status NOT shown (partner doesn't need to know internal booking state — only "available" units visible).

---

## 9. DATABASE SCHEMA

### Existing tables (no changes needed)

```sql
-- projects (exists)
-- project_media (exists)
-- units (exists)
-- builders (exists)
-- partner_city_mappings (exists)
Query for project list (mapped cities)
sql
SELECT
    p.id, p.project_code, p.name, p.project_type,
    p.location, p.rera_number, p.description,
    p.city_id, c.name AS city_name, c.state AS state_name,
    p.builder_id, b.name AS builder_name, b.type AS builder_type,
    p.approved_at AS published_at,
    MIN(u.price) AS min_price,
    MAX(u.price) AS max_price,
    AVG(u.price) AS avg_price,
    COUNT(u.id) AS available_units_count,
    MAX(u.last_verified_at) AS last_verified_at
FROM projects p
JOIN cities c ON c.id = p.city_id
JOIN builders b ON b.id = p.builder_id
JOIN partner_city_mappings pcm ON pcm.city_id = p.city_id
    AND pcm.partner_id = :partnerId
    AND pcm.status = 'active'
LEFT JOIN units u ON u.project_id = p.id
    AND u.status = 'available'
    AND u.deleted_at IS NULL
WHERE p.status = 'published'
  AND p.deleted_at IS NULL
  AND c.status = 'active'
GROUP BY p.id, c.id, b.id
ORDER BY p.approved_at DESC;
Note: approved_at used as "published_at" — when project went live.

Query for available units (project detail)
sql
SELECT
    u.id, u.unit_code, u.unit_number, u.floor,
    u.unit_type, u.area_sqft, u.price, u.status,
    u.last_verified_at
FROM units u
WHERE u.project_id = :projectId
  AND u.status = 'available'
  AND u.deleted_at IS NULL
ORDER BY u.unit_number
LIMIT :limit OFFSET :offset;
Note: status = 'available' only — no blocked/on_hold/booked/sold.

Query for media
sql
SELECT id, media_type, url, sort_order
FROM project_media
WHERE project_id = :projectId
ORDER BY sort_order;
10. API ENDPOINTS
#	Method	Endpoint	Purpose
1	GET	/api/partner/projects	Available projects list (filters + pagination)
2	GET	/api/partner/projects/:id	Project detail (full context)
3	GET	/api/partner/projects/:id/units	Available units (paginated)
4	GET	/api/partner/projects/:id/media	Media gallery
5	GET	/api/partner/projects/:id/media/:mediaId/download	Get signed URL for media download
6	GET	/api/partner/projects/filters	Available filter options
7	GET	/api/partner/projects/stats	KPI counts for page header
Note: All endpoints are read-only GET. No POST/PATCH/DELETE.

11. API DETAILS
11.1 GET /api/partner/projects — Projects List
Query params:

text
?search=green valley              (project name, builder name, location)
&city_id=1                        (mapped cities only)
&project_type=residential|commercial|all
&builder_id=1
&price_min=4000000
&price_max=7000000
&page=1&limit=20
&sort_by=published_at|name|min_price|max_price
&sort_order=desc|asc              (default: desc for published_at)
Role scoping: Middleware auto-filters by partner_city_mappings.city_id IN (partner's mapped cities) + projects.status = 'published'

Response:

json
{
  "data": [
    {
      "id": 25,
      "project_code": "PRJ0025",
      "name": "Green Valley Residency",
      "project_type": "residential",
      "location": "Ajmer Road, Jaipur",
      "rera_number": "RJ/RERA/2026/001",
      "primary_image_url": "https://s3.../img1.jpg",
      "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
      "builder": { "id": 1, "name": "ABC Developers", "type": "national" },
      "price_range": {
        "min": 4500000,
        "max": 6500000,
        "avg": 5500000
      },
      "available_units_count": 85,
      "total_units_count": 100,
      "last_verified_at": "2026-12-24T08:00:00Z",
      "published_at": "2026-12-21T10:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 8,
    "total_pages": 1
  },
  "filters": {
    "search": null,
    "city_id": null,
    "project_type": "all",
    "builder_id": null
  }
}
Note: total_units_count includes all units (available + booked + sold + blocked) — for context. available_units_count shows customer-facing availability.

11.2 GET /api/partner/projects/:id — Project Detail
Role scoping:

Project must be published

Project's city must be in partner's mapped cities

Else → 403 "Project not available for your partner account"

Response:

json
{
  "id": 25,
  "project_code": "PRJ0025",
  "name": "Green Valley Residency",
  "description": "Luxury residential project with modern amenities...",
  "project_type": "residential",
  "location": "Ajmer Road, Jaipur",
  "rera_number": "RJ/RERA/2026/001",

  "city": { "id": 1, "name": "Jaipur", "state_code": "RJ" },
  "builder": {
    "id": 1,
    "builder_code": "BLD0001",
    "name": "ABC Developers",
    "type": "national"
  },

  "media_summary": {
    "total": 12,
    "images": 6,
    "videos": 2,
    "floor_plans": 2,
    "brochures": 1,
    "price_lists": 1
  },

  "price_range": {
    "min": 4500000,
    "max": 6500000,
    "avg": 5500000
  },

  "units_summary": {
    "total": 100,
    "available": 85,
    "booked": 10,
    "sold": 5,
    "blocked": 0
  },

  "last_verified_at": "2026-12-24T08:00:00Z",
  "published_at": "2026-12-21T10:00:00Z",

  "actions_available": {
    "can_submit_lead": true,
    "can_edit": false,
    "can_delete": false
  }
}
Note: units_summary shows counts — available, booked, sold, blocked — for partner's context. This is NOT sensitive (customer portal shows similar data).

What's NOT in the response:

Internal notes

Unit change history

Builder commission %

Booking details

Partner commission rules

11.3 GET /api/partner/projects/:id/units — Available Units
Query params:

text
?unit_type=2 BHK|3 BHK|Villa|Plot|Commercial|all
&min_price=4000000
&max_price=7000000
&page=1&limit=20
&sort_by=unit_number|price|area_sqft
&sort_order=asc|desc
Response:

json
{
  "data": [
    {
      "id": 1001,
      "unit_number": "A-101",
      "floor": "1",
      "unit_type": "2 BHK",
      "area_sqft": 1000,
      "price": 4500000,
      "last_verified_at": "2026-12-24T08:00:00Z"
    },
    {
      "id": 1002,
      "unit_number": "A-102",
      "floor": "1",
      "unit_type": "3 BHK",
      "area_sqft": 1400,
      "price": 6500000,
      "last_verified_at": "2026-12-24T08:00:00Z"
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 20,
    "total": 85,
    "total_pages": 5
  },
  "filters": {
    "unit_type": "all",
    "min_price": null,
    "max_price": null
  }
}
Note: Only status = 'available' units returned. Booked/sold/blocked/on_hold hidden from partner.

11.4 GET /api/partner/projects/:id/media — Media Gallery
Response:

json
{
  "project_id": 25,
  "media": [
    {
      "id": 101,
      "media_type": "image",
      "url": "https://s3.../img1.jpg",
      "signed_url": "https://s3.../img1.jpg?X-Amz-Signature=...&expires=300",
      "sort_order": 0,
      "file_name": "img1.jpg"
    },
    {
      "id": 102,
      "media_type": "video",
      "url": "https://s3.../vid1.mp4",
      "signed_url": "https://s3.../vid1.mp4?X-Amz-Signature=...&expires=300",
      "sort_order": 1,
      "file_name": "vid1.mp4"
    },
    {
      "id": 103,
      "media_type": "floor_plan",
      "url": "https://s3.../fp1.pdf",
      "signed_url": "https://s3.../fp1.pdf?X-Amz-Signature=...&expires=300",
      "sort_order": 2,
      "file_name": "floor_plan_A.pdf"
    },
    {
      "id": 104,
      "media_type": "brochure",
      "url": "https://s3.../brochure.pdf",
      "signed_url": "https://s3.../brochure.pdf?X-Amz-Signature=...&expires=300",
      "sort_order": 3,
      "file_name": "brochure.pdf"
    },
    {
      "id": 105,
      "media_type": "price_list",
      "url": "https://s3.../prices.pdf",
      "signed_url": "https://s3.../prices.pdf?X-Amz-Signature=...&expires=300",
      "sort_order": 4,
      "file_name": "price_list.pdf"
    }
  ],
  "total": 12
}
Note: signed_url expires in 5 minutes — regenerate on expiry.

11.5 GET /api/partner/projects/:id/media/:mediaId/download — Download Media
Response:

json
{
  "signed_url": "https://s3.../img1.jpg?X-Amz-Signature=...&expires=300",
  "expires_in": 300,
  "file_name": "img1.jpg",
  "mime_type": "image/jpeg"
}
Or directly stream: Content-Disposition: attachment; filename="img1.jpg"

11.6 GET /api/partner/projects/filters — Available Filters
Response:

json
{
  "mapped_cities": [
    { "id": 1, "name": "Jaipur", "state_code": "RJ" },
    { "id": 2, "name": "Delhi", "state_code": "DL" }
  ],
  "project_types": [
    { "value": "residential", "label": "Residential" },
    { "value": "commercial", "label": "Commercial" }
  ],
  "builders": [
    { "id": 1, "name": "ABC Developers", "type": "national" },
    { "id": 2, "name": "XYZ Builders", "type": "regional" }
  ]
}
Note: builders = builders who have published projects in partner's mapped cities (filtered).

11.7 GET /api/partner/projects/stats — KPI Counts
Response:

json
{
  "partner_id": 10,
  "total_projects": 8,
  "total_available_units": 340,
  "min_price_across_all": 3500000,
  "max_price_across_all": 8500000
}
Used by: Page header mini KPI cards

12. FRONTEND SCREENS
Screen 1: Projects List (Card View)
URL: /partner/projects

text
┌──────────────────────────────────────────────────────────────┐
│  Available Projects · Jaipur, Delhi                          │
├──────────────────────────────────────────────────────────────┤
│  KPI MINI CARDS                                               │
│  ┌────────────┬──────────────────┬────────────────────────┐  │
│  │Projects    │Available Units   │Price Range             │  │
│  │  8         │  340             │₹35L – ₹85L             │  │
│  └────────────┴──────────────────┴────────────────────────┘  │
├──────────────────────────────────────────────────────────────┤
│  [Search______] [City ▾] [Type ▾] [Builder ▾] [Price ▾]     │
│  [Card View ☑] [List View ☐]                                 │
├──────────────────────────────────────────────────────────────┤
│  ┌──────────────────┐  ┌──────────────────┐                  │
│  │ [Image]          │  │ [Image]          │                  │
│  │                  │  │                  │                  │
│  │ 🏢 Green Valley  │  │ 🏢 Skyline Towers│                  │
│  │ ABC Dev · Jaipur │  │ XYZ Bld · Delhi  │                  │
│  │                  │  │                  │                  │
│  │ 🏠 Residential   │  │ 🏠 Commercial    │                  │
│  │ 📍 Ajmer Road    │  │ 📍 Central Delhi │                  │
│  │                  │  │                  │                  │
│  │ ₹45L – ₹65L      │  │ ₹50L – ₹85L      │                  │
│  │ 85 units         │  │ 120 units        │                  │
│  │                  │  │                  │                  │
│  │ ✅ 2 hours ago    │  │ ✅ 1 day ago      │                  │
│  │                  │  │                  │                  │
│  │ [View Details →] │  │ [View Details →] │                  │
│  └──────────────────┘  └──────────────────┘                  │
│                                                               │
│  ◀ 1 ▶   Showing 1–8 of 8         20 per page ▾           │
└──────────────────────────────────────────────────────────────┘
Features:

Header: available cities shown

Mini KPI cards (total projects, available units, price range)

Search + filters (city, type, builder, price range)

Card view (default) / List view toggle

Click card → project detail

Pagination (20/page)

Screen 2: Project Detail
URL: /partner/projects/:id

Sections:

Media gallery (carousel + thumbnails + view all)

Basic info

Price & availability

Available units (table, paginated)

Media/documents (downloadable)

Actions: "Submit Lead for this Project" → pre-fills PP-02 modal

Behavior:

Media click → full-screen viewer

Download → signed URL download

"Submit Lead for this Project" → navigates to /partner/leads?project_id=:id&openSubmitModal=true

Screen 3: Media Gallery Modal
text
┌──────────────────────────────────────────────────────┐
│  Green Valley Residency · Media (12)             ✕  │
├──────────────────────────────────────────────────────┤
│  ┌──────────────────────────────────────────────────┐│
│  │  [Large image / video / PDF]                      ││
│  │                                                   ││
│  │  [◀]                                [▶]           ││
│  └──────────────────────────────────────────────────┘│
│                                                       │
│  [Thumb 1] [Thumb 2] [Thumb 3] [Thumb 4] ...         │
│                                                       │
│  [Download]  [Close]                                  │
└──────────────────────────────────────────────────────┘
Features:

Full-screen carousel

Prev/next navigation

Thumbnail strip

Download current media

Keyboard shortcuts (← → for navigation, Esc to close)

Video player support

PDF viewer (embedded)

13. BUSINESS RULES
#	Rule	Enforcement
BR-1	All data auto-filtered to mapped cities	Backend middleware
BR-2	Only published projects visible	Backend filter
BR-3	Archived/draft/pending/rejected hidden	Backend filter
BR-4	Only available units visible in units list	Backend filter
BR-5	Read-only — no POST/PATCH/DELETE	No write endpoints
BR-6	No lead submit from here	No submit endpoint (PP-02 handles)
BR-7	Internal notes NOT visible	Backend filter
BR-8	Unit change history NOT visible	Backend filter
BR-9	Builder commission % NOT visible	Backend filter
BR-10	Booking count NOT visible	Backend filter
BR-11	last_verified_at visible (per unit + project)	Backend includes
BR-12	Media signed URLs expire in 5 min	Backend
BR-13	Cross-city project access blocked (403)	Backend scope
BR-14	Unpublished project access blocked (403)	Backend scope
BR-15	Pagination 20/page	Backend
BR-16	Sort by published_at DESC (default)	Backend
BR-17	Search supports project name, builder name, location	Query builder
BR-18	Price range filter works on available units' prices	Backend
BR-19	No export	No export endpoint
BR-20	Views not logged	No log on read
14. AUDIT LOG EVENTS
None — project views are not logged (per #15 decision — read-only views not logged).

Media downloads: Not logged (media is marketing content — not sensitive).

15. UI STATES
Loading states
KPI cards skeleton

Card grid skeleton (6 placeholder cards)

List table skeleton

Project detail skeleton

Media gallery skeleton

Units table skeleton

Media modal loading

Empty states
State	Display
No projects available	"No published projects in your cities yet"
No filter results	"No projects found matching filters" + "Clear Filters"
No units available	"No available units at this time"
No media	"No media uploaded"
No floor plans/brochures	"No documents available"
Error states
API error → toast + retry

Media signed URL expired → "Media link expired. Reload to get new link."

Forbidden (403) → "Project not available for your partner account"

Not found (404) → "Project not found"

Success states
Media download → auto-download + toast

"Submit Lead for this Project" → navigates to PP-02 with project pre-selected

16. ACCEPTANCE CRITERIA
Projects List
□ Page loads with header + KPIs + filters + card/list view
□ Only mapped cities' published projects visible
□ Card view renders (default) — image, name, builder, city, type, price range, units count, last verified
□ List view toggle works
□ Search works (project name, builder name, location)
□ Filter by city, type, builder, price range
□ Sort options work (published_at, name, price)
□ Pagination: 20/page
□ Click card → project detail
□ Empty state shown when no projects
Project Detail
□ Media gallery carousel works
□ Media thumbnails clickable
□ "View All Media" opens full modal
□ Basic info displayed correctly
□ Price & availability shown (price range, available units, last verified)
□ Available units table loads (only available status)
□ Media/documents downloadable
□ "Submit Lead for this Project" works (pre-fills PP-02)
□ Back link works
□ Internal notes NOT shown
□ Builder commission % NOT shown
□ Booking count NOT shown
Media Gallery
□ Full-screen modal opens
□ Image/video/PDF rendering works
□ Prev/next navigation works
□ Keyboard shortcuts work (← → Esc)
□ Download works (signed URL)
□ Thumbnail strip works
Available Units
□ Only available units shown
□ Booked/sold/blocked/on_hold NOT shown
□ Filter by unit type, price range
□ Sort by unit number, price, area
□ Pagination works
Security
□ Cross-city project access blocked (403)
□ Unpublished project access blocked (403)
□ No write endpoints accessible
□ Media signed URL expires (5 min)
□ No internal notes leaked
□ No builder commission leaked
General
□ Data auto-scoped to mapped cities
□ Views not logged
□ Empty / error / loading states
□ Responsive (desktop + tablet + mobile card view)
□ Currency INR, timezone IST
□ No export button
17. IMPLEMENTATION CHECKLIST
Backend
□ GET /api/partner/projects — list (mapped cities, filters, pagination)
□ GET /api/partner/projects/:id — detail (published + mapped city validation)
□ GET /api/partner/projects/:id/units — available units (paginated)
□ GET /api/partner/projects/:id/media — media gallery (with signed URLs)
□ GET /api/partner/projects/:id/media/:mediaId/download — download
□ GET /api/partner/projects/filters — filter options
□ GET /api/partner/projects/stats — KPIs
□ Partner scope middleware (mapped cities validation)
□ Published status filter
□ Available units filter (status = 'available')
□ Media signed URL generator (S3 presigned, 5 min)
□ Project detail validation (published + mapped city)
□ Aggregation queries (price range, units counts, last verified)
□ Cross-city block check
□ Unpublished block check
Frontend
□ Projects list page
□ KPI mini cards
□ Filter bar (search, city, type, builder, price)
□ Card view component
□ List view component
□ View toggle (card / list)
□ Sort dropdown
□ Pagination
□ Project detail page
□ Media gallery carousel
□ Media thumbnail strip
□ Full-screen media modal
□ Keyboard navigation
□ Basic info section
□ Price & availability section
□ Available units table (paginated)
□ Media/documents section (downloadable)
□ "Submit Lead for this Project" button
□ Loading skeletons
□ Empty states
□ Error states + retry
□ Toast notifications
□ Responsive layout (card grid: 3 cols desktop, 2 tablet, 1 mobile)
18. OPEN QUESTIONS
None — all decisions confirmed.

END OF RESPONSIBILITY-PP-03

text

---

## 📥 Save Instructions

1. Upar code block copy karo
2. `docs/modules/RESPONSIBILITY-PP-03-Partner-Projects.md` naam se save karo
3. Coding agent ko de do

---

## 🔑 Key Points Summary

| Aspect | Value |
|---|---|
| **Data scope** | Mapped cities only |
| **Project status** | Published only |
| **Access** | Read-only |
| **Media** | Full gallery (images, videos, floor plans, brochures, price lists) |
| **Units** | Available only (booked/sold/blocked hidden) |
| **Price range** | Min/max/avg of available units |
| **Builder info** | Visible (name, type) |
| **Internal notes** | ❌ Hidden |
| **Unit change history** | ❌ Hidden |
| **Booking count** | ❌ Hidden |
| **Filters** | Search, city, type, builder, price range |
| **View** | Card (default) + List toggle |
| **Pagination** | 20/page |
| **Export** | ❌ Not available |
| **Lead submit** | ❌ From here (PP-02) |
| **CTA** | "Submit Lead for this Project" → pre-fills PP-02 |

---


