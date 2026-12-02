import { signIn } from "./computer-session.js";
import assert from "node:assert/strict";
import { chromium, webkit } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const base = process.env.COMPUTER_URL ?? "http://127.0.0.1:5181";
const results = [];
for (const [name, type, options] of [["Chrome", chromium, { channel: "chrome" }], ["WebKit", webkit, {}]]) {
  const browser = await type.launch(options);
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    const errors = []; page.on("pageerror", error => errors.push(String(error)));
    const click = async id => {
      const p = await page.evaluate(id => { const c = bufferComputer; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing " + id); return c.screen.client(r.x + 1.5, r.y + 0.5); }, id);
      await page.mouse.click(p.x, p.y);
    };
    await page.goto(base + "/computer.html");
    await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    const code = await page.evaluate(async () => { const c = bufferComputer; await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); return c.activateApp("code").id; });
    await click(code + "-source");
    await page.locator("textarea").fill(`fs.writeFile("/Projects/production.txt", "saved by bundled JavaScript");
console.log("Production", 6 * 7);
const win = desktop.createWindow({ title: "Production test", width: 48, height: 16 });
const ink = win.layer("ink");
ink.writeText(2, 1, "Click here");
win.onPointerDown(({x, y}) => ink.set(x, y, {c: "@", color: palette.accent}));`);
    await click(code + "-run");
    await page.waitForFunction(() => bufferComputer.manager.windows.some(w => w.app === "program"));
    assert.equal(await page.evaluate(() => bufferComputer.fs.read("/Projects/production.txt")), "saved by bundled JavaScript");
    assert.ok((await page.evaluate(() => bufferComputer.jobs.jobs[0].output)).includes("Production 42"));
    const program = await page.evaluate(() => bufferComputer.manager.active.id);
    await click(program + "-program");
    await page.waitForFunction(id => [...bufferComputer.manager.windows.find(w => w.id === id).data.layers.values()].some(l => [...l.values()].some(c => c.c === "@")), program);
    await click(program + "-minimize"); await click("dock-code");
    assert.equal(await page.evaluate(() => bufferComputer.manager.active.id), program);
    await click(program + "-run-program");
    const draw = await page.evaluate(() => bufferComputer.activateApp("draw").id);
    await click(draw + "-canvas"); await click(draw + "-save");
    await page.waitForFunction(() => bufferComputer.fs.stat("/Projects/drawing.ascii.json"));
    await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page);
    assert.equal(await page.evaluate(() => bufferComputer.fs.read("/Projects/production.txt")), "saved by bundled JavaScript");
    assert.ok(await page.evaluate(() => bufferComputer.manager.windows.find(w => w.app === "draw").data.cells.size > 0));
    await page.evaluate(async () => {
      const c = bufferComputer, t = c.activateApp("terminal");
      await t.data.shell.execute("cat /Projects/production.txt");
      await t.data.shell.execute("run /Examples/clock.js");
      await t.data.shell.execute("run /Examples/particles.js");
      await t.data.shell.execute("run /Examples/files.js");
    });
    await page.waitForFunction(() => bufferComputer.fs.stat("/Projects/message.txt") && bufferComputer.manager.windows.some(w => w.title === "Clock") && bufferComputer.manager.windows.some(w => w.title === "Particles"));
    await page.waitForFunction(() => bufferComputer.manager.windows.find(w => w.title === "Particles").data.layers.get("particles")?.size > 10);
    assert.equal(await page.locator("canvas,svg,iframe,button,select").count(), 0);
    const computer = await page.evaluate(() => ({ cells: [bufferComputer.screen.cols, bufferComputer.screen.rows], jobs: bufferComputer.jobs.jobs.map(j => j.status), nativeSurfaces: document.querySelectorAll("canvas,svg,iframe").length }));
    const calc = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("calculator", {}, { animate: false }); c.render(); return w.id; });
    await click(calc + "-expression"); await page.locator("textarea").fill("sqrt(16)+2^3"); await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.result, calc), "12");
    const graph = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("graph", { source: "x^2-1", expression: "x^2-1" }, { animate: false }); c.render(); return w.id; });
    assert.equal(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.fn(3), graph), 8);
    await click("bar-clock"); await page.waitForFunction(() => bufferComputer.buffer.text().includes("Date & time")); await page.keyboard.press("Escape");
    const launch = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("launcher", {}, { animate: false }); c.render(); return w.id; });
    await click(launch + "-search"); await page.locator("textarea").fill("music"); await page.keyboard.press("Escape"); await click(launch + "-launch-music");
    const music = await page.evaluate(() => bufferComputer.manager.active.id); let liveAudio = "not requested";
    if (process.env.CHECK_LIVE_AUDIO === "1") {
      await page.evaluate(() => { bufferComputer.music.audio.muted = true; });
      await click(music + "-station-0"); await page.waitForFunction(() => bufferComputer.music.status === "Playing", null, { timeout: 20000 });
      const count = await page.evaluate(async () => (await bufferComputer.music.search("Radio Paradise")).length);
      assert.ok(count > 0); liveAudio = { source: "NTS 1", playback: "Playing", directoryResults: count }; await page.evaluate(() => bufferComputer.music.pause());
    }
    await page.goto(base + "/"); await page.waitForFunction(() => window.bufferDesktop);
    await page.goto(base + "/classic.html"); await page.waitForFunction(() => document.querySelector("#buffer-container")?.textContent.length > 1000);
    assert.deepEqual(errors, []);
    results.push({ browser: name, computer, utilities: "Calculator, Graph, Launcher, clock popover, Music", liveAudio, playground: "loaded", classic: "rendered", errors });
  } finally { await browser.close(); }
}
const report = { base, results }; await writeFile("docs/computer-production-smoke.json", JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
