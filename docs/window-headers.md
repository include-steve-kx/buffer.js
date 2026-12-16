# Window headers

December 2, 2026. Applies to Computer, Playroom and index's control windows.

Window close/minimize/maximize/restore controls now use hover-only color inversion. Stored focus and activation cannot keep them inverted after the pointer leaves. Keyboard focus remains visible through `{x}`, `{-}`, `{+}` or `{=}` brackets, using the normal foreground/background colors. Other buttons and selected menu items retain their existing behavior.

Titles are centered against the entire window width in the shared character grid, independent of the controls. If a caption would overlap those controls, it uses the existing spare header row. Content still starts at the same position. Titles wider than the frame are truncated with `...`; Computer's title tooltip retains the full name. Both header rows remain draggable when used, and the title participates in the existing window composition and animations.

The cause of the sticky color was `TextUI.button` treating its stored focus as selected styling. The window controls opt out through `hoverOnly`; keyboard focus is tracked separately from pointer activation. A second defect was found in Settings: its Minimize-style button reused the window minimize button's ID. The style control now has a distinct ID, so clicking/tabbing cannot select the wrong control. Saved minimize preferences are unchanged.

`TextUI.titleBar()` supplies the shared layout. The desktop windows and index panels use it with their respective control insets. Generic titled boxes use the same centered caption. The existing palettes, typography, shared HTML stage, window geometry, content, shadows, Dock and display effects are preserved.

The focused regression suite passed nine checks across installed Chrome, Playwright WebKit and Firefox. It verifies hover, actual maximize/restore/minimize/close actions, keyboard activation without color inversion, centered captions at 1440/576/390px, long titles, 24px characters, collision avoidance and dragging from the second header row. Captures (`.impeccable/review/window-headers-2026-12-02/captures.json`, local artifact) include desktop, hover, maximized/restored, Playroom at DPR 2.4, narrow/coarse and index views. Capture fixtures disable idle and motion; these are not changes to defaults.

Representative images: [desktop](images/desktop.png), [after restoring](images/headers-restored.png), [narrow window](images/mobile.png), [index panels](images/playground.png).

Completed verification: **70 unit tests**, production build, **325 browser checks** passed, with 14 intentional browser-specific skips. The nine focused checks also pass against the built production in all three engines. A runtime audit opened all **42 registered applications** and found no duplicate control IDs or application errors. All seven original captures were opened and inspected; no page errors or material visual issue were found. The single mechanical detector pass returned no findings. No shipping raster, theme token or historical DESIGN/sidecar file changed. Physical touch and native Safari were not qualified by these engine tests.
