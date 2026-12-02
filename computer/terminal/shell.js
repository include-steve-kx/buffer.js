import { normalizePath, parentPath, fileName } from "../filesystem.js";
export function tokenize(line) {
  const tokens = []; let word = "", started = false, quote = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && quote !== "'") { if (++i === line.length) throw new Error("Missing character after backslash."); word += line[i]; started = true; }
    else if (quote) { if (c === quote) quote = null; else word += c; }
    else if (c === '"' || c === "'") { quote = c; started = true; }
    else if (/\s/.test(c)) { if (started) tokens.push({ value: word }); word = ""; started = false; }
    else if (c === ">") { if (started) tokens.push({ value: word }); word = ""; started = false; const append = line[i + 1] === ">"; if (append) i++; tokens.push({ redirect: append ? ">>" : ">" }); }
    else if ("|;&".includes(c)) throw new Error("Pipes and command chaining are not supported. Run one command at a time.");
    else { word += c; started = true; }
  }
  if (quote) throw new Error("Unclosed quote.");
  if (started) tokens.push({ value: word });
  return tokens;
}
export class Shell {
  constructor(fs, services = {}) { this.fs = fs; this.services = services; this.cwd = fs.stat("/Home")?.type === "dir" ? "/Home" : "/"; this.history = []; this.output = []; }
  get output() { return this._output; }
  set output(lines) { this._output = lines; this.outputBase = 0; this.outputEpoch = (this.outputEpoch ?? 0) + 1; }
  print(text) {
    const lines = this.output.concat(String(text).replace(/\r/g, "").split("\n")), removed = Math.max(0, lines.length - 600);
    this._output = lines.slice(removed); this.outputBase += removed; this.services.changed?.();
  }
  complete(line) {
    const commands = ["help", "pwd", "ls", "cd", "mkdir", "touch", "cat", "echo", "cp", "mv", "rm", "clear", "open", "run", "ps", "kill"];
    const word = line.match(/[^\s]*$/)?.[0] ?? "";
    if (!line.includes(" ")) { const hits = commands.filter(c => c.startsWith(word)); return hits.length === 1 ? hits[0] + " " : line; }
    try {
      const slash = word.lastIndexOf("/"), dir = slash < 0 ? this.cwd : normalizePath(word.slice(0, slash + 1), this.cwd), prefix = word.slice(slash + 1);
      const hits = this.fs.list(dir).filter(e => e.name.startsWith(prefix));
      if (hits.length === 1) return line.slice(0, line.length - word.length) + word.slice(0, slash + 1) + hits[0].name.replace(/ /g, "\\ ") + (hits[0].type === "dir" ? "/" : " ");
    } catch {}
    return line;
  }
  async execute(line) {
    if (!line.trim()) return;
    this.history.push(line); this.history = this.history.slice(-100);
    this.print(`${this.cwd} $ ${line}`);
    try {
      let tokens = tokenize(line), redirect = null;
      const ri = tokens.findIndex(t => t.redirect);
      if (ri >= 0) {
        if (ri !== tokens.length - 2 || tokens.at(-1).value === undefined) throw new Error("Use: command > file (or >> to append).");
        redirect = { path: normalizePath(tokens.at(-1).value, this.cwd), append: tokens[ri].redirect === ">>" };
        tokens = tokens.slice(0, ri);
      }
      const [command, ...args] = tokens.map(t => t.value);
      const path = (i = 0, fallback) => normalizePath(args[i] ?? fallback ?? (() => { throw new Error("Missing path."); })(), this.cwd);
      const count = (n, usage) => { if (args.length !== n) throw new Error("Use: " + usage); };
      let out = "";
      switch (command) {
        case "help": out = "Files: pwd ls cd mkdir touch cat echo cp mv rm [-r]\nApps: open FILE|APP, run FILE.js, ps, kill JOB\nControls: clear, help, Ctrl+C, Up/Down history, Tab complete\nQuoted paths and > / >> redirection work. One command per line.\nAll files and programs stay inside this browser."; break;
        case "pwd": count(0, "pwd"); out = this.cwd; break;
        case "ls": if (args.length > 1) throw new Error("Use: ls [folder]"); out = this.fs.list(path(0, ".")).map(e => e.name + (e.type === "dir" ? "/" : "")).join("\n"); break;
        case "cd": if (args.length > 1) throw new Error("Use: cd [folder]"); { const p = path(0, this.fs.stat("/Home")?.type === "dir" ? "/Home" : "/"); this.fs.list(p); this.cwd = p; } break;
        case "mkdir": count(1, "mkdir folder"); await this.fs.mkdir(path()); break;
        case "touch": count(1, "touch file"); { const p = path(); if (!this.fs.stat(p)) await this.fs.write(p, ""); else if (this.fs.stat(p).type !== "file") throw new Error("Is a folder: " + p); } break;
        case "cat": count(1, "cat file"); out = this.fs.read(path()); break;
        case "echo": out = args.join(" "); break;
        case "cp": case "mv": count(2, command + " source destination"); { const a = path(), dest = path(1), b = this.fs.stat(dest)?.type === "dir" ? normalizePath(fileName(a), dest) : dest; await this.fs.copy(a, b, command === "mv"); } break;
        case "rm": { const recursive = args[0] === "-r"; count(recursive ? 2 : 1, "rm [-r] path"); const p = path(recursive ? 1 : 0); await this.fs.remove(p, recursive); if (this.cwd === p || this.cwd.startsWith(p + "/")) this.cwd = parentPath(p); } break;
        case "clear": count(0, "clear"); this.output = []; break;
        case "open": count(1, "open file-or-app"); await this.services.open?.(args[0], this.cwd); break;
        case "run": count(1, "run file.js"); { const p = path(); const job = await this.services.run?.(p, this); out = `Started job ${job.id}: ${p}`; } break;
        case "ps": out = this.services.jobs?.().map(j => `${j.id}  ${j.status.padEnd(10)} ${j.path}`).join("\n") || "No jobs."; break;
        case "kill": count(1, "kill job-id"); if (!this.services.kill?.(args[0])) throw new Error("No running job: " + args[0]); out = "Stopped job " + args[0]; break;
        default: throw new Error("Unknown command: " + (command ?? "") + ". Type help.");
      }
      if (redirect) await this.fs.write(redirect.path, out + (out ? "\n" : ""), { append: redirect.append });
      else if (out) this.print(out);
    } catch (e) { this.print("Error: " + e.message); }
    this.services.changed?.();
  }
}
