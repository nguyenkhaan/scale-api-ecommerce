# Phase 06 Step 2 — Order notifications implementation plan

> **For agentic workers:** execute task by task with TDD; commit each completed task using the configured Git identity.

**Goal:** Persist order status events transactionally, deliver them through RabbitMQ into an owner-only notification inbox, and let customers mark notifications read.

**Architecture:** PostgreSQL remains authoritative. Checkout and guarded order transitions append a compact versioned event to an outbox in the same transaction. A separate publisher confirms durable AMQP delivery before completing the outbox row; a separate consumer inserts a unique notification before ACK. The API exposes cursor-paged, owner-scoped reads and idempotent read marking; the customer UI links to the order API for current status.

**Tech Stack:** Go/Gin, PostgreSQL/Goose, RabbitMQ AMQP 0-9-1, React/Vite/React Query.

**Spec:** `docs/plans/phases/phase-06-p1-product.md`, PRD FR-047–049/BR-46–50/NFR-14, `docs/technical/testing.md` TEST-26–29.

## Global Constraints

- PostgreSQL is authoritative for orders, outbox rows, and notifications.
- No RabbitMQ call occurs in an order transaction or checkout request.
- An order-state event is written only when the corresponding state transition commits.
- A message may be delivered more than once; a notification is unique by event ID.
- The order detail API remains the source of current order/payment status.
- Notification reads and mutations are scoped to the authenticated user; cookie mutations require CSRF.
- Do not set an OPEN-03 latency target before E0/E1 measurement.

## Implementation decisions

- Event schema v1 contains only `event_id`, `event_type`, `order_id`, `user_id`, `occurred_at`, and `schema_version`; no recipient/contact data; serialized event limit 4 KiB.
- Event types are `order.pending_payment`, `order.confirmed`, `order.payment_failed`, `order.cancelled`, and `order.expired`.
- Inbox order is `occurred_at DESC, id DESC`; this preserves event chronology when delivery is delayed or reordered. A link opens order detail, which fetches authoritative status.
- Consumer gets one initial attempt plus three retries after 1s, 5s, and 30s; then the message is confirmed into a durable DLQ. These are lab defaults, not an OPEN-03 delivery promise.
- Publisher retries outbox rows without a terminal limit, with capped backoff; a broker outage must not discard a committed order event.
- DLQ inspection is through the local RabbitMQ management UI; no separate admin API is added.

## Review Focus

- Two checkout retries with the same idempotency key must not append a second pending event.
- A losing/rolled-back order transition must not append an event.
- Broker confirm followed by a publisher crash may redeliver, but must not create duplicate inbox rows.
- Consumer DB commit followed by lost ACK must redeliver safely.
- A foreign user must neither read nor mark another user's notification; return the same 404 as an unknown ID.

## Tasks

### Task 1: Contracts and requirements

**Files:** `phase-06-p1-product.md`, `architecture.md`, `data-model.md`, `traceability.md`, `testing.md`, `api/openapi.yaml`.

**Acceptance:** document event schema, event types, retry/DLQ, inbox ordering, privacy, pagination, owner/CSRF guarantees, and leave OPEN-03 unresolved. OpenAPI paths and schemas define the exact contract consumed by later handlers.

- [x] Update the Phase 06 Step 2 design decisions and completion criteria.
- [x] Update architecture/data model, traceability, TEST-26–29, and OpenAPI.
- [x] Validate OpenAPI parsing and diff.
- [x] Commit `docs: specify phase 6 order notifications`.

### Task 2: Transactional outbox

**Files:** migration `00015`, `internal/notification/event.go`, `order/checkout_service.go`, `order/lifecycle.go`, PostgreSQL integration tests.

**Acceptance:** pending order and each applied terminal transition append one compact event in the same transaction; replay, losing transition, and rollback append none.

- [x] Write failing tests for checkout event atomicity and applied-only transitions.
- [x] Add outbox/notification schema and event insert code.
- [x] Run focused PostgreSQL tests and migration checks on `TEST_DATABASE_URL`.
- [x] Apply migration to the local test DB and confirm Goose status.
- [x] Commit `feat: persist order notification outbox events` (`aa99c41`).

### Task 3: Outbox publisher

**Files:** AMQP topology/publisher package, `cmd/outbox-publisher`, config and tests.

**Acceptance:** bounded claims use PostgreSQL leases and `SKIP LOCKED`; AMQP messages are persistent; publisher confirm and routability precede `published_at`; failures retain/retry the outbox row; restart/multiple publishers are safe.

- [x] Write failing claim/lease/backoff tests.
- [x] Implement topology declaration, publisher confirm, outbox lease, reconnect and retry loop.
- [x] Run focused unit and PostgreSQL/RabbitMQ tests.
- [x] Commit `feat: publish order outbox through rabbitmq` (`d8c9861`).

### Task 4: Idempotent notification consumer

**Files:** AMQP consumer package, `cmd/notification-worker`, consumer tests.

**Acceptance:** validate version and size; insert notification with unique event ID; commit before ACK; bounded retry and durable DLQ; redelivery creates at most one row.

- [x] Write failing validation, duplicate, retry and dead-letter tests.
- [x] Implement manual ACK, retry queues, DLQ, and reconnect behavior.
- [x] Run focused unit and PostgreSQL/RabbitMQ fault tests.
- [x] Commit `feat: consume order events into notification inbox` (`73bc138`).

### Task 5: Private inbox API

**Files:** `internal/module/notification`, `httpserver/router.go`, `cmd/api/main.go`, OpenAPI/API integration tests.

**Acceptance:** `GET /api/notifications` is cursor-paged and owner-only; `POST /api/notifications/{id}/read` is CSRF-protected, owner-only and idempotent.

- [x] Write failing API tests for ownership, pagination, CSRF and repeated read.
- [x] Implement service/controller and register routes.
- [x] Run focused API integration tests.
- [x] Commit `feat: add private notification inbox API` (`f55ad36`).

### Task 6: Customer inbox UI

**Files:** notification feature/API client, customer route/navigation, styles and frontend tests.

**Acceptance:** private `/notifications` page has loading/empty/error states, paging, read action, keyboard/narrow-screen support, and links to order details without presenting notification text as current status.

- [x] Write failing service/page tests.
- [x] Implement the inbox with the existing SaleScale UI and order-detail route.
- [x] Run frontend tests (257 pass), lint, typecheck, and build.
- [x] Commit `feat: add customer order notifications inbox` (`8796000`).

### Task 7: Recovery guide and phase evidence

**Files:** Phase 06 checklist, `README.md`, manual notification test guide, opt-in RabbitMQ fault test, inbox browser acceptance test and Playwright local-port config.

**Acceptance:** provide commands for API/publisher/consumer, RabbitMQ recovery, DLQ inspection/redrive, migration, seed, and TEST-26–29; mark only verified checklist items complete and record OPEN-03 as unresolved.

- [x] Run focused PostgreSQL/RabbitMQ fault verification and browser acceptance on an isolated test database.
- [x] Add the opt-in `TEST-27` RabbitMQ outage test and 390px keyboard/browser acceptance; commit `test: verify phase 6 notification recovery` (`c9b87d3`).
- [x] Guard the fault test against remote Docker endpoints; commit `fix: restrict notification fault test to local Docker` (`6017625`).
- [x] Reject TCP Docker endpoints as well, including loopback tunnels; commit `fix: require Unix socket for RabbitMQ fault test` (`b69d93f`).
- [x] Update the Phase 06 checklist, verification evidence, README link, and manual migration/recovery/DLQ guide.
- [x] Commit `docs: record phase 6 notification verification`.
