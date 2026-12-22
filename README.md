# buffer.js

A computer made of characters, running in your browser.

Open apps, write a note, run JavaScript, draw with symbols, or watch a world evolve. Windows, menus, drawings and animations share the same programmable character grid.

**[Open the Computer](https://buffer-os.stevekx.com/)** · [Watch the tour](https://buffer-os.stevekx.com/media/tour.mp4)

[![The buffer.js desktop with Files, rotating ASCII axes and a notebook](public/media/desktop.png)](https://buffer-os.stevekx.com/media/tour.mp4)

Press **Enter** to sign in as **admin**. The default account has no password.

## Explore

- **Use the desktop.** Open Files, Notebook, Terminal, Calculator, Graph, Calendar and other apps. Move, resize and stack their windows; save documents anywhere on the virtual disk.
- **Meet in Chat.** Open the Dock's public chat room, choose a nickname and talk live. Shared history stays on the server; no chat account is required.
- **Make something.** Draw with characters and sprites, edit JavaScript in Code, or open Playroom from the desktop for interactive creative experiments.
- **Play with motion.** Explore ASCII globes, rotating axes, a tesseract, text shuffling and other live effects with highlighted labels and coordinates.
- **Explore creative apps.** Try interactive simulations, sequencers and text experiments inside Playroom.
- **Make it yours.** Choose a terminal theme, font and character size. Adjust bloom, RGB texture, scan lines, vignette and fisheye in View → Display effects.

| 3D text experiments | Character drawing |
| --- | --- |
| [![A rotating globe rendered as characters with city labels](public/media/globe.png)](https://buffer-os.stevekx.com/) | [![Drawing with character brushes and sprites](public/media/drawing.png)](https://buffer-os.stevekx.com/) |

## Install and run

Use **Node.js 24 and npm**, matching CI. The Computer and its default WebGL2 backend live on **`main`**.

```sh
git clone https://github.com/include-steve-kx/buffer.js.git
cd buffer.js
npm ci
npm run dev -- --port 5184
```

Open [localhost:5184](http://127.0.0.1:5184/) for the Computer.

The development command also starts Chat's local Worker and database. [Chat setup and controls](docs/chat.md) explain its ports, persistence and limits.

`npm run build` creates `dist/`. [Deployment](https://github.com/include-steve-kx/buffer.js/blob/main/docs/github-pages.md) covers the custom domain and GitHub Pages mirror.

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

In Draw, choose a brush, eraser or sprite stamp from the left toolbar. World zoom and character size are separate controls.

On mobile, tapping a text field opens a matching character-grid keyboard and keeps a live view of the field above the keys. Use **System** for language input or dictation, or choose **View → Keyboard**. [Mobile typing controls](docs/mobile-keyboard.md).

Files and preferences stay in your browser. **Computer → Export virtual disk** creates a backup you can restore elsewhere. Terminal commands work on that virtual disk; programs run through the built-in JavaScript runtime. Public Chat history is stored separately on the server and shared with visitors.

[Computer guide](https://github.com/include-steve-kx/buffer.js/blob/main/docs/computer.md) · [Creative apps](https://github.com/include-steve-kx/buffer.js/blob/main/docs/creative-apps.md) · [Files and saving](https://github.com/include-steve-kx/buffer.js/blob/main/docs/virtual-filesystem.md)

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

WebGL2 is the default stage backend. **View → Renderer** switches to HTML while retaining the same cells and application state. The HTML backend remains an optional fallback; standalone playground and classic demo pages have been retired.

[Complete browser example and API guide](docs/api.md) · [Renderer architecture](https://github.com/include-steve-kx/buffer.js/blob/main/docs/webgl-renderer.md) · [Measured comparison](https://github.com/include-steve-kx/buffer.js/blob/main/docs/webgl-comparison.md)

## Contribute

Bug reports, small fixes, new sprites and interactive experiments are welcome. Include the steps to reproduce an issue, your browser and the revision shown in **Computer → About This Computer**.

Open pull requests against **`main`**. Select tests for the behavior you changed:

```sh
npm test -- tests/system-info.test.js
BUFFER_TEST_URL=http://127.0.0.1:5184 npm run test:browser -- tests/about.browser.spec.js
```

[Contribution guide](CONTRIBUTING.md) · [Report an issue](https://github.com/include-steve-kx/buffer.js/issues) · [Testing guide](https://github.com/include-steve-kx/buffer.js/blob/main/docs/testing.md)

## Credits and licenses

Rendering and interaction research draws on [Andreas Gysin's play.core](https://github.com/ertdfgcvb/play.core). [Golly](https://golly.sourceforge.io/) is a reference for cellular rules and larger constructions. The README media shows this app running with synthetic content; [capture details](public/media/SOURCES.md).

The repository currently has no project-wide license file. Bundled fonts, cursor art and runtime dependencies retain their [individual licenses](https://github.com/include-steve-kx/buffer.js/tree/main/public/licenses).
