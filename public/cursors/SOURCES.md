# Pixel cursors

Source: [Cursor Pixel Pack 1.0 by Kenney](https://kenney.nl/assets/cursor-pixel-pack), released 2024-07-10, CC0. Downloaded from [Kenney's OpenGameArt upload](https://opengameart.org/content/cursor-pixel-pack). The pack's original license is preserved in `LICENSE.txt`.

Downloaded archive: `https://opengameart.org/sites/default/files/kenney_cursor-pixel-pack.zip`

Archive SHA-256: `858152b05ae177d99de105e499aedf67fb60695b7bb30d8a6c0d3a7c06825418`

All images are 16 × 16 transparent PNGs. The arrow retains tile 0026's silhouette with a black fill and a one-pixel white perimeter, adapting it toward a classic Macintosh pointer. Other images preserve the source tile pixels. These are vintage-inspired icons, not extracted Apple system resources.

| File | Original tile | Hotspot (image X, Y) | Use |
| --- | --- | --- | --- |
| arrow.png | 0026 | 1, 1 | Default |
| link.png | 0134 | 4, 2 | Buttons and menus |
| text.png | 0140 | 7, 7 | Text inputs and typing |
| pencil.png | 0147 | 1, 1 | Draw |
| eraser.png | 0133 | 12, 12 | Erase |
| crosshair.png | 0054 | 7, 7 | Stamp |
| grab.png | 0135 | 7, 7 | Pan and movable titles |
| grabbing.png | 0139 | 7, 8 | Active pan/window drag |
| resize-x.png | 0001 | 7, 7 | Sliders |
| resize-y.png | 0000 | 7, 7 | Top/bottom window edges |
| resize-nesw.png | 0002 | 7, 7 | Top-right/bottom-left window corners |
| resize-nwse.png | 0003 | 7, 7 | Top-left/bottom-right window corners |
| forbidden.png | 0015 | 7, 7 | Disabled controls |
| busy.png | 0012 | 7, 7 | Available for future busy operations |

`playground/cursor.js` owns the state mapping and hotspots. One positioned HTML image follows actual pointer-event coordinates and changes its source with the interaction state. The native pointer is hidden within the document; touch and blur hide the image. It normally lives outside stage and is mounted in the fullscreen element when necessary. Disposal removes the image/listeners and restores the root cursor properties. The cursor does not occupy character cells or become an authored layer.
