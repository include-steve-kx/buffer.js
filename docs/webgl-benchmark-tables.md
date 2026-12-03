# Complete WebGL backend measurements

Source: `fad758ba86a6fccf4b7eee25148885118d0c430e`. 820 measured cases. Invalid WebGL counter/fallback audits: 0.

Median of five per-round medians; p95 is the median of five per-round p95 values. Raw outliers and every round remain in the compressed sample file.

Positive percentage changes mean WebGL costs more; the starting-revision table instead compares retained HTML with starting HTML. Renderer CPU is Buffer.draw work; browser layout/paint and GPU execution are separate. Frame intervals are browser scheduling evidence.

## Renderer CPU, every condition

| Framebuffer / workload / treatment | HTML median / p95 ms | WebGL median / p95 ms | Median / p95 change |
| --- | --- | --- | --- |
| 1920×1080 / pointer / off | 0.20 / 0.40 | 0.20 / 0.50 | 0.00% / 25.00% |
| 1920×1080 / pointer / fisheye | 0.10 / 0.20 | 0.30 / 0.60 | 200.00% / 200.00% |
| 1920×1080 / pointer / original | 0.10 / 0.20 | 0.30 / 0.80 | 200.00% / 300.00% |
| 1920×1080 / pointer / soft | 0.10 / 0.20 | 0.30 / 0.70 | 200.00% / 250.00% |
| 1920×1080 / pointer / default | 0.10 / 0.20 | 0.40 / 0.90 | 300.00% / 350.00% |
| 1920×1080 / pointer / default-soft | 0.10 / 0.20 | 0.30 / 0.80 | 200.00% / 300.00% |
| 1920×1080 / axes / off | 0.40 / 0.80 | 0.50 / 0.60 | 25.00% / -25.00% |
| 1920×1080 / axes / fisheye | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 1920×1080 / axes / original | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 1920×1080 / axes / soft | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 1920×1080 / axes / default | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 1920×1080 / axes / default-soft | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 1920×1080 / shuffle / off | 0.70 / 1.00 | 0.60 / 0.70 | -14.29% / -30.00% |
| 1920×1080 / shuffle / fisheye | 0.70 / 1.00 | 0.60 / 0.70 | -14.29% / -30.00% |
| 1920×1080 / shuffle / original | 0.70 / 1.00 | 0.60 / 0.70 | -14.29% / -30.00% |
| 1920×1080 / shuffle / soft | 0.70 / 1.00 | 0.60 / 0.70 | -14.29% / -30.00% |
| 1920×1080 / shuffle / default | 0.70 / 0.90 | 0.60 / 0.70 | -14.29% / -22.22% |
| 1920×1080 / shuffle / default-soft | 0.70 / 0.90 | 0.60 / 0.70 | -14.29% / -22.22% |
| 1920×1080 / window / off | 1.40 / 1.90 | 0.60 / 0.70 | -57.14% / -63.16% |
| 1920×1080 / window / fisheye | 1.30 / 1.90 | 0.60 / 0.70 | -53.85% / -63.16% |
| 1920×1080 / window / original | 1.40 / 1.90 | 0.60 / 0.70 | -57.14% / -63.16% |
| 1920×1080 / window / soft | 1.30 / 1.90 | 0.60 / 0.70 | -53.85% / -63.16% |
| 1920×1080 / window / default | 1.30 / 1.80 | 0.60 / 0.70 | -53.85% / -61.11% |
| 1920×1080 / window / default-soft | 1.30 / 1.90 | 0.60 / 0.70 | -53.85% / -63.16% |
| 1920×1080 / drawing / off | 1.00 / 1.20 | 0.40 / 0.50 | -60.00% / -58.33% |
| 1920×1080 / drawing / fisheye | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 1920×1080 / drawing / original | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 1920×1080 / drawing / soft | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 1920×1080 / drawing / default | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 1920×1080 / drawing / default-soft | 1.00 / 1.20 | 0.50 / 0.50 | -50.00% / -58.33% |
| 1920×1080 / terminal / off | 0.20 / 0.30 | 0.50 / 0.60 | 150.00% / 100.00% |
| 1920×1080 / terminal / default | 0.20 / 0.30 | 0.50 / 0.60 | 150.00% / 100.00% |
| 1920×1080 / photo / off | 0.40 / 0.80 | 0.50 / 0.60 | 25.00% / -25.00% |
| 1920×1080 / photo / default | 0.30 / 0.80 | 0.50 / 0.60 | 66.67% / -25.00% |
| 1920×1080 / automata / off | 10.00 / 12.30 | 0.90 / 1.20 | -91.00% / -90.24% |
| 1920×1080 / automata / default | 10.00 / 12.00 | 1.00 / 1.40 | -90.00% / -88.33% |
| 3840×2160 / pointer / off | 0.20 / 0.50 | 0.20 / 0.50 | 0.00% / 0.00% |
| 3840×2160 / pointer / fisheye | 0.10 / 0.20 | 0.30 / 0.70 | 200.00% / 250.00% |
| 3840×2160 / pointer / original | 0.10 / 0.20 | 0.30 / 0.80 | 200.00% / 300.00% |
| 3840×2160 / pointer / soft | 0.10 / 0.20 | 0.30 / 0.70 | 200.00% / 250.00% |
| 3840×2160 / pointer / default | 0.10 / 0.20 | 0.30 / 0.80 | 200.00% / 300.00% |
| 3840×2160 / pointer / default-soft | 0.10 / 0.20 | 0.30 / 0.80 | 200.00% / 300.00% |
| 3840×2160 / axes / off | 0.40 / 0.80 | 0.50 / 0.60 | 25.00% / -25.00% |
| 3840×2160 / axes / fisheye | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 3840×2160 / axes / original | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 3840×2160 / axes / soft | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 3840×2160 / axes / default | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 3840×2160 / axes / default-soft | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 3840×2160 / shuffle / off | 0.70 / 0.90 | 0.60 / 0.70 | -14.29% / -22.22% |
| 3840×2160 / shuffle / fisheye | 0.60 / 0.90 | 0.60 / 0.70 | 0.00% / -22.22% |
| 3840×2160 / shuffle / original | 0.70 / 0.90 | 0.60 / 0.70 | -14.29% / -22.22% |
| 3840×2160 / shuffle / soft | 0.70 / 0.90 | 0.60 / 0.70 | -14.29% / -22.22% |
| 3840×2160 / shuffle / default | 0.70 / 0.90 | 0.60 / 0.70 | -14.29% / -22.22% |
| 3840×2160 / shuffle / default-soft | 0.70 / 1.00 | 0.60 / 0.70 | -14.29% / -30.00% |
| 3840×2160 / window / off | 1.40 / 1.90 | 0.60 / 0.70 | -57.14% / -63.16% |
| 3840×2160 / window / fisheye | 1.30 / 1.80 | 0.60 / 0.70 | -53.85% / -61.11% |
| 3840×2160 / window / original | 1.30 / 1.90 | 0.60 / 0.70 | -53.85% / -63.16% |
| 3840×2160 / window / soft | 1.30 / 1.80 | 0.60 / 0.70 | -53.85% / -61.11% |
| 3840×2160 / window / default | 1.30 / 1.80 | 0.60 / 0.70 | -53.85% / -61.11% |
| 3840×2160 / window / default-soft | 1.30 / 1.90 | 0.60 / 0.70 | -53.85% / -63.16% |
| 3840×2160 / drawing / off | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 3840×2160 / drawing / fisheye | 1.00 / 1.10 | 0.50 / 0.60 | -50.00% / -45.45% |
| 3840×2160 / drawing / original | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 3840×2160 / drawing / soft | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 3840×2160 / drawing / default | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 3840×2160 / drawing / default-soft | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 3840×2160 / terminal / off | 0.20 / 0.30 | 0.40 / 0.60 | 100.00% / 100.00% |
| 3840×2160 / terminal / default | 0.20 / 0.30 | 0.50 / 0.60 | 150.00% / 100.00% |
| 3840×2160 / photo / off | 0.40 / 0.80 | 0.50 / 0.60 | 25.00% / -25.00% |
| 3840×2160 / photo / default | 0.30 / 0.80 | 0.50 / 0.60 | 66.67% / -25.00% |
| 3840×2160 / automata / off | 10.00 / 11.80 | 0.90 / 1.10 | -91.00% / -90.68% |
| 3840×2160 / automata / default | 10.20 / 12.20 | 1.00 / 1.20 | -90.20% / -90.16% |
| 3352×1814 / axes / default | 0.30 / 0.50 | 0.40 / 0.50 | 33.33% / 0.00% |
| 3352×1814 / axes / default-soft | 0.30 / 0.50 | 0.40 / 0.50 | 33.33% / 0.00% |
| 3840×2160 / font-shuffle iosevka-fixed / off | 0.80 / 1.20 | 0.70 / 0.80 | -12.50% / -33.33% |
| 3840×2160 / font-shuffle iosevka-fixed / default | 0.80 / 1.20 | 0.70 / 0.80 | -12.50% / -33.33% |
| 3840×2160 / font-shuffle victor-mono-italic / off | 0.70 / 1.00 | 0.60 / 0.70 | -14.29% / -30.00% |
| 3840×2160 / font-shuffle victor-mono-italic / default | 0.70 / 1.00 | 0.60 / 0.70 | -14.29% / -30.00% |

## Explicit render and layout CPU

| Condition | HTML median / p95 ms | WebGL median / p95 ms | HTML / WebGL composition median ms | HTML / WebGL model-step median ms |
| --- | --- | --- | --- | --- |
| 1920×1080 / axes / off | 4.60 / 5.50 | 4.80 / 5.00 | 3.70 / 4.30 | 0.00 / 0.00 |
| 1920×1080 / axes / default | 4.20 / 4.90 | 4.70 / 5.00 | 3.30 / 4.20 | 0.00 / 0.00 |
| 1920×1080 / shuffle / off | 6.20 / 7.00 | 5.60 / 5.80 | 4.60 / 5.00 | 0.00 / 0.00 |
| 1920×1080 / shuffle / default | 6.10 / 6.90 | 5.60 / 5.80 | 4.40 / 5.00 | 0.00 / 0.00 |
| 1920×1080 / window / off | 6.00 / 7.60 | 4.50 / 5.10 | 3.00 / 3.80 | 0.00 / 0.00 |
| 1920×1080 / window / default | 5.70 / 7.30 | 4.40 / 5.10 | 2.80 / 3.80 | 0.00 / 0.00 |
| 1920×1080 / drawing / off | 6.90 / 7.50 | 5.40 / 5.80 | 4.40 / 4.90 | 0.00 / 0.00 |
| 1920×1080 / drawing / default | 6.80 / 7.60 | 5.40 / 5.80 | 4.30 / 4.90 | 0.00 / 0.00 |
| 1920×1080 / terminal / off | 4.60 / 5.20 | 4.90 / 5.40 | 4.20 / 4.30 | 0.00 / 0.00 |
| 1920×1080 / terminal / default | 4.50 / 5.10 | 4.90 / 5.30 | 4.10 / 4.30 | 0.00 / 0.00 |
| 1920×1080 / photo / off | 4.50 / 5.60 | 4.60 / 5.00 | 3.80 / 4.10 | 0.50 / 0.50 |
| 1920×1080 / photo / default | 4.20 / 5.30 | 4.60 / 5.00 | 3.50 / 4.10 | 0.50 / 0.50 |
| 1920×1080 / automata / off | 28.10 / 38.00 | 4.30 / 4.90 | 3.50 / 3.40 | 8.50 / 7.90 |
| 1920×1080 / automata / default | 28.70 / 37.50 | 4.40 / 5.00 | 3.60 / 3.40 | 8.30 / 8.00 |
| 3840×2160 / axes / off | 4.60 / 5.40 | 4.80 / 5.10 | 3.80 / 4.30 | 0.00 / 0.00 |
| 3840×2160 / axes / default | 4.20 / 4.90 | 4.70 / 5.00 | 3.40 / 4.20 | 0.00 / 0.00 |
| 3840×2160 / shuffle / off | 6.20 / 6.90 | 5.60 / 5.90 | 4.60 / 4.90 | 0.00 / 0.00 |
| 3840×2160 / shuffle / default | 6.00 / 6.90 | 5.60 / 5.90 | 4.40 / 5.00 | 0.00 / 0.00 |
| 3840×2160 / window / off | 6.10 / 7.70 | 4.50 / 5.20 | 3.00 / 3.80 | 0.00 / 0.00 |
| 3840×2160 / window / default | 5.70 / 7.30 | 4.40 / 5.10 | 2.80 / 3.80 | 0.00 / 0.00 |
| 3840×2160 / drawing / off | 6.90 / 7.70 | 5.40 / 5.80 | 4.40 / 4.90 | 0.00 / 0.00 |
| 3840×2160 / drawing / default | 6.80 / 7.50 | 5.40 / 5.80 | 4.30 / 4.90 | 0.00 / 0.00 |
| 3840×2160 / terminal / off | 4.60 / 5.10 | 4.90 / 5.30 | 4.30 / 4.30 | 0.00 / 0.00 |
| 3840×2160 / terminal / default | 4.50 / 5.00 | 4.90 / 5.30 | 4.10 / 4.30 | 0.00 / 0.00 |
| 3840×2160 / photo / off | 4.50 / 5.60 | 4.60 / 5.00 | 3.80 / 4.10 | 0.50 / 0.50 |
| 3840×2160 / photo / default | 4.20 / 5.30 | 4.60 / 5.00 | 3.60 / 4.10 | 0.50 / 0.50 |
| 3840×2160 / automata / off | 28.00 / 34.30 | 4.30 / 4.70 | 3.50 / 3.30 | 8.40 / 7.80 |
| 3840×2160 / automata / default | 28.80 / 39.50 | 4.30 / 4.80 | 3.60 / 3.40 | 8.40 / 7.90 |
| 3352×1814 / axes / default | 3.40 / 3.90 | 4.10 / 4.40 | 2.70 / 3.70 | 0.00 / 0.00 |
| 3840×2160 / font-shuffle iosevka-fixed / off | 7.30 / 8.40 | 6.70 / 7.00 | 5.50 / 6.00 | 0.00 / 0.00 |
| 3840×2160 / font-shuffle iosevka-fixed / default | 7.30 / 8.40 | 6.70 / 7.00 | 5.40 / 6.00 | 0.00 / 0.00 |
| 3840×2160 / font-shuffle victor-mono-italic / off | 6.00 / 6.80 | 5.40 / 5.70 | 4.40 / 4.80 | 0.00 / 0.00 |
| 3840×2160 / font-shuffle victor-mono-italic / default | 5.70 / 6.60 | 5.40 / 5.70 | 4.20 / 4.80 | 0.00 / 0.00 |

## Frame cadence, every condition

| Condition | HTML / WebGL observed frames/s | HTML / WebGL interval p95 ms | HTML / WebGL intervals >25ms % |
| --- | --- | --- | --- |
| 1920×1080 / pointer / off | 59.85 / 59.86 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / pointer / fisheye | 59.84 / 59.85 | 16.80 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / pointer / original | 59.83 / 59.85 | 16.80 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / pointer / soft | 59.87 / 59.85 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / pointer / default | 59.87 / 59.86 | 16.80 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / pointer / default-soft | 59.86 / 59.86 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / axes / off | 60.02 / 60.02 | 16.80 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / axes / fisheye | 60.03 / 60.02 | 16.80 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / axes / original | 60.03 / 60.04 | 16.80 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / axes / soft | 60.02 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / axes / default | 60.03 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / axes / default-soft | 60.03 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / shuffle / off | 60.03 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / shuffle / fisheye | 60.03 / 60.04 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / shuffle / original | 60.03 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / shuffle / soft | 60.03 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / shuffle / default | 60.03 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / shuffle / default-soft | 60.03 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / window / off | 59.99 / 60.03 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / window / fisheye | 59.96 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / window / original | 59.98 / 60.00 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / window / soft | 59.99 / 60.01 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / window / default | 59.97 / 60.02 | 16.80 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / window / default-soft | 59.99 / 60.01 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / drawing / off | 60.01 / 60.01 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / drawing / fisheye | 60.03 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / drawing / original | 60.03 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / drawing / soft | 60.03 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / drawing / default | 60.01 / 60.03 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / drawing / default-soft | 60.03 / 60.04 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / terminal / off | 60.01 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / terminal / default | 60.01 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 1920×1080 / photo / off | 60.07 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / photo / default | 60.05 / 60.01 | 16.70 / 16.70 | 0.00 / 0.00 |
| 1920×1080 / automata / off | 20.09 / 59.98 | 66.70 / 16.70 | 100.00 / 0.00 |
| 1920×1080 / automata / default | 19.41 / 59.99 | 66.70 / 16.70 | 100.00 / 0.00 |
| 3840×2160 / pointer / off | 59.85 / 59.86 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / pointer / fisheye | 59.85 / 59.85 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / pointer / original | 59.84 / 59.84 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / pointer / soft | 59.84 / 59.86 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / pointer / default | 59.85 / 59.88 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / pointer / default-soft | 59.84 / 59.87 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / axes / off | 60.02 / 60.01 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / axes / fisheye | 60.03 / 60.02 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / axes / original | 60.03 / 60.03 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / axes / soft | 60.03 / 60.01 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / axes / default | 60.01 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / axes / default-soft | 60.02 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / shuffle / off | 60.02 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / shuffle / fisheye | 60.04 / 60.03 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / shuffle / original | 60.03 / 60.04 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / shuffle / soft | 60.04 / 60.02 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / shuffle / default | 60.04 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / shuffle / default-soft | 60.04 / 60.03 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / window / off | 59.99 / 60.00 | 16.70 / 16.80 | 0.07 / 0.00 |
| 3840×2160 / window / fisheye | 59.98 / 60.00 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / window / original | 59.98 / 60.01 | 16.73 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / window / soft | 59.98 / 60.02 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / window / default | 59.97 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / window / default-soft | 59.97 / 60.02 | 16.80 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / drawing / off | 60.02 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / drawing / fisheye | 60.02 / 60.02 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / drawing / original | 60.04 / 60.03 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / drawing / soft | 60.05 / 60.02 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / drawing / default | 60.03 / 60.03 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / drawing / default-soft | 60.03 / 60.02 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / terminal / off | 60.02 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / terminal / default | 60.02 / 60.01 | 16.80 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / photo / off | 60.04 / 60.00 | 16.70 / 16.80 | 0.00 / 0.00 |
| 3840×2160 / photo / default | 60.03 / 60.03 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / automata / off | 20.29 / 60.00 | 66.70 / 16.80 | 100.00 / 0.00 |
| 3840×2160 / automata / default | 19.53 / 59.99 | 66.70 / 16.70 | 100.00 / 0.00 |
| 3352×1814 / axes / default | 59.99 / 60.00 | 16.80 / 16.70 | 0.00 / 0.00 |
| 3352×1814 / axes / default-soft | 60.00 / 59.99 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / font-shuffle iosevka-fixed / off | 60.00 / 59.99 | 16.80 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / font-shuffle iosevka-fixed / default | 60.00 / 59.99 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / font-shuffle victor-mono-italic / off | 60.01 / 60.01 | 16.80 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / font-shuffle victor-mono-italic / default | 60.00 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |

## Pointer responsiveness

| Condition | HTML event-to-render median / p95 ms | WebGL event-to-render median / p95 ms | HTML / WebGL handler p95 ms |
| --- | --- | --- | --- |
| 1920×1080 / pointer / off | 14.90 / 17.90 | 13.50 / 17.40 | 0.30 / 0.30 |
| 1920×1080 / pointer / fisheye | 16.20 / 18.10 | 14.30 / 18.00 | 0.20 / 0.40 |
| 1920×1080 / pointer / original | 16.30 / 18.10 | 13.90 / 17.70 | 0.20 / 0.40 |
| 1920×1080 / pointer / soft | 16.20 / 18.20 | 14.10 / 17.70 | 0.20 / 0.40 |
| 1920×1080 / pointer / default | 16.40 / 17.90 | 14.20 / 18.10 | 0.10 / 0.40 |
| 1920×1080 / pointer / default-soft | 16.30 / 18.00 | 14.00 / 18.00 | 0.10 / 0.40 |
| 3840×2160 / pointer / off | 15.10 / 18.30 | 13.70 / 17.80 | 0.30 / 0.30 |
| 3840×2160 / pointer / fisheye | 16.20 / 18.00 | 13.70 / 17.80 | 0.20 / 0.40 |
| 3840×2160 / pointer / original | 16.30 / 17.90 | 14.10 / 17.80 | 0.20 / 0.40 |
| 3840×2160 / pointer / soft | 16.20 / 17.90 | 13.90 / 17.70 | 0.20 / 0.40 |
| 3840×2160 / pointer / default | 16.30 / 18.00 | 13.60 / 17.70 | 0.10 / 0.40 |
| 3840×2160 / pointer / default-soft | 16.30 / 18.00 | 13.90 / 17.60 | 0.10 / 0.40 |

## Browser main-thread work during timed periods

| Condition | HTML ms / frame | WebGL ms / frame | Change |
| --- | --- | --- | --- |
| 1920×1080 / pointer / off | 2.89 | 1.99 | -31.33% |
| 1920×1080 / pointer / default | 1.37 | 2.44 | 77.76% |
| 1920×1080 / axes / off | 5.71 | 4.92 | -13.83% |
| 1920×1080 / axes / default | 5.39 | 4.90 | -9.09% |
| 1920×1080 / shuffle / off | 7.53 | 5.85 | -22.25% |
| 1920×1080 / shuffle / default | 7.49 | 5.86 | -21.69% |
| 1920×1080 / window / off | 6.65 | 4.71 | -29.21% |
| 1920×1080 / window / default | 6.54 | 4.59 | -29.79% |
| 1920×1080 / drawing / off | 8.48 | 5.63 | -33.55% |
| 1920×1080 / drawing / default | 8.63 | 5.68 | -34.11% |
| 1920×1080 / terminal / off | 5.14 | 5.20 | 1.09% |
| 1920×1080 / terminal / default | 5.07 | 5.24 | 3.36% |
| 1920×1080 / photo / off | 5.84 | 5.38 | -7.93% |
| 1920×1080 / photo / default | 5.59 | 5.40 | -3.42% |
| 3840×2160 / pointer / off | 2.93 | 1.92 | -34.39% |
| 3840×2160 / pointer / default | 1.38 | 2.38 | 72.42% |
| 3840×2160 / axes / off | 5.69 | 5.00 | -12.18% |
| 3840×2160 / axes / default | 5.46 | 4.88 | -10.72% |
| 3840×2160 / shuffle / off | 7.31 | 5.75 | -21.38% |
| 3840×2160 / shuffle / default | 7.43 | 5.80 | -21.95% |
| 3840×2160 / window / off | 6.70 | 4.70 | -29.80% |
| 3840×2160 / window / default | 6.55 | 4.65 | -29.05% |
| 3840×2160 / drawing / off | 8.49 | 5.66 | -33.35% |
| 3840×2160 / drawing / default | 8.61 | 5.69 | -33.90% |
| 3840×2160 / terminal / off | 5.19 | 5.20 | 0.15% |
| 3840×2160 / terminal / default | 5.02 | 5.23 | 4.21% |
| 3840×2160 / photo / off | 5.80 | 5.33 | -8.06% |
| 3840×2160 / photo / default | 5.58 | 5.42 | -2.90% |

Main-thread entries are the median of five period-mean CDP TaskDuration values divided by observed frames. They include script, browser work and harness overhead; they are not per-frame p95 values or hardware GPU time.

## GPU cell uploads and estimated allocations

| Condition | Bytes / frame | Calls / frame | Memory MiB median / p95 | Atlas commits during samples |
| --- | --- | --- | --- | --- |
| 1920×1080 / pointer / off | 93.92 | 3.87 | 4.28 / 4.28 | 0 |
| 1920×1080 / pointer / default | 93.08 | 3.82 | 28.01 / 28.01 | 0 |
| 1920×1080 / axes / off | 18301.71 | 12.46 | 4.28 / 4.28 | 0 |
| 1920×1080 / axes / default | 18301.71 | 12.46 | 28.01 / 28.01 | 0 |
| 1920×1080 / shuffle / off | 88745.04 | 10.83 | 4.28 / 4.28 | 0 |
| 1920×1080 / shuffle / default | 88745.04 | 10.83 | 28.01 / 28.01 | 0 |
| 1920×1080 / window / off | 84342.80 | 1.23 | 4.28 / 4.28 | 0 |
| 1920×1080 / window / default | 84342.80 | 1.23 | 28.01 / 28.01 | 0 |
| 1920×1080 / drawing / off | 161034.05 | 1.15 | 4.28 / 4.28 | 0 |
| 1920×1080 / drawing / default | 161034.05 | 1.15 | 28.01 / 28.01 | 0 |
| 1920×1080 / terminal / off | 1633.01 | 0.19 | 4.28 / 4.28 | 0 |
| 1920×1080 / terminal / default | 1633.01 | 0.19 | 28.01 / 28.01 | 0 |
| 1920×1080 / photo / off | 34778.79 | 5.05 | 4.28 / 4.28 | 0 |
| 1920×1080 / photo / default | 34778.79 | 5.05 | 28.01 / 28.01 | 0 |
| 1920×1080 / automata / off | 163200.00 | 1.00 | 4.28 / 4.28 | 0 |
| 1920×1080 / automata / default | 163200.00 | 1.00 | 28.01 / 28.01 | 0 |
| 3840×2160 / pointer / off | 93.66 | 3.86 | 4.28 / 4.28 | 0 |
| 3840×2160 / pointer / default | 92.76 | 3.80 | 99.20 / 99.20 | 0 |
| 3840×2160 / axes / off | 18301.71 | 12.46 | 4.28 / 4.28 | 0 |
| 3840×2160 / axes / default | 18301.71 | 12.46 | 99.20 / 99.20 | 0 |
| 3840×2160 / shuffle / off | 88745.04 | 10.83 | 4.28 / 4.28 | 0 |
| 3840×2160 / shuffle / default | 88745.04 | 10.83 | 99.20 / 99.20 | 0 |
| 3840×2160 / window / off | 84079.95 | 1.23 | 4.28 / 4.28 | 0 |
| 3840×2160 / window / default | 84342.80 | 1.23 | 99.20 / 99.20 | 0 |
| 3840×2160 / drawing / off | 161034.05 | 1.15 | 4.28 / 4.28 | 0 |
| 3840×2160 / drawing / default | 161034.05 | 1.15 | 99.20 / 99.20 | 0 |
| 3840×2160 / terminal / off | 1633.01 | 0.19 | 4.28 / 4.28 | 0 |
| 3840×2160 / terminal / default | 1633.01 | 0.19 | 99.20 / 99.20 | 0 |
| 3840×2160 / photo / off | 34778.79 | 5.07 | 4.28 / 4.28 | 0 |
| 3840×2160 / photo / default | 34778.79 | 5.05 | 99.20 / 99.20 | 0 |
| 3840×2160 / automata / off | 163200.00 | 1.00 | 4.28 / 4.28 | 0 |
| 3840×2160 / automata / default | 163200.00 | 1.00 | 99.20 / 99.20 | 0 |
| 3352×1814 / axes / default | 329.44 | 9.75 | 73.82 / 73.82 | 0 |
| 3840×2160 / font-shuffle iosevka-fixed / off | 148724.73 | 7.43 | 4.32 / 4.32 | 0 |
| 3840×2160 / font-shuffle iosevka-fixed / default | 149216.75 | 7.43 | 99.24 / 99.24 | 0 |
| 3840×2160 / font-shuffle victor-mono-italic / off | 74635.11 | 11.74 | 4.27 / 4.27 | 0 |
| 3840×2160 / font-shuffle victor-mono-italic / default | 74635.11 | 11.74 | 99.19 / 99.19 | 0 |

## Retained HTML against starting revision

| Condition | Starting renderer median / p95 ms | Retained renderer median / p95 ms | Renderer median / p95 change | Starting / retained render CPU median ms |
| --- | --- | --- | --- | --- |
| 1920×1080 / html-reference / off | 0.40 / 0.80 | 0.40 / 0.80 | 0.00% / 0.00% | 4.70 / 4.60 |
| 1920×1080 / html-reference / default | 0.40 / 0.70 | 0.40 / 0.70 | 0.00% / 0.00% | 4.30 / 4.30 |
| 3840×2160 / html-reference / off | 0.40 / 0.70 | 0.40 / 0.80 | 0.00% / 14.29% | 4.30 / 4.30 |
| 3840×2160 / html-reference / default | 0.40 / 0.70 | 0.40 / 0.70 | 0.00% / 0.00% | 4.30 / 4.20 |

## Startup in fresh browser contexts

| Backend | App available median / p95 ms | Renderer ready median / p95 ms | Initial atlas CPU median / p95 ms |
| --- | --- | --- | --- |
| html | 186.16 / 198.45 | 187.12 / 211.22 | — / — |
| webgl2 | 215.87 / 229.33 | 216.85 / 230.40 | 13.70 / 15.70 |

## Font changes in fresh contexts

| Backend / font | Median / p95 ms |
| --- | --- |
| html / iosevka-fixed | 30.00 / 33.50 |
| html / victor-mono-italic | 32.20 / 37.30 |
| html / ibm-plex-mono | 10.30 / 10.40 |
| webgl2 / iosevka-fixed | 27.80 / 28.60 |
| webgl2 / victor-mono-italic | 21.80 / 22.70 |
| webgl2 / ibm-plex-mono | 7.40 / 7.90 |

## Asynchronous GPU queries at 4K

| Treatment | Glyphs | Fisheye | Extraction | Blur X | Blur Y | Output |
| --- | --- | --- | --- | --- | --- | --- |
| off | 0.96 / 1.20 | — | — | — | — | — |
| fisheye | 1.15 / 1.35 | 1.08 / 1.29 | — | — | — | 1.57 / 1.82 |
| original | 0.92 / 1.29 | — | 0.92 / 1.38 | 1.27 / 1.82 | 1.81 / 2.53 | 2.44 / 3.93 |
| soft | 0.91 / 1.48 | — | 0.91 / 1.35 | 1.10 / 1.80 | 1.51 / 2.85 | 2.16 / 4.05 |
| default | 0.91 / 1.28 | 0.88 / 1.13 | 0.97 / 1.21 | 1.48 / 1.86 | 2.02 / 2.54 | 2.72 / 3.57 |
| default-soft | 0.95 / 1.30 | 0.90 / 1.59 | 0.97 / 1.57 | 1.51 / 2.16 | 2.06 / 2.93 | 2.86 / 3.60 |

GPU entries are median / p95 hardware query milliseconds where the extension is available. A dash means no pass or no supported timing; it is not a zero-cost measurement. Never add CPU submission and GPU query durations as serial frame time.

## Separate browser traces at 4K

| Workload / backend | Paint | RasterTask | Layout | UpdateLayoutTree | GPUTask |
| --- | --- | --- | --- | --- | --- |
| pointer / html | 0.17 | 0.97 | 0.14 | 0.09 | 0.00 |
| pointer / webgl2 | 0.00 | 0.00 | 0.00 | 0.12 | 0.00 |
| axes / html | 0.94 | 1.36 | 0.45 | 0.35 | 0.00 |
| axes / webgl2 | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |

Trace entries are summed event thread-wall work per observed frame, not hardware GPU times. Categories may overlap or run in parallel. Trace summaries and frame distributions are in the raw data.
