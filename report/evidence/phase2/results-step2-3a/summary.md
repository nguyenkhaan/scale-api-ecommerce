
### E0

| Run | Created/s | Replays | Dropped | Unexpected | Order p50 / p95 / p99 (ms) | Sys err | INV | Valid | CPU % mean/peak api1, api2, postgres |
|---|---|---|---|---|---|---|---|---|---|
| load-01-spread-r10-1 | 8.96 | 0 | 0 | 0 | 10.4 / 12.5 / 13.6 | 0.00% | pass | yes | 10/13, -, 33/44 |
| load-01-spread-r15-1 | 13.39 | 0 | 0 | 0 | 10.3 / 13.3 / 15.2 | 0.00% | pass | yes | 15/21, -, 48/73 |
| load-01-spread-r20-1 | 17.83 | 0 | 0 | 0 | 9.7 / 12.5 / 13.5 | 0.00% | pass | yes | 19/22, -, 62/80 |
| load-01-spread-r25-1 | 22.20 | 0 | 0 | 0 | 9.7 / 13.2 / 15.6 | 0.00% | pass | yes | 22/31, -, 75/102 |
| load-01-spread-r30-1 | 26.63 | 0 | 0 | 0 | 100.8 / 187.3 / 204.5 | 0.00% | pass | yes | 33/47, -, 142/204 |
| load-01-spread-r35-1 | 29.46 | 0 | 0 | 0 | 182.3 / 1198.8 / 1915.7 | 0.00% | pass | INVALID | 34/46, -, 144/208 |
| load-01-spread-r40-1 | 30.13 | 0 | 247 | 0 | 602.9 / 2685.6 / 3951.8 | 0.00% | pass | INVALID | 38/53, -, 156/209 |
| load-01-spread-ref-1 | 20.25 | 0 | 0 | 0 | 10.3 / 14.1 / 16.3 | 0.00% | pass | yes | 23/28, -, 76/100 |
| load-01-spread-ref-2 | 20.22 | 0 | 0 | 0 | 10.4 / 14.4 / 17.3 | 0.00% | pass | yes | 23/29, -, 73/104 |
| load-01-spread-ref-3 | 20.22 | 0 | 0 | 0 | 9.8 / 13.3 / 15.3 | 0.00% | pass | yes | 22/31, -, 71/95 |
| load-02-hot-ref-1 | 20.24 | 0 | 0 | 0 | 11.2 / 15.7 / 18.1 | 0.00% | pass | yes | 27/33, 0/0, 89/113 |
| load-02-hot-ref-2 | 20.23 | 0 | 0 | 0 | 11.0 / 14.9 / 16.8 | 0.00% | pass | yes | 26/32, 0/0, 83/109 |
| load-02-hot-ref-3 | 20.24 | 0 | 0 | 0 | 11.7 / 16.6 / 19.6 | 0.00% | pass | yes | 28/35, 0/0, 93/117 |

> Valid runs: 11/13 · Median p95: 14.1 ms (min–max: 12.5–187.3 ms) · Median p99: 16.3 ms · Median created/s: 20.23


### E2

| Run | Created/s | Replays | Dropped | Unexpected | Order p50 / p95 / p99 (ms) | Sys err | INV | Valid | CPU % mean/peak api1, api2, postgres |
|---|---|---|---|---|---|---|---|---|---|
| load-01-spread-ref-pool10-1 | 20.26 | 0 | 0 | 0 | 10.6 / 14.1 / 17.1 | 0.00% | pass | yes | 12/15, 12/14, 75/103 |
| load-01-spread-ref-pool10-2 | 20.29 | 0 | 0 | 0 | 10.3 / 14.1 / 16.8 | 0.00% | pass | yes | 12/15, 11/15, 71/94 |
| load-01-spread-ref-pool10-3 | 20.26 | 0 | 0 | 0 | 10.2 / 13.5 / 15.3 | 0.00% | pass | yes | 12/15, 11/14, 74/117 |
| load-01-spread-ref-pool5-1 | 20.25 | 0 | 0 | 0 | 10.7 / 14.2 / 17.1 | 0.00% | pass | yes | 12/15, 12/16, 77/103 |
| load-02-hot-ref-pool10-1 | 20.24 | 0 | 0 | 0 | 12.3 / 17.3 / 21.1 | 0.00% | pass | yes | 15/20, 15/20, 95/118 |
| load-02-hot-ref-pool10-2 | 20.28 | 0 | 0 | 0 | 11.4 / 15.0 / 17.1 | 0.00% | pass | yes | 14/18, 14/17, 89/116 |
| load-02-hot-ref-pool10-3 | 20.27 | 0 | 0 | 0 | 11.4 / 15.1 / 16.9 | 0.00% | pass | yes | 14/17, 14/18, 88/112 |
| load-02-hot-ref-pool5-1 | 20.28 | 0 | 0 | 0 | 11.5 / 15.3 / 17.4 | 0.00% | pass | yes | 14/17, 14/17, 89/109 |
| load-02-hot-ref-pool5-2 | 20.26 | 0 | 0 | 0 | 11.4 / 15.3 / 17.8 | 0.00% | pass | yes | 14/17, 15/19, 89/124 |
| load-02-hot-ref-pool5-3 | 20.29 | 0 | 0 | 0 | 11.3 / 15.0 / 16.7 | 0.00% | pass | yes | 14/17, 14/18, 89/109 |

> Valid runs: 10/10 · Median p95: 15.0 ms (min–max: 13.5–17.3 ms) · Median p99: 17.1 ms · Median created/s: 20.27

