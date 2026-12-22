# Mobile text input

On phones and other devices with a coarse primary pointer, tapping a field opens the **grid keyboard**. Its keys and active-field preview use the same character renderer, font, theme and display effects as the desktop. There is no separate HTML keyboard or second rendering layer.

- Shift changes the next key; double-tap Shift for Caps Lock.
- 123 opens numbers and punctuation; #+= opens more symbols. ABC returns to letters. Together these pages include all printable ASCII characters.
- Del deletes the previous character. Hold Del or an arrow to repeat; release, cancellation, app backgrounding or closing the keyboard stops the repeat.
- Arrows move the caret; Shift plus an arrow extends the selection. Tap the live field preview to position the caret.
- Enter follows the current app: send a Chat message, run a Terminal command, submit a dialog or add a line in a multiline editor. Shift+Enter adds a line in Chat. Tab retains Code indentation, Terminal completion and normal field navigation.
- The keyboard-and-chevron button at the bottom right hides the keyboard and retains the field's selection and draft. Tap the field again to continue.
- Passwords remain masked, with their existing Show/Hide control also available in the keyboard header. Closing the keyboard releases its cached text metrics.

The keyboard reserves desktop space while it is open; the Dock returns when it closes. Window preferences and character dimensions remain intact. A live view of the active field sits above the keys, including when a short landscape viewport cannot show the original control. This view edits the original field, not a separate draft.

Keys use one flat, centered keycap style across letters, symbols and header controls. The keyboard and desktop slide together with an eased 280 ms entrance and 220 ms exit. Rapid changes reverse from the current position. Only the app's Animation Off setting bypasses the slide; the OS Reduce Motion preference has no effect, as specified in [the main design policy](../DESIGN.md#motion-policy). The exit keeps only a small character-buffer snapshot, immediately clears the text preview and disables its keys; animation frames stop after it settles.

**System** explicitly enables the device keyboard for language input, IME, emoji, dictation or assistive input. Its live editor remains above the device keyboard, with a Grid button to switch back. **View → Keyboard** offers Automatic, Grid keyboard and System keyboard; this preference is saved. Automatic retains native input on desktop.

## Implementation

All existing fields use the shared editor path in `computer/main.js`. In grid mode the invisible browser editors are read-only and use `inputmode="none"`, preventing a second on-screen keyboard. Custom keys pass through the existing application shortcut and submit handlers before normal editing actions are applied. Hardware text keys, selection, clipboard events, field limits and Unicode-aware deletion use that same model. No keyboard-layout or password text is persisted separately.

Mobile fixed-position content may retain its old layout height when the device keyboard opens; the [VisualViewport API](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport) exposes the actually visible area. `src/mobile-viewport.js` follows its size and offsets, coalesces resize/scroll events and preserves layout during browser pinch zoom. Invisible browser inputs are anchored to their painted fields rather than the stage origin. The helper falls back to the normal layout when VisualViewport is unavailable.

Focused checks:

```sh
npm test -- tests/mobile-keyboard.test.js
npm run test:browser -- tests/mobile-keyboard.browser.spec.js
```

Browser emulation checks touch input, Chat, Notebook, Terminal, Save dialogs, passwords, orientation, viewport resize and the HTML fallback. Emulated viewport changes do not prove behavior on every physical phone keyboard; a real iOS/Android device remains the final platform check.
