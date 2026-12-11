# SaleScale

## Overview

SaleScale is a web application that models a flash-sale system. The backend focuses on correct multi-SKU checkout under concurrent load: PostgreSQL is the authoritative data store, while the API must preserve inventory, quotas, idempotency, and order lifecycle rules.

The repository currently contains a Go/Gin backend connected to Neon PostgreSQL through GORM and a React/Vite frontend. The backend includes health checks, request ID propagation, request logs that omit query strings and headers, and the initial Phase 00 test suite.

## Tech Badges

![Go 1.27.1](https://img.shields.io/badge/Go-1.27.1-00ADD8?logo=go&logoColor=white)
![Gin 1.12.0](https://img.shields.io/badge/Gin-1.12.0-008ECF?logo=gin&logoColor=white)
![GORM 1.31.2](https://img.shields.io/badge/GORM-1.31.2-00ADD8)
![PostgreSQL on Neon](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white)
![React 19.3.1](https://img.shields.io/badge/React-19.3.1-61DAFB?logo=react&logoColor=black)
![Vite 8.3.4](https://img.shields.io/badge/Vite-8.3.4-646CFF?logo=vite&logoColor=white)

## Backend

### How to Setup

Prerequisites:

- Go `1.27.1` or later in the `1.27` release line.
- A Neon database and its connection string.
- Air for hot reload. Air is installed globally in the current development environment.

From the repository root:

```bash
cd app/backend
cp .env.example .env
go mod download
```

Update `.env` with the connection string from Neon:

```dotenv
DATABASE_URL=<NEON_CONNECTION_STRING>
TEST_DATABASE_URL=postgres://scalingsale:scalingsale_dev@127.0.0.1:5433/scalingsale_test?sslmode=disable
RABBITMQ_URL=amqp://scalingsale:scalingsale_dev@127.0.0.1:5672/scalingsale
PORT=4000
ENV=dev
```

Start the local PostgreSQL test database and RabbitMQ from the repository root when needed:

```bash
docker compose up -d postgres rabbitmq
```

`ENV=test` selects `TEST_DATABASE_URL`; other environments continue to use `DATABASE_URL`.

The order notification publisher and consumer run separately from the API. Keep `RABBITMQ_URL` in the local `.env`, apply migrations, then start each command in its own `app/backend` terminal:

```bash
ENV=test go run ./cmd/outbox-publisher
ENV=test go run ./cmd/notification-worker
```

For inbox setup, recovery, DLQ inspection and the Phase 06 notification checks, see [the manual notification guide](docs/technical/manual-phase-06-notifications.md).

Do not commit `.env` or write the connection string to logs. Start the API with hot reload:

```bash
air
```

Or run it directly with Go:

```bash
go run ./cmd/api
```

The API listens on `http://localhost:4000` by default. Check its health endpoints:

```bash
curl http://localhost:4000/api/health/liveness
curl http://localhost:4000/api/health/ready
```

Run the backend quality checks:

```bash
gofmt -w .
go test ./...
go test ./test -race -coverpkg=./...
go vet ./...
go build ./...
```

Apply or inspect migrations on the development database referenced by `DATABASE_URL`:

```bash
go run ./cmd/migrate status
go run ./cmd/migrate up
```

Use the dedicated local test database instead with:

```bash
ENV=test go run ./cmd/migrate status
ENV=test go run ./cmd/migrate up
```

Seed the complete development fixture only after migrations, and only against a disposable development or test database. The command is repeatable, but deliberately refreshes the fixture-owned values.

```bash
ALLOW_SEED=true go run ./cmd/seed
```

The fixture has two accounts: `admin@gmail.com` (admin) and `customer@gmail.com` (customer). Its password is development-only and is stored in PostgreSQL as a bcrypt hash, never plaintext.

The seed refuses to run while pending orders still hold fixture stock (cancel them or let the expiry worker end them first), and it keeps sold quota and purchase usage equal to the confirmed order history.

The fixture is also the UI demo catalog: visible categories, products with images under `app/frontend/public/img/products/`, and flash-sale campaigns whose windows are relative to the seed run (`starts_in_minutes`, `duration_minutes` in `data.json`). One campaign is running for 12 hours after a seed, so re-run the seed to start a fresh live sale.

Check the business invariants `INV-01`–`INV-12` against the database in `DATABASE_URL`. The command only reads and exits non-zero on any violation; run it after tests or load runs have finished:

```bash
go run ./cmd/verify-invariants            # every oracle
go run ./cmd/verify-invariants INV-02 INV-12
```

Prometheus metrics are served on an internal listener, never on the public API port. Set `METRICS_ADDR` for the API and `EXPIRY_WORKER_METRICS_ADDR` for the expiry worker (see `.env.example`), then scrape `http://<addr>/metrics`. Empty values disable the listener.

The public catalog cache and the route-group rate limit are off by default; enable them with `CATALOG_CACHE_ENABLED` / `RATE_LIMIT_ENABLED` and a `REDIS_URL` (see `.env.example`). The benchmark lab (PostgreSQL, Redis, NGINX, one or two API instances and k6, all in Docker Compose) is described in [tests/load/README.md](tests/load/README.md); results are in [docs/technical/benchmark-phase-07.md](docs/technical/benchmark-phase-07.md).

```bash
tests/load/run-bench.sh E0 load-01-spread 3 RATE=25 HOLD=2m
```

Run the browser journeys (catalog, checkout/cancel and simulator payment success/failure). Playwright starts the API and Vite itself and uses the seeded development fixture:

```bash
cd app/frontend
CHROME_PATH="<path to chrome>" bun run test:e2e
```

PostgreSQL integration tests use `TEST_DATABASE_URL` from the environment or `app/backend/.env`; they create an isolated schema in that database. To run the seed-command integration check against the development database in `app/backend/.env`, opt in explicitly:

```bash
RUN_SEED_INTEGRATION=true go test -tags=integration ./test -run TestSeedCommandLoadsDevelopmentFixture
```

Reset is destructive and is restricted to an explicitly configured test environment. The command refuses to run unless both guards are present:

```bash
ENV=test \
ALLOW_DATABASE_RESET=true \
go run ./cmd/migrate reset
```

Docker Compose provides the disposable local PostgreSQL and RabbitMQ services used for Phase 06 notification integration and fault checks.
