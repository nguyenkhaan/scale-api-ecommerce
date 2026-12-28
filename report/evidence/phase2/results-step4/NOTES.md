# Phase 2 step 4 notes

- E4 LOAD-09 `-cleanup` runs: k6 retried rate-limited cart deletes. Runs 1-2 were killed (k6 exit 137, no JSON);
  run 3 completed but the retried deletes shared the cart budget and changed the load. Not used in the report;
  the report uses the three step 3c E4 runs.
- DEC-15 runs 1-2: 172 of 901 iterations got 422 on PUT /api/cart/items because the workload keeps orders and
  cart lines, so the most-used bench accounts reach the 20-line cart cap (confirmed with a 40 s diagnostic run and
  a cart_items count: several bench accounts at 20 lines). These iterations stop before the order step; the
  release-latency measurement (*.dec15.txt) covers every reservation that was created.
- LOAD-10: run on the DEC-15 run 2 database without a reset, so the same full carts give 367 x 422 at the cart
  step. Outbox and lag figures count every event in the database at check time (DEC-15 run 2 events included).
- API/worker logs in logs/ cover the LOAD-10 drill and the 40 s DEC-15 diagnostic run only (containers were
  recreated by the drill).
