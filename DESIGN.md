---
name: "buffer.js / Character desktop"
description: "A shared character-grid desktop with WebGL2 presentation and optional HTML fallback."
colors:
  blue-background: "#10167d"
  blue-foreground: "#c9cbd0"
  blue-muted: "#969fcf"
  blue-accent: "#fff18d"
  blue-panel: "#bfc3cc"
  blue-ink: "#141c47"
  blue-selected: "#1c2c76"
  blue-highlight-background: "#a9aec1"
  blue-trail: "#6068aa"
  blue-live: "#f9f4cb"
  orchid-background: "#2D216B"
  orchid-foreground: "#C8BEFF"
  orchid-muted: "#A89BD8"
  orchid-accent: "#F2E8FF"
  orchid-panel: "#BAAFF1"
  orchid-ink: "#21164F"
  orchid-selected: "#2c1e60"
  orchid-highlight-background: "#afa4e0"
  orchid-trail: "#867ADF"
  orchid-live: "#F5EFFF"
  phosphor-background: "#07130c"
  phosphor-foreground: "#9be9a8"
  phosphor-muted: "#61966c"
  phosphor-accent: "#d9f9b1"
  phosphor-panel: "#a5c9a3"
  phosphor-ink: "#0c2416"
  phosphor-selected: "#103721"
  phosphor-highlight-background: "#91b88f"
  phosphor-trail: "#3e704c"
  phosphor-live: "#b4f5a9"
  amber-background: "#211509"
  amber-foreground: "#ffd08c"
  amber-muted: "#b18d5d"
  amber-accent: "#fff1ca"
  amber-panel: "#d8bc8e"
  amber-ink: "#33220e"
  amber-selected: "#412d13"
  amber-highlight-background: "#c8ad80"
  amber-trail: "#8a6338"
  amber-live: "#ffe1a9"
  paper-background: "#e5e3d5"
  paper-foreground: "#242b30"
  paper-muted: "#65706f"
  paper-accent: "#902947"
  paper-panel: "#f1efe5"
  paper-ink: "#242b30"
  paper-selected: "#294b49"
  paper-highlight-background: "#bec6ba"
  paper-trail: "#a8b2a3"
  paper-live: "#1d4b48"
typography:
  display:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "-0.03em"
  brand:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.5
  headline:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.5
  title:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: 1.5
  metadata:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "10px"
    fontWeight: 400
    lineHeight: 1.5
  grid:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "17px"
    letterSpacing: "0px"
  cursor:
    fontFamily: "IBM Plex Mono, monospace"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "13px"
rounded:
  square: "0px"
spacing:
  micro: "2px"
  tight: "4px"
  control: "6px"
  compact: "8px"
  label: "10px"
  panel: "12px"
  section: "14px"
  separation: "16px"
components:
  button-command:
    backgroundColor: "transparent"
    textColor: "{colors.blue-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
    padding: "5px 8px"
  button-command-pressed:
    backgroundColor: "{colors.blue-ink}"
    textColor: "{colors.blue-panel}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
    padding: "5px 8px"
  field-text:
    backgroundColor: "{colors.blue-panel}"
    textColor: "{colors.blue-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
    padding: "6px"
    width: "100%"
  mode-tab:
    backgroundColor: "transparent"
    textColor: "{colors.blue-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
    padding: "5px"
  mode-tab-selected:
    backgroundColor: "{colors.blue-ink}"
    textColor: "{colors.blue-panel}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
    padding: "5px"
  application-menu:
    backgroundColor: "{colors.blue-panel}"
    textColor: "{colors.blue-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
    height: "35px"
  desktop-menu:
    backgroundColor: "{colors.blue-panel}"
    textColor: "{colors.blue-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.square}"
    padding: "4px"
  desktop-window:
    backgroundColor: "{colors.blue-panel}"
    textColor: "{colors.blue-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
  sprite-choice:
    backgroundColor: "transparent"
    textColor: "{colors.blue-ink}"
    typography: "{typography.metadata}"
    rounded: "{rounded.square}"
    padding: "10px 2px"
  layer-row:
    backgroundColor: "{colors.blue-panel}"
    textColor: "{colors.blue-ink}"
    typography: "{typography.label}"
    padding: "9px 0"
  html-cursor:
    textColor: "{colors.blue-foreground}"
    typography: "{typography.cursor}"
---

# Design System: buffer.js

## Overview

**Creative North Star: "The Character Desktop"**

### Motion policy

buffer-OS deliberately ignores the operating system/browser `prefers-reduced-motion` preference. The user controls interface motion through **Settings > Animation** (or **View > Animation**) only. Do not add media-query overrides that silently disable animations. This policy applies to the mobile keyboard and its desktop work area, login/password reveals, Dock magnification, launch sparks/bounce, and window opening, closing, minimizing, restoring and maximizing. It supersedes older reduced-motion guidance in surface notes and historical reports.

Keyboard and desktop movement share one reversible transition. Closing a window shrinks its final character image and shadow toward the window's center over 200 ms; it leaves the working session immediately and has no live controls during its exit. Preserve unsaved-work confirmation before starting this transition. **Animation Off** completes interface transitions immediately. Hidden-page suspension and the experiments' own Pause controls remain independent performance/user controls.

The Character Desktop is a compact, working environment for making and experiencing animated character graphics. Its visual language comes from early text terminals and desktop operating systems: a full-window character field, persistent menu and status bars, a narrow tool palette, and overlapping control windows. The name describes the implemented system; the user confirmed the terminal and OS references, the blue-white, Purple, and black-green themes, layered application menus, and the multi-cell HTML cursor.

Characters supply the imagery, texture, drawing tools, sprites, and pointer. HTML text is the output medium. Dynamic text effects are the opening workspace in a fresh session, with Interference selected; cellular automata are a separate mode. A saved local project may restore its previous mode and palette. Menus and controls let the user operate the experiment while the character field remains the dominant surface.

This document records the current code and final local review images. The Amber monitor and Paper terminal palettes are implemented extensions to the three requested theme families. Token values come from src/themes.js, playground/style.css, and src/viewport.js. The existing HTML markup and desktop behavior supply the component and interaction descriptions. No new aesthetic approval is implied by these extracted names.

**Key Characteristics:**

- Monospace text throughout, with dense, measured character cells.
- Square controls, thin ink dividers, and hard offset window shadows.
- One active terminal palette shared by the field and desktop chrome.
- Layered menus, movable windows, and an HTML character pointer at every viewport size.
- A persistent experiment surface with compact, scrollable controls.

## Colors

Each named theme supplies the same nine semantic slots. The frontmatter records their exact source values under `<theme>-<slot>`; `applyTheme()` maps the selected theme onto `--background`, `--foreground`, `--muted`, `--accent`, `--panel`, `--ink`, `--selected`, `--trail`, and `--live` on the application root. The default is Blue / white. Component frontmatter describes that default; runtime components inherit the selected palette.

### Primary

- **Signal accent** (`accent`): previews, authored drawing and sprite stamps, click-wave highlights, bright effect samples, and keyboard focus outlines. Its character is pale yellow in Blue / white, lavender in Purple, and pale lime in Black / green.

### Secondary

- **Selection surface** (`selected`): window title bars, menu hover and focus rows, tool hover and pressed states, pattern-preview backgrounds, and native range accents.
- **Live cells** (`live`): the first active automaton state; use the theme's luminous light color or its dark paper equivalent.
- **Cell trail** (`trail`): later automaton states and their fading visual residue.

### Neutral

- **Desktop ground** (`background`): the field, its blank cells, and the opaque backing of the world label and desktop signature.
- **Character foreground** (`foreground`): generated text, world labels, the desktop signature, and the pointer over the stage.
- **Quiet character** (`muted`): sparse-world landmarks, lower-intensity effect samples, and the small signature line.
- **Control panel** (`panel`): menu and status bars, windows, tools, and fields; also the reversed text on selected surfaces.
- **Control ink** (`ink`): text and borders on panels, hard shadows, the selected mode-tab background, and the pointer over controls.

| Theme | Visual character | Evidence status |
| --- | --- | --- |
| Blue / white | Saturated terminal blue, chalk characters, cool panels, navy ink. | Requested family; implemented default. |
| Purple | #2D216B field, #C8BEFF text, #BAAFF1 panels, #21164F ink, and distinct accent/selection/muted/live/trail shades. | Higher-contrast purple revision with all nine semantic roles; formerly Purple / pink. |
| Black / green | Near-black green field, phosphor characters, soft green panels, dark green ink. | Requested family; implemented. |
| Amber monitor | Brown-black field, warm amber text, tan panels, dark brown ink. | Implemented extension. |
| Paper terminal | Warm pale field, dark graphite text, light paper panels, teal selection. | Implemented extension. |

Purple retains its original nine distinct roles plus dedicated input/highlight roles. Main text/background contrast is approximately 7.96:1, panel ink 8.12:1, selected menu text 7.18:1 and muted text on the field 5.41:1. Accents, panel fills, selected surfaces, live cells and fading trails retain their separate shades.

**The Shared Palette Rule.** Apply the same named theme to the desktop, text effects, menus, windows, focus indication, and cursor; preserve authored artwork on its own layer.

## Typography

**Display, body, labels, graphics, and cursor:** IBM Plex Mono with a monospace fallback. The desktop imports the Latin regular and semibold faces (weights 400 and 600). Tabular numerals keep counters, coordinates, and zoom readouts stable. The root is compact (12px, line-height 1.5).

### Hierarchy

- **Display:** the lower-left desktop signature uses the display token; it reduces from the desktop size to a compact signature (20px) below the mobile breakpoint.
- **Brand:** the menu-bar wordmark uses the brand token, reducing on mobile (13px).
- **Headline:** floating-window section headings use the headline token.
- **Title:** inspector section headings use the semibold title token; window-title text is smaller and semibold (11px).
- **Body:** menu-bar actions, mode tabs, commands, and fields use the body token.
- **Label:** field labels, window content, menu rows, and layer entries use the label token. Help paragraphs and list items have more breathing room (line-height 1.7).
- **Metadata:** descriptions, status text, menu shortcuts, and sprite captions use the metadata token. The upper-right HTML label uses spaced capitals (letter-spacing 0.06em).
- **Grid:** the viewport begins at the grid token's measured type size and line height. Zoom scales both from 50% to 300% in 5% increments; cell width is measured from rendered monospace glyphs rather than assumed.
- **Cursor:** the independent multi-line cursor uses the cursor token, preserving its own compact character drawing as the grid zoom changes.

Pattern previews use tiny monospace cells (9px type, 10px line-height); sprite drawings use slightly larger preview cells (10px type, 11px line-height). Both preserve whitespace.

**The Character Cell Rule.** Keep character graphics on measured monospace cells, with preformatted whitespace, disabled ligatures, and zero output letter spacing.

## Layout

The application fills the viewport and clips the document body. A fixed-height menu bar sits above the stage (35px), with a status bar below (29px). The stage takes all remaining space. Its character matrix is centered within the available rectangle, with fractional leftover space distributed at the edges. Pan and zoom address the same world coordinates.

The control inspector floats at the upper right (278px wide, right offset 22px, top offset 61px) and scrolls internally when its content exceeds the available height. The tool palette floats at the left (24px from the edge, 110px from the top); its desktop buttons are compact rectangles (39px by 37px). Floating utility windows start near the upper left (95px, 115px), with a standard width (440px), a viewport-relative maximum width, and an independently scrollable content area. Their title bars can be dragged; raising a window brings it above earlier windows.

The spacing vocabulary is deliberately tight. Small gaps separate sibling commands and tabs; section padding and ink rules separate groups. Main inspector and floating-window content uses the section spacing token. Sprite choices form three equal columns; layer rows form a single stack. Menus reserve separate columns for a check marker, label, and shortcut or child-menu arrow.

### Responsive behavior

- **At or below 1050px:** menu-button side padding tightens (8px), the HTML label disappears, and the inspector narrows (250px, right offset 14px).
- **At or below 680px:** the menu bar shortens (33px); action labels reduce (10px), and the menu strip scrolls horizontally without squeezing its actions. The inspector becomes narrower (228px, right offset 10px, top offset 50px) and remains scrollable. The palette moves inward (10px, 98px) with smaller buttons (31px by 34px). Coordinates are hidden, the status row gaps tighten (8px), and long status details clip to a limited width (28vw). The signature moves inward; floating windows start at a safer inset (14px, 83px).
- **Menus at every size:** their width and height are clamped to the viewport with a small edge allowance; overflowing menus scroll vertically. Submenus remain separate overlapping layers and are repositioned to stay visible.
- **Pointer input:** actual mouse pointers use the multi-cell HTML cursor at every viewport size. Touch pointer events do not display or move it; viewport width does not select the cursor behavior.

The inspector toggle hides or restores the control window without changing the stage or losing experiment controls. There is no separate mobile page composition.

## Elevation & Depth

The desktop uses opaque tonal panels, solid ink borders, and hard offset shadows. Shadows are structural: they separate overlapping windows, menus, and the tool palette from the character field. They have no blur and no transparency. Title bars and reversed active rows provide a second layer of hierarchy inside a surface.

### Shadow Vocabulary

- **Window:** `box-shadow: 6px 6px 0 var(--ink)` for the inspector and floating utility windows.
- **Menu and palette:** `box-shadow: 4px 4px 0 var(--ink)` for menus and the drawing toolbar.
- **Cursor separation:** `text-shadow: 1px 1px` in the surface's ground color, switching between the desktop background and panel background as the pointer crosses the chrome.

The tool palette begins below ordinary windows in the layer order (150 versus 200); menu and status bars sit higher (300). Floating windows are raised from 400 as they receive interaction. The menu overlay is above windows (2000), status toasts above menus (3500), and the pointer above all of them (9999).

**The Hard Offset Rule.** Use solid ink borders and unblurred offset shadows to distinguish overlapping desktop surfaces.

## Shapes

Square corners are the common shape language, with the square token used for buttons and fields. Outer windows and desktop menus have a stronger ink perimeter (2px); commands, input strokes, separators, and cell-choice dividers use a finer stroke (1px). Tool buttons share one outer perimeter and horizontal row dividers. There is no rounded-card vocabulary.

Text makes the symbols: `[ - ]`, `[x]`, `[-]`, `[+]`, `>`, `:::::`, and the tool labels are ordinary characters. Cursor and sprite silhouettes preserve their multi-line text construction. Native range, checkbox, and select affordances retain browser behavior while inheriting the theme colors.

## Components

### Command buttons

Compact, square, and explicit. The standard command has a fine ink border and a transparent background over its panel. It uses body type, short internal padding, and a minimum rather than fixed height (29px). Hover and `aria-pressed="true"` invert to ink ground with panel text. Keyboard focus uses the theme accent outline (2px, offset 2px). Disabled controls reduce opacity (0.45). Commands in a row share available width with a small gap (6px).

### Fields

Shared-grid text and number inputs and multiline editors use `inputBackground` (the theme's dark ink) and `inputForeground` (its soft panel color). Focus brightens only the boundary rails. Selected text uses the darker `highlightForeground` on a restrained `highlightBackground`; the insertion caret reverses the input pair in one cell. These same highlight colors serve Terminal selections and effect callouts. Large bright accents never fill an editor. The checked input, highlight and active-control pairs exceed 7:1 in every built-in theme. Fonts, geometry, display effects and saved appearance settings remain unchanged. [Measurements and scope](docs/readable-inputs.md).

### Application menu bar and cascading menus

The pale menu bar is a persistent application navigation surface with an ink bottom border (2px), a semibold wordmark, a scrollable action strip, and the inspector toggle at the right. Open or hovered top-level actions use selected ground and panel text. Menu groups are File, Edit, View, Experiments, Sprites, Theme, and Help.

Desktop menus are opaque panels with a strong perimeter, hard shadow, tight padding, and a compact row minimum height (28px). Rows use label type; checkmarks are `*`, child-menu indicators are `>`, and shortcuts sit at the far edge. Hover and keyboard focus use the same selected-row treatment. Separators are fine ink rules. Clicking a menu action closes the open stack; Escape closes it, arrows traverse items and child menus, and focus returns to the active top-level action where applicable. A context menu uses the same system on the stage.

### Mode tabs

Effects and Automata are neighboring, equal-width square buttons. The selected tab uses ink ground and panel text; the other remains panel-colored with a fine ink border. ARIA selection tracks the actual mode. Effects show dynamic text controls and palette selection; Automata show simulation, rule, and pattern controls. Both modes keep drawing and sprite actions available.

### Windows and inspector

A strong ink frame, hard window shadow, and selected-color title bar define a window. Title bars are compact (28px) with semibold text, a text grip, and a text close control when relevant. Content uses the section padding token and scrolls within the frame. The inspector contains fine-rule sections; floating windows hold the sprite library, layer stack, text entry, imports, help, code, and about content. These are working desktop surfaces rather than promotional cards.

### Tool palette

A vertical stack of six character-labeled controls: interact, brush, erase, stamp, text, and pan. The current tool and hover use selected ground with panel text. Each button keeps a descriptive accessible label and shortcut hint. Tool changes update the automatic cursor shape.

### Sprite library and pattern previews

The sprite library is a three-column grid of character drawings and captions. Each choice has a bottom rule, compact vertical padding, and a selected or hovered block of selected color with panel text. A drawing is centered within a fixed preview area (74px high). Automata pattern previews use the selected surface, panel-colored glyphs, and a preformatted text block with controlled height (64px minimum, 120px maximum).

### Layer stack

Rows show visibility, numeric order, layer name, and available edit or clear commands. Fine horizontal rules preserve scan order. The active authored layer has an explicit text state. In the rendered field, a missing layer cell is transparent; a drawn space is an opaque blank. The visual order is Background (0), Dynamic effect or Automaton (10), Sprites (20), Drawing (30), Click waves (40), and Stamp preview (50).

### HTML cursor

The custom pointer is a preformatted multi-cell text element with arrow, cross, hand, and eraser forms. It ignores pointer events and tracks the pointer position directly; over the stage it aligns with the character grid. Its text color and one-pixel text shadow switch to match the underlying stage or controls. It is hidden when the pointer leaves the document or the window loses focus. Mouse input uses it at every viewport size; touch pointer movement is ignored.

### Status and motion

The persistent status bar shows the run state, effect or simulation diagnostics, coordinates where space permits, and text zoom controls. Transient messages use an opaque bordered panel above it and an ARIA live status region; they remain visible briefly (4500ms).

Experiment motion is the content. Character output is drawn at a target ceiling of 30 frames per second; dynamic effect speed starts at 1x and can range from 0.1x to 3x. Automata start at 8 steps per second with a range from 1 to 30. Pause and resume are explicit controls, and the Automata mode also has single-step. Click waves last three seconds. Menus, focus, and pressed states respond immediately. Desktop transitions use time-based easing in the shared character grid, governed by the Motion policy above.

## Do's and Don'ts

### Do:

- **Do** open a fresh workspace in dynamic text effects and keep cellular automata available as a separate mode.
- **Do** apply the nine theme slots consistently to field, chrome, previews, and cursor.
- **Do** keep the real button, input, menu, tab, and status semantics and their visible keyboard states.
- **Do** keep the multi-cell HTML cursor for mouse input at every viewport size; touch input does not create a cursor.
- **Do** preserve the inspector toggle so compact screens can recover the visible character field.

### Don't:

- **Don't** replace the HTML character field, sprites, or multi-cell cursor with canvas, WebGL, or raster graphics.
- **Don't** use proportional type, ligatures, or tracking that breaks character-cell alignment.
- **Don't** mix active terminal themes between the desktop controls and generated field; authored artwork retains its layer colors.
- **Don't** collapse the application menu hierarchy into a single flat list; retain visible parent and child menu layers.

### Terminal font choices — December 2, 2026

The shared stage adds the article-inspired terminal families and Victor Mono Italic as optional whole-stage choices. IBM Plex Mono Light at 16px remains the system default. Native family proportions determine cell pitch; matched symbols keep borders and controls aligned. Each selector offers only genuine available weights, with Regular fallback when Light is unavailable. No palette, role, cursor or display-effect default changes accompany this extension. See [the font catalog](docs/typography.md) and [sources and licenses](public/fonts/TERMINAL-SOURCES.md).

### Window interaction — December 2, 2026

Hover feedback belongs to the active, foremost window. All four frame edges and corners resize with matching sourced pixel cursors. Thin top/bottom hit strips retain the established title/footer layout and button targets. Existing fonts, palettes, shadows, Dock layering and display effects remain authoritative. See [window behavior](docs/window-interaction.md).

### Pixel Bloom alternatives — December 2, 2026

The existing shared-grid Bloom menu gains a method selector and Half/Quarter glow resolution. Preserve SVG reference as the default. Native HTML-capture GPU modes filter pixels from the same browser-rasterized text, keeping the sharp base at full physical resolution; unsupported browsers show SVG fallback. No new palette, typography, window chrome or cell-based lighting is introduced. SVG soft glow has no brightness threshold and can lift dark surfaces; its disabled threshold control explains that difference. See [the method comparison](docs/bloom-methods.md).

### Cell-derived Bloom — December 2, 2026

The user now authorizes cell-derived lighting, superseding the exclusion in the earlier pixel-method phase. Add Cell glow (coarse) and Cell glow (glyph detail) to the existing method menu without changing the default SVG, typography, palettes, window layout or input transform. Foreground/background emission is thresholded separately, then weighted by cached font coverage. A small WebGL canvas adds only blurred light over the original HTML. The two fixed field resolutions trade shape fidelity for cost; unsupported contexts restore SVG with visible status. Preserve static idling, font/DPR lifecycle and physical spread. Judge complete browser cost as well as blur cost; see [measured comparison](docs/cell-bloom.md).

### Bitmap and vector light inputs to SVG — December 2, 2026

Add SVG bitmap input and SVG vector input to the incumbent Bloom method menu. Both reuse cached 4 × 8 glyph coverage and the same SVG lens/blur/add graph, preserving HTML text with no new visible overlay. Bitmap coalescing and explicit vector reference refresh are implementation details; controls retain ordinary Enable, Strength, physical Spread and Threshold. Keep Original SVG as default and judge the complete measured path before proposing a change. See [visuals and performance](docs/svg-input-bloom.md).

### SVG-only Bloom — December 2, 2026

Latest user instruction supersedes the earlier experimental extensions: retain only Original SVG and SVG soft glow. Remove the resolution and fallback items from the incumbent Bloom menu. Keep typography, palettes, filter appearance, physical spread, lens/picking and defaults. Old experiment selections normalize to Original SVG while keeping other preferences. Experimental code is deleted; historical comparisons are marked archived.
