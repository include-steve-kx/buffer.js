# Project media

`desktop.png`, `globe.png`, `automata.png` and `tour.mp4` show buffer.js itself, recorded in Chrome through `scripts/capture-project-media.mjs`. Screenshots are unretouched. The browser video is trimmed and encoded as H.264 MP4, without audio.

The capture uses isolated browser storage, a synthetic notebook and built-in effects/Life patterns. No personal documents, camera footage or third-party reference imagery appears. The profile is WebGL2, 1440 × 900 at DPR 1, IBM Plex Mono Light at 16px, unmodified default display effects and idle transitions disabled. The still freezes the 3D fixture; the tour runs it live and moves a real window with the normal pointer path.

`capture.json` records the revision and whether tracked worktree changes existed during capture. Reproduce from the application branch with:

```sh
npm run dev -- --port 5184
# In another terminal, with ffmpeg and Google Chrome installed:
node scripts/capture-project-media.mjs
```

Fonts and cursor art retain their existing credits and licenses in the application branch's `public/fonts/` and `public/cursors/` documentation.
