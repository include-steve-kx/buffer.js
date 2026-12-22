# Text shuffle and login return

Choose **Text shuffle** from the Computer **Effects** app or the playground's effect selector. It is also included in normal random screensaver selection. In Effects, **Screensaver** previews it fullscreen; Play/Pause freezes and resumes the same effect time.

The complete grid contains printable ASCII letters, numbers and symbols. Rectangular regions have independently seeded timing and sizes, approximately **6–26 characters wide and 1–7 cells high**. Each region starts another shuffle roughly **4–16 seconds** after its previous start. A shuffle lasts **0.35–2.1 seconds**, changing characters at **24 steps per second**, then settling until that region's next turn. Multiple regions may overlap in time; there is no synchronized whole-field replacement.

Active regions use the selected theme's existing panel/ink highlight; the settled field uses foreground/background. A short highlighted code fragment retains the established effect-callout behavior. All visible output goes through the existing HTML character Buffer, with adjacent style grouping. Authored layers remain available above the effect.

The implementation derives the current state directly from world coordinates and effect time. It does not replay missed generations or schedule timers per region. Settled characters survive timing-slot boundaries. Pause, time seeking, panning and negative world coordinates are deterministic. A per-frame cache is bounded to 2,048 entries and no history accumulates across frames. Region sizes are spatially randomized; shuffle start offsets and durations vary independently each cycle.

## Returning from login

The footer now has **← ESC** and **Enter →**. Click the left button or press Escape to collapse login back into the current screensaver. The effect and its phase continue; returning does not sign in or expose desktop controls. The next deliberate wake opens login again.

The return action clears entered passwords, hides their visibility state and invalidates pending verification. A late success cannot open the desktop. Partial opening reverses from its current size, and the app's Animation Off setting skips the transition. System Reduce Motion has no effect, as specified in [the main design policy](../DESIGN.md#motion-policy). The footer fits the minimum supported form width. Original windows, documents and interrupted editor selections remain available after a later successful sign-in.

## Focused verification

Eleven unit checks pass for printable/theme-correct output, independent region timing and dimensions, local changes/settling, pause/seeking/cache bounds, login reversal, late-result rejection, footer layout and the affected existing login contracts. Six Chrome production checks pass for effect selection/persistence/pause/fullscreen, Escape/arrow return, narrow layout, pending-verification cancellation, editor-selection restoration and existing submit/held-key behavior. Two affected screenshots were inspected; no unrelated suite, browser matrix or benchmark was run.

```sh
npm test -- tests/shuffle.test.js tests/login-return.test.js tests/computer.test.js --grep 'shuffle|login return|sign-in expands|passwords are masked|reopening login'
npm run test:production -- tests/shuffle-login.browser.spec.js tests/login.browser.spec.js --grep 'Text shuffle is|Escape and the narrow|return during verification|Computer starts at|login owns input|a held wake/submit key'
```
