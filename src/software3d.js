// CPU triangle / line rasterization into character cells. No canvas or GPU context.
import { EffectLabels, hash } from "./effect-labels.js";
const meshes = new Map();
// Approximate city locations, in degrees, for the illustrative globe.
const cities = [
  ["London", 51.5, -0.1], ["New York", 40.7, -74.0],
  ["San Francisco", 37.8, -122.4], ["Tokyo", 35.7, 139.7],
  ["Sydney", -33.9, 151.2], ["Cape Town", -33.9, 18.4],
  ["Rio de Janeiro", -22.9, -43.2], ["Delhi", 28.6, 77.2],
  ["Singapore", 1.4, 103.8], ["Cairo", 30.0, 31.2],
  ["Dakar", 14.7, -17.5], ["Honolulu", 21.3, -157.9],
  ["Santiago", -33.4, -70.7], ["Auckland", -36.8, 174.8],
];
const norm = (v) => {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
};
const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function surface(name, nu, nv, fn) {
  if (meshes.has(name)) return meshes.get(name);
  const vertices = [],
    faces = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) vertices.push(fn(i / nu, j / nv));
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i,
        b = a + 1,
        c = a + nu + 1,
        d = c + 1;
      faces.push([a, b, d], [a, d, c]);
    }
  const mesh = { vertices, faces };
  meshes.set(name, mesh);
  return mesh;
}
function cube() {
  return {
    vertices: [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ],
    faces: [
      [0, 2, 1],
      [0, 3, 2],
      [4, 5, 6],
      [4, 6, 7],
      [0, 1, 5],
      [0, 5, 4],
      [3, 7, 6],
      [3, 6, 2],
      [1, 2, 6],
      [1, 6, 5],
      [0, 4, 7],
      [0, 7, 3],
    ],
  };
}
function rotate(p, ax, ay, az) {
  let [x, y, z] = p;
  let c = Math.cos(ax),
    s = Math.sin(ax);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ay);
  s = Math.sin(ay);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(az);
  s = Math.sin(az);
  return [x * c - y * s, x * s + y * c, z];
}
export const software3dEffects = [
  {
    id: "axes3d",
    name: "3D XYZ axes",
    category: "3D",
    note: "Rotating Cartesian axes and changing coordinate probes.",
  },
  {
    id: "cube3d",
    name: "3D shaded cube",
    category: "3D",
    note: "Depth-tested rotating triangles.",
  },
  {
    id: "torus3d",
    name: "3D torus",
    category: "3D",
    note: "A lit parametric surface.",
  },
  {
    id: "sphere3d",
    name: "3D globe",
    category: "3D",
    note: "Rotating latitude and longitude surface.",
  },
  {
    id: "wave3d",
    name: "3D wave mesh",
    category: "3D",
    note: "Animated perspective height field.",
  },
  {
    id: "city3d",
    name: "3D city",
    category: "3D",
    note: "Depth-tested procedural towers.",
  },
  {
    id: "orbit3d",
    name: "3D orbit system",
    category: "3D",
    note: "Overlapping spheres with real occlusion.",
  },
  {
    id: "tesseract3d",
    name: "4D tesseract",
    category: "3D",
    note: "4D rotation projected through 3D into text.",
  },
];
export function software3dFrame(
  id,
  { time = 0, width, height, aspect = 0.6, theme, labelExclusions = [] },
) {
  const w = Math.max(1, Math.ceil(width)),
    h = Math.max(1, Math.ceil(height));
  const chars = new Array(w * h).fill(" "),
    colors = new Array(w * h).fill(theme.foreground),
    depth = new Float32Array(w * h).fill(Infinity);
  const scale = Math.min(w * aspect, h) * 1.28;
  const labels = new EffectLabels(w, h, theme, labelExclusions);
  const project = (p) => ({
    x: w / 2 + ((p[0] / (p[2] + 7)) * scale) / aspect,
    y: h / 2 - (p[1] / (p[2] + 7)) * scale,
    z: p[2] + 7,
  });
  const put = (x, y, z, c, color) => {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= w || y >= h || !Number.isFinite(z)) return;
    const i = x + y * w;
    if (z < depth[i]) {
      depth[i] = z;
      chars[i] = c;
      colors[i] = color;
    }
  };
  const line = (a, b, color = theme.accent, c = "#") => {
    const n = Math.ceil(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)));
    for (let i = 0; i <= n; i++) {
      const t = i / Math.max(1, n);
      put(
        a.x + (b.x - a.x) * t,
        a.y + (b.y - a.y) * t,
        a.z + (b.z - a.z) * t,
        c,
        color,
      );
    }
  };
  const draw = (mesh, angles = [0, 0, 0], offset = [0, 0, 0], size = 1) => {
    const v = mesh.vertices.map((p) =>
      rotate(
        p.map((x) => x * size),
        ...angles,
      ).map((x, i) => x + offset[i]),
    );
    const projected = v.map(project);
    for (const face of mesh.faces) {
      const [ia, ib, ic] = face,
        [a, b, c] = face.map((i) => projected[i]);
      if (Math.min(a.z, b.z, c.z) <= 0.2) continue;
      const normal = norm(cross(sub(v[ib], v[ia]), sub(v[ic], v[ia])));
      const light = Math.min(
        1,
        0.18 +
          0.82 *
            Math.abs(normal[0] * -0.3 + normal[1] * 0.5 + normal[2] * -0.81),
      );
      const shade = " .:-=+*#%@"[
        Math.max(1, Math.min(9, Math.floor(light * 10)))
      ];
      const color =
        light > 0.75
          ? theme.accent
          : light > 0.36
            ? theme.foreground
            : theme.muted;
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (Math.abs(area) < 1e-8) continue;
      for (
        let y = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
        y <= Math.min(h - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
        y++
      )
        for (
          let x = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
          x <= Math.min(w - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
          x++
        ) {
          const px = x + 0.5,
            py = y + 0.5;
          const u = ((b.x - px) * (c.y - py) - (b.y - py) * (c.x - px)) / area;
          const t = ((c.x - px) * (a.y - py) - (c.y - py) * (a.x - px)) / area;
          const q = 1 - u - t;
          if (u >= -1e-7 && t >= -1e-7 && q >= -1e-7)
            put(x, y, 1 / (u / a.z + t / b.z + q / c.z), shade, color);
        }
    }
    return { vertices: v, projected };
  };
  const annotate = (p, text, { occlude = false, marker = true, ...options } = {}) => {
    const i = Math.floor(p.x) + Math.floor(p.y) * w;
    if (p.z <= 0 || (occlude && p.z > (depth[i] ?? Infinity) + 0.3)) return null;
    const label = labels.add(text, p, options);
    if (label && marker) {
      const end = { x: Math.max(label.x, Math.min(p.x, label.x + label.width - 1)), y: label.y, z: p.z };
      line(p, end, theme.muted, ".");
      put(p.x, p.y, p.z - 0.08, "+", theme.accent);
    }
    return label;
  };
  const transform = (p, angles, offset = [0, 0, 0]) => rotate(p, ...angles).map((v, i) => v + offset[i]);
  const coord = (v) => String(Math.round(v * 10) / 10);
  const sphere = () =>
    surface("sphere", 32, 16, (u, v) => {
      const a = u * Math.PI * 2,
        b = v * Math.PI;
      const r = 1 + 0.035 * Math.cos(a * 12) * Math.sin(b * 8);
      return [
        r * Math.sin(b) * Math.cos(a),
        r * Math.cos(b),
        r * Math.sin(b) * Math.sin(a),
      ];
    });
  if (id === "axes3d") {
    const angles = [0.5, 0.65 + time * 0.17, 0.08];
    const view = (p) => project(rotate(p, ...angles));
    for (let k = -4; k <= 4; k++) {
      line(view([k / 2, 0, -2]), view([k / 2, 0, 2]), theme.muted, ".");
      line(view([-2, 0, k / 2]), view([2, 0, k / 2]), theme.muted, ".");
    }
    const origin = view([0, 0, 0]);
    const endpoints = [];
    for (let axis = 0; axis < 3; axis++) {
      const positive = [0, 0, 0], negative = [0, 0, 0];
      positive[axis] = 2.4; negative[axis] = -2.4;
      const end = view(positive);
      line(view(negative), origin, theme.muted, ".");
      line(origin, end, theme.foreground);
      for (const tick of [-2, -1, 1, 2]) {
        const point = [0, 0, 0]; point[axis] = tick;
        const p = view(point); put(p.x, p.y, p.z - 0.02, "+", theme.foreground);
      }
      endpoints.push(end);
    }
    ["X", "Y", "Z"].forEach((name, i) => annotate(endpoints[i], name, { kind: "axis", data: { axis: name } }));
    annotate(origin, "(0,0,0)", { side: "above", kind: "origin" });
    for (let i = 0; i < 6 && labels.labels.filter((l) => l.kind === "point").length < 3; i++) {
      const clock = time + i * 1.37;
      const age = ((clock % 8) + 8) % 8;
      if (age < 0.6 || age > 5.8) continue;
      const epoch = Math.floor(clock / 8), seed = epoch * 197 + i * 53;
      const position = [0, 1, 2].map((j) => Math.round((hash(seed + j * 19 + 7) * 3.6 - 1.8) * 2) / 2);
      const name = "P" + String(epoch * 6 + i).padStart(2, "0");
      const p = view(position);
      annotate(p, `${name} (${position.map(coord).join(",")})`, { kind: "point", data: { id: name, position, age } });
    }
  } else if (id === "cube3d") {
    const model = cube(), angles = [time * 0.37, time * 0.61, time * 0.13];
    const result = draw(model, angles, [0, 0, 0], 1.7);
    const nearest = result.projected.map((p, i) => ({ p, i })).sort((a, b) => a.p.z - b.p.z);
    for (const { p, i } of nearest.slice(0, 3))
      annotate(p, `V${i} (${model.vertices[i].map((v) => coord(v * 1.7)).join(",")})`, { occlude: true, kind: "vertex", data: { vertex: i } });
    annotate(project([0, -2.1, 0]), `RY ${Math.round(time * 0.61 * 180 / Math.PI) % 360}deg`, { marker: false, kind: "rotation" });
  } else if (id === "torus3d") {
    const angles = [0.6 + time * 0.3, time * 0.4, 0.25];
    const torusPoint = (u, v) => {
      const a = u * Math.PI * 2, b = v * Math.PI * 2;
      return [(1.7 + 0.62 * Math.cos(b)) * Math.cos(a), 0.62 * Math.sin(b), (1.7 + 0.62 * Math.cos(b)) * Math.sin(a)];
    };
    draw(
      surface("torus", 44, 20, torusPoint), angles,
    );
    for (let i = 0; i < 16 && labels.labels.length < 3; i++) {
      const u = ((i % 8) / 8 + time * 0.025) % 1, v = Math.floor(i / 8) * 0.5;
      annotate(project(transform(torusPoint(u, v), angles)), `u=${u.toFixed(2)} v=${v.toFixed(2)}`, { occlude: true, kind: "surface", data: { u, v } });
    }
    annotate(project([0, -2, 0]), "R=1.70 r=0.62", { marker: false, kind: "radius" });
  } else if (id === "sphere3d") {
    const angles = [0.25, time * 0.5, 0.1], radius = 2.1;
    draw(sphere(), angles, [0, 0, 0], radius);
    const visible = cities.map(([city, latitude, longitude]) => {
      const lat = latitude * Math.PI / 180, lon = longitude * Math.PI / 180;
      const normal = rotate([Math.cos(lat) * Math.sin(lon), Math.sin(lat), -Math.cos(lat) * Math.cos(lon)], ...angles);
      return { city, latitude, longitude, normal };
    }).filter((c) => c.normal[2] < -radius / 7 - 0.03).sort((a, b) => a.normal[2] - b.normal[2]);
    for (const city of visible) {
      if (labels.labels.length >= 5) break;
      annotate(project(city.normal.map((v) => v * (radius + 0.1))), city.city, { occlude: true, kind: "city", data: city });
    }
  }
  else if (id === "wave3d") {
    const vertices = [],
      faces = [],
      n = 24;
    for (let y = 0; y <= n; y++)
      for (let x = 0; x <= n; x++) {
        const px = (x / n - 0.5) * 6,
          pz = (y / n - 0.5) * 6;
        vertices.push([
          px,
          Math.sin(px * 1.8 + time) * 0.35 +
            Math.cos(pz * 1.5 + time * 0.7) * 0.35,
          pz,
        ]);
      }
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = x + y * (n + 1);
        faces.push([a, a + 1, a + n + 2], [a, a + n + 2, a + n + 1]);
      }
    const angles = [0.5, time * 0.09, 0], offset = [0, -0.1, 1];
    draw({ vertices, faces }, angles, offset);
    for (let i = 0; i < 3; i++) {
      const x = -1.8 + i * 1.8, z = -1.5 + i * 1.4;
      const y = Math.sin(x * 1.8 + time) * 0.35 + Math.cos(z * 1.5 + time * 0.7) * 0.35;
      annotate(project(transform([x, y, z], angles, offset)), `h${i}=${y.toFixed(2)}`, { kind: "height", data: { position: [x, y, z] } });
    }
  } else if (id === "city3d") {
    const base = cube();
    const rooftops = [];
    for (let z = -2; z <= 2; z++)
      for (let x = -2; x <= 2; x++) {
        const height = 0.3 + ((x * 13 + z * 23 + 127) % 11) / 8;
        const mesh = {
          ...base,
          vertices: base.vertices.map(([a, b, c]) => [
            a * 0.32,
            b * height,
            c * 0.32,
          ]),
        };
        const pos = rotate(
          [x * 0.85, height - 1, z * 0.85],
          0.4,
          time * 0.17,
          0,
        );
        const result = draw(mesh, [0.4, time * 0.17, 0], pos, 0.8);
        const p = result.projected.filter((p) => p.x >= 0 && p.y >= 0 && p.x < w && p.y < h)
          .sort((a, b) => a.z - b.z)[0];
        if (p) rooftops.push({ p, id: (z + 2) * 5 + x + 3, height: height * 1.6 });
      }
    for (const roof of rooftops.sort((a, b) => a.p.z - b.p.z)) {
      if (labels.labels.length >= 4) break;
      annotate(roof.p, `T${String(roof.id).padStart(2, "0")} h=${roof.height.toFixed(2)}`, { occlude: true, kind: "building", data: roof });
    }
  } else if (id === "orbit3d") {
    draw(sphere(), [0, time * 0.15, 0], [0, 0, 0.4], 1.2);
    const bodies = [];
    for (let i = 0; i < 5; i++) {
      const a = time * (0.3 + i * 0.05) + i * Math.PI * 0.4;
      const center = [Math.cos(a) * 2.8, Math.sin(a * 0.7) * 0.8, Math.sin(a) * 2.3];
      const radius = 0.3 + i * 0.045;
      draw(
        sphere(),
        [time * 0.4, 0, 0],
        center, radius,
      );
      bodies.push({ p: project([center[0], center[1], center[2] - radius - 0.05]), id: i + 1, center });
    }
    annotate(project([0, 0, -0.85]), "CORE", { kind: "core" });
    for (const body of bodies.sort((a, b) => a.p.z - b.p.z)) {
      if (labels.labels.length >= 4) break;
      const distance = Math.hypot(body.center[0], body.center[1], body.center[2] - 0.4);
      annotate(body.p, `B${body.id} d=${distance.toFixed(2)}`, { occlude: true, kind: "body", data: { id: body.id, distance } });
    }
  } else {
    const v = [];
    const fourth = [];
    for (let i = 0; i < 16; i++) {
      const p = Array.from({ length: 4 }, (_, j) => ((i >> j) & 1 ? 1 : -1)),
        a = time * 0.4,
        b = time * 0.31;
      [p[0], p[3]] = [
        p[0] * Math.cos(a) - p[3] * Math.sin(a),
        p[0] * Math.sin(a) + p[3] * Math.cos(a),
      ];
      [p[1], p[2]] = [
        p[1] * Math.cos(b) - p[2] * Math.sin(b),
        p[1] * Math.sin(b) + p[2] * Math.cos(b),
      ];
      fourth.push(p[3]);
      v.push(
        project(
          rotate(
            p.slice(0, 3).map((x) => (x * 2.5) / (3 - p[3])),
            0.3,
            time * 0.15,
            0.1,
          ),
        ),
      );
    }
    for (let i = 0; i < 16; i++)
      for (let bit = 0; bit < 4; bit++) {
        const j = i ^ (1 << bit);
        if (j > i)
          line(v[i], v[j], bit === 3 ? theme.accent : theme.foreground);
      }
    for (const { p, i } of v.map((p, i) => ({ p, i })).sort((a, b) => a.p.z - b.p.z)) {
      if (labels.labels.length >= 4) break;
      annotate(p, `V${String(i).padStart(2, "0")} w=${fourth[i].toFixed(2)}`, { kind: "vertex4d", data: { vertex: i, w: fourth[i] } });
    }
  }
  return labels.compose((x, y) => {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      i = ix + iy * w;
    return ix >= 0 && iy >= 0 && ix < w && iy < h
      ? { c: chars[i], color: colors[i] }
      : { c: " ", color: theme.foreground };
  });
}
