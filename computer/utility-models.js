const functions = {
  sin: [Math.sin, 1], cos: [Math.cos, 1], tan: [Math.tan, 1],
  asin: [Math.asin, 1], acos: [Math.acos, 1], atan: [Math.atan, 1],
  sqrt: [Math.sqrt, 1], abs: [Math.abs, 1], ln: [Math.log, 1], log: [Math.log10, 1],
  exp: [Math.exp, 1], floor: [Math.floor, 1], ceil: [Math.ceil, 1], round: [Math.round, 1],
  min: [Math.min, 2], max: [Math.max, 2], pow: [Math.pow, 2],
};

// Parse a small arithmetic language. No eval, property access or host JavaScript.
export function compileExpression(source, { variables = ["x"] } = {}) {
  if (typeof source !== "string" || source.length > 512) throw Error("Use an expression up to 512 characters.");
  const tokens = []; let offset = 0;
  while (offset < source.length) {
    const rest = source.slice(offset), token = /^(?:\s+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[a-z][a-z0-9_]*|[+*/%^(),-])/i.exec(rest)?.[0];
    if (!token) throw Error("Unexpected character at " + (offset + 1) + ".");
    offset += token.length; if (!/^\s/.test(token)) tokens.push(token.toLowerCase());
    if (tokens.length > 256) throw Error("Expression has too many terms.");
  }
  let i = 0;
  const parse = (minimum = 0, depth = 0) => {
    if (depth > 32) throw Error("Use fewer nested parentheses.");
    const token = tokens[i++]; let left;
    if (token === "+" || token === "-") { const right = parse(3, depth + 1); left = x => (token === "-" ? -1 : 1) * right(x); }
    else if (token === "(") { left = parse(0, depth + 1); if (tokens[i++] !== ")") throw Error("Missing closing parenthesis."); }
    else if (/^(?:\d|\.)/.test(token ?? "")) { const n = Number(token); if (!Number.isFinite(n)) throw Error("Number is too large."); left = () => n; }
    else if (["pi", "e"].includes(token)) left = () => token === "pi" ? Math.PI : Math.E;
    else if (variables.includes(token)) left = env => typeof env === "object" && env !== null ? env[token] : token === "x" ? env : 0;
    else if (functions[token]) {
      const [fn, count] = functions[token], args = [];
      if (tokens[i++] !== "(") throw Error("Use " + token + "(...).");
      for (let n = 0; n < count; n++) { if (n && tokens[i++] !== ",") throw Error(token + " needs " + count + " arguments."); args.push(parse(0, depth + 1)); }
      if (tokens[i++] !== ")") throw Error("Missing closing parenthesis for " + token + ".");
      left = x => fn(...args.map(arg => arg(x)));
    } else throw Error("Expected a number, x, pi or a function.");
    for (;;) {
      const op = tokens[i], priority = ({ "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 4 })[op];
      if (!priority || priority < minimum) break;
      i++; const a = left, b = parse(priority + (op === "^" ? 0 : 1), depth + 1);
      left = x => ({ "+": () => a(x) + b(x), "-": () => a(x) - b(x), "*": () => a(x) * b(x), "/": () => a(x) / b(x), "%": () => a(x) % b(x), "^": () => a(x) ** b(x) })[op]();
    }
    return left;
  };
  const expression = parse(); if (i !== tokens.length) throw Error("Unexpected term: " + tokens[i] + ". Use * for multiplication.");
  return x => expression(x ?? 0);
}
export function calculate(source) {
  if (/\bx\b/i.test(source)) throw Error("Use Graph for expressions with x.");
  const result = compileExpression(source)(); if (!Number.isFinite(result)) throw Error("Result is outside the real finite numbers.");
  return Number(result.toPrecision(12)).toString();
}
export function monthCells(year, month) {
  const first = new Date(year, month, 1, 12), start = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0, 12).getDate();
  return Array.from({ length: 42 }, (_, i) => i >= start && i < start + days ? i - start + 1 : null);
}
export function dateKey(year, month, day) { return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`; }
export function shiftMonth(data, step) {
  const next = new Date(data.year, data.month + step, 1, 12);
  if (next.getFullYear() < 1900 || next.getFullYear() > 2200) return;
  data.year = next.getFullYear(); data.month = next.getMonth(); data.day = Math.min(data.day, new Date(data.year, data.month + 1, 0).getDate());
}
