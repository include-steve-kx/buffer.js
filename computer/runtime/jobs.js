import { parentPath } from "../filesystem.js";
export class ProgramJobs {
  constructor({ fs, palette, command, changed = () => {} }) { Object.assign(this, { fs, palette, command, changed }); this.jobs = []; this.serial = 0; }
  run(path, { output = () => {}, owner = null, launcher = "code" } = {}) {
    if (this.jobs.filter(j => j.status === "running").length >= 4) throw new Error("Stop a program first (four running programs maximum).");
    const code = this.fs.read(path); if (code.length > 128_000) throw new Error("Programs are limited to 128 KB.");
    const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    const job = { id: String(++this.serial), path, owner, launcher, status: "running", output: [], worker, palette: { ...this.palette() }, windowIds: new Map(), queue: Promise.resolve() };
    const emit = text => { job.output.push(String(text)); job.output = job.output.slice(-100); output(String(text)); this.changed(); };
    job.finish = (status, error) => {
      if (job.status !== "running") return;
      job.status = status; clearTimeout(job.watchdog); worker.terminate();
      if (error) emit(error); this.changed();
    };
    worker.onerror = e => { e.preventDefault(); job.finish("error", e.message || "Could not start the JavaScript worker."); };
    worker.onmessage = ({ data }) => {
      job.queue = job.queue.then(async () => {
        if (job.status !== "running") return;
        clearTimeout(job.watchdog);
        if (data.type === "batch") {
          if (!Array.isArray(data.commands) || data.commands.length > 4096) throw new Error("Program command limit exceeded.");
          const writes = data.commands.filter(c => c.op === "writeFile");
          if (writes.length) await this.fs.writeBatch(writes);
          for (const c of data.commands) {
            if (job.status !== "running") break;
            if (c.op === "log") emit(c.text.slice(0, 4096));
            else if (c.op === "writeFile") continue;
            else await this.command(job, c);
          }
          if (job.status === "running") worker.postMessage({ type: "ack" });
        } else if (data.type === "done") job.finish("completed");
        else if (data.type === "error") job.finish("error", data.message);
      }).catch(e => job.finish("error", e.message));
    };
    job.watchdog = setTimeout(() => job.finish("error", "Program startup timed out. Try Run again."), 12_000);
    worker.postMessage({ type: "start", code, path, cwd: parentPath(path), palette: job.palette, files: Object.fromEntries(this.fs.snapshot({ activeOnly: true }).filter(([, e]) => e.type === "file").map(([p, e]) => [p, e.content])) });
    this.jobs.push(job); if (this.jobs.length > 100) this.jobs = this.jobs.filter(j => j.status === "running").concat(this.jobs.filter(j => j.status !== "running").slice(-80));
    this.changed(); return job;
  }
  kill(id) { const job = this.jobs.find(j => j.id === String(id) && j.status === "running"); if (!job) return false; job.finish("stopped"); return true; }
  pointer(jobId, id, x, y) { const j = this.jobs.find(j => j.id === jobId && j.status === "running"); j?.worker.postMessage({ type: "pointer", id, x, y }); }
  dispose() { for (const j of this.jobs) this.kill(j.id); }
}
