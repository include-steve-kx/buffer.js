# Drawing with buffer.js

These examples run from the `codex/webgl-renderer` source checkout with Vite. The repository is not currently published as an npm package.

## Complete browser example

Save this as `grid.html` in the project root. With the development server running, open `http://127.0.0.1:5184/grid.html`:

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>My character grid</title>
  <body>
    <main id="stage" tabindex="0" aria-label="My character grid"></main>
    <script type="module">
      import './playground/style.css';
      import { TerminalScreen, applyTheme } from './src/index.js';

      const stage = document.querySelector('#stage');
      applyTheme(stage, 'blue');
      const screen = new TerminalScreen(stage, { renderer: 'webgl2' });
      await screen.rendererReady;

      const grid = screen.buffer;
      grid.setClearArgs(' ', '#c9cbd0', '#10167d');
      grid.clearAll();
      grid.writeText(4, 3, 'Hello, characters.');
      grid.set(12, 6, '@', '#fff18d', '#10167d');
      grid.draw();

      window.addEventListener('pagehide', () => screen.dispose(), { once: true });
    </script>
  </body>
</html>
```

The supplied stylesheet gives the host a full-screen layout. Embedded components need an explicit host size and the renderer's presentation styles. Vite serves custom HTML pages in development; add them to its HTML inputs to include them in a production build.

## Cell model

`(0, 0)` is the top-left cell. X increases rightward and Y downward. Newlines advance Y. Character size controls grid dimensions; world zoom is separate.

| Call | Purpose |
| --- | --- |
| `buffer.set(x, y, char, foreground, background)` | Author one cell |
| `buffer.get(x, y)` | Read a cell |
| `buffer.writeText(x, y, text, foreground, background)` | Write text; newlines advance Y |
| `buffer.addShape(x, y, shape)` | Composite a shape at its centered anchor |
| `buffer.setClearArgs(char, foreground, background)` | Set clearing defaults |
| `buffer.clearAll()` | Clear the model while retaining presentation resources |
| `buffer.draw()` | Present through the attached renderer |
| `buffer.dispose()` | Release a standalone buffer's resources |

Direct mutation remains supported: `grid.b[6][12].c = '#'; grid.draw();`. Out-of-bounds writes are clipped. Spaces can carry opaque backgrounds. The current layout uses one codepoint per cell; use ASCII or other single-width characters.

## CPU buffers and shapes

A buffer without a host is a CPU model. App windows use these before composition into the stage.

```js
import { Buffer, Shape } from './src/index.js';
const buffer = new Buffer(80, 24);
buffer.setClearArgs(' ', '#c9cbd0', '#10167d');
buffer.clearAll();
buffer.writeText(2, 2, 'A small world');
buffer.addShape(20, 8, new Shape('/\\\n[]'));
console.log(buffer.text());
```

The legacy `new Buffer(width, height, htmlContainer)` keeps its HTML behavior. Use `TerminalScreen` for the WebGL/HTML stage boundary.

## Layers and sprites

```js
import { LayerStack, sprites } from './src/index.js';
const scene = new LayerStack();
const background = scene.add('background', { zIndex: 0 });
const artwork = scene.add('artwork', { zIndex: 10 });
const overlay = scene.add('overlay', { zIndex: 20 });

background.writeText(4, 3, 'HELLO');
artwork.sprite(10, 8, sprites.find(sprite => sprite.id === 'robot'));
overlay.set(10, 8, { c: '@', color: '#fff18d' });
scene.render(grid, { originX: 0, originY: 0 });
grid.draw();

overlay.clearCell(10, 8); // Reveal the layer beneath it.
scene.render(grid, { originX: 0, originY: 0 });
grid.draw();
```

Missing entries are transparent. `null` or `clearCell()` removes an entry. Explicit spaces are opaque blanks. Partial cells such as `{ backgroundColor: '#10167d' }` retain lower-layer glyphs and foregrounds. Sprite spaces are transparent unless `{ transparent: false }` is supplied.

`Layer.sprite()` has a top-left anchor; `{ anchor: 'center' }` is available. Layers support negative world coordinates, clipped by the finite output. `space: 'screen'` keeps overlays independent of panning.

Procedural layers can set `layer.sample = (x, y, screenX, screenY) => ({ c, color, backgroundColor })`. Calculate frame constants outside that function. Authored cells override sampled cells on their layer.

## Stage and lifecycle

```js
await screen.setRenderer('html');
await screen.setRenderer('webgl2');
await screen.setCharacterSize(20);
await screen.setTypography({ font: 'iosevka-fixed' });
await screen.setFontWeight(200);
console.log(screen.rendererInfo);
```

`rendererInfo` reports requested/effective backends, readiness, fallback reason and diagnostics. WebGL2 can fall back to HTML while preserving the model. Typography, resize and picking share the committed layout.

Reuse buffers during animation and draw after model changes. Dispose the screen when its owner is removed. Keep bundled fonts/cursors available under the Vite base.

[Renderer details](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/webgl-renderer.md) · [Typography](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/typography.md) · [Computer program API](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/computer.md#program-api)
