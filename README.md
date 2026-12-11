# buffer.js

A computer made of characters, running in your browser.

Open apps, write a note, run JavaScript, draw with symbols, or watch a world evolve. Windows, menus, drawings and animations share the same programmable character grid.

**[Open the Computer](https://include-steve-kx.github.io/buffer.js/computer.html)** · [Try the graphics playground](https://include-steve-kx.github.io/buffer.js/) · [Watch the tour](https://include-steve-kx.github.io/buffer.js/media/tour.mp4)

[![The buffer.js desktop with Files, rotating ASCII axes and a notebook](public/media/desktop.png)](https://include-steve-kx.github.io/buffer.js/media/tour.mp4)

Press **Enter** to sign in as **admin**. The default account has no password.

## Explore

- **Use the desktop.** Open Files, Notebook, Terminal, Calculator, Graph, Calendar and other apps. Move, resize and stack their windows; save documents anywhere on the virtual disk.
- **Make something.** Draw with characters and sprites, edit JavaScript in Code, or open Playroom from the desktop for interactive creative experiments.
- **Play with motion.** Explore ASCII globes, rotating axes, a tesseract, text shuffling and other live effects with highlighted labels and coordinates.
- **Build a living pattern.** Stamp gliders, oscillators and glider guns. Try Life, Wireworld, Brian's Brain and other cellular rules on a canvas you can pan and zoom.
- **Make it yours.** Choose a terminal theme, font and character size. Adjust bloom, RGB texture, scan lines, vignette and fisheye in View → Display effects.

| 3D text experiments | Cellular automata |
| --- | --- |
| [![A rotating globe rendered as characters with city labels](public/media/globe.png)](https://include-steve-kx.github.io/buffer.js/) | [![Game of Life patterns on the character grid](public/media/automata.png)](https://include-steve-kx.github.io/buffer.js/) |

## Install and run

Use **Node.js 24 and npm**, matching CI. The current application source is on **`codex/webgl-renderer`**; `main` also contains this project introduction.

```sh
git clone --branch codex/webgl-renderer --single-branch https://github.com/include-steve-kx/buffer.js.git
cd buffer.js
npm ci
npm run dev -- --port 5184
```

Open [localhost:5184/computer.html](http://127.0.0.1:5184/computer.html) for the Computer or [localhost:5184](http://127.0.0.1:5184/) for the graphics playground.

`npm run build` creates `dist/`. [GitHub Pages deployment](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/github-pages.md) uses the `/buffer.js/` project prefix.

## Use it

| Action | Control |
| --- | --- |
| Open a desktop file or folder | Double-click, or select it and press Enter |
| Open or return to an app | Click its Dock icon; use Launcher for more apps |
| Find an app or file | Click Search at the top right |
| Save / Save as | Ctrl/Cmd + S / Ctrl/Cmd + Shift + S |
| Move or resize a window | Drag its title, edges or corners |
| Pan a drawing or effect | Wheel, Space + drag, or middle drag |
| Zoom the world | Modified wheel/pinch, or + / −; Home centers it |
| Change the number of visible cells | View → Character size |
| Toggle fullscreen | Alt/Option + Enter |
| Get help for the current app | Help in the top menu |

In the playground, **B** draws, **E** erases, **S** stamps and **T** types. Choose the brush character in the Drawing controls. World zoom and character size are separate controls.

Files and preferences stay in your browser. **Computer → Export virtual disk** creates a backup you can restore elsewhere. Terminal commands work on that virtual disk; programs run through the built-in JavaScript runtime.

[Computer guide](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/computer.md) · [Creative apps](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/creative-apps.md) · [Files and saving](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/virtual-filesystem.md)

## Draw with the API

You choose each cell's character, foreground and background. The renderer paints the resulting grid. This browser example runs from the source checkout with a sized `#stage` element:

```js
import { TerminalScreen } from './src/index.js';

const screen = new TerminalScreen(document.querySelector('#stage'), {
  renderer: 'webgl2',
});
await screen.rendererReady;

const grid = screen.buffer;
grid.setClearArgs(' ', '#c9cbd0', '#10167d');
grid.clearAll();
grid.writeText(4, 3, 'Hello, characters.');
grid.set(12, 6, '@');
grid.draw();
```

Coordinates start at the **top left**: X goes right and Y goes down. The library also provides `Buffer`, `Pixel`, `Shape`, transparent layers, sprites, software 3D effects and cellular automata.

WebGL2 is the default stage backend. **View → Renderer** switches to HTML while retaining the same cells and application state. The original renderer remains available in the [classic demo](https://include-steve-kx.github.io/buffer.js/classic.html).

[Complete browser example and API guide](docs/api.md) · [Renderer architecture](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/webgl-renderer.md) · [Measured comparison](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/webgl-comparison.md)

## Contribute

Bug reports, small fixes, new sprites and interactive experiments are welcome. Include the steps to reproduce an issue, your browser and the revision shown in **Computer → About This Computer**.

Open pull requests against **`codex/webgl-renderer`**. Select tests for the behavior you changed:

```sh
npm test -- tests/system-info.test.js
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/about.browser.spec.js
```

[Contribution guide](CONTRIBUTING.md) · [Report an issue](https://github.com/include-steve-kx/buffer.js/issues) · [Testing guide](https://github.com/include-steve-kx/buffer.js/blob/codex/webgl-renderer/docs/testing.md)

## Credits and licenses

Rendering and interaction research draws on [Andreas Gysin's play.core](https://github.com/ertdfgcvb/play.core). [Golly](https://golly.sourceforge.io/) is a reference for cellular rules and larger constructions. The README media shows this app running with synthetic content; [capture details](public/media/SOURCES.md).

The repository currently has no project-wide license file. Bundled fonts, cursor art and runtime dependencies retain their [individual licenses](https://github.com/include-steve-kx/buffer.js/tree/codex/webgl-renderer/public/licenses).
