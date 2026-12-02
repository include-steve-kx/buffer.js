# buffer.js

Declarative HTML character graphics with layers, sprites, software 3D and cellular automata.

## Run the playground

```sh
npm ci
npm run dev
npm test
npm run build
```

Open http://127.0.0.1:5180/ for the shared character playground.
The original CPU 3D scene remains at /classic.html.

The interface, menus and scene share one HTML character grid. Wheel pans,
Ctrl/Command+wheel or pinch zooms, and View changes actual character size
and weight independently. A detached vintage cursor tracks pointer input.
