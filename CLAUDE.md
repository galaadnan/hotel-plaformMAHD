# Hotel Omnichannel Platform — CLAUDE.md

This file is the authoritative implementation contract for Claude Code.

If any earlier conversation, generated plan, suggestion, or existing code conflicts with this file, follow this file and report the conflict before proceeding.

---

## 1. Product Objective

Build a production-oriented, multi-tenant omnichannel communication platform for a hotel near Al-Masjid Al-Haram in Makkah.

The platform replaces the current manual flow:

Customer message → Sales → internal WhatsApp group → Reservations → manual entry into the reservation platform → Reception

The initial departments are:

- Sales
- Reservations
- Reception

The platform must eventually support:

- Multiple organizations
- Multiple hotels
- Multiple branches
- Multiple departments
- Multiple employees
- Multiple roles and permissions
- Multiple WhatsApp Business Platform numbers
- Facebook Messenger
- Instagram
- Microsoft Outlook
- Telegram
- Website live chat
- Additional channels only through verified official APIs

TikTok, LinkedIn, WhatsApp Web automation, QR bots, scraping, and unofficial messaging libraries are not allowed.

---

## 2. Final Architecture Decision

The initial MVP uses six primary components and no separate backend service:

1. Caddy
2. Next.js
3. Self-hosted n8n
4. PostgreSQL with pgvector
5. Redis
6. MinIO

Do not introduce NestJS, Express, Fastify, or another independent backend service during the initial MVP unless a verified technical or security blocker makes it unavoidable.

If such a blocker is discovered, stop and document:

- The blocking requirement
- Why the current architecture cannot satisfy it safely
- The smallest proposed service
- Its exact responsibilities
- Its security and operational impact

Do not implement an additional service without explicit approval.

---

## 3. Component Responsibilities

### 3.1 Caddy

Caddy owns:

- TLS termination
- Reverse proxy routing
- Security headers
- Request-size limits
- Approved public route exposure
- Internal service isolation

Caddy must expose only:

- The Next.js dashboard and approved API routes
- Approved public webhook routes

Caddy must never expose:

- PostgreSQL
- Redis
- MinIO administration
- The n8n editor
- Internal n8n administration APIs

Rate limiting must use one of the following:

- A verified Caddy rate-limiting module
- An upstream WAF
- Application-level controls

Do not assume an unmodified Caddy installation provides rate limiting.

### 3.2 Next.js

Next.js owns:

- Employee dashboard
- Authentication interface
- Session management
- User-facing API routes
- CRUD operations
- Server-side authorization
- Unified Inbox UI
- Employee, branch, hotel, department, and role management
- Reservation-request UI
- Internal calls to n8n
- Real-time dashboard updates when required

Next.js API routes may act as the controlled application API for the MVP.

Next.js must not:

- Expose secrets to browser-side code
- Expose provider credentials
- Trust tenant, role, hotel, branch, department, or employee IDs supplied by the browser
- Execute unrestricted SQL
- Allow AI-generated input to reach SQL or privileged actions without validation
- Bypass PostgreSQL tenant isolation

Use a currently supported stable Next.js release compatible with the selected Node.js LTS release. Pin exact versions in the lockfile.

### 3.3 n8n

n8n owns workflow orchestration, including future:

- Channel webhook processing
- Message normalization
- Deduplication orchestration
- Media processing
- Translation
- AI classification
- Voice transcription
- Department routing
- Round Robin orchestration
- Structured reservation-request workflows
- Notifications
- Reminders
- Reports
- External integrations
- Retry workflows
- Dead-letter workflows
- Error handling workflows

n8n is not the system of record.

Do not store core business data in:

- n8n Data Tables
- Static workflow data
- Execution history
- Workflow variables

n8n workflows must read and write official business state through controlled PostgreSQL queries or approved internal application endpoints.

The n8n editor must never be publicly exposed. It must be available only through an internal network, VPN, or another approved private-access method.

### 3.4 PostgreSQL

PostgreSQL is the single system of record.

It stores:

- Organizations
- Hotels
- Branches
- Departments
- Employees
- Roles and permissions
- Employee-role assignments
- Channel accounts
- Customers
- Customer channel identities
- Conversations
- Messages
- Conversation assignments
- Internal notes
- Reservation requests
- Complaints
- AI results
- Consent records
- Policy decisions
- Integration references
- Audit logs

Use UUID primary keys.

Tenant-sensitive tables must use Row-Level Security before production data is connected.

### 3.5 Redis

Redis is ephemeral infrastructure.

It may be used for:

- n8n queue mode
- Distributed locks
- Round Robin locks
- Caching
- Rate-limit counters
- Temporary deduplication
- Employee online presence
- Retry coordination
- Short-lived session support where appropriate

Redis must not be the permanent source of customer, conversation, booking, assignment, or audit data.

### 3.6 MinIO

MinIO stores binary objects such as:

- Voice messages
- Images
- PDFs
- Customer attachments
- Complaint evidence
- Approved knowledge documents

Buckets containing customer data must be private.

PostgreSQL stores object keys and metadata, not large binary files.

Private files must be accessed through short-lived signed URLs or authenticated server-side delivery.

---

## 4. Multi-Tenant Design

Multi-tenancy is mandatory from the first migration.

Relevant tables must include the appropriate tenant identifiers:

- organization_id
- hotel_id
- branch_id

Tenant scope must be derived from the authenticated employee session.

The browser must never be trusted to choose its own organization, hotel, or branch scope.

Every tenant-sensitive query must be reviewed for cross-tenant leakage.

PostgreSQL Row-Level Security must be planned and enabled before production use.

---

## 5. Authentication and Authorization

The MVP must implement:

- Secure password hashing
- Secure access and refresh-token handling or secure server sessions
- Token expiration
- Token revocation
- Role-Based Access Control
- Department-level authorization
- Branch-level authorization
- Channel-account permissions
- Server-side authorization for every protected operation
- Audit logging for sensitive actions

UI visibility is not authorization.

A hidden button does not replace a server-side permission check.

Refresh tokens must not be returned to insecure browser storage.

---

## 6. Secrets and Configuration

During development, secrets may be stored in local `.env` files.

Requirements:

- Real `.env` files must be gitignored
- The repository must provide `.env.example`
- `.env.example` must contain variable names and safe placeholders only
- Development, staging, and production configurations must be separate
- Production secrets must move to a secrets manager

Never commit or expose:

- Database passwords
- Redis credentials
- MinIO credentials
- n8n encryption keys
- JWT secrets
- Meta App Secret
- WhatsApp tokens
- AI provider keys
- Zaaer credentials

---

## 7. Webhook Security

Public channel webhooks must pass through HTTPS and approved routing controls.

Every critical inbound webhook workflow must implement:

- Exact provider signature verification
- Schema validation
- Payload-size limits
- Idempotency
- Duplicate detection
- Rate limiting
- Audit logging
- Safe error responses
- No secret leakage
- Fast acknowledgement when required by the provider

For Meta webhooks, signature verification must use the exact raw request bytes.

Before implementing WhatsApp integration, create an automated test proving that the selected n8n version preserves the raw request body exactly as received.

If exact raw-body verification cannot be guaranteed:

1. Stop implementation
2. Document the failure
3. Propose the smallest possible webhook security gateway
4. Do not process unsigned events

---

## 8. WhatsApp Rules

Use only the official WhatsApp Business Platform.

The architecture must support multiple WhatsApp numbers, but the first integration uses one Meta test number.

Each WhatsApp number is a separate external identity.

Replies must be sent from the same channel account that received the conversation unless an approved business rule explicitly says otherwise.

Required future controls include:

- Opt-in and opt-out handling
- 24-hour customer-service-window checks
- Approved template checks
- Message-category checks
- Rate limits
- Link validation
- Policy logging
- ALLOW / REQUIRE_APPROVAL / BLOCK decisions

Do not rely on deleting a message after sending.

---

## 9. Workflow Design Rules

Do not create one large workflow.

Use small, reusable, versioned workflows and sub-workflows.

Naming convention:

`WF-###-v#-Descriptive-Name`

Every critical workflow must include:

- Input validation
- Authentication
- Authorization where applicable
- Idempotency
- Retry policy
- Timeout controls
- Dead-letter handling
- Audit logging
- Structured error handling
- Observability
- Correlation IDs

Initial workflow catalog:

- `WF-001-v1-Inbound-Gateway`
- `WF-002-v1-Message-Routing`
- `WF-003-v1-Outbound-Dispatch`
- `WF-004-v1-Media-Download`
- `WF-005-v1-Reservation-Request`
- `WF-006-v1-Assignment-Notification`
- `WF-007-v1-Error-Handler`
- `WF-008-v1-Dead-Letter-Retry`

Do not implement these workflows during Step 0.1 unless Step 0.1 explicitly requires a health or smoke-test workflow.

---

## 10. AI Rules

AI features are deferred until the core messaging platform is verified.

Planned AI capabilities include:

- Language detection
- Translation
- Voice transcription
- Intent classification
- Customer-type classification
- Structured data extraction
- Summarization
- RAG over approved hotel knowledge
- Routing assistance
- Human handoff
- Booking assistance

Supported customer languages:

- Arabic
- English
- Turkish
- Urdu
- Persian
- Indonesian
- Uzbek
- Russian

Sensitive values such as names, IDs, passport numbers, phone numbers, dates, prices, booking references, and URLs must be protected before external AI processing when required.

AI must never invent:

- Availability
- Prices
- Booking status
- Payment status
- Contract status
- External API capabilities

---

## 11. Zaaer Integration Rules

Zaaer integration is blocked until official documentation is received and verified.

Required information includes:

- Authentication
- API endpoints
- Sandbox
- Webhooks
- Availability
- Rates
- Booking creation
- Booking modification
- Cancellation
- Payment links
- Contracts
- Idempotency behavior
- Rate limits
- Error behavior

Never invent Zaaer endpoints or capabilities.

Before integration is available, the platform must create a structured reservation request and transfer it digitally from Sales to Reservations.

AI may eventually confirm a simple booking only when all of the following pass:

- The customer confirms a structured booking summary
- Dates, guests, rooms, room type, hotel, branch, and customer details are complete
- Availability and price come directly from Zaaer
- Zaaer successfully creates the booking
- Idempotency prevents duplicate booking creation
- Risk rules permit automatic execution
- The complete action is audit logged

The following require human review:

- Corporate bookings
- Group bookings
- Discounts
- Negotiated prices
- Disputes
- Cancellations
- Refunds
- Unclear voice messages
- Low-confidence extraction
- Missing fields
- Exceptional bookings

---

## 12. Saudi Privacy and Security

The platform must be designed with Saudi PDPL considerations.

Before production:

- Classify stored personal data
- Minimize collection
- Record consent where required
- Define retention periods
- Define deletion and correction procedures
- Restrict employee access
- Mask sensitive data before external AI processing where required
- Separate staging and production
- Test backups and restoration
- Maintain append-only audit records for sensitive actions

No production customer data may be used in development or testing without approved anonymization.

---

## 13. MVP Scope

### Included

- Docker-based local infrastructure
- Caddy
- Next.js dashboard and API routes
- Self-hosted n8n
- PostgreSQL
- Redis
- MinIO
- Multi-tenant schema
- Employee authentication
- RBAC
- Branch and department management
- One official WhatsApp test number
- WhatsApp inbound and outbound messaging
- Media download and storage
- Unified Inbox
- Round Robin assignment
- Capacity limits
- Manual transfers
- Internal notes
- Conversation statuses
- Structured reservation requests
- Append-only audit logs

### Explicitly Deferred

- AI translation
- AI classification
- Voice transcription
- RAG
- Facebook
- Instagram
- Outlook
- Telegram
- Website live chat
- Zaaer integration
- Automatic booking confirmation
- Advanced analytics
- TikTok
- LinkedIn

---

## 14. Sequential Milestones

### M0 — Infrastructure and Authentication

Gate:

- All containers start successfully
- Health checks pass
- Prisma migrations pass
- Seed data is created
- Employee login works
- Tenant isolation tests pass

### M1 — WhatsApp Inbound

Gate:

- A real Meta test message reaches the webhook
- Signature verification passes
- The message is normalized
- Deduplication works
- The message is stored in PostgreSQL
- The message appears in the Inbox

### M2 — WhatsApp Outbound and Media

Gate:

- An employee replies from the Inbox
- The reply is sent from the same WhatsApp number
- Delivery status is stored
- Incoming media is downloaded immediately
- Media is stored privately in MinIO
- Media is viewable through secure access

### M3 — Workforce Platform

Gate:

- Department routing works
- Round Robin works under concurrent load
- Capacity limits work
- Manual transfer works
- Notes and statuses work
- Audit history is queryable

### M4 — Structured Reservation Request

Gate:

- Sales creates a structured request
- Reservations receives it
- Reception is notified when appropriate
- No internal WhatsApp group is required

### M5 — Additional Channels

Blocked until the core platform is stable.

### M6 — AI Layer

Blocked until the core messaging workflow is stable and privacy controls are approved.

### M7 — Zaaer Integration

Blocked until official documentation and sandbox access are available.

Milestones are sequential. Do not start a later milestone before the previous milestone gate passes.

---

## 15. Current Blockers and Assumptions

### Blockers

- Zaaer official API documentation is not available
- Zaaer authentication, sandbox, webhooks, and endpoints are unverified
- Meta Business verification and WABA production setup may be incomplete
- Production number migration decisions may be incomplete
- Production hosting region and secrets manager may be undecided

### Unverified Assumptions

Do not treat any of the following as true until confirmed:

- Zaaer supports a REST API
- Zaaer supports real-time availability checks
- Zaaer supports booking creation
- Zaaer supports webhooks
- Zaaer supports payment links
- Zaaer supports contracts
- Any provider preserves raw webhook bodies in a specific way

No external capability may be assumed.

---

## 16. Step 0.1 — First Implementation Scope

Implement only the repository and local infrastructure foundation.

Step 0.1 includes:

1. Inspect the current directory before modifying anything
2. Create a concise implementation plan
3. Establish the repository structure
4. Configure Docker Compose for:
   - Caddy
   - PostgreSQL
   - Redis
   - n8n main
   - n8n worker
   - MinIO
   - Next.js
5. Configure private internal networking
6. Ensure the n8n editor is not publicly exposed
7. Add `.env.example`
8. Gitignore all real environment files
9. Add service health checks
10. Create a minimal Next.js health endpoint
11. Create Prisma configuration
12. Create the initial multi-tenant schema for:
    - Organization
    - Hotel
    - Branch
    - Department
    - Employee
    - Role
    - Permission
    - EmployeeRole
13. Add a seed script for:
    - One organization
    - One hotel
    - One branch
    - Sales
    - Reservations
    - Reception
    - One administrator employee
14. Add secure password hashing
15. Add employee login
16. Add initial RBAC structure
17. Add exact setup and verification instructions to README

Do not implement during Step 0.1:

- WhatsApp
- Inbox
- AI
- Translation
- RAG
- Voice transcription
- Zaaer
- Reservation workflows
- Additional channels
- Business automation workflows

Use supported stable versions compatible with the selected Node.js LTS release and pin them.

---

## 17. Step 0.1 Verification Gate

Step 0.1 passes only when:

- `docker compose config` succeeds
- All required containers start
- All health checks pass
- Prisma validation succeeds
- Prisma migrations apply cleanly
- Seed data succeeds
- Employee login returns valid authentication credentials
- Invalid login is rejected
- The health endpoint returns HTTP 200
- PostgreSQL connectivity is verified
- Redis connectivity is verified
- MinIO is reachable internally
- n8n main and worker start successfully
- The n8n editor is not publicly reachable
- Real secrets are absent from Git
- The repository contains exact local setup instructions

Do not continue to Step 0.2 until this gate passes.

---

## 18. Claude Code Working Rules

Before editing:

1. Read this file
2. Inspect the current directory
3. Report existing files
4. Identify contradictions or blockers
5. Present a concise plan
6. Wait for approval when explicitly requested

During implementation:

- Make the smallest necessary changes
- Do not rewrite unrelated files
- Use secure defaults
- Validate all inputs
- Add useful comments only
- Pin dependencies
- Never use real secrets
- Never invent external capabilities
- Never silently weaken security
- Run available checks and tests
- Stop when the requested step is complete

At the end of every implementation step, report only:

1. Files created or modified
2. Commands executed
3. Verification results
4. Failures or blockers
5. Exact commands the user should run locally

Do not proceed automatically to the next step.

---

## FINAL IMPLEMENTATION CONTRACT

Claude Code must treat the following as authoritative:

- The architecture contains six primary components: Caddy, Next.js, n8n, PostgreSQL, Redis, and MinIO.
- No separate backend service is allowed in the initial MVP without a verified blocker and explicit approval.
- Next.js API routes own dashboard authentication, authorization, and CRUD operations.
- n8n owns workflow orchestration but is not the system of record.
- PostgreSQL is the single system of record.
- Multi-tenancy and tenant isolation are required from the first migration.
- PostgreSQL Row-Level Security is required before production data is connected.
- Redis contains only ephemeral state.
- MinIO stores private binary objects.
- The n8n editor must never be publicly exposed.
- Provider webhook signatures must be verified using exact raw request bytes.
- Real secrets must never be committed.
- Milestones are sequential.
- WhatsApp must use only the official WhatsApp Business Platform.
- Zaaer integration is blocked until official documentation is verified.
- AI automatic booking is blocked until Zaaer is verified and all safety conditions pass.
- No external capability may be assumed.
- Step 0.1 must pass its verification gate before any later work begins.
