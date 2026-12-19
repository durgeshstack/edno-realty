**BR-17:** Partner payment **cannot** be marked payable before corresponding builder commission is received.

### Clawback (D-20, D-21)

| Scenario                                             | Builder Commission   | Partner Commission                     |
| ---------------------------------------------------- | -------------------- | -------------------------------------- |
| Cancel before builder commission received            | No receivable entry  | No partner commission created          |
| Cancel after builder commission, before partner paid | Reverse receivable   | No payout                              |
| Cancel after partner paid                            | Refund from builder  | **Full clawback → next payout se cut** |
| Partial refund                                       | Partial reversal     | Proportional reversal                  |
| Cancel within 30 days                                | Full reversal        | Full reversal                          |
| Cancel after 30 days                                 | As per builder terms | As per contract                        |

## 6.9 Partner Payout

- **Trigger:** On-demand (Partner requests payout)
- **Approver:** Accountant
- **Payout:** Only `payable` PartnerCommissions included
- **Clawback deduction:** Applied before net amount
- **Receipt:** Transaction receipt maintained
- **History:** Immutable calculation history + audit trail

---

# 7. MODULE-SPECIFIC REQUIREMENTS

## 7.1 Super Admin Panel

- Central dashboard with filters: date, city, builder, project, lead source, employee/partner
- Total builders, projects, partners, active partners, employees, customers
- Total leads, site visits, bookings, booking conversion
- Commission received, commission pending, partner commission payable
- Total expenses, company income, profit reporting
- City-wise, project-wise, employee-wise, partner-wise performance
- Configurable RBAC — role permissions modify
- City creation + City Admin assignment (1 per city)
- Builder onboarding + status control
- Partner approval + Partner-City mapping
- Commission rule configuration (project-wise, slabs, base, promotional offers)
- Audit log access + export

## 7.2 City Admin Panel

- Own city operations + reports (1 city only)
- **Creates own city employees** (Call Center Manager, Call Center Executive, Sales Manager, Sales Executive) — D-26
- Project approval (own city) — Builder draft review
- Inventory verification (own city)
- Booking CRM verification
- Lead management + assignment (own city)
- City-level reports + export
- **Cannot:** create cities, onboard builders, approve partners, configure commission rules

## 7.3 Employee CRM

- Centralized CRM — all leads from partner submissions, website, Google marketing, Facebook/Instagram, property portals (99acres, Magicbricks), customer referrals, other approved sources
- Unique Lead ID, source identification, customer profile, duplicate lead detection
- City, project, budget, property type, lead status, assignment, follow-up scheduling
- Call history, notes, site visit scheduling, booking tracking, conversion reports
- **Original lead source and partner attribution preserved — no unauthorized deletion/alteration**
- Lead transfer permission-controlled + audit logged
- Smart lead distribution (auto-assignment, SLA, escalation)
- 16 lead statuses (Section 6.3)

## 7.4 Builder Portal

- Single login (Builder Owner) — D-02
- Onboarding: company details, GST, authorized contacts, RERA, agreement documents
- Builder categories: national, regional, local
- **Project create (draft)** → upload photos/videos/floor plans/brochures/price lists → submit for approval
- Unit-level inventory: available, booked, on hold, sold; unit number, floor, area, price
- Booking confirmation (own project bookings)
- Show last-updated time + verification status
- **Admin-managed and builder-managed updates with Admin verification + full change history**
- **Dual control:** Builder propose → Company verify → Customer sees verified data only
- API-based inventory synchronization (where builder provides supported API — Phase 2)

## 7.5 Partner Portal

- Self-registration → Admin approval (D-04)
- Mobile OTP + email verification
- PAN, KYC document upload; business details where applicable
- Bank account details + verification workflow
- Partner ID generation; statuses: pending / approved / rejected / suspended / deactivated
- Dashboard: total leads, approved leads, rejected/duplicate leads, site visits, successful bookings
- Booking status, commission earned, commission pending, commission paid, payment history
- **Lead submission fields:** customer name, mobile, city, preferred location, property type, budget, preferred project, notes, customer contact consent
- Project-wise commission, quantity-wise slabs, partner-category rules, targets, special offers, bonus history
- **No visibility** into other partners' leads, customers, earnings

## 7.6 Customer Web Portal (Phase 1 — Web Only)

- **Guest browse allowed** — property discovery without login (D-22)
- **Email OTP on enquiry** — lead capture requires OTP verification
- Registration + login (for enquiry/site visit)
- City-wise project search; location, budget, property type, BHK filters
- Residential + commercial projects; flats, villas, plots, commercial spaces
- Project images, videos, floor plans, brochures, price lists, project details
- Property enquiry, callback request, site visit booking
- Site visit date/time selection, confirmation, reminders, status tracking
- **Booking restriction:** No direct property booking payment or financial booking. Actual booking at builder's office; company team updates + verifies in CRM
- **Attribution (D-23):** Enquiry → company attribution; **unless** customer arrived via partner referral code → partner attribution (lock active)

## 7.7 Finance ERP (Phase 1)

- Inbuilt accounting — no mandatory Tally/Zoho Books integration
- Builder commission receivable + partner commission payable
- Employee salary + incentives; company income + expenses
- GST + TDS calculations/reports; invoice generation; bank transactions/reconciliation
- Chart of accounts; double-entry accounting; audit trail; exportable reports; Profit & Loss
- Tax configuration reviewed by CA before production use
- Builder commission entry (Accountant manual)
- Partner payout approval + clawback application

## 7.8 Communication & Automation

- Cloud calling / CRM calling
- WhatsApp Business API, SMS, email
- Automated welcome messages, follow-up reminders, site visit confirmations, booking status, payment notifications
- Communication history linked to relevant customer lead
- Consent, calling, recording, messaging, privacy, telecom compliance
- **AI voice bot / chatbot — Phase 3**

## 7.9 Reports & Dashboards

- Role-based reporting (Section 5.5 matrix)
- City-wise, project-wise, builder-wise, employee-wise, partner-wise
- Lead source + conversion reports
- Marketing cost reports
- Finance reports (P&L, GST/TDS, builder commission, partner payout)
- Exportable

## 7.10 Audit & Security

- Role-based permissions + least-privilege access
- OTP authentication; 2FA for privileged users
- Strong password hashing; encryption in transit and at rest
- Secure document storage; login history; device/session management; access revocation
- API security; regular backups; audit logs; data export permissions
- Security testing + documented incident/recovery procedures
- **Audit trail:** immutable for critical actions (booking, commission, payout, lead transfer, attribution change)

---

# 8. BUSINESS RULES (BR-01 to BR-22)

| ID    | Rule                                                                                                         |
| ----- | ------------------------------------------------------------------------------------------------------------ |
| BR-01 | Builder is an external onboarded entity with own portal login (NOT company department)                       |
| BR-02 | Builder Portal = single login (Builder Owner only)                                                           |
| BR-03 | Builder creates project draft → Company Admin approves → published                                           |
| BR-04 | Partner self-registers → Super Admin approves                                                                |
| BR-05 | Partner submits leads only — no follow-up, no booking, no customer management                                |
| BR-06 | Partner sees own leads, booking status, commission only                                                      |
| BR-07 | Partner access via Partner-City mapping; active projects in mapped city                                      |
| BR-08 | Duplicate lead = same mobile + same project                                                                  |
| BR-09 | Lead routing = Call Center queue → Sales assignment                                                          |
| BR-10 | Lead source priority: Partner > Company customer > Marketing > Customer Portal > Walk-in                     |
| BR-11 | Partner attribution lock = 90 days default, configurable per project                                         |
| BR-12 | Attribution after lock expiry: partner ke through → Partner; warna Company                                   |
| BR-13 | Partner referral code → attribution if customer arrives via code (lock active)                               |
| BR-14 | Booking verification = Builder confirms + CRM verifies (both)                                                |
| BR-15 | Builder commission = project-wise fixed %, Accountant manual entry                                           |
| BR-16 | Partner commission base = project-wise configurable (unit price / agreement value / custom)                  |
| BR-17 | Slab calculation = configurable per project (all-units / incremental)                                        |
| BR-18 | Partner payable ONLY after company receives corresponding builder commission                                 |
| BR-19 | Partner payout = on-demand, Accountant approves                                                              |
| BR-20 | Cancellation → full clawback applied to next payout; 30-day window default                                   |
| BR-21 | Customer portal = guest browse + email OTP; no booking payment                                               |
| BR-22 | Partner-referred customer → link mandatory; Customer enquiry attribution = company (unless via partner code) |

---

# 9. PHASE 1 MODULE SCOPE (Web Only)

## ✅ Phase 1 — Web Portals + Central Backend

| #   | Module                 | Portal      | Notes                                                                                  |
| --- | ---------------------- | ----------- | -------------------------------------------------------------------------------------- |
| 1   | Super Admin Panel      | Web         | City, Builder, Partner, User, Commission config, Reports                               |
| 2   | City Admin Panel       | Web         | Own city operations                                                                    |
| 3   | Employee CRM           | Web         | Lead queue, follow-ups, site visits, booking tracking                                  |
| 4   | Builder Portal         | Web         | Single login; projects (draft), inventory, booking confirm                             |
| 5   | Partner Portal         | Web         | Self-registration, KYC, lead submit, own dashboard                                     |
| 6   | Customer Web Portal    | Web         | Guest browse, email OTP enquiry, site visit request                                    |
| 7   | Finance ERP            | Web         | Chart of accounts, journal, invoices, GST/TDS, builder commission, partner payout, P&L |
| 8   | Commission Engine      | Backend     | Project-wise rules, slabs (all/incremental), base config, snapshots, clawback          |
| 9   | Lead Engine            | Backend     | Duplicate detection, auto-assign, SLA, attribution lock (90d), source priority         |
| 10  | Communication          | Integration | Cloud calling, WhatsApp Business API, SMS, Email                                       |
| 11  | Reports & Dashboards   | Web         | Role-based, city/builder/project/partner-wise                                          |
| 12  | Audit Logs             | Backend     | Immutable, all critical actions                                                        |
| 13  | Notification Service   | Backend     | In-app, email, SMS, WhatsApp                                                           |
| 14  | Central Backend + APIs | Backend     | Node.js/NestJS + PostgreSQL + Redis                                                    |
| 15  | Security Layer         | Backend     | RBAC, 2FA (privileged), OTP, encryption, session mgmt                                  |

## ⏳ Phase 2+ (Not Now)

| Module                              | Notes                                   |
| ----------------------------------- | --------------------------------------- |
| Partner Mobile App (Android + iOS)  | Phase 1 web ke baad                     |
| Customer Mobile App (Android + iOS) | Phase 1 web ke baad                     |
| HRMS                                | Attendance, leave, payroll, recruitment |
| Referrals & Rewards                 | Referral codes, rewards, incentives     |
| Support Ticketing                   | Grouped with Section 13 — Phase 2       |
| AI Voice Bot / Chatbot              | Phase 3                                 |
| Advanced Analytics                  | Metabase/custom dashboards              |
| Marketing Campaign Management       | Google/Meta Ads — excluded from Phase 1 |
| Builder API Inventory Sync          | Where builder provides supported API    |

---

# 10. EXCLUSIONS FROM INITIAL SCOPE

- Direct property booking payments in Customer Portal
- Property loan disbursement system
- Full Google Ads / Meta Ads campaign management
- Mandatory Tally / Zoho Books integration
- Multi-level partner commissions
- Partner-to-partner lead transfer
- Customer-to-customer property marketplace
- Mobile apps (Phase 2)
- HRMS, Referrals, Ticketing (Phase 2)

---

# 11. NON-FUNCTIONAL REQUIREMENTS

- Scalable architecture (Pan India readiness)
- Secure authentication (OTP, 2FA for privileged)
- Role-based authorization (frontend + backend validation)
- Data isolation (builder/partner/city level)
- Transaction consistency
- Audit logs (immutable)
- Duplicate prevention
- Proper API validation
- Reliable payment records
- Historical transaction preservation
- Multi-city & multi-builder support
- Backups, disaster recovery, high availability
- Separate dev/testing/production environments
- State & city management; city-wise partners, builders, projects, commission rules, reports
- All business records linked to relevant city, project, business entity

---

# 12. DATA ISOLATION & SECURITY

1. Builder A cannot access Builder B's private data
2. Partner A cannot access Partner B's private customer data
3. Partners can only access associated city projects
4. Builder users manage own company's projects only
5. City Admin accesses assigned city only
6. Partner employees — N/A (partner is single entity, no team in Phase 1)
7. Historical transactions remain accessible to authorized users
8. Audit log immutable; critical action trail preserved

---

# 13. TESTING & ACCEPTANCE CRITERIA

- Partner registration, KYC review, approval, Partner ID work end-to-end
- Lead submission generates unique ID, assigned to correct call center queue
- Duplicate detection (mobile + project) + original partner/source attribution work correctly
- Sales users manage follow-ups, site visits, booking status
- Builder project + inventory changes recorded and verified
- Builder draft → Admin approval → published flow works
- Admin configures project-wise + quantity-wise commission rules + sample calculations
- Partner payment **cannot** be marked payable before corresponding builder commission received
- Customer browses projects (guest), submits enquiry (email OTP), requests site visits
- Role permissions prevent unauthorized access to other partners' leads and financial information
- City reports, finance entries, audit logs pass agreed tests
- Attribution lock (90 days) + expiry logic work correctly
- Clawback applied correctly on cancellation (30-day window)
- Partner payout on-demand + Accountant approval + clawback deduction
- Source priority (Partner > Company > Marketing > Portal > Walk-in) enforced
- Partner referral code attribution works
- Finance ERP: journal entries, invoices, GST/TDS, P&L, bank reconciliation
- Web portals pass functional, compatibility, security testing

---

# 14. DEVELOPMENT PHASES & TIMELINE

| Phase                             | Deliverables                                                                                                                                     | Time       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| **Phase 1 – Core Web Launch**     | Super Admin, City Admin, Employee CRM, Builder Portal, Partner Portal, Customer Web Portal, Finance ERP, Commission Engine, Lead Engine, Reports | 4–6 months |
| **Phase 2 – Business Automation** | Partner Mobile App, Customer Mobile App, HRMS, Referrals & Rewards, Support Ticketing, Builder API Inventory Sync                                | 2–3 months |
| **Phase 3 – AI & Scale**          | AI voice/chat, communication automation, advanced analytics, security & scale readiness                                                          | 2–3 months |

**Estimated overall duration:** 8–11 months including integration, testing, deployment. Some work may run in parallel. Final schedule proposed by vendor after requirement workshops.

---

# 15. SUGGESTED DEVELOPMENT TEAM

| Role                                | Indicative headcount |
| ----------------------------------- | -------------------- |
| Project Manager                     | 1                    |
| Business Analyst                    | 1                    |
| UI/UX Designer                      | 1                    |
| Web Developers (React/Next.js)      | 2                    |
| Backend Developers (Node.js/NestJS) | 2                    |
| Flutter Developers (Phase 2)        | 2                    |
| QA / Testing Engineers              | 2                    |
| DevOps / Security Engineer          | 1                    |

Vendor may share specialist roles across workstreams but must identify accountable owners for architecture, security, QA, deployment.

---

# 16. VENDOR DELIVERABLES & OWNERSHIP

- Complete source code + repository access
- Database schema, data dictionary, documentation
- API documentation + integration specifications
- UI/UX design source files
- Production web builds
- Deployment + infrastructure documentation
- Test plans, test reports, acceptance evidence
- User manuals, admin training, technical handover
- Maintenance, support, warranty terms

**Development agreement must define:** source-code ownership, IP, customer/business data ownership, cloud account access, confidentiality, subcontracting, vendor exit, transition assistance, handover obligations.

---

# 17. BUSINESS & COMPLIANCE NOTES

Before launch, obtain professional advice on:

- RERA agent registration + state-specific requirements
- Builder agreements
- Partner/referral terms
- Customer consent + privacy
- Applicable tax treatment (GST/TDS)
- Calling + messaging compliance
- Data protection obligations

Platform supports these rules through configurable workflows; software features alone do not establish legal compliance. **Tax configuration must be reviewed by company's CA before production use.**

---

# 18. ITEMS REQUIRING BUSINESS CONFIRMATION (Open Points)

| #   | Item                                                                              | Status                                                      |
| --- | --------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | Support Ticketing — Phase 1 ya Phase 2?                                           | ⚠️ Phase 2 assumed (grouped with Section 13)                |
| 2   | Builder Portal — Builder Executive read-only role needed in Phase 1?              | ⚠️ Model 1 (single login) confirmed; Executive role Phase 2 |
| 3   | Partner payout minimum threshold amount?                                          | ❓ To be decided                                            |
| 4   | SLA default times (15 min call / 24 hr follow-up) — fixed ya configurable?        | ✅ Configurable                                             |
| 5   | Commission calculation on cancellation after 30 days — builder terms vs contract? | ⚠️ As per contract (documented)                             |

---

# 19. EXPECTED OUTCOME

A secure, scalable, integrated **Real Estate Business Management Platform**:

- Initially operational in **Jaipur**
- Architected for **Pan India expansion**
- **Web-first Phase 1** — all portals web (Super Admin, City Admin, CRM, Builder, Partner, Customer, Finance ERP)
- **Commission-based sales model** — Builder → Company → Partner commission chain
- **Configurable commission engine** — project-wise rules, slabs, base, promotional offers
- **Smart lead engine** — duplicate detection, auto-assignment, SLA, attribution lock
- **Dual booking verification** — Builder confirm + CRM verify
- **Immutable audit trail** — all critical actions
- **Finance ERP** — inbuilt double-entry accounting, GST/TDS, P&L
- **Mobile apps Phase 2** — Partner + Customer apps

---

**END OF PRD v2.0**
