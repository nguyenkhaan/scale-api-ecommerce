# Benchmark lab (Phase 07)

k6 workloads for `LOAD-01`–`LOAD-10` and experiments `E0`–`E4` (PRD §14). Everything runs locally in Docker Compose, never
against the shared Neon database: remote latency would hide the numbers, and the load would damage shared data.

## What runs

| Service (profile) | Role | Pinned resources |
|---|---|---|
| `bench-postgres` (bench) | PostgreSQL 17, `max_connections=200`, own volume, host port 5434 | 2 CPU, 1 GB |
| `redis` (bench) | Redis 7.4 for the catalog cache and rate limit, no persistence, host port 6380 | 0.5 CPU, 192 MB |
| `api1`, `api2` (bench, bench-scale) | Backend image from `app/backend/Dockerfile`, `GIN_MODE=release` | 1 CPU, 512 MB each |
| `bench-worker` (bench) | Expiry worker, 5 s interval | 0.5 CPU, 256 MB |
| `nginx` (bench) | Round-robin gateway, `nginx/nginx-<API_INSTANCES>.conf`, host port 8080 | 1 CPU |
| `k6` (bench-tools) | Load generator, results in `results/` | 4 CPU, 1 GB |

The generator shares the machine with the system under test; reports state the host (CPU count, RAM, OS).

## Run

```bash
tests/load/run-bench.sh <E0|E2|E3|E4> <workload> [runs] [k6 env KEY=VALUE ...]
tests/load/run-bench.sh E0 load-01-spread 3 RATE=40 HOLD=2m
RUN_TAG=-r80 tests/load/run-bench.sh E2 load-01-spread 1 RATE=80   # keep runs at another rate apart
```

Each run drops and recreates the bench schema, migrates, seeds (`cmd/bench-seed`: 1 000 customers, 100 products ×
2 SKUs with 1 000 000 on hand, a running sale of 5 SKUs × 50 suất, scarce on purpose), starts the APIs, runs k6, then runs
`verify-invariants` (INV-01–12). Output per run: `results/<exp>/<workload><tag>-<n>.txt` (summary),
`.json` (full k6 summary), `.oracle.txt`, and `<workload><tag>.env.txt` (commit, host, configuration).

| Experiment | API instances | Catalog cache | Rate limit |
|---|---|---|---|
| E0 | 1 | off | off |
| E2 | 2 | off | off |
| E3 | 2 | on | off |
| E4 | 2 | on | on |

E1 (transactional outbox + RabbitMQ) waits for Phase 06.

## Workloads

| File | Requirement | Shape |
|---|---|---|
| `load-01-spread.js` | LOAD-01 | Arrival rate to a plateau; 1–3 random SKUs per order; order cancelled and lines removed afterwards |
| `load-02-hot.js` | LOAD-02 | 2–5 lines always including 1–2 of 3 hot SKUs, random line order |
| `load-03-flash.js` | LOAD-03 | More buyers than sale suất; orders kept so quota runs out |
| `load-04-mixed.js` | LOAD-04 | Catalog reads (list, detail, flash sales) beside checkouts |
| `load-05-retry.js` | LOAD-05 | First reply dropped (1 ms timeout), retry with the same key, then a replay must return the same order |
| `load-09-overload.js` | LOAD-09 | Normal → overload (4×) → normal, reported per phase |

Every `POST /orders` attempt is recorded in `checkout_duration` and `checkout_outcomes` with an `outcome` tag:
`success`, `business_rejection` (409/422), `rate_limited` (429), `system_error` (5xx), `timeout`, `in_progress`.
`system_error_rate` counts system errors and timeouts. Retries only ever reuse the same idempotency key.

Bench accounts use the minimum bcrypt cost so the setup logins do not occupy the API; login is not a measured flow.

## Runs behind the report

The figures in [docs/technical/benchmark-phase-07.md](../../docs/technical/benchmark-phase-07.md) come from, in order:
`probe-e0.sh` (E0 capacity), `batch-e0-e2.sh` (E0/E2 at the reference load and E2 capacity), `batch-phase2.sh`
(LOAD-05 and E0 50/s reruns, E2 with pool 5, then `batch-e3-e4.sh`; Docker dropped a container during E3 run 3, which
was resumed with `RUN_START=3`), `batch-load09.sh` (first LOAD-09 for E2/E4 with 1 500 seeded accounts), then
`probe-e3.sh` (E3 capacity with pool 5, plus `RATES=35`) and `batch-load09-e3-budget.sh` (LOAD-09 again with the E4
budgets sized on that capacity).
`node tests/load/summarize.mjs` rebuilds the tables from `results/`.
