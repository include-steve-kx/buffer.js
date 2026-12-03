import { seedFiles } from "./examples.js";
export function normalizePath(path, cwd = "/Home") {
  if (typeof path !== "string" || /[\x00-\x1f]/.test(path) || path.length > 512) throw new Error("Invalid path.");
  const parts = (path.startsWith("/") ? [] : cwd.split("/").filter(Boolean));
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") { if (!parts.length) throw new Error("Path is outside the virtual root."); parts.pop(); }
    else parts.push(part);
  }
  return "/" + parts.join("/");
}
export const parentPath = path => path.slice(0, path.lastIndexOf("/")) || "/";
export const fileName = path => path.split("/").at(-1) || "/";

export class IndexedFiles {
  async load() {
    this.db = await new Promise((resolve, reject) => {
      const r = indexedDB.open("buffer-computer-v1", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("state");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error("Close older computer tabs to finish opening storage."));
    });
    this.db.onversionchange = () => this.db.close();
    return new Promise((resolve, reject) => {
      const r = this.db.transaction("state").objectStore("state").get("files");
      r.onsuccess = () => resolve(r.result ?? null); r.onerror = () => reject(r.error);
    });
  }
  save(entries) {
    return new Promise((resolve, reject) => {
      const t = this.db.transaction("state", "readwrite");
      t.objectStore("state").put(entries, "files");
      t.oncomplete = () => resolve(); t.onerror = t.onabort = () => reject(t.error ?? new Error("Could not save files."));
    });
  }
  close() { this.db?.close(); }
}
export class MemoryFiles {
  constructor(entries = null) { this.entries = entries; }
  async load() { return this.entries; }
  async save(entries) { this.entries = structuredClone(entries); }
  close() {}
}
export class VirtualFileSystem {
  constructor({ adapter = new IndexedFiles(), onChange = () => {} } = {}) {
    this.adapter = adapter; this.onChange = onChange; this.queue = Promise.resolve();
    this.ready = this.init();
  }
  async init() {
    const saved = await this.adapter.load();
    this.entries = this.validate(saved ?? seedFiles());
    if (!saved) await this.adapter.save([...this.entries]);
    return this;
  }
  validate(entries) {
    if (!Array.isArray(entries) || entries.length > 1000) throw new Error("At most 1,000 files and folders are supported.");
    const map = new Map(); let size = 0;
    for (const [path, entry] of entries) {
      if (normalizePath(path, "/") !== path || map.has(path) || !["dir", "file"].includes(entry?.type)) throw new Error("Invalid filesystem entry.");
      if (entry.type === "file" && typeof entry.content !== "string") throw new Error("File contents must be text.");
      size += new TextEncoder().encode(path + (entry.content ?? "")).length;
      map.set(path, { ...entry });
    }
    if (size > 2_000_000) throw new Error("The virtual disk is limited to 2 MB. Export or remove files first.");
    if (map.get("/")?.type !== "dir") throw new Error("Missing virtual root.");
    for (const path of map.keys()) if (path !== "/" && map.get(parentPath(path))?.type !== "dir") throw new Error("Missing parent folder: " + path);
    return map;
  }
  stat(path) { return this.entries.get(normalizePath(path)); }
  read(path) {
    const p = normalizePath(path), e = this.entries.get(p);
    if (!e) throw new Error("File not found: " + p);
    if (e.type !== "file") throw new Error("Is a folder: " + p);
    return e.content;
  }
  list(path) {
    const p = normalizePath(path);
    if (this.entries.get(p)?.type !== "dir") throw new Error("Folder not found: " + p);
    return [...this.entries].filter(([key]) => key !== p && parentPath(key) === p)
      .map(([path, e]) => ({ path, name: fileName(path), ...e }))
      .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1));
  }
  mutate(fn, change = null) {
    const action = this.queue.then(async () => {
      await this.ready;
      const next = new Map([...this.entries].map(([p, e]) => [p, { ...e }]));
      fn(next); this.validate([...next]);
      await this.adapter.save([...next]); this.entries = next; this.onChange(change);
    });
    this.queue = action.catch(() => {}); return action;
  }
  write(path, content, { append = false } = {}) {
    const p = normalizePath(path);
    return this.mutate(m => {
      if (m.get(p)?.type === "dir") throw new Error("Is a folder: " + p);
      if (m.get(parentPath(p))?.type !== "dir") throw new Error("Parent folder not found.");
      if (typeof content !== "string") throw new Error("File contents must be text.");
      m.set(p, { type: "file", content: (append ? m.get(p)?.content ?? "" : "") + content, modified: Date.now() });
    }, { type: "write", path: p });
  }
  writeBatch(writes) {
    if (!Array.isArray(writes) || writes.length > 32) throw new Error("At most 32 file writes per program batch.");
    const normalized = writes.map(({ path, text }) => ({ path: normalizePath(path), text }));
    return this.mutate(m => {
      for (const { path, text } of normalized) {
        if (m.get(parentPath(path))?.type !== "dir" || m.get(path)?.type === "dir") throw new Error("Invalid destination: " + path);
        if (typeof text !== "string" || text.length > 128_000) throw new Error("Program writes are limited to 128 KB per file.");
        m.set(path, { type: "file", content: text, modified: Date.now() });
      }
    }, { type: "writes", paths: normalized.map(w => w.path) });
  }
  mkdir(path) {
    const p = normalizePath(path);
    return this.mutate(m => {
      if (m.has(p)) throw new Error("Already exists: " + p);
      if (m.get(parentPath(p))?.type !== "dir") throw new Error("Parent folder not found.");
      m.set(p, { type: "dir" });
    });
  }
  remove(path, recursive = false) {
    const p = normalizePath(path);
    return this.mutate(m => {
      if (p === "/") throw new Error("Cannot remove the virtual root.");
      if (!m.has(p)) throw new Error("Not found: " + p);
      const children = [...m.keys()].filter(k => k.startsWith(p + "/"));
      if (children.length && !recursive) throw new Error("Folder is not empty. Use rm -r.");
      for (const k of [p, ...children]) m.delete(k);
    });
  }
  copy(from, to, move = false) {
    const a = normalizePath(from), b = normalizePath(to);
    return this.mutate(m => {
      if (!m.has(a)) throw new Error("Not found: " + a);
      if (a === "/" || b === a || b.startsWith(a + "/")) throw new Error("Choose a different destination.");
      if (m.has(b)) throw new Error("Already exists: " + b);
      if (m.get(parentPath(b))?.type !== "dir") throw new Error("Destination folder not found.");
      for (const [key, val] of [...m]) if (key === a || key.startsWith(a + "/")) {
        m.set(b + key.slice(a.length), { ...val }); if (move) m.delete(key);
      }
    }, { type: move ? "move" : "copy", from: a, to: b });
  }
  snapshot() { return [...this.entries].map(([p, e]) => [p, { ...e }]); }
  restore(entries) { const valid = this.validate(entries); return this.mutate(m => { m.clear(); for (const [p, e] of valid) m.set(p, e); }); }
  dispose() { this.adapter.close(); }
}
