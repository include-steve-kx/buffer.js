# Application icon

A front-facing pixel-art CRT computer with a large blue terminal screen, a slim bezel, a medium-light neutral gray cabinet and keyboard, a transparent surround and no exterior drop shadow. The blue backdrop and blue/navy shadows from the initial image were removed at the user's request; the screen was enlarged and the case made grayer in the final refinement.

The icon is browser/application identity outside the shared stage. It does not change the desktop renderer or introduce image-based controls into applications.

The master is [buffer-os-icon-source.png](images/buffer-os-icon-source.png). Browser, touch and manifest icons are derived from this one source with alpha-preserving resizing:

| File | Dimensions |
| --- | --- |
| `src/assets/favicon-16.png` | 16 px, primary tab icon |
| `src/assets/favicon-32.png` | 32 px, high-DPI tab icon |
| `public/favicon.ico` | 16, 32 and 48 px |
| `public/apple-touch-icon.png` | 180 px |
| `public/icons/buffer-os-192.png` | 192 px |
| `public/icons/buffer-os-512.png` | 512 px |

Both HTML entry points declare PNG tab icons, the touch icon and web manifest. The root ICO file remains available for legacy discovery, but is not listed alongside the PNG candidates: Chrome otherwise continued selecting the unchanged ICO URL in a native test profile. Vite emits the PNG icons as separate files with content hashes in their names (`?no-inline` prevents data URLs). Updating their image changes their URL, avoiding reuse of a previously cached tab-icon entry at `/favicon.ico`. Browser icon choice is checked with a dedicated headed Chrome test profile and its selected favicon mapping, rather than by manually fetching/decoding the image alone. This profile contains only the app under test; normal browser profiles and caches are left intact.

Manifest paths are relative so the identity also works when the production site has a subdirectory base. Icons have `purpose: any`; no opaque maskable backing is introduced.

Created with the built-in image-generation tool. The screen/frame refinement prompt was:

> Edit this exact retro computer icon with three changes only. 1) Make the blue screen larger within the same monitor: expand its opening both horizontally and vertically so the blue screen occupies roughly 80 percent of the monitor cabinet width and 75 percent of its face height. 2) Reduce the space taken by the bezel/frame around the display, including slimming the thick dark inner frame and exterior outline; keep a neat thin neutral-gray outline and a narrow light bezel rather than a thick bulky border. 3) Make the monitor cabinet, stand and keyboard a brighter neutral white-gray, approximately #e4e4e4 with subtle neutral light-gray shading, without a blue tint. Preserve the overall computer silhouette, front-facing pixel-art style, keyboard layout, scale and positioning, blue terminal screen and light prompt/cursor. Keep genuine transparent alpha outside the computer. No exterior drop shadow, blue halo, blue fringe, glow, backdrop, checkerboard, text labels, extra objects or glossy material. Blue should exist only inside the enlarged monitor screen.

The final color refinement prompt was:

> Change only the neutral body color of this exact retro computer icon. The user wants it GREYER: make the monitor cabinet/bezel, stand and keyboard body a noticeably more gray medium-light neutral gray, approximately #bfc0c2 rather than the current near-white #e4e4e4. Matte neutral gray, no blue tint, no bright white body. Keep the darker neutral outline and gray key markings readable. Preserve every shape, position, proportion, enlarged blue screen, thin bezel, terminal prompt/cursor, keyboard design and pixel-art style exactly. Keep the blue screen unchanged. Keep the surrounding background genuinely transparent alpha and retain the absence of exterior shadows and blue halos. Do not add anything or change the composition. Only change the body surfaces from near-white to medium-light neutral gray.
