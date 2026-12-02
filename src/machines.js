import { patterns } from "./automata.js";
const ring = (w, h, ox = 0, oy = 0) => {
  const points = [
      [2, 0],
      [w - 3, 0],
      [w - 1, 2],
      [w - 1, h - 3],
      [w - 3, h - 1],
      [2, h - 1],
      [0, h - 3],
      [0, 2],
    ],
    cells = new Map();
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length],
      n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let t = 0; t < n; t++) {
      const x = ox + a[0] + ((b[0] - a[0]) * t) / n,
        y = oy + a[1] + ((b[1] - a[1]) * t) / n;
      cells.set(`${x},${y}`, [x, y, 1]);
    }
  }
  cells.set(`${ox + 4},${oy}`, [ox + 4, oy, 2]);
  cells.set(`${ox + 3},${oy}`, [ox + 3, oy, 3]);
  return [...cells.values()];
};
const pattern = (id) => patterns.find((p) => p.id === id).cells;
export const machines = [
  {
    id: "wire-clock",
    name: "Wireworld clock",
    rule: "wireworld",
    note: "An electron circles the loop every 68 generations.",
    cells: ring(28, 12),
  },
  {
    id: "wire-clocks",
    name: "Two clock periods",
    rule: "wireworld",
    note: "68- and 44-generation loops drift in and out of phase.",
    cells: [...ring(28, 12), ...ring(20, 8, 36, 2)],
  },
  {
    id: "wire-fanout",
    name: "Signal fan-out",
    rule: "wireworld",
    note: "A moving head reaches a junction and propagates down two branches.",
    cells: [
      ...Array.from({ length: 35 }, (_, x) => [
        x,
        0,
        x === 2 ? 2 : x === 1 ? 3 : 1,
      ]),
      ...Array.from({ length: 10 }, (_, y) => [17, y + 1, 1]),
    ],
  },
  {
    id: "life-clocks",
    name: "Life oscillator bank",
    rule: "life",
    note: "Blinker, pulsar and pentadecathlon: period 2, 3 and 15 clocks in B3/S23.",
    cells: [
      ...pattern("blinker"),
      ...pattern("pulsar").map(([x, y, s]) => [x + 12, y, s]),
      ...pattern("pentadecathlon").map(([x, y, s]) => [x + 38, y + 4, s]),
    ],
  },
  {
    id: "life-collision",
    name: "Glider collision",
    rule: "life",
    note: "Opposing gliders meet and annihilate. Step to trace the collision.",
    cells: [
      ...pattern("glider"),
      ...pattern("glider").map(([x, y, s]) => [22 - x, 22 - y, s]),
    ],
  },
  {
    id: "life-gun",
    name: "Glider signal source",
    rule: "life",
    note: "The Gosper gun emits a repeating glider stream: a source for Life signal circuits.",
    cells: pattern("gun"),
  },
];
export const machineReferences = [
  {
    name: "Rendell Turing machine",
    rule: "B3/S23",
    url: "https://rendell-attic.org/gol/tm.htm",
    requirement: "Large Life pattern; use a HashLife backend.",
  },
  {
    name: "Digital Life clock",
    rule: "B3/S23",
    url: "https://codegolf.stackexchange.com/questions/88783/build-a-digital-clock-in-conways-game-of-life",
    requirement: "Large Life pattern; use a HashLife backend.",
  },
  {
    name: "Wireworld computer",
    rule: "Wireworld",
    url: "https://www.quinapalus.com/wi-index.html",
    requirement: "Multistate circuitry; needs a larger worker engine.",
  },
  {
    name: "Quest for Tetris",
    rule: "B3/S23 via VarLife metapixels",
    url: "https://github.com/QuestForTetris/tetris-writeup",
    requirement: "Custom-rule CPU at one level, enormous Life expansion below.",
  },
  {
    name: "Golly pattern library",
    rule: "Many rules",
    url: "https://golly.sourceforge.io/",
    requirement: "Native / web simulation and machine collection.",
  },
];
