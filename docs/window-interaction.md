# Window hover and resizing

The Computer and graphics playground share window-frame picking and resizing geometry. The cursor remains the detached 16 × 16 HTML image. All window content and controls remain characters in the existing stage.

## Hover ownership

Previously every Computer window received the global pointer translated into its own coordinates, and playground panels shared the same `TextUI.pointer`. Each painted a hovered button before later windows covered it. A partially covered button could therefore invert its exposed portion even though clicks correctly went to the window above.

Painting now computes the foremost window at the pointer from current geometry. Only the active window can receive hover/focus feedback. Menus, dialogs, the clock and Dock suppress covered window feedback. The playground's tool palette also suppresses hover through panels. Persistent application selections, such as an explicitly selected file, remain application state.

Pointer clicks still activate the target window normally. Tab navigation and accessibility activation bring the corresponding window forward before focusing its control. Layout and stacking changes recompute ownership even without pointer movement.

## Resize controls

| Target | Direction and cursor |
| --- | --- |
| Left/right border | Horizontal |
| Top/bottom border | Vertical |
| Top-left/bottom-right corner | Diagonal northwest–southeast |
| Top-right/bottom-left corner | Diagonal northeast–southwest |

Side borders and corners use the frame's character cells. Top and bottom edges use thin strips inside their outer borders, up to four logical display pixels, leaving title dragging, close/minimize/maximize and footer buttons usable. The existing Computer lower-right grip also works. Picking uses continuous grid coordinates through the same forward/inverse lens transform as the rest of the UI. Character-size changes update the strip dimensions automatically.

Resizing anchors the opposite edge. Moving edges clamp to the desktop and minimum dimensions of 25 × 10 cells, reduced when the desktop itself is smaller. Windows remain grid-aligned. The playground Controls panel keeps its automatic initial size until manually resized; its content and other panels then use their normal scrollbars. App content and world-camera zoom remain independent of window size.

The selected resize cursor stays fixed for the captured drag, including outside the frame. Pointer release, cancellation, lost capture, blur and font/layout changes terminate the gesture. Additional pointers cannot take over a window resize. The Computer's passive-pointer path retains the last presented interaction region so entering/leaving a narrow resize strip cannot leave an incorrect cursor or stale button highlight.

Three added resize icons are unmodified tiles from the already licensed Kenney Pixel Cursor Pack. [Provenance and hotspots](../public/cursors/SOURCES.md).

## Focused verification

`tests/window-interaction.test.js` covers all eight directions, anchoring, minimum/desktop limits, invalid input, thin-strip picking, top-window ownership and four cursor mappings.

`tests/window-interaction.browser.spec.js` exercises both current pages with native mouse input: inactive/covered controls, all eight resize targets, loaded cursor images, preserved documents, captured-cursor direction, minimum sizes, lost capture, title dragging, close/save prompts, additional pointers, blur, font reflow, keyboard activation and fisheye picking. Related pointer-highlight checks cover the retained Bloom/fisheye redraw path. Validation stays feature-scoped; no unrelated suites or benchmarks are required.

Five focused unit cases and nine production Chrome browser cases passed, including the three related pointer-highlight checks. The production build passed, and resized Computer/playground captures were visually inspected. This check did not run unrelated suites, browser-engine matrices or performance benchmarks.
