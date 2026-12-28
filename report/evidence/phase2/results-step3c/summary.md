
### E0

| Run | Created/s | Replays | Dropped | Unexpected | Order p50 / p95 / p99 (ms) | Sys err | INV | Valid | CPU % mean/peak api1, api2, postgres |
|---|---|---|---|---|---|---|---|---|---|
| load-01-spread-r10-1 | 8.96 | 0 | 0 | 0 | 10.4 / 12.5 / 13.6 | 0.00% | pass | yes | 10/13, -, 33/44 |
| load-01-spread-r15-1 | 13.39 | 0 | 0 | 0 | 10.3 / 13.3 / 15.2 | 0.00% | pass | yes | 15/21, -, 48/73 |
| load-01-spread-r20-1 | 17.83 | 0 | 0 | 0 | 9.7 / 12.5 / 13.5 | 0.00% | pass | yes | 19/22, -, 62/80 |
| load-01-spread-r25-1 | 22.20 | 0 | 0 | 0 | 9.7 / 13.2 / 15.6 | 0.00% | pass | yes | 22/31, -, 75/102 |
| load-01-spread-r30-1 | 26.63 | 0 | 0 | 0 | 100.8 / 187.3 / 204.5 | 0.00% | pass | yes | 33/47, -, 142/204 |
| load-01-spread-r30-2 | 25.85 | 0 | 0 | 0 | 208.7 / 790.7 / 1206.2 | 0.00% | pass | INVALID | 33/51, 0/0, 136/212 |
| load-01-spread-r30-3 | 26.33 | 0 | 0 | 0 | 181.7 / 491.9 / 724.6 | 0.00% | pass | yes | 35/48, 0/0, 146/214 |
| load-01-spread-r35-1 | 29.46 | 0 | 0 | 0 | 182.3 / 1198.8 / 1915.7 | 0.00% | pass | INVALID | 34/46, -, 144/208 |
| load-01-spread-r40-1 | 30.13 | 0 | 247 | 0 | 602.9 / 2685.6 / 3951.8 | 0.00% | pass | INVALID | 38/53, -, 156/209 |
| load-01-spread-ref-1 | 20.25 | 0 | 0 | 0 | 10.3 / 14.1 / 16.3 | 0.00% | pass | yes | 23/28, -, 76/100 |
| load-01-spread-ref-2 | 20.22 | 0 | 0 | 0 | 10.4 / 14.4 / 17.3 | 0.00% | pass | yes | 23/29, -, 73/104 |
| load-01-spread-ref-3 | 20.22 | 0 | 0 | 0 | 9.8 / 13.3 / 15.3 | 0.00% | pass | yes | 22/31, -, 71/95 |
| load-02-hot-ref-1 | 20.24 | 0 | 0 | 0 | 11.2 / 15.7 / 18.1 | 0.00% | pass | yes | 27/33, 0/0, 89/113 |
| load-02-hot-ref-2 | 20.23 | 0 | 0 | 0 | 11.0 / 14.9 / 16.8 | 0.00% | pass | yes | 26/32, 0/0, 83/109 |
| load-02-hot-ref-3 | 20.24 | 0 | 0 | 0 | 11.7 / 16.6 / 19.6 | 0.00% | pass | yes | 28/35, 0/0, 93/117 |

> Valid runs: 12/15 · Median p95: 14.2 ms (min–max: 12.5–491.9 ms) · Median p99: 16.5 ms · Median created/s: 20.24


### E2

| Run | Created/s | Replays | Dropped | Unexpected | Order p50 / p95 / p99 (ms) | Sys err | INV | Valid | CPU % mean/peak api1, api2, postgres |
|---|---|---|---|---|---|---|---|---|---|
| load-01-spread-r30-pool10-1 | 26.84 | 0 | 0 | 0 | 10.1 / 13.3 / 14.8 | 0.00% | pass | yes | 14/18, 14/18, 96/125 |
| load-01-spread-r30-pool5-1 | 26.91 | 0 | 0 | 0 | 10.0 / 12.9 / 14.8 | 0.00% | pass | yes | 14/17, 14/17, 93/120 |
| load-01-spread-r30-pool5-2 | 26.90 | 0 | 0 | 0 | 81.4 / 590.6 / 1002.7 | 0.00% | pass | INVALID | 19/32, 18/30, 122/213 |
| load-01-spread-r30-pool5-3 | 26.03 | 0 | 0 | 0 | 196.9 / 609.9 / 977.4 | 0.00% | pass | INVALID | 21/31, 21/30, 152/214 |
| load-01-spread-r35-pool10-1 | 30.99 | 0 | 0 | 0 | 202.3 / 482.3 / 604.8 | 0.00% | pass | yes | 19/26, 19/27, 160/215 |
| load-01-spread-r35-pool10-2 | 30.89 | 0 | 0 | 0 | 70.5 / 693.6 / 1190.7 | 0.00% | pass | INVALID | 19/25, 17/25, 137/204 |
| load-01-spread-r35-pool10-3 | 29.12 | 0 | 9 | 0 | 799.8 / 2548.5 / 4014.2 | 0.00% | pass | INVALID | 21/27, 21/28, 163/213 |
| load-01-spread-r35-pool5-1 | 28.71 | 0 | 0 | 0 | 412.3 / 2611.4 / 4219.2 | 0.00% | pass | INVALID | 23/31, 23/32, 159/210 |
| load-01-spread-r35-pool5-2 | 27.08 | 0 | 128 | 0 | 704.4 / 2946.7 / 4638.5 | 0.00% | pass | INVALID | 24/31, 24/32, 164/212 |
| load-01-spread-r35-pool5-3 | 26.93 | 0 | 139 | 0 | 793.1 / 2982.0 / 4247.2 | 0.00% | pass | INVALID | 23/30, 23/30, 161/214 |
| load-01-spread-r40-pool10-1 | 34.89 | 0 | 0 | 0 | 291.2 / 780.8 / 1087.0 | 0.00% | pass | INVALID | 19/25, 19/25, 160/212 |
| load-01-spread-r40-pool5-1 | 29.61 | 0 | 306 | 1 | 801.9 / 2686.3 / 4009.3 | 0.00% | pass | INVALID | 23/30, 24/32, 165/213 |
| load-01-spread-ref-pool10-1 | 20.26 | 0 | 0 | 0 | 10.6 / 14.1 / 17.1 | 0.00% | pass | yes | 12/15, 12/14, 75/103 |
| load-01-spread-ref-pool10-2 | 20.29 | 0 | 0 | 0 | 10.3 / 14.1 / 16.8 | 0.00% | pass | yes | 12/15, 11/15, 71/94 |
| load-01-spread-ref-pool10-3 | 20.26 | 0 | 0 | 0 | 10.2 / 13.5 / 15.3 | 0.00% | pass | yes | 12/15, 11/14, 74/117 |
| load-01-spread-ref-pool5-1 | 20.25 | 0 | 0 | 0 | 10.7 / 14.2 / 17.1 | 0.00% | pass | yes | 12/15, 12/16, 77/103 |
| load-01-spread-ref-pool5-2 | 20.27 | 0 | 0 | 0 | 10.5 / 13.9 / 16.3 | 0.00% | pass | yes | 12/15, 12/16, 74/103 |
| load-01-spread-ref-pool5-3 | 20.30 | 0 | 0 | 0 | 10.2 / 13.6 / 16.3 | 0.00% | pass | yes | 12/14, 11/14, 73/95 |
| load-02-hot-ref-pool10-1 | 20.24 | 0 | 0 | 0 | 12.3 / 17.3 / 21.1 | 0.00% | pass | yes | 15/20, 15/20, 95/118 |
| load-02-hot-ref-pool10-2 | 20.28 | 0 | 0 | 0 | 11.4 / 15.0 / 17.1 | 0.00% | pass | yes | 14/18, 14/17, 89/116 |
| load-02-hot-ref-pool10-3 | 20.27 | 0 | 0 | 0 | 11.4 / 15.1 / 16.9 | 0.00% | pass | yes | 14/17, 14/18, 88/112 |
| load-02-hot-ref-pool5-1 | 20.28 | 0 | 0 | 0 | 11.5 / 15.3 / 17.4 | 0.00% | pass | yes | 14/17, 14/17, 89/109 |
| load-02-hot-ref-pool5-2 | 20.26 | 0 | 0 | 0 | 11.4 / 15.3 / 17.8 | 0.00% | pass | yes | 14/17, 15/19, 89/124 |
| load-02-hot-ref-pool5-3 | 20.29 | 0 | 0 | 0 | 11.3 / 15.0 / 16.7 | 0.00% | pass | yes | 14/17, 14/18, 89/109 |
| load-04-mixed-pool5-1 | 9.96 | 0 | 0 | 0 | 10.8 / 13.1 / 14.5 | 0.00% | pass | yes | 18/22, 19/23, 63/79 |
| load-04-mixed-pool5-2 | 9.97 | 0 | 0 | 0 | 10.3 / 12.4 / 13.4 | 0.00% | pass | yes | 18/21, 18/23, 62/74 |
| load-04-mixed-pool5-3 | 9.95 | 0 | 0 | 0 | 11.0 / 13.5 / 14.8 | 0.00% | pass | yes | 18/22, 19/21, 61/72 |
| load-09-overload-pool5-1 | 27.05 | 0 | 2958 | 0 | - / - / - | 0.00% | pass | INVALID | 20/31, 20/31, 155/212 |
| load-09-overload-pool5-2 | 26.48 | 0 | 3068 | 0 | - / - / - | 0.00% | pass | INVALID | 20/29, 20/29, 155/211 |
| load-09-overload-pool5-3 | 26.74 | 0 | 3021 | 0 | - / - / - | 0.00% | pass | INVALID | 20/31, 20/32, 154/213 |

> Valid runs: 18/30 · Median p95: 14.1 ms (min–max: 12.4–482.3 ms) · Median p99: 16.8 ms · Median created/s: 20.27


### E3

| Run | Created/s | Replays | Dropped | Unexpected | Order p50 / p95 / p99 (ms) | Sys err | INV | Valid | CPU % mean/peak api1, api2, postgres |
|---|---|---|---|---|---|---|---|---|---|
| load-01-spread-r30-pool5-1 | 26.75 | 0 | 0 | 0 | 11.0 / 195.3 / 297.6 | 0.00% | pass | yes | 16/29, 16/27, 109/209 |
| load-01-spread-r35-pool5-1 | 28.11 | 0 | 84 | 0 | 719.5 / 2507.4 / 3694.7 | 0.00% | pass | INVALID | 23/31, 23/31, 162/213 |
| load-01-spread-r40-pool5-1 | 29.35 | 0 | 328 | 0 | 892.3 / 3014.5 / 4637.5 | 0.00% | pass | INVALID | 24/30, 24/30, 169/210 |
| load-04-mixed-pool5-1 | 9.95 | 0 | 0 | 0 | 10.5 / 12.7 / 14.4 | 0.00% | pass | yes | 10/12, 9/12, 38/49 |
| load-04-mixed-pool5-2 | 9.96 | 0 | 0 | 0 | 10.5 / 12.5 / 13.3 | 0.00% | pass | yes | 10/11, 10/11, 36/43 |
| load-04-mixed-pool5-3 | 9.95 | 0 | 0 | 0 | 10.1 / 12.4 / 14.5 | 0.00% | pass | yes | 9/11, 9/11, 35/47 |

> Valid runs: 4/6 · Median p95: 12.6 ms (min–max: 12.4–195.3 ms) · Median p99: 14.4 ms · Median created/s: 9.95


### E4

| Run | Created/s | Replays | Dropped | Unexpected | Order p50 / p95 / p99 (ms) | Sys err | INV | Valid | CPU % mean/peak api1, api2, postgres |
|---|---|---|---|---|---|---|---|---|---|
| load-09-overload-pool5-1 | 18.05 | 0 | 0 | 1367 | - / - / - | 0.00% | pass | INVALID | 14/32, 14/30, 81/209 |
| load-09-overload-pool5-2 | 18.06 | 0 | 0 | 1347 | - / - / - | 0.00% | pass | INVALID | 14/31, 14/30, 80/213 |
| load-09-overload-pool5-3 | 18.35 | 0 | 0 | 1214 | - / - / - | 0.00% | pass | INVALID | 15/31, 14/32, 81/199 |

> Valid runs: 0/3 · Median p95: - ms (min–max: -–- ms) · Median p99: - ms · Median created/s: -

