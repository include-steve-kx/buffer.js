import variant from "@jitl/quickjs-wasmfile-release-sync";
import wasmUrl from "@jitl/quickjs-wasmfile-release-sync/wasm?url";
import { newQuickJSWASMModuleFromVariant, newVariant } from "quickjs-emscripten-core";
import { normalizePath } from "../filesystem.js";

let vm, runtime, deadline = Infinity, outgoing = [], pending = false, timerSerial = 0, outgoingBytes = 0;
let timers = new Map(), files, cwd, windows = new Set(), stopped = false, flushTimer, pointerQueue = [];
const send = command => {
  outgoingBytes += JSON.stringify(command).length;
  if (outgoing.length >= 4096 || outgoingBytes > 512_000) throw new Error("Program produced too many drawing commands in one frame.");
  outgoing.push(command);
};
function fail(e) { if (stopped) return; stopped = true; clearInterval(flushTimer); for (const t of timers.values()) clearTimeout(t.handle); postMessage({ type: "error", message: `${e?.name ?? "Error"}: ${e?.message ?? String(e)}\n${e?.stack ?? ""}`.slice(0, 5000) }); }
function flush() {
  if (stopped || pending || !outgoing.length) return;
  const batch = outgoing; outgoing = []; outgoingBytes = 0; pending = true; postMessage({ type: "batch", commands: batch });
}
function evaluate(code, name = "program.js", options = {}) {
  deadline = performance.now() + 150;
  const result = vm.evalCode(code, name, options);
  if (result.error) { const error = vm.dump(result.error); result.error.dispose(); throw new Error((error.message ?? JSON.stringify(error)) + "\n" + (error.stack ?? "")); }
  result.value.dispose();
  const jobs = runtime.executePendingJobs(100);
  if (jobs.error) { const error = vm.dump(jobs.error); jobs.error.dispose(); throw new Error(error.message ?? String(error)); }
}
function finished() { if (!timers.size && !windows.size && !outgoing.length && !pointerQueue.length && !pending && !runtime.hasPendingJob() && !stopped) { stopped = true; clearInterval(flushTimer); vm.dispose(); runtime.dispose(); postMessage({ type: "done" }); close(); } }
function pointerEvent(data) { evaluate(`__pointer(${JSON.stringify(data.id)},${JSON.stringify(data.x)},${JSON.stringify(data.y)})`); flush(); }
function bridge(serialized) {
  if (serialized.length > 160_000) throw new Error("Program message is too large.");
  const c = JSON.parse(serialized);
  if (c.op === "readFile") { const p = normalizePath(c.path, cwd); if (!Object.hasOwn(files, p)) throw new Error("File not found: " + p); return files[p]; }
  if (c.op === "writeFile") { const p = normalizePath(c.path, cwd); if (typeof c.text !== "string" || c.text.length > 128_000) throw new Error("Program file writes are limited to 128 KB."); files[p] = c.text; send({ op: "writeFile", path: p, text: c.text }); return true; }
  if (c.op === "timer") {
    if (timers.size >= 64) throw new Error("At most 64 timers per program.");
    const id = ++timerSerial, repeat = c.repeat, delay = Math.max(32, Math.min(60_000, Number(c.delay) || 32));
    const fire = () => {
      if (stopped) return;
      if (pending) { timers.get(id).handle = setTimeout(fire, delay); return; }
      if (!repeat) timers.delete(id);
      try { evaluate(`__tick(${id})`); flush(); if (repeat && timers.has(id)) timers.get(id).handle = setTimeout(fire, delay); finished(); } catch (e) { fail(e); }
    };
    timers.set(id, { handle: setTimeout(fire, delay) }); return id;
  }
  if (c.op === "clearTimer") { const t = timers.get(c.id); if (t) clearTimeout(t.handle); timers.delete(c.id); return true; }
  if (c.op === "createWindow") { if (windows.size >= 6) throw new Error("At most six windows per program."); windows.add(c.id); }
  send(c); return true;
}

const bootstrap = `
const __call = value => JSON.parse(__bridge(JSON.stringify(value)));
const __timers = new Map(), __pointers = new Map();
let __windowId = 0;
globalThis.console = Object.freeze(Object.fromEntries(["log", "warn", "error"].map(level => [level, (...args) => __call({ op: "log", level, text: args.map(v => typeof v === "string" ? v : JSON.stringify(v)).join(" ").slice(0, 4096) })])));
globalThis.fs = Object.freeze({ readFile: path => __call({ op: "readFile", path }), writeFile: (path, text) => __call({ op: "writeFile", path, text: String(text) }) });
globalThis.setTimeout = (fn, delay) => { if (typeof fn !== "function") throw Error("Timer needs a function."); const id = __call({ op: "timer", delay, repeat: false }); __timers.set(id, { fn, repeat: false }); return id; };
globalThis.setInterval = (fn, delay) => { if (typeof fn !== "function") throw Error("Timer needs a function."); const id = __call({ op: "timer", delay, repeat: true }); __timers.set(id, { fn, repeat: true }); return id; };
globalThis.clearTimeout = globalThis.clearInterval = id => { __timers.delete(id); __call({ op: "clearTimer", id }); };
globalThis.__tick = id => { const t = __timers.get(id); if (t) { if (!t.repeat) __timers.delete(id); t.fn(); } };
globalThis.__pointer = (id, x, y) => __pointers.get(id)?.({ x, y });
globalThis.desktop = Object.freeze({
  createWindow(options = {}) {
    const id = ++__windowId;
    __call({ op: "createWindow", id, title: String(options.title || "Program"), width: options.width || 48, height: options.height || 18 });
    return Object.freeze({
      layer(name = "drawing") {
        return Object.freeze({
          set(x, y, cell) { if (typeof cell === "string") cell = { c: cell }; __call({ op: "set", id, layer: String(name), x, y, cell }); },
          clear() { __call({ op: "clear", id, layer: String(name) }); },
          writeText(x, y, text, style = {}) { __call({ op: "writeText", id, layer: String(name), x, y, text: String(text), style }); }
        });
      },
      onPointerDown(fn) { if (typeof fn !== "function") throw Error("Pointer handler needs a function."); __pointers.set(id, fn); }
    });
  }
});
`;

self.onmessage = async ({ data }) => {
  try {
    if (data.type === "files") { files = data.files; return; }
    if (data.type === "file-updates") { for (const [path, text] of data.files) files[path] = text; return; }
    if (data.type === "ack") { pending = false; flush(); if (!pending && pointerQueue.length) pointerEvent(pointerQueue.shift()); finished(); return; }
    if (data.type === "pointer") { if (!stopped) { if (pending) { if (pointerQueue.length >= 16) throw new Error("Program input queue is full."); pointerQueue.push(data); } else pointerEvent(data); } return; }
    if (data.type !== "start" || vm) return;
    files = data.files; cwd = data.cwd;
    const module = await newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmLocation: wasmUrl }));
    runtime = module.newRuntime(); runtime.setMemoryLimit(24 * 1024 * 1024); runtime.setMaxStackSize(512 * 1024);
    runtime.setInterruptHandler(() => performance.now() > deadline);
    runtime.setModuleLoader(name => { const p = normalizePath(name, cwd); if (!Object.hasOwn(files, p)) throw new Error("Module not found: " + p); return files[p]; }, (base, name) => normalizePath(name, base.slice(0, base.lastIndexOf("/")) || cwd));
    vm = runtime.newContext();
    const fn = vm.newFunction("__bridge", value => vm.newString(JSON.stringify(bridge(vm.getString(value)))));
    vm.setProp(vm.global, "__bridge", fn); fn.dispose();
    const palette = vm.newString(JSON.stringify(data.palette)); vm.setProp(vm.global, "__paletteJSON", palette); palette.dispose();
    evaluate("globalThis.palette = Object.freeze(JSON.parse(__paletteJSON));\n" + bootstrap, "desktop-api.js");
    flushTimer = setInterval(() => { try { if (!pending && runtime.hasPendingJob()) evaluate("void 0"); flush(); finished(); } catch (e) { fail(e); } }, 32);
    evaluate(data.code, data.path, { type: "module" });
    flush(); finished();
  } catch (e) { fail(e); }
};
