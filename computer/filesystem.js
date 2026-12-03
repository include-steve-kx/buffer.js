import { seedFiles } from "./examples.js";
import { fileTimestamp } from "./file-names.js";

export const diskLimits = Object.freeze({ entries: 4096, bytes: 8 * 1024 * 1024, path: 1024, name: 255 });
const encoder = new TextEncoder(), bytes = text => encoder.encode(text).length;
const names = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const uid = () => globalThis.crypto?.randomUUID?.() ?? "vfs-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
const clone = e => e && { ...e, ...(e.trash ? { trash: { ...e.trash } } : {}) };
const same = (a, b) => a === b || !!a && !!b && a.id === b.id && a.type === b.type && a.content === b.content && a.system === b.system && a.trashPath === b.trashPath && a.desktopId === b.desktopId && a.desktopPath === b.desktopPath && JSON.stringify(a.trash) === JSON.stringify(b.trash);
const inside = (path, root) => path === root || path.startsWith(root + "/");
const timestamp = value => Number.isFinite(value) && value >= 0 ? value : Date.now();

export class FileSystemError extends Error {
  constructor(code, message, details = {}) { super(message); this.name = "FileSystemError"; this.code = code; Object.assign(this, details); }
}
const fail = (code, message, details) => { throw new FileSystemError(code, message, details); };
export function normalizePath(path, cwd = "/Home") {
  if (typeof path !== "string" || typeof cwd !== "string" || /[\x00-\x1f\x7f]/.test(path + cwd) || path.length + cwd.length > 4096) throw new Error("Invalid path.");
  const parts = [];
  const walk = value => { for (const part of value.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") { if (!parts.length) throw new Error("Path is outside the virtual root."); parts.pop(); }
    else parts.push(part);
  } };
  if (!path.startsWith("/")) walk(cwd); walk(path);
  const result = "/" + parts.join("/");
  if (result.length > 2048) throw new Error("Path is too long.");
  return result;
}
export const parentPath = path => path.slice(0, path.lastIndexOf("/")) || "/";
export const fileName = path => path.split("/").at(-1) || "/";
export function validateName(name) {
  if (typeof name !== "string" || !name.trim() || name !== name.trim() || name === "." || name === ".." || /[\/\\\x00-\x1f\x7f]/.test(name)) fail("INVALID_NAME", "Use a name without slashes, control characters, or spaces at the ends.");
  if (bytes(name) > diskLimits.name) fail("INVALID_NAME", "Use a shorter name (up to 255 UTF-8 bytes).");
  return name;
}
export function splitName(name) {
  const extension = [".ascii.json", ".piece.json", ".shortcut.json"].find(ext => name.toLowerCase().endsWith(ext));
  const dot = extension ? name.length - extension.length : name.lastIndexOf(".");
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
}
export function uniqueName(name, exists, duplicate = false) {
  const [stem, ext] = splitName(name);
  let base = duplicate ? stem.replace(/ copy(?: \d+)?$/, "") : stem;
  for (let n = duplicate ? 1 : 2; n < 10000; n++) {
    const suffix = duplicate ? " copy" + (n === 1 ? "" : " " + n) : " " + n;
    let chars = Array.from(base);
    while (chars.length && bytes(chars.join("") + suffix + ext) > diskLimits.name) chars.pop();
    if (!chars.length) fail("INVALID_NAME", "Rename this item with a shorter extension before making a copy.");
    const candidate = chars.join("") + suffix + ext;
    if (!exists(candidate)) return candidate;
  }
  fail("EXISTS", "Too many items with this name. Choose a different name.");
}
function changes(before, after, detail = {}) {
  const oldIds = new Map([...before].map(([p, e]) => [e.id, p]));
  const moves = [];
  for (const [path, e] of after) if (oldIds.has(e.id) && oldIds.get(e.id) !== path) moves.push({ from: oldIds.get(e.id), to: path });
  moves.sort((a, b) => a.from.length - b.from.length);
  const roots = moves.filter((move, i) => !moves.slice(0, i).some(p => inside(move.from, p.from) && move.to === p.to + move.from.slice(p.from.length)));
  return { ...detail, moves: roots,
    removed: [...before.keys()].filter(p => !after.has(p)),
    paths: [...after].filter(([p, e]) => !same(before.get(p), e) || before.get(p)?.version !== e.version).map(([p]) => p) };
}
function conflict(path, entry, extra = {}) {
  return { to: path, existingType: entry?.type, id: entry?.id ?? null, version: entry?.version ?? null, ...extra };
}
function collisionError(conflicts, targets) {
  fail("EXISTS", conflicts.length === 1 ? "An item named " + fileName(conflicts[0].to) + " already exists here." : conflicts.length + " items already exist in this location.", { conflicts, targets });
}
function topPaths(paths) { return [...new Set(paths)].sort((a, b) => a.length - b.length).filter((p, i, all) => !all.slice(0, i).some(parent => inside(p, parent))); }
function trashName(original, deletedAt, used) {
  if (!used.has(original)) return original;
  let [stem, ext] = splitName(original);
  if (bytes(ext) > 64) { stem = original; ext = ""; }
  const suffix = " (deleted " + fileTimestamp(deletedAt) + ")";
  const chars = Array.from(stem);
  while (bytes(chars.join("") + suffix + ext) > diskLimits.name) chars.pop();
  const candidate = chars.join("") + suffix + ext;
  return used.has(candidate) ? uniqueName(candidate, name => used.has(name)) : candidate;
}

export class IndexedFiles {
  async load() {
    if (!this.db) this.db = await new Promise((resolve, reject) => {
      let canceled = false; const r = indexedDB.open("buffer-computer-v1", 3);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("state")) r.result.createObjectStore("state"); };
      r.onsuccess = () => { if (canceled) r.result.close(); else resolve(r.result); }; r.onerror = () => reject(r.error);
      r.onblocked = () => { canceled = true; reject(new Error("Close older computer tabs to open storage.")); };
    });
    this.db.onversionchange = () => { this.db.close(); this.db = null; };
    return new Promise((resolve, reject) => {
      const t = this.db.transaction("state"), r = t.objectStore("state").get("files");
      r.onsuccess = () => resolve(r.result ?? null); r.onerror = () => reject(r.error);
    });
  }
  commit(update) {
    if (!this.db) return Promise.reject(new Error("Storage changed. Reload this computer before saving again."));
    return new Promise((resolve, reject) => {
      let output, error;
      const t = this.db.transaction("state", "readwrite"), store = t.objectStore("state"), r = store.get("files");
      r.onsuccess = () => { try { output = update(r.result ?? null); store.put(output.entries, "files"); } catch (e) { error = e; t.abort(); } };
      t.oncomplete = () => resolve(output);
      t.onerror = t.onabort = () => reject(error ?? t.error ?? new Error("Could not save files. Storage may be full."));
    });
  }
  save(entries) { return this.commit(() => ({ entries })); }
  close() { this.db?.close(); this.db = null; }
}
export class MemoryFiles {
  constructor(entries = null) { this.entries = entries; this.queue = Promise.resolve(); }
  async load() { return structuredClone(this.entries); }
  async save(entries) { this.entries = structuredClone(entries); }
  commit(update) {
    const action = this.queue.then(async () => { const output = update(structuredClone(this.entries)); await this.save(output.entries); return output; });
    this.queue = action.catch(() => {}); return action;
  }
  close() {}
}

export class VirtualFileSystem {
  constructor({ adapter = new IndexedFiles(), onChange = () => {} } = {}) {
    this.adapter = adapter; this.onChange = onChange; this.queue = Promise.resolve(); this.undoStack = []; this.redoStack = [];
    this.listCache = new Map(); this.revision = 0; this.disposed = false;
    this.ready = this.init();
    if (adapter instanceof IndexedFiles && typeof BroadcastChannel !== "undefined") {
      this.channel = new BroadcastChannel("buffer-computer-files-v3");
      this.channel.onmessage = () => this.refresh().catch(() => {});
    }
  }
  async init() {
    const loaded = await this.adapter.load();
    const build = saved => ({ entries: [...this.validate(saved ?? seedFiles())] });
    const output = this.adapter.commit ? await this.adapter.commit(build) : build(loaded);
    if (!this.adapter.commit) await this.adapter.save(output.entries);
    this.publish(this.validate(output.entries)); return this;
  }
  validate(entries) {
    if (!Array.isArray(entries) || entries.length > diskLimits.entries) fail("QUOTA", "The virtual disk supports up to 4,096 files and folders.");
    const map = new Map(), ids = new Set();
    for (const pair of entries) {
      if (!Array.isArray(pair) || pair.length !== 2) fail("INVALID_DATA", "Invalid filesystem entry.");
      const [path, raw] = pair;
      if (typeof path !== "string" || normalizePath(path, "/") !== path || map.has(path) || !["dir", "file"].includes(raw?.type)) fail("INVALID_DATA", "Invalid filesystem entry: " + path);
      if (raw.type === "file" && typeof raw.content !== "string") fail("INVALID_DATA", "File contents must be text.");
      const id = raw.id ?? uid();
      if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(id) || ids.has(id)) fail("INVALID_DATA", "Duplicate or invalid file identity.");
      ids.add(id);
      const modified = timestamp(raw.modified), created = timestamp(raw.created ?? raw.modified);
      const entry = { type: raw.type, id, created, modified, version: Number.isSafeInteger(raw.version) && raw.version > 0 ? raw.version : 1 };
      if (raw.type === "file") { entry.content = raw.content; entry.size = bytes(raw.content); }
      if (raw.system) { if (!["root", "trash"].includes(raw.system)) fail("INVALID_DATA", "Unknown system folder."); entry.system = raw.system; }
      if (raw.trashPath) entry.trashPath = raw.trashPath;
      if (raw.desktopId !== undefined) entry.desktopId = raw.desktopId;
      if (raw.desktopPath !== undefined) entry.desktopPath = raw.desktopPath;
      if (raw.trash) {
        if (typeof raw.trash.originalPath !== "string" || normalizePath(raw.trash.originalPath, "/") !== raw.trash.originalPath || raw.trash.originalPath === "/" || !Number.isFinite(raw.trash.deletedAt)) fail("INVALID_DATA", "Invalid Trash metadata.");
        entry.trash = { originalPath: raw.trash.originalPath, deletedAt: raw.trash.deletedAt };
        if (raw.trash.name !== undefined) {
          if (typeof raw.trash.name !== "string" || !raw.trash.name || /[\/\x00-\x1f\x7f]/.test(raw.trash.name) || raw.trash.name.length > 2048) fail("INVALID_DATA", "Invalid Trash display name.");
          entry.trash.name = raw.trash.name;
        }
      }
      map.set(path, entry);
    }
    if (map.get("/")?.type !== "dir") fail("INVALID_DATA", "Missing virtual root.");
    let trash = map.get("/").trashPath;
    if (!trash) {
      trash = "/.Trash"; let n = 2; while (map.has(trash)) trash = "/.Trash " + n++;
      map.set(trash, { type: "dir", id: uid(), created: Date.now(), modified: Date.now(), version: 1, system: "trash" });
      map.set("/", { ...map.get("/"), system: "root", trashPath: trash });
    }
    if (typeof trash !== "string" || !/^\/\.Trash(?: \d+)?$/.test(trash) || map.get(trash)?.type !== "dir" || map.get(trash)?.system !== "trash") fail("INVALID_DATA", "Invalid Trash folder.");
    map.set("/", { ...map.get("/"), system: "root", trashPath: trash });
    // Migrate once. Shortcut files preserve the former desktop affordances;
    // their stable targets continue to work when folders are moved or renamed.
    const root = map.get("/"); let desktop;
    if (root.desktopId !== undefined) {
      desktop = [...map].find(([, e]) => e.id === root.desktopId)?.[0];
      if (!desktop || map.get(desktop).type !== "dir" || inside(desktop, trash)) fail("INVALID_DATA", "Missing Desktop folder.");
    } else {
      const parent = map.get("/Home")?.type === "dir" ? "/Home" : "/";
      desktop = normalizePath("Desktop", parent);
      if (map.has(desktop) && map.get(desktop).type !== "dir") desktop = normalizePath(uniqueName("Desktop", n => map.has(normalizePath(n, parent))), parent);
      const now = Date.now();
      if (!map.has(desktop)) map.set(desktop, { type:"dir", id:uid(), created:now, modified:now, version:1 });
      const shortcuts = [...map].filter(([p,e]) => parentPath(p) === "/" && p !== "/" && p !== desktop && e.type === "dir" && !e.system)
        .map(([p,e]) => [fileName(p), { targetId:e.id }]);
      shortcuts.push(["Playroom", { app:"playroom" }]);
      for (const [name, target] of shortcuts) {
        const path = normalizePath(name + ".shortcut.json", desktop);
        if (!map.has(path)) { const content = JSON.stringify({ version:1, type:"desktop-shortcut", ...target }); map.set(path, { type:"file", id:uid(), created:now, modified:now, version:1, content, size:bytes(content) }); }
      }
    }
    map.set("/", { ...root, desktopId:map.get(desktop).id, desktopPath:desktop });
    const trashNames = new Set();
    for (const [p,e] of map) if (parentPath(p) === trash && e.trash) {
      let name = e.trash.name ?? fileName(e.trash.originalPath);
      if (trashNames.has(name)) name = trashName(fileName(e.trash.originalPath), e.trash.deletedAt, trashNames);
      trashNames.add(name); map.set(p, { ...e, trash:{ ...e.trash, name } });
    }
    for (const [path, e] of map) {
      if (path !== "/" && map.get(parentPath(path))?.type !== "dir") fail("INVALID_DATA", "Missing parent folder: " + path);
      if (path.length > (inside(path, trash) ? 2048 : diskLimits.path)) fail("INVALID_NAME", "Use a shorter folder path (up to 1,024 characters).");
      if (e.system && !(path === "/" && e.system === "root" || path === trash && e.system === "trash")) fail("INVALID_DATA", "Invalid protected folder.");
      if (path !== "/" && (e.desktopId !== undefined || e.desktopPath !== undefined)) fail("INVALID_DATA", "Invalid Desktop metadata.");
      if (e.trash && (parentPath(path) !== trash || inside(e.trash.originalPath, trash))) fail("INVALID_DATA", "Invalid Trash item.");
      if (parentPath(path) === trash && !e.trash) fail("INVALID_DATA", "Trash items require their original location.");
      if (e.trash) Object.freeze(e.trash); Object.freeze(e);
    }
    if (map.size > diskLimits.entries || bytes(JSON.stringify([...map])) > diskLimits.bytes) fail("QUOTA", "The virtual disk is full (8 MiB). Empty Trash or export and remove files.");
    return map;
  }
  publish(map) {
    this.entries = map; this.revision++; this.listCache.clear();
    this.ids = new Map([...map].map(([path, e]) => [e.id, { path, ...e }]));
    this.usage = { bytes: bytes(JSON.stringify([...map])), limit: diskLimits.bytes, count: map.size, maxEntries: diskLimits.entries };
  }
  get trashPath() { return this.entries.get("/").trashPath; }
  get desktopPath() { return this.entries.get("/").desktopPath; }
  isTrash(path, map = this.entries) { return inside(normalizePath(path), map.get("/").trashPath); }
  displayPath(path) {
    const p = normalizePath(path); if (!this.isTrash(p)) return p;
    if (p === this.trashPath) return "Trash";
    let top = p; while (parentPath(top) !== this.trashPath) top = parentPath(top);
    return "Trash/" + (this.entries.get(top)?.trash?.name ?? fileName(top)) + p.slice(top.length);
  }
  stat(path) { return this.entries.get(normalizePath(path)); }
  findById(id) { const e = this.ids.get(id); return e && { ...e }; }
  read(path) {
    const p = normalizePath(path), e = this.entries.get(p);
    if (!e) fail("NOT_FOUND", "File not found: " + p);
    if (e.type !== "file") fail("IS_DIRECTORY", "Is a folder: " + p); return e.content;
  }
  list(path, { hidden = true, query = "", sort = "name", descending = false } = {}) {
    const p = normalizePath(path);
    if (this.entries.get(p)?.type !== "dir") fail("NOT_FOUND", "Folder not found: " + p);
    const key = JSON.stringify([p, hidden, query, sort, descending]);
    if (this.listCache.has(key)) return this.listCache.get(key);
    const items = [...this.entries].filter(([k]) => k !== p && parentPath(k) === p).map(([path, e]) => Object.freeze({ path, name: e.trash ? e.trash.name : fileName(path), ...e }))
      .filter(e => (hidden || !e.name.startsWith(".")) && e.name.toLowerCase().includes(query.toLowerCase()));
    items.sort((a, b) => {
      if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
      const delta = sort === "modified" ? a.modified - b.modified : sort === "size" ? (a.size ?? 0) - (b.size ?? 0) : names.compare(a.name, b.name);
      return (delta || a.name.localeCompare(b.name)) * (descending ? -1 : 1);
    });
    Object.freeze(items); if (this.listCache.size > 64) this.listCache.clear(); this.listCache.set(key, items); return items;
  }
  info(path) {
    const p = normalizePath(path), e = this.stat(p); if (!e) fail("NOT_FOUND", "Item not found.");
    const contents = [...this.entries].filter(([k]) => k.startsWith(p === "/" ? "/" : p + "/") && k !== p);
    let top = p; while (parentPath(top) !== this.trashPath && top !== "/" && top !== this.trashPath) top = parentPath(top);
    const original = this.entries.get(top)?.trash;
    return { path: p, name: e.trash ? e.trash.name : fileName(p), ...e,
      size: e.type === "file" ? e.size : contents.reduce((n, [, c]) => n + (c.size ?? 0), 0),
      files: contents.filter(([, c]) => c.type === "file").length, folders: contents.filter(([, c]) => c.type === "dir").length,
      originalPath: original ? original.originalPath + p.slice(top.length) : null, deletedAt: original?.deletedAt };
  }
  writable(map, path) {
    if (inside(path, map.get("/").trashPath)) fail("READ_ONLY", "Restore items from Trash before editing or moving them.");
  }
  expect(entry, options = {}) {
    if (options.expectedId !== undefined && (entry?.id ?? null) !== options.expectedId || options.expectedVersion !== undefined && (entry?.version ?? null) !== options.expectedVersion) fail("CONFLICT", "This file changed or was replaced elsewhere. Review it before replacing it.");
  }
  mutate(fn, detail = {}, options = {}) {
    const action = this.queue.then(async () => {
      await this.ready; if (this.disposed) fail("CLOSED", "The virtual disk is closed.");
      const before = this.entries;
      const build = saved => {
        const current = this.validate(saved ?? [...before]), draft = new Map([...current].map(([p, e]) => [p, clone(e)]));
        const value = fn(draft); if (value?.then) throw new Error("Filesystem transactions must be synchronous.");
        const parents = new Set();
        for (const p of new Set([...current.keys(), ...draft.keys()])) if (!same(current.get(p), draft.get(p)) || current.get(p)?.version !== draft.get(p)?.version) {
          let parent = parentPath(p); while (p !== "/") { parents.add(parent); if (parent === "/") break; parent = parentPath(parent); }
        }
        for (const p of parents) if (draft.get(p)?.type === "dir") draft.set(p, { ...draft.get(p), modified: Date.now(), version: (current.get(p)?.version ?? 0) + 1 });
        return { entries: [...this.validate([...draft])], before: [...current], value };
      };
      let output;
      try {
        if (this.adapter.commit) output = await this.adapter.commit(build);
        else { output = build(await this.adapter.load()); await this.adapter.save(output.entries); }
      } catch (error) { if (error.name === "QuotaExceededError") fail("STORAGE_FULL", "Browser storage is full. Export files or empty Trash, then try again."); throw error; }
      const next = this.validate(output.entries), event = changes(before, next, { ...detail });
      const base = new Map(output.before);
      const patch = [...new Set([...base.keys(), ...next.keys()])].filter(p => !same(base.get(p), next.get(p))).map(p => [p, base.get(p) ?? null, next.get(p) ?? null]);
      this.publish(next);
      if (options.clearHistory) { this.undoStack = []; this.redoStack = []; }
      else if (options.history !== false && patch.length) {
        this.undoStack.push({ patch, label: detail.label ?? "file operation" }); this.redoStack = [];
        while (this.undoStack.length && (this.undoStack.length > 20 || bytes(JSON.stringify(this.undoStack)) > diskLimits.bytes)) this.undoStack.shift();
      }
      options.committed?.(next);
      if (!this.disposed) {
        try { this.onChange(event); } catch (error) { this.lastObserverError = error; }
        try { this.channel?.postMessage({ changed: true }); } catch {}
      } return output.value;
    });
    this.queue = action.catch(() => {}); return action;
  }
  refresh() {
    const action = this.queue.then(async () => {
      await this.ready; if (this.disposed) return;
      const saved = await this.adapter.load(), next = this.validate(saved), event = changes(this.entries, next, { type: "external", external: true });
      if (!event.paths.length && !event.removed.length && !event.moves.length) return;
      this.publish(next); if (!this.disposed) { try { this.onChange(event); } catch (error) { this.lastObserverError = error; } }
    }); this.queue = action.catch(() => {}); return action;
  }
  write(path, content, options = {}) {
    const p = normalizePath(path);
    return this.mutate(m => {
      this.writable(m, p); let target = p, e = m.get(p);
      if (options.collision === "keep-both" && e) { target = normalizePath(uniqueName(fileName(p), n => m.has(normalizePath(n, parentPath(p)))), parentPath(p)); e = undefined; }
      this.expect(e, options.collision === "keep-both" ? {} : options);
      if (m.get(parentPath(target))?.type !== "dir") fail("NO_PARENT", "Choose an existing destination folder.");
      this.expect(m.get(parentPath(target)), { expectedId: options.expectedParentId });
      if (options.createOnly && e) collisionError([conflict(target, e, { sourceType:"file" })], { [target]: { id: e.id, version: e.version } });
      if (e?.type === "dir") fail("IS_DIRECTORY", "A folder uses that name. Choose another name.");
      validateName(fileName(target));
      if (typeof content !== "string") fail("INVALID_DATA", "File contents must be text.");
      if (options.backup && e) this.trashTree(m, target, true);
      const text = (options.append ? e?.content ?? "" : "") + content;
      m.set(target, { type: "file", id: e?.id ?? uid(), created: e?.created ?? timestamp(options.createdAt), modified: Date.now(), version: (e?.version ?? 0) + 1, content: text });
      return target;
    }, { type: "write", path: p, label: options.append ? "Append file" : "Save file" }, { history: options.history });
  }
  writeBatch(writes) {
    if (!Array.isArray(writes) || writes.length > 32) throw new Error("At most 32 file writes per program batch.");
    const normalized = writes.map(({ path, text }) => ({ path: normalizePath(path), text }));
    return this.mutate(m => {
      for (const { path, text } of normalized) {
        this.writable(m, path); validateName(fileName(path));
        if (m.get(parentPath(path))?.type !== "dir" || m.get(path)?.type === "dir") fail("NO_PARENT", "Invalid destination: " + path);
        if (typeof text !== "string" || text.length > 128_000) throw new Error("Program writes are limited to 128 KB per file.");
        const e = m.get(path); m.set(path, { type: "file", id: e?.id ?? uid(), created: e?.created ?? Date.now(), modified: Date.now(), version: (e?.version ?? 0) + 1, content: text });
      }
    }, { type: "writes", paths: normalized.map(w => w.path), label: "Program writes" }, { history: false });
  }
  importFiles(files, folder, options = {}) {
    if (!Array.isArray(files) || files.length > 32) throw new Error("Import up to 32 text files at once.");
    const dest = normalizePath(folder);
    return this.mutate(m => {
      this.writable(m, dest); if (m.get(dest)?.type !== "dir") fail("NO_PARENT", "Import folder no longer exists.");
      this.expect(m.get(dest), { expectedId: options.expectedParentId });
      const policy=options.collision ?? "keep-both", reserved=new Set(), conflicts=[], targets={}, planned=[];
      if (!["keep-both", "error", "replace"].includes(policy)) fail("INVALID_DATA", "Unknown duplicate-name choice.");
      for (const {name,content} of files) {
        validateName(name);if(typeof content!=="string"||bytes(content)>128000)fail("INVALID_DATA","Import text files up to 128 KB each.");
        let path=normalizePath(name,dest),existing=m.get(path);
        if(existing||reserved.has(path)) {
          if(policy==="keep-both")path=normalizePath(uniqueName(name,n=>m.has(normalizePath(n,dest))||reserved.has(normalizePath(n,dest))),dest);
          else {conflicts.push(conflict(path,existing,{sourceType:"file",inBatch:reserved.has(path)}));targets[path]=existing?{id:existing.id,version:existing.version}:null;}
        }
        reserved.add(path);planned.push({path,content});
      }
      if(conflicts.length && (policy!=="replace" || conflicts.some(c=>c.existingType!=="file"||c.inBatch||options.expectedTargets&&(options.expectedTargets[c.to]?.id!==c.id||options.expectedTargets[c.to]?.version!==c.version))))collisionError(conflicts,targets);
      return planned.map(({path,content})=>{
        if(m.has(path))this.trashTree(m,path);
        m.set(path,{type:"file",id:uid(),created:Date.now(),modified:Date.now(),version:1,content});return path;
      });
    }, { type: "import", label: "Import files" });
  }
  mkdir(path, { recursive = false, expectedParentId, collision = "error" } = {}) {
    const requested = normalizePath(path);
    return this.mutate(m => {
      let p = requested;
      this.writable(m, p); if (recursive && m.get(p)?.type === "dir") return p;
      if (m.has(p)) {
        if (collision === "keep-both") p = normalizePath(uniqueName(fileName(p), n => m.has(normalizePath(n, parentPath(p)))), parentPath(p));
        else collisionError([conflict(p, m.get(p), { sourceType:"dir" })], { [p]:{ id:m.get(p).id, version:m.get(p).version } });
      }
      this.expect(m.get(parentPath(p)), { expectedId: expectedParentId });
      let current = "";
      for (const segment of p.split("/").filter(Boolean)) {
        current += "/" + segment; if (m.get(current)?.type === "dir") continue;
        if (m.has(current) || !recursive && current !== p) fail("NO_PARENT", "Parent folder not found.");
        validateName(segment); m.set(current, { type: "dir", id: uid(), created: Date.now(), modified: Date.now(), version: 1 });
      } return p;
    }, { type: "mkdir", path: requested, label: "New folder" });
  }
  remove(path, recursive = false) {
    const p = normalizePath(path);
    return this.deleteMany([p], { recursive });
  }
  deleteMany(paths, { recursive = true } = {}) {
    return this.mutate(m => {
      for (const p of this.sources(m, paths)) {
        if (m.get(p).system) fail("PROTECTED", "Cannot remove the virtual root or Trash.");
        this.protectDesktop(m, p);
        const children = [...m.keys()].filter(k => k.startsWith(p + "/"));
        if (children.length && !recursive) fail("NOT_EMPTY", "Folder is not empty. Use rm -r.");
        for (const k of [p, ...children]) m.delete(k);
      }
    }, { type: "delete", label: "Delete permanently" }, { history: false, clearHistory: true });
  }
  sources(map, inputs) {
    const paths = (Array.isArray(inputs) ? inputs : [inputs]).map(input => {
      const p = typeof input === "string" ? normalizePath(input) : [...map].find(([, e]) => e.id === input?.id)?.[0];
      if (!p || !map.has(p)) fail("NOT_FOUND", "A selected item no longer exists.");
      return p;
    });
    return topPaths(paths);
  }
  tree(map, path) { return [...map].filter(([p]) => inside(p, path)).map(([p, e]) => [p.slice(path.length), clone(e)]); }
  protectDesktop(map, path) {
    if (inside(map.get("/").desktopPath, path)) fail("PROTECTED", "Keep the Desktop folder and its parent folders. Its contents can be moved or deleted.");
  }
  trashTree(map, from, backup = false) {
    if (map.get(from)?.system) fail("PROTECTED", "Cannot move the virtual root or Trash.");
    this.protectDesktop(map, from);
    const target = map.get("/").trashPath + "/" + uid();
    const deletedAt = Date.now(), used = new Set([...map].filter(([p]) => parentPath(p) === map.get("/").trashPath).map(([,e]) => e.trash.name));
    const name = trashName(fileName(from), deletedAt, used);
    for (const [suffix, raw] of this.tree(map, from)) {
      const e = { ...raw, ...(backup ? { id: uid() } : {} ) };
      if (!suffix) e.trash = { originalPath: from, deletedAt, name };
      map.set(target + suffix, e); if (!backup) map.delete(from + suffix);
    } return target;
  }
  trash(paths) {
    return this.mutate(m => this.sources(m, Array.isArray(paths) ? paths : [paths]).map(p => { this.writable(m, p); return this.trashTree(m, p); }), { type: "trash", label: "Move to Trash" });
  }
  emptyTrash() {
    return this.mutate(m => { const root = m.get("/").trashPath; for (const p of [...m.keys()]) if (p.startsWith(root + "/")) m.delete(p); }, { type: "empty-trash", label: "Empty Trash" }, { history: false, clearHistory: true });
  }
  plans(map, plans, options = {}) {
    const reserved = new Set(), conflicts = [], targets = {}, policy = options.collision ?? "error";
    if (!["error", "skip", "keep-both", "replace"].includes(policy)) fail("INVALID_DATA", "Unknown duplicate-name choice.");
    const result = [];
    for (const raw of plans) {
      let { from, to } = raw; const source = map.get(from), dest = map.get(to);
      if (!source) fail("NOT_FOUND", "Item no longer exists.");
      if (source.system || to.startsWith(from + "/")) fail("INVALID_DESTINATION", "Choose a different destination outside the source folder.");
      if (map.get(parentPath(to))?.type !== "dir") fail("NO_PARENT", "Destination folder not found.", { path: parentPath(to) });
      this.expect(map.get(parentPath(to)), { expectedId: options.expectedParentId });
      this.writable(map, to); if (!options.restore) validateName(fileName(to));
      targets[to] = dest ? { id: dest.id, version: dest.version } : null;
      if (dest || reserved.has(to)) {
        if (policy === "skip") continue;
        if (policy === "keep-both") to = normalizePath(uniqueName(fileName(to), n => map.has(normalizePath(n, parentPath(to))) || reserved.has(normalizePath(n, parentPath(to)))), parentPath(to));
        else {
          const issue = conflict(to, dest, { from, sourceType: source.type, inBatch: reserved.has(to), sameItem: dest?.id === source.id });
          conflicts.push(issue);
        }
      }
      reserved.add(to); result.push({ ...raw, to, tree: this.tree(map, from) });
    }
    if (conflicts.length && policy !== "replace") collisionError(conflicts, targets);
    if (conflicts.length && (conflicts.some(c => c.sourceType !== "file" || c.existingType !== "file" || c.inBatch || c.sameItem) || options.expectedTargets && conflicts.some(c => options.expectedTargets[c.to]?.id !== c.id || options.expectedTargets[c.to]?.version !== c.version))) collisionError(conflicts, targets);
    for (const p of result) {
      if (map.has(p.to)) this.trashTree(map, p.to);
      for (const [suffix, entry] of p.tree) {
        const next = { ...entry }; delete next.trash;
        if (!options.move) { next.id = uid(); next.created = Date.now(); next.version = 1; }
        map.set(p.to + suffix, next);
        if (options.move) map.delete(p.from + suffix);
      }
    } return result.map(p => p.to);
  }
  copy(from, to, move = false, options = {}) {
    const a = normalizePath(from), b = normalizePath(to);
    return this.mutate(m => { if (a === b) fail("INVALID_DESTINATION", "Choose a different destination."); this.writable(m, a); return this.plans(m, [{ from: a, to: b }], { ...options, move })[0]; }, { type: move ? "move" : "copy", from: a, to: b, label: move ? "Move item" : "Copy item" });
  }
  rename(input, name, options = {}) {
    validateName(name);
    return this.mutate(m => {
      const [from] = this.sources(m, [input]); this.writable(m, from);
      const to = normalizePath(name, parentPath(from));
      if (to === from) return from;
      return this.plans(m, [{ from, to }], { ...options, move: true })[0];
    }, { type: "rename", label: "Rename item" });
  }
  transfer(paths, folder, options = {}) {
    const dest = normalizePath(folder);
    return this.mutate(m => {
      this.writable(m, dest);
      if (m.get(dest)?.type !== "dir") fail("NO_PARENT", "Destination folder not found.");
      this.expect(m.get(dest), { expectedId: options.expectedParentId });
      const sources = this.sources(m, paths); for (const p of sources) this.writable(m, p);
      const plans = sources.filter(p => !options.move || parentPath(p) !== dest).map(from => ({ from, to: normalizePath(fileName(from), dest) }));
      return this.plans(m, plans, options);
    }, { type: options.move ? "move-items" : "copy-items", label: options.move ? "Move items" : "Paste copies" });
  }
  duplicate(paths) {
    return this.mutate(m => {
      const result = [];
      for (const from of this.sources(m, Array.isArray(paths) ? paths : [paths])) {
        this.writable(m, from);
        const to = normalizePath(uniqueName(fileName(from), n => m.has(normalizePath(n, parentPath(from))), true), parentPath(from));
        result.push(...this.plans(m, [{ from, to }]));
      } return result;
    }, { type: "duplicate", label: "Duplicate items" });
  }
  restoreTrash(paths, { folder, ...options } = {}) {
    return this.mutate(m => {
      const root = m.get("/").trashPath;
      const plans = this.sources(m, Array.isArray(paths) ? paths : [paths]).map(from => {
        if (!inside(from, root) || from === root) fail("INVALID_DESTINATION", "Select an item in Trash.");
        let top = from; while (parentPath(top) !== root) top = parentPath(top);
        const original = m.get(top).trash.originalPath + from.slice(top.length);
        return { from, to: folder ? normalizePath(fileName(original), normalizePath(folder)) : original };
      });
      return this.plans(m, plans, { ...options, move: true, restore: true });
    }, { type: "restore-trash", label: "Restore from Trash" });
  }
  get canUndo() { return this.undoStack.length > 0 && this.undoStack.at(-1).patch.every(([p, , e]) => same(this.entries.get(p), e) || !this.entries.has(p) && !e); }
  get canRedo() { return this.redoStack.length > 0 && this.redoStack.at(-1).patch.every(([p, e]) => same(this.entries.get(p), e) || !this.entries.has(p) && !e); }
  history(direction) {
    const undo = direction === "undo";
    let record, applied, source, target;
    return this.mutate(m => {
      source = undo ? this.undoStack : this.redoStack; target = undo ? this.redoStack : this.undoStack;
      record = source.at(-1); if (!record) fail("NO_HISTORY", "Nothing to " + direction + ".");
      for (const [p, before, after] of record.patch) {
        const expected = undo ? after : before;
        if (!(same(m.get(p), expected) || !m.has(p) && !expected)) fail("CONFLICT", "Files changed elsewhere. This operation can no longer be undone safely.");
      }
      applied = [];
      for (const [p, before, after] of record.patch) {
        const next = clone(undo ? before : after), old = m.get(p);
        if (next) { next.version = Math.max(next.version, old?.version ?? 0) + 1; next.modified = Date.now(); m.set(p, next); } else m.delete(p);
        applied.push([p, undo ? next : before, undo ? after : next]);
      }
    }, { type: direction, label: direction }, { history: false, committed: () => { source.pop(); target.push({ patch: applied, label: record.label }); } });
  }
  undo() { return this.history("undo"); }
  redo() { return this.history("redo"); }
  snapshot({ activeOnly = false } = {}) { return [...this.entries].filter(([p]) => !activeOnly || !this.isTrash(p)).map(([p, e]) => [p, clone(e)]); }
  restore(entries) { const valid = this.validate(entries); return this.mutate(m => { m.clear(); for (const [p, e] of valid) m.set(p, clone(e)); }, { type: "restore", label: "Restore disk" }, { history: false, clearHistory: true }); }
  dispose() { this.disposed = true; this.channel?.close(); this.adapter.close(); }
}
