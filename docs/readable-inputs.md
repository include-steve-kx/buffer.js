# Readable inputs and highlights

Focused inputs previously filled the whole field with the scene accent. In Blue / white this was pale yellow: it had a strong authored contrast ratio, but its large bright surface fed bloom and washed across thin text. Multiline fields also skipped the single-line contrast fallback, giving Paper's focused editor only 1.77:1. Active Amber controls used a 3.83:1 pair.

Inputs now keep a dark, theme-tinted background in both focus states with soft panel-colored text. Terminal's transcript and inline prompt share that same editing surface. Only the narrow rails brighten on focus. Selected ranges and dynamic callouts use a dimmer highlight fill with dark ink; the caret is a separate single-cell inversion. Active controls retain the established inverse appearance with darker selected surfaces. The original scene background, foreground, accent, fonts, weights and all display settings remain intact. Existing saved theme IDs pick up the new roles without a preference reset.

The measure is **WCAG contrast ratio**, calculated from linearized sRGB relative luminance: `(lighter + 0.05) / (darker + 0.05)`. The [ordinary-text minimum is 4.5:1](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html); the [enhanced target is 7:1](https://www.w3.org/WAI/WCAG22/Understanding/contrast-enhanced.html). This change targets 7:1 for these particular pairs to allow more margin with thin fonts. Necessary control/state boundaries have a [3:1 minimum](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html); input fills against panels and selections against input fills also exceed 7:1 here.

| Theme | Input text | Selected text / callouts | Active controls |
|---|---:|---:|---:|
| Blue / white | 9.24:1 | 7.39:1 | 7.12:1 |
| Purple | 8.12:1 | 7.13:1 | 7.18:1 |
| Black / green | 8.97:1 | 7.39:1 | 7.22:1 |
| Amber | 8.36:1 | 7.08:1 | 7.15:1 |
| Paper | 12.45:1 | 8.18:1 | 8.29:1 |

These are **authored solid-color ratios**, before glyph antialiasing, shadows and display effects. They are not measurements of every final displayed pixel or a claim of whole-application WCAG conformance. Bloom and LED modulation can change perceived contrast even when the authored pair passes; the default treatment is therefore also inspected visually. A lower bright-area fill, rather than a higher ratio alone, addresses the Blue screenshot's glare. The highlight fills have lower relative luminance than the old panel fills.

The shared TextUI paints the same cells for HTML and WebGL. Color roles are resolved once from the theme; this palette update adds no rendering pass, glyph measurement or per-frame contrast calculation. Overlay controls retain their existing contrast helper for the scene colors beneath them. Custom hosts with older theme objects fall back to their existing ink/panel pair.

Focused verification:

```sh
npm test -- tests/theme-contrast.test.js
npm test -- tests/computer.test.js --grep 'focused login text'
npm test -- tests/core.test.js --grep 'every effect has opaque|programmable text effects'
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/contrast.browser.spec.js
```

The browser check cycles all five themes in both backends, verifies exact selection cells and input text, checks typing/native undo, and compares display preferences and typography before/after. The scoped Soft glow check covers Terminal selection and the search field. Visual captures live under the ignored `.impeccable/review/contrast-*.png` paths. No renderer benchmarks or unrelated suites are required for this palette change.
