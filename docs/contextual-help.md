# Contextual Help

December 2, 2026. Help is available from the top menu on the graphics playground, Computer and Playroom. On narrow grids it is in the same top-bar overflow as the other menus.

## Find the instructions

On Computer and Playroom, activate an app and choose **Help → [app name] help**. The text explains that app's purpose and controls. All 42 registered apps and JavaScript program windows have their own content. The second entry explains the surrounding Computer or Playroom interface.

![Draw instructions opened from the top Help menu](images/contextual-help.png)

On the graphics playground, the first Help entry follows Effects or Automata mode. **Tools & panels** explains Sprites, Layers, Rule/RLE, Insert text, ASCII import, Machines/circuits, Display settings and the Drawing API. The existing Drawing API example window remains available.

Draw's top-right `?` is removed. Its instructions now live in **Help → Draw help**, and its command buttons can use the freed space. Creative apps' existing More → Help action opens the same app-specific content.

## Read and return

Help uses plain text in the shared HTML character stage. The text wraps to the current grid width and remains fully reachable when it exceeds the available height.

- Computer/Playroom: use the scrollbar, wheel, touch drag, arrows, Page Up/Down, Home or End. Page indicators appear only when scrolling is needed. Close or Escape returns to the app and restores an interrupted editor's selection. Help owns its keys while open, so navigation cannot draw into or zoom the canvas underneath. The [shared scrollbar](scrollbars.md) replaces the former footer page buttons.
- Playground: Help is an ordinary stage window. Move or close it like another panel; scroll using its side controls, wheel or touch. Keyboard scrolling works while Help is the front window. Width changes rewrap the text.

![App Help at a narrow, coarse grid size](images/help-small.png)

Hidden accessibility live regions announce user-opened Help; visible content and controls remain character-rendered. No new visible DOM panel, canvas renderer or WebGL pass is used.

## Hover behavior

The shared tooltip system now requires an explicit button anchor. Menu items, tool buttons and app/icon buttons retain their delayed hints. Canvas regions, program output, text editors/fields, window titles and resize handles cannot summon instructional popups, even if a tooltip string is attached later. Effects, Graph and the shared creative-app canvas helper also remove their old surface-level instruction strings.

The cause was unrestricted tooltip eligibility: any hit region with a `tooltip` could start the timer. A whole-canvas region therefore behaved like a small button. The shared eligibility rule fixes this category of popup rather than hiding only the Effects message.

## Reproduce

```sh
npm test -- tests/help.test.js
npm run test:production -- tests/help.browser.spec.js
# With a production preview on port 5183:
node tests/capture-help.mjs
```

`HELP_URL` selects another preview origin. The capture harness uses fresh contexts and test content, and keeps the current display effects. It captures the Help menu, Draw reader, a quiet Effects canvas, narrow Playroom reader and Automata Help. It does not overwrite saved user settings.

## Verification

Source `a18237709396afd175acb753274e883fe15d7cfd` passes 85 unit tests and the three-entry production build from an isolated committed checkout. The built Computer/Playroom and playground bundles match the production preview used for review. Thirty-six focused production checks passed across installed Chrome, Playwright WebKit and Firefox, including every registered app and program Help, both interface guides, playground modes/panels, actual delayed hover behavior, narrow readers, wheel/keyboard/touch scrolling, resize, editor restoration and Draw/Search regressions.

Five original production captures were inspected at desktop, intermediate and narrow/high-DPR sizes. The source detector returned `[]`; the live scan flagged the existing requested RGB LED texture on each of the three pages as a radial halo. Those display settings were retained. These are browser-engine and synthetic input checks, not native Safari or physical touch qualification.

The full isolated matrix scheduled 396 cases: 379 passed initially, 14 were intentionally skipped, and three existing WebKit scene-click/Dock-timing cases failed. Each of those three passed three subsequent repeats against both the previous and current production builds (nine checks per build). All 382 runnable cases therefore completed successfully, with the initial input/timing intermittence retained as a test limitation; this is not described as a clean aggregate run. No deterministic application regression was reproduced by that comparison.
