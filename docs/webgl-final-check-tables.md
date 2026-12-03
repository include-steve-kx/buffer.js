# Complete WebGL backend measurements

Source: `ee15bfb62a2fca0b1e6ea42bd3b9320f6c75bc07`. 50 measured cases. Invalid WebGL counter/fallback audits: 0.

Median of five per-round medians; p95 is the median of five per-round p95 values. Raw outliers and every round remain in the compressed sample file.

Positive percentage changes mean WebGL costs more; the starting-revision table instead compares retained HTML with starting HTML. Renderer CPU is Buffer.draw work; browser layout/paint and GPU execution are separate. Frame intervals are browser scheduling evidence.

## Renderer CPU, every condition

| Framebuffer / workload / treatment | HTML median / p95 ms | WebGL median / p95 ms | Median / p95 change |
| --- | --- | --- | --- |
| 3840×2160 / pointer / default | 0.10 / 0.20 | 0.30 / 0.70 | 200.00% / 250.00% |
| 3840×2160 / axes / default | 0.40 / 0.70 | 0.50 / 0.60 | 25.00% / -14.29% |
| 3840×2160 / window / default | 1.30 / 1.90 | 0.60 / 0.70 | -53.85% / -63.16% |
| 3840×2160 / drawing / default | 1.00 / 1.20 | 0.50 / 0.60 | -50.00% / -50.00% |
| 3840×2160 / automata / default | 10.10 / 12.10 | 1.00 / 1.20 | -90.10% / -90.08% |

## Explicit render and layout CPU

| Condition | HTML median / p95 ms | WebGL median / p95 ms | HTML / WebGL composition median ms | HTML / WebGL model-step median ms |
| --- | --- | --- | --- | --- |
| 3840×2160 / axes / default | 4.20 / 5.00 | 4.70 / 5.00 | 3.40 / 4.20 | 0.00 / 0.00 |
| 3840×2160 / window / default | 5.70 / 7.50 | 4.50 / 5.20 | 2.90 / 3.90 | 0.00 / 0.00 |
| 3840×2160 / drawing / default | 6.90 / 7.70 | 5.40 / 5.80 | 4.40 / 4.90 | 0.00 / 0.00 |
| 3840×2160 / automata / default | 29.00 / 38.80 | 4.40 / 5.00 | 3.60 / 3.40 | 8.40 / 8.00 |

## Frame cadence, every condition

| Condition | HTML / WebGL observed frames/s | HTML / WebGL interval p95 ms | HTML / WebGL intervals >25ms % |
| --- | --- | --- | --- |
| 3840×2160 / pointer / default | 59.85 / 59.85 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / axes / default | 60.04 / 60.02 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / window / default | 59.97 / 60.01 | 16.80 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / drawing / default | 60.03 / 60.03 | 16.70 / 16.70 | 0.00 / 0.00 |
| 3840×2160 / automata / default | 19.37 / 59.99 | 66.70 / 16.80 | 100.00 / 0.00 |

## Pointer responsiveness

| Condition | HTML event-to-render median / p95 ms | WebGL event-to-render median / p95 ms | HTML / WebGL handler p95 ms |
| --- | --- | --- | --- |
| 3840×2160 / pointer / default | 16.30 / 18.00 | 13.50 / 17.70 | 0.20 / 0.40 |

## Browser main-thread work during timed periods

| Condition | HTML ms / frame | WebGL ms / frame | Change |
| --- | --- | --- | --- |
| 3840×2160 / pointer / default | 1.42 | 2.50 | 75.90% |
| 3840×2160 / axes / default | 5.48 | 4.89 | -10.64% |
| 3840×2160 / window / default | 6.61 | 4.72 | -28.54% |
| 3840×2160 / drawing / default | 8.71 | 5.70 | -34.56% |

Main-thread entries are the median of five period-mean CDP TaskDuration values divided by observed frames. They include script, browser work and harness overhead; they are not per-frame p95 values or hardware GPU time.

## GPU cell uploads and estimated allocations

| Condition | Bytes / frame | Calls / frame | Memory MiB median / p95 | Atlas commits during samples |
| --- | --- | --- | --- | --- |
| 3840×2160 / pointer / default | 93.07 | 3.82 | 99.20 / 99.20 | 0 |
| 3840×2160 / axes / default | 18301.71 | 12.46 | 99.20 / 99.20 | 0 |
| 3840×2160 / window / default | 84342.80 | 1.23 | 99.20 / 99.20 | 0 |
| 3840×2160 / drawing / default | 161034.05 | 1.15 | 99.20 / 99.20 | 0 |
| 3840×2160 / automata / default | 163200.00 | 1.00 | 99.20 / 99.20 | 0 |

## Retained HTML against starting revision

| Condition | Starting renderer median / p95 ms | Retained renderer median / p95 ms | Renderer median / p95 change | Starting / retained render CPU median ms |
| --- | --- | --- | --- | --- |


## Startup in fresh browser contexts

| Backend | App available median / p95 ms | Renderer ready median / p95 ms | Initial atlas CPU median / p95 ms |
| --- | --- | --- | --- |


## Font changes in fresh contexts

| Backend / font | Median / p95 ms |
| --- | --- |
| html / iosevka-fixed | — / — |
| html / victor-mono-italic | — / — |
| html / ibm-plex-mono | — / — |
| webgl2 / iosevka-fixed | — / — |
| webgl2 / victor-mono-italic | — / — |
| webgl2 / ibm-plex-mono | — / — |

## Asynchronous GPU queries at 4K

| Treatment | Glyphs | Fisheye | Extraction | Blur X | Blur Y | Output |
| --- | --- | --- | --- | --- | --- | --- |


GPU entries are median / p95 hardware query milliseconds where the extension is available. A dash means no pass or no supported timing; it is not a zero-cost measurement. Never add CPU submission and GPU query durations as serial frame time.

## Separate browser traces at 4K

| Workload / backend | Paint | RasterTask | Layout | UpdateLayoutTree | GPUTask |
| --- | --- | --- | --- | --- | --- |


Trace entries are summed event thread-wall work per observed frame, not hardware GPU times. Categories may overlap or run in parallel. Trace summaries and frame distributions are in the raw data.
