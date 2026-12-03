export const rules = [
  {
    id: "life",
    name: "Conway's Life",
    rule: "B3/S23",
    kind: "life",
    note: "Gliders, oscillators and glider guns.",
  },
  {
    id: "highlife",
    name: "HighLife",
    rule: "B36/S23",
    kind: "life",
    note: "Life with an extra birth condition.",
  },
  {
    id: "seeds",
    name: "Seeds",
    rule: "B2/S",
    kind: "life",
    note: "Every live cell dies; sparks propagate.",
  },
  {
    id: "daynight",
    name: "Day & Night",
    rule: "B3678/S34678",
    kind: "life",
    note: "Dense, symmetric structures.",
  },
  {
    id: "lifewithoutdeath",
    name: "Life without death",
    rule: "B3/S012345678",
    kind: "life",
    note: "Live cells persist and grow.",
  },
  {
    id: "replicator",
    name: "Replicator",
    rule: "B1357/S1357",
    kind: "life",
    note: "Odd-neighbor replication.",
  },
  {
    id: "coral",
    name: "Coral",
    rule: "B3/S45678",
    kind: "life",
    note: "Slow coral-like growth.",
  },
  {
    id: "brian",
    name: "Brian's Brain",
    rule: "B2/S/C3",
    kind: "life",
    note: "Firing, refractory and resting states.",
  },
  {
    id: "starwars",
    name: "Star Wars",
    rule: "B2/S345/C4",
    kind: "life",
    note: "Four-state fading waves.",
  },
  {
    id: "wireworld",
    name: "Wireworld",
    rule: "Wireworld",
    kind: "wire",
    note: "Copper, electron heads and tails.",
  },
  ...[30, 90, 110].map((number) => ({
    id: `rule${number}`,
    name: `Rule ${number}`,
    rule: String(number),
    number,
    kind: "elementary",
    note: "One-dimensional automaton; time grows down.",
  })),
  {
    id: "ant",
    name: "Langton's ant",
    rule: "RL",
    kind: "ant",
    note: "An ant turns and flips the cells it visits.",
  },
];
export function parseRule(input) {
  const preset = rules.find((r) => r.id === input || r.rule === input);
  if (preset && preset.kind !== "life") return { ...preset };
  const value = preset?.rule ?? String(input).toUpperCase();
  const m = /^B([0-8]*)\/S([0-8]*)(?:\/(?:C)?(\d+))?$/.exec(value);
  if (!m)
    throw new Error("Use B3/S23 or B2/S/C3. Neighbor counts must be 0-8.");
  if (m[1].includes("0"))
    throw new Error(
      "B0 would create infinitely many cells in this sparse world. Use a rule without B0.",
    );
  const states = m[3] ? Number(m[3]) : 2;
  if (states < 2 || states > 32)
    throw new Error("The number of states must be between 2 and 32.");
  return {
    ...preset,
    kind: "life",
    rule: value,
    birth: new Set([...m[1]].map(Number)),
    survival: new Set([...m[2]].map(Number)),
    states,
  };
}
export function parseRLEDocument(text) {
  const source = String(text).replace(/\r/g, "");
  if (source.length > 500000)
    throw new Error("Choose an RLE file smaller than 500 KB.");
  const lines = source.split("\n"),
    header = lines.find((line) => /^\s*x\s*=/.test(line));
  const declared = header?.match(/rule\s*=\s*(.+)$/i)?.[1].trim();
  let rule = null;
  if (declared) {
    const parsed = parseRule(declared === "WireWorld" ? "wireworld" : declared);
    rule = parsed.id ?? parsed.rule;
  }
  const body = lines
    .filter((line) => !line.trim().startsWith("#") && !/^\s*x\s*=/.test(line))
    .join("")
    .replace(/\s/g, "");
  const cells = [];
  let x = 0,
    y = 0,
    count = "",
    prefix = "";
  for (const c of body) {
    if (/\d/.test(c)) {
      count += c;
      if (count.length > 7) throw new Error("RLE count is too large.");
      continue;
    }
    if (c >= "p" && c <= "y") {
      prefix = c;
      continue;
    }
    const n = Number(count || 1);
    count = "";
    if (!Number.isSafeInteger(n) || n < 1 || n > 1000000)
      throw new Error("RLE run is too large.");
    if (c === "!") {
      if (prefix) throw new Error("Invalid RLE state.");
      break;
    }
    if (c === "$") {
      y += n;
      x = 0;
      continue;
    }
    if (c === "b" || c === ".") {
      x += n;
      continue;
    }
    let state = c === "o" ? 1 : c >= "A" && c <= "X" ? c.charCodeAt(0) - 64 : 0;
    if (!state)
      throw new Error("RLE accepts counts, b/o, A-X states, $, and !.");
    if (prefix) {
      state += (prefix.charCodeAt(0) - 111) * 24;
      prefix = "";
    }
    if (state > 31) throw new Error("This engine supports cell states 0-31.");
    if (cells.length + n > 60000)
      throw new Error("Pattern exceeds 60,000 cells.");
    for (let i = 0; i < n; i++) cells.push([x++, y, state]);
    if (x > 1e9 || y > 1e9)
      throw new Error("Pattern coordinates are too large.");
  }
  if (count || prefix) throw new Error("Incomplete RLE data.");
  return {
    cells,
    rule,
    name:
      lines
        .find((l) => /^#N\s/.test(l))
        ?.slice(3)
        .trim() ?? "Imported RLE",
    comments: lines
      .filter((l) => /^#C\s/.test(l))
      .map((l) => l.slice(3))
      .join("\n"),
  };
}
export function parseRLE(text) {
  return parseRLEDocument(text).cells;
}
const shape = (id, name, group, rows) => ({
  id,
  name,
  group,
  cells: rows.flatMap((row, y) =>
    [...row].flatMap((c, x) => (c === "O" ? [[x, y, 1]] : [])),
  ),
});
const gun = [
  [24, 0],
  [22, 1],
  [24, 1],
  [12, 2],
  [13, 2],
  [20, 2],
  [21, 2],
  [34, 2],
  [35, 2],
  [11, 3],
  [15, 3],
  [20, 3],
  [21, 3],
  [34, 3],
  [35, 3],
  [0, 4],
  [1, 4],
  [10, 4],
  [16, 4],
  [20, 4],
  [21, 4],
  [0, 5],
  [1, 5],
  [10, 5],
  [14, 5],
  [16, 5],
  [17, 5],
  [22, 5],
  [24, 5],
  [10, 6],
  [16, 6],
  [24, 6],
  [11, 7],
  [15, 7],
  [12, 8],
  [13, 8],
].map(([x, y]) => [x, y, 1]);
export const patterns = [
  shape("glider", "Glider", "Spaceships", [".O.", "..O", "OOO"]),
  shape("lwss", "Lightweight spaceship", "Spaceships", [
    ".O..O",
    "O....",
    "O...O",
    "OOOO.",
  ]),
  shape("blinker", "Blinker", "Oscillators", ["OOO"]),
  shape("toad", "Toad", "Oscillators", [".OOO", "OOO."]),
  shape("beacon", "Beacon", "Oscillators", ["OO..", "OO..", "..OO", "..OO"]),
  shape("pulsar", "Pulsar", "Oscillators", [
    "..OOO...OOO..",
    ".............",
    "O....O.O....O",
    "O....O.O....O",
    "O....O.O....O",
    "..OOO...OOO..",
    ".............",
    "..OOO...OOO..",
    "O....O.O....O",
    "O....O.O....O",
    "O....O.O....O",
    ".............",
    "..OOO...OOO..",
  ]),
  shape("pentadecathlon", "Pentadecathlon", "Oscillators", [
    "..O....O..",
    "OO.OOOO.OO",
    "..O....O..",
  ]),
  { id: "gun", name: "Gosper glider gun", group: "Emitters", cells: gun },
  shape("rpentomino", "R-pentomino", "Methuselahs", [".OO", "OO.", ".O."]),
  shape("acorn", "Acorn", "Methuselahs", [".O.....", "...O...", "OO..OOO"]),
  shape("diehard", "Diehard", "Methuselahs", [
    "......O.",
    "OO......",
    ".O...OOO",
  ]),
  shape("block", "Block", "Still lifes", ["OO", "OO"]),
  shape("beehive", "Beehive", "Still lifes", [".OO.", "O..O", ".OO."]),
  shape("loaf", "Loaf", "Still lifes", [".OO.", "O..O", ".O.O", "..O."]),
  shape("boat", "Boat", "Still lifes", ["OO.", "O.O", ".O."]),
  shape("cross", "Cross", "Seeds", [
    "..O..",
    "..O..",
    "OOOOO",
    "..O..",
    "..O..",
  ]),
  shape("ring", "Ring", "Seeds", [".OOO.", "O...O", "O...O", "O...O", ".OOO."]),
  shape("single", "Single cell", "Seeds", ["O"]),
  {
    id: "wire",
    name: "Wireworld circuit",
    group: "Circuits",
    cells: [
      ...Array.from({ length: 25 }, (_, x) => [
        x,
        0,
        x === 2 ? 2 : x === 1 ? 3 : 1,
      ]),
      ...Array.from({ length: 7 }, (_, y) => [24, y + 1, 1]),
      ...Array.from({ length: 24 }, (_, x) => [x, 7, 1]),
      ...Array.from({ length: 6 }, (_, y) => [0, y + 1, 1]),
    ],
  },
];
const key = (x, y) => `${x},${y}`;
const neighbors = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];
export class Automaton {
  constructor(
    rule = "life",
    { cellLimit = 60000, candidateLimit = 300000 } = {},
  ) {
    this.cells = new Map();
    this.cellLimit = cellLimit;
    this.candidateLimit = candidateLimit;
    this.generation = 0;
    this.ant = { x: 0, y: 0, direction: 0 };
    this.setRule(rule);
  }
  setRule(rule) {
    const next = parseRule(rule);
    this.rule = next;
    this.generation = 0;
    this.headY = null;
    for (const [id, c] of this.cells)
      if (c.state >= (next.states ?? 4)) this.cells.delete(id);
    return next;
  }
  get(x, y) {
    return this.cells.get(key(Math.floor(x), Math.floor(y)))?.state ?? 0;
  }
  set(x, y, state = 1) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y))
      throw new RangeError("Coordinates must be safe integers.");
    if (!Number.isInteger(state) || state < 0 || state > 31)
      throw new RangeError("Cell state must be 0-31.");
    const id = key(x, y);
    if (!state) this.cells.delete(id);
    else {
      if (!this.cells.has(id) && this.cells.size >= this.cellLimit)
        throw new Error(
          "Simulation cell limit reached. Clear cells or use a smaller seed.",
        );
      this.cells.set(id, { x, y, state });
    }
    return this;
  }
  clear() {
    this.cells.clear();
    this.generation = 0;
    this.headY = null;
    this.ant = { x: 0, y: 0, direction: 0 };
  }
  stamp(cells, x, y, { rotation = 0, flipX = false } = {}) {
    const transformed = cells.map(([cx, cy, s = 1]) => {
      if (flipX) cx = -cx;
      for (let r = 0; r < ((rotation % 4) + 4) % 4; r++) [cx, cy] = [-cy, cx];
      return [Math.floor(x) + cx, Math.floor(y) + cy, s];
    });
    if (this.cells.size + transformed.length > this.cellLimit)
      throw new Error("Pattern would exceed the simulation cell limit.");
    for (const [cx, cy, s] of transformed) this.set(cx, cy, s);
    if (this.rule.kind === "elementary") this.headY = null;
  }
  snapshot() {
    return {
      rule: this.rule.id ?? this.rule.rule,
      generation: this.generation,
      headY: this.headY,
      ant: { ...this.ant },
      cells: [...this.cells.values()].map((c) => [c.x, c.y, c.state]),
    };
  }
  restore(data) {
    const validated = new Automaton(data.rule, {
      cellLimit: this.cellLimit,
      candidateLimit: this.candidateLimit,
    });
    if (!Array.isArray(data.cells) || data.cells.length > this.cellLimit)
      throw new Error("Invalid simulation data.");
    for (const cell of data.cells) {
      if (
        !Array.isArray(cell) ||
        cell.length !== 3 ||
        !cell.every(Number.isFinite)
      )
        throw new Error("Invalid simulation cell.");
      validated.set(...cell);
    }
    this.cells = validated.cells;
    this.rule = validated.rule;
    this.generation =
      Number.isSafeInteger(data.generation) && data.generation >= 0
        ? data.generation
        : 0;
    this.headY = Number.isSafeInteger(data.headY) ? data.headY : null;
    this.ant =
      data.ant &&
      Number.isSafeInteger(data.ant.x) &&
      Number.isSafeInteger(data.ant.y) &&
      Number.isInteger(data.ant.direction)
        ? {
            x: data.ant.x,
            y: data.ant.y,
            direction: ((data.ant.direction % 4) + 4) % 4,
          }
        : { x: 0, y: 0, direction: 0 };
  }
  step() {
    const rule = this.rule;
    if (rule.kind === "ant") {
      const { x, y } = this.ant,
        state = this.get(x, y);
      this.ant.direction = (this.ant.direction + (state ? 3 : 1)) % 4;
      this.set(x, y, state ? 0 : 1);
      const [dx, dy] = [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ][this.ant.direction];
      this.ant.x += dx;
      this.ant.y += dy;
      this.generation++;
      return;
    }
    if (rule.kind === "elementary") {
      if (!this.cells.size) this.set(0, 0, 1);
      const y =
        this.headY ?? Math.max(...[...this.cells.values()].map((c) => c.y));
      const row = [...this.cells.values()].filter((c) => c.y === y);
      if (!row.length) {
        this.generation++;
        return;
      }
      // These elementary presets have a quiescent zero background. Only the
      // three positions influenced by a live cell can change, even across huge gaps.
      const candidates = new Set();
      for (const cell of row) {
        candidates.add(cell.x - 1);
        candidates.add(cell.x);
        candidates.add(cell.x + 1);
        if (candidates.size > this.candidateLimit)
          throw new Error("Simulation candidate limit reached.");
      }
      const add = [];
      for (const x of candidates) {
        const bits =
          (this.get(x - 1, y) ? 4 : 0) +
          (this.get(x, y) ? 2 : 0) +
          (this.get(x + 1, y) ? 1 : 0);
        if ((rule.number >> bits) & 1) add.push([x, y + 1, 1]);
      }
      if (add.length + this.cells.size > this.cellLimit)
        throw new Error(
          "Simulation cell limit reached. Clear cells to continue.",
        );
      for (const p of add) this.set(...p);
      this.headY = y + 1;
      this.generation++;
      return;
    }
    const counts = new Map();
    for (const c of this.cells.values()) {
      if (!counts.has(key(c.x, c.y)))
        counts.set(key(c.x, c.y), { x: c.x, y: c.y, n: 0 });
      const active = rule.kind === "wire" ? c.state === 2 : c.state === 1;
      if (!active) continue;
      for (const [dx, dy] of neighbors) {
        const x = c.x + dx,
          y = c.y + dy,
          id = key(x, y),
          entry = counts.get(id);
        if (entry) entry.n++;
        else counts.set(id, { x, y, n: 1 });
      }
      if (counts.size > this.candidateLimit)
        throw new Error(
          "Simulation is too large for an interactive step. Clear part of the world.",
        );
    }
    const next = new Map();
    for (const [id, { x, y, n }] of counts) {
      const old = this.cells.get(id)?.state ?? 0;
      let state = 0;
      if (rule.kind === "wire") {
        if (old === 2) state = 3;
        else if (old === 3) state = 1;
        else if (old === 1) state = n === 1 || n === 2 ? 2 : 1;
      } else if (old === 1)
        state = rule.survival.has(n) ? 1 : rule.states > 2 ? 2 : 0;
      else if (old > 1) state = old + 1 < rule.states ? old + 1 : 0;
      else state = rule.birth.has(n) ? 1 : 0;
      if (state) next.set(id, { x, y, state });
    }
    if (next.size > this.cellLimit)
      throw new Error(
        "Simulation cell limit reached. Clear cells or choose another rule.",
      );
    this.cells = next;
    this.generation++;
  }
}
