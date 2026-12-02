# Dynamic effect callouts

Choose **3D XYZ axes** from Effects or Experiments → Dynamic effects. Every preset includes highlighted text drawn into the same HTML character grid as its geometry. Text uses the theme's existing `ink` on `panel`, including opaque padding; no palette colors are added.

| Effect | Highlighted content |
| --- | --- |
| 3D XYZ axes | X/Y/Z, the origin, and up to three seeded coordinate probes that appear and expire while the view rotates |
| 3D shaded cube | Vertex IDs/local coordinates and Y rotation in degrees |
| 3D torus | Normalized surface parameters and major/minor radii |
| 3D globe | City names attached to approximate latitude/longitude locations; the far hemisphere is hidden |
| 3D wave mesh | Sampled surface heights |
| 3D city | Building IDs and model heights |
| 3D orbit system | Core/body IDs and distance from the core |
| 4D tesseract | Vertex IDs and their rotated fourth coordinate |
| Interference | Sampled field values |
| Ripple pool | Source coordinates and a moving crest radius |
| Text tunnel | Depth parameter and angular position |
| Digital rain | Sequence count and generated channel/hex fragments |
| Plasma | Sampled field values |
| Topography | Sampled contour heights |
| Starfield | Seeded drifting star IDs and grid coordinates |
| Type tapestry | Highlighted fragments of the chosen text |
| Ember waves | Sampled intensity values |

Lengths/heights/distances are illustrative model units, not real-world measurements. Globe city coordinates are approximate. Probe triplets use the demo's 3D axes; canvas editing keeps the existing top-left grid coordinates.

Callouts are generated once per frame as a sparse cell map. Placement avoids other labels, clips long content on very small grids, and tries positions beside or above/below UI obstacles. The app supplies current toolbar/window bounds, including their shadows, transformed into the source grid. If no position fits, a callout is omitted. Geometry and picking do not move. Menus and temporary hover help retain their normal overlay priority.

The effect's time controls both geometry and callouts, including seeded probe membership; there is no separate random timer. Pause freezes that clock. Clear dynamic effect and Clear all remove callouts along with the scene. Drawing and sprite layers retain their priority, and can supply their own foreground/background styles.

The existing `effectFrame()` interface still returns a sampler `(x, y) => { c, color, backgroundColor? }`. Its `labels` array describes the generated text, source position, anchor, kind and associated data. An optional `labelExclusions` array accepts source-grid `{ x, y, width, height }` rectangles for other hosts. No annotation data is written into authored layers, JSON projects or undo history.
