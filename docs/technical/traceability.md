# Ma trận truy vết SaleScale

**Trạng thái:** Draft
**Quy tắc:** PRD định nghĩa yêu cầu; bảng này chỉ chỉ đường tới hợp đồng kỹ thuật và bằng chứng.

## Quy ước tài liệu

| Ký hiệu | Tài liệu |
|---|---|
| PRD | `docs/product/prd.md` |
| DOMAIN | `docs/technical/domain-model.md` |
| DATA | `docs/technical/data-model.md` |
| API | `docs/technical/api/openapi.yaml` |
| TEST | `docs/technical/testing.md` |
| ARCH | `docs/technical/architecture.md` |

## Functional requirements

| Yêu cầu | Ưu tiên | Hợp đồng kỹ thuật chính | Endpoint/boundary | Bằng chứng |
|---|---|---|---|---|
| FR-001–FR-003 | P0 | DOMAIN Identity; DATA users/sessions; ADR-005 | `/v1/auth/*` | TEST-24 + auth contract/security tests + `TestEveryRouteEnforcesSessionAdminRoleAndCSRF` |
| FR-004 | P1 | ARCH single-store deployment; DATA store_settings | GET store; PUT admin store | `TestStoreSettingsArePublicAndOnlyAdminCanUpdate` + P1 acceptance |
| FR-005 | P1 | DATA categories | admin categories | `TestAdminCategoryCreationRequiresAuthenticationAndCSRF` + catalog acceptance |
| FR-006–FR-009 | P0 | DOMAIN Catalog; DATA products/skus/order snapshot | public categories/products; admin products/skus | TEST-08, TEST-20, snapshot integration, catalog browser acceptance |
| FR-010–FR-013 | P0 | DATA inventories, adjustments, reservations | admin inventories/adjustments; `/admin/inventory` | TEST-01–04, TEST-11–15, TEST-21; `inventory.spec.ts`, `inventory.test.tsx`; [bằng chứng 11/12/2026](verification-phase-02-04.md) |
| FR-014–FR-017 | P0 | DOMAIN FlashSale; DATA campaign/items/usage | admin flash-sales; preview/order | TEST-09, TEST-10, TEST-20 |
| FR-018 | P1 | DOMAIN FlashSale transition; DATA sale_checkout_rejections | admin flash-sales stop/statistics | TEST-20 + `TestAdminFlashSaleStatistics`, `TestPlaceOrderSaleQuotaExhaustedRejectsWithoutRegularFallback` |
| FR-019–FR-022 | P0 | DOMAIN Cart; DATA carts/items | cart; checkout preview | TEST-08, TEST-25, `order_checkout_concurrency_test.go`, live preview HTTP contract |
| FR-023 | P1 | DATA cart item version + order snapshot | cart/order boundary | TEST-25 |
| FR-024–FR-029 | P0 | ARCH checkout; DOMAIN Idempotency; DATA order/reservation/idempotency | orders; idempotency lookup | TEST-01–10, `order_checkout_concurrency_test.go`, `order_checkout_payment_test.go`, frontend checkout tests |
| FR-030–FR-035 | P0 | DOMAIN Payment; DATA sessions/events/reconciliation | payment session, simulator, callback | TEST-11–18 |
| FR-036 | P1 | DATA reconciliation | admin payment-reconciliations + review | `TestAdminReviewDoesNotChangeOrderOrInventory` + reconciliation acceptance |
| FR-037–FR-040 | P0 | DOMAIN Order state; ARCH expiry worker | orders get/list/cancel; worker boundary | TEST-13–19 |
| FR-041 | P1 | Order read model | admin orders | `TestAdminOrdersAndReconciliationsRequireAdmin` + admin acceptance |
| FR-042–FR-043 | P0 | ARCH Observability | Internal metrics/log boundary | Verification of logs/metrics + benchmark |
| FR-044–FR-045 | P1 | API toàn bộ public/admin | React + Vite | Browser acceptance |
| FR-046 | P0 | SPEC commands; TEST gates | Runbook cần hoàn thiện cùng môi trường | Rebuild/seed/test rehearsal |
| FR-047 | P1 | DATA notifications; owner/CSRF API contract | `GET /notifications`, `POST /notifications/{id}/read`, customer inbox | TEST-26 + notification API tests |
| FR-048 | P1 | DATA outbox; order transaction boundary | checkout + `order.Finish` | TEST-27 + atomic outbox tests |
| FR-049 | P1 | ARCH AMQP confirm/manual ACK/retry/DLQ | publisher + notification worker | TEST-26–29 + `TestNotificationWorkerDeadLettersPoisonMessageWithoutBlockingValidEvents`; metric ở [verification-phase-06.md](verification-phase-06.md) |

Các contract P1 được đánh dấu “cần chi tiết” phải được đặc tả trước khi task P1 tương ứng được lập; không chặn PLAN cho lát cắt P0.

## Bất biến

| Bất biến | Thiết kế bảo vệ | Test bắt buộc |
|---|---|---|
| INV-01 | Inventory check constraint + row lock | TEST-03, TEST-21 |
| INV-02 | Reservation held ledger ↔ inventory.reserved | TEST-01–04, `lifecycleRequireInvariants`, full backend race gate |
| INV-03 | Một transaction tạo order/items/reservations | TEST-01, TEST-02, TEST-04, `TestCheckoutLastUnitsContention` |
| INV-04 | Rollback toàn bộ + stored business rejection | TEST-02, TEST-08, TEST-09, TEST-23, reverse-order contention tests |
| INV-05 | Unique idempotency identity + hash/response | TEST-05–07, frontend intent fingerprint tests |
| INV-06 | Guarded terminal transition | TEST-11, TEST-12, TEST-14, TEST-15, TEST-19 |
| INV-07 | Verified/unique payment event | TEST-11, TEST-17, TEST-18 |
| INV-08 | Terminal order không còn HELD | TEST-12–16, TEST-19 |
| INV-09 | Flash sale quota check constraint/counter | TEST-09, `TestCheckoutPurchaseLimitAcrossKeys` |
| INV-10 | Locked customer usage counter | TEST-10, `TestCheckoutPurchaseLimitAcrossKeys` |
| INV-11 | Integer money + order snapshot + payment equality | TEST-01, TEST-08, TEST-17, `TestCheckoutOrderFlowsIntoPaymentSuccess` |
| INV-12 | Inventory adjustment ledger và confirmed sold | TEST-03, TEST-11, oracle SQL |

## Non-functional requirements

| Yêu cầu | Thiết kế/bằng chứng |
|---|---|
| NFR-01–NFR-03 | PostgreSQL authoritative state, stateless API/worker, TEST concurrency/restart |
| NFR-04–NFR-06 | ADR-005, API security schemes, auth/ownership/callback tests |
| NFR-07–NFR-08 | `timestamptz`, database time, expiry worker và TEST-13/15/16/19 |
| NFR-09 | Pagination/payload limits, bounded pool/retry/batch; benchmark resource metrics |
| NFR-10 | ARCH Observability; metric cardinality rules |
| NFR-11 | Environment boundaries; Compose/AKS runbook ở phase tương ứng |
| NFR-12–NFR-13 | OpenAPI payload; browser acceptance; Go test gates |
| NFR-14 | ARCH outbox, DATA P1 boundary, TEST-26–29 |

## Hướng tối ưu

| PERF | Boundary không được phá | Bằng chứng |
|---|---|---|
| PERF-01 | Order/inventory lock order và transaction ngắn | TEST-01–04; lock/transaction metrics |
| PERF-02 | Index xuất phát từ query thật; không bỏ validation | Query plan, query count, integration tests |
| PERF-03 | Tổng pool/retry/timeout hữu hạn; pool mỗi tiến trình đặt bằng `DB_MAX_OPEN_CONNS`/`DB_MAX_IDLE_CONNS` | Pool wait/connections/timeout metrics; cấu hình pool ghi trong `tests/load/results/*/*.env.txt` |
| PERF-04 | Stateless instances, shared idempotency/session | TEST-05, LOAD-05, 1-vs-many instance report |
| PERF-05 | Redis chỉ public read (`internal/cache`) | TEST-22: `test/catalog_cache_test.go`, `internal/cache/catalog_cache_test.go`; LOAD-04 (`tests/load/load-04-mixed.js`), E3 |
| PERF-06 | Rejection không tạo state (`internal/ratelimit`) | TEST-23: `test/rate_limit_test.go`, `internal/ratelimit/limiter_test.go`; LOAD-09 (`tests/load/load-09-overload.js`), E4 |
| PERF-07 | Durable expiry scan, idempotent transition | TEST-19, expiry lag/backlog |
| PERF-08 | Chỉ tối ưu Go sau profiling | Profile gắn với commit/workload |
| PERF-09 | Outbox/RabbitMQ không quyết định order | TEST-26–29, checkout + delivery latency |

## Quy tắc kiểm tra thay đổi

Mỗi pull request triển khai sau này phải nêu:

- mã `FR/NFR/PERF` được thực hiện;
- `BR/INV` bị tác động;
- endpoint/schema migration liên quan;
- test ID hoặc test mới cung cấp bằng chứng;
- ADR nếu thay đổi một quyết định nền tảng.

Nếu không tìm được dòng truy vết phù hợp, thay đổi chưa có đặc tả và phải quay lại PRD/SPECIFY.

