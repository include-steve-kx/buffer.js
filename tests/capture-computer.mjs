import { signIn } from "./computer-session.js";
import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome" });
const captures = [];
async function capture(name, setup = async () => {}, viewport = { width: 1440, height: 960 }) {
  const page = await browser.newPage({ viewport });
  const errors = []; page.on("pageerror", e => errors.push(String(e)));
  await page.goto("http://127.0.0.1:5180/computer.html");
  await page.waitForFunction(() => window.bufferComputer); await signIn(page);
  await page.evaluate(async () => { await bufferComputer.setSetting("motion", false); await bufferComputer.setSetting("idleEnabled", false); });
  await page.mouse.move(0, 0);
  await setup(page);
  await page.waitForTimeout(80);
  await page.screenshot({ path: `.impeccable/review/computer-${name}.png` });
  captures.push({ name, viewport, errors, ...(await page.evaluate(() => ({ cells: [bufferComputer.screen.cols, bufferComputer.screen.rows], spans: bufferComputer.buffer.stats.spans }))) });
  await page.close();
}
try {
  await capture("desktop");
  await capture("code", async page => {
    await page.evaluate(async () => {
      const c = bufferComputer; for (const w of [...c.manager.windows]) c.closeWindow(w, true);
      const code = c.openPath("/Examples/particles.js"); code.bounds = c.manager.fit({ x: 13, y: 4, width: 86, height: 29 });
      await c.runCode(code);
    });
    await page.waitForFunction(() => bufferComputer.manager.windows.some(w => w.app === "program"));
    await page.evaluate(() => { const c = bufferComputer, w = c.manager.windows.find(w => w.app === "program"); w.bounds = c.manager.fit({ x: 92, y: 10, width: 56, height: 22 }); c.render(); });
  });
  await capture("terminal", async page => {
    await page.evaluate(async () => {
      const c = bufferComputer; await c.setSetting("theme", "phosphor");
      const w = c.activateApp("terminal"); w.bounds = c.manager.fit({ x: 20, y: 5, width: 101, height: 27 });
      await w.data.shell.execute("cd /Projects"); await w.data.shell.execute('echo "Hello from Terminal" > note.txt'); await w.data.shell.execute("ls"); await w.data.shell.execute("cat note.txt"); await w.data.shell.execute("run /Examples/hello.js"); c.render();
    });
    await page.waitForFunction(() => bufferComputer.jobs.jobs[0]?.status === "completed");
  });
  await capture("drawing", async page => {
    await page.evaluate(async () => {
      const c = bufferComputer; await c.setSetting("theme", "orchid");
      const w = c.openApp("draw", {}, { animate: false, bounds: { x: 19, y: 4, width: 98, height: 29 } });
      const items = [["robot", 6, 4], ["cat", 24, 8], ["rocket", 44, 2], ["computer", 65, 8]];
      const { sprites } = await import("/src/sprites.js");
      for (const [id, x, y] of items) sprites.find(s => s.id === id).art.split("\n").forEach((line, j) => [...line].forEach((ch, i) => { if (ch !== " ") w.data.cells.set(`${x + i},${y + j}`, { c: ch, color: c.ui.theme.accent }); }));
      c.render();
    });
  });
  await capture("settings", async page => page.evaluate(() => { const c = bufferComputer; c.openApp("settings", {}, { animate: false, bounds: { x: 36, y: 3, width: 69, height: 33 } }); c.render(); }));
  await capture("menus", async page => { await page.evaluate(() => { const c = bufferComputer; c.ui.regions.find(r => r.id === "bar-Computer").action(); c.render(); c.menus.activate(0, c.menus.stack[0].items.findIndex(i => i.label === "Applications"), c.ui); c.render(); }); await page.waitForFunction(() => bufferComputer.menus.stack.length === 2); });
  await capture("genie", async page => page.evaluate(async () => {
    const c = bufferComputer, w = c.openPath("/Examples/hello.js"); w.bounds = c.manager.fit({ x: 31, y: 3, width: 86, height: 29 });
    await c.setSetting("motion", true); c.render(); c.ui.regions.find(r => r.id === w.id + "-minimize").action();
    // Slow this inspection frame to make the cell-strip deformation visible.
    w.transition.duration = 3000; w.transition.start = performance.now() - 1250; c.render();
  }));
  await capture("warning", async page => page.evaluate(async () => { const c = bufferComputer; await c.setSetting("idleEnabled", true); c.idle.lastActivity = performance.now() - 16000; c.render(); }));
  await capture("saver", async page => page.evaluate(() => { Math.random = () => 0.15; bufferComputer.startSaver(); bufferComputer.render(); }));
  await capture("tablet", async page => page.evaluate(() => { bufferComputer.activateApp("code"); bufferComputer.render(); }), { width: 1024, height: 768 });
  await capture("mobile", async page => page.evaluate(() => { bufferComputer.activateApp("code"); bufferComputer.render(); }), { width: 390, height: 844 });
  await capture("coarse-mobile", async page => page.evaluate(async () => { const c = bufferComputer; await c.setSetting("characterSize", 24); const w = c.activateApp("settings"); w.data.scroll = 100; c.render(); }), { width: 390, height: 844 });
  const clean = async (page, app, data = {}) => page.evaluate(({ app, data }) => { const c = bufferComputer; for (const w of [...c.manager.windows]) c.closeWindow(w, true); const w = c.openApp(app, data, { animate: false }); c.render(); return w.id; }, { app, data });
  await capture("dock-hover", async page => {
    const p = await page.evaluate(() => { const c = bufferComputer, r = c.ui.regions.find(r => r.id === "dock-code"); return c.screen.client(r.x + 2, r.y + 1); }); await page.mouse.move(p.x, p.y);
  });
  await capture("launcher", page => clean(page, "launcher"));
  await capture("calculator", page => clean(page, "calculator", { expression: "sqrt(9)+sin(pi/2)", result: "4", history: ["2+3*4 = 14", "sqrt(9)+sin(pi/2) = 4"] }));
  await capture("graph", page => clean(page, "graph", { expression: "sin(x)", source: "sin(x)", range: 6 }));
  await capture("calendar", page => clean(page, "calendar", { year: 2026, month: 10, day: 29 }));
  await capture("clock-popup", page => page.evaluate(() => { const c = bufferComputer; c.ui.regions.find(r => r.id === "bar-clock").action(); c.render(); }));
  await capture("notebook", async page => { await page.evaluate(() => bufferComputer.setSetting("theme", "paper")); await clean(page, "notebook", { path: "/Home/Ideas.txt", text: "THINGS TO TRY\n\nA tiny orchestra made from letters.\nA window containing another window.\nA notebook with living calculations.\n\n[ ] Draw an icon\n[ ] Save a program\n[ ] Listen to the radio", dirty: true }); });
  await capture("music", async page => { await page.evaluate(() => bufferComputer.setSetting("theme", "amber")); await clean(page, "music"); });
  await capture("clock", page => clean(page, "clock"));
  await capture("user-574", page => clean(page, "launcher"), { width: 574, height: 807 });
  await capture("launcher-mobile", page => clean(page, "launcher"), { width: 390, height: 844 });
  await capture("music-coarse-mobile", async page => { await page.evaluate(() => bufferComputer.setSetting("characterSize", 24)); const id = await clean(page, "music"); await page.evaluate(id => { const c = bufferComputer; c.manager.windows.find(w => w.id === id).data.scroll = 8; c.render(); }, id); }, { width: 390, height: 844 });
  await capture("micro-sprites", async page => {
    await page.waitForTimeout(150);
    await page.clock.pauseAt(new Date());
    await page.evaluate(async () => {
      const c = bufferComputer; for (const w of [...c.manager.windows]) c.closeWindow(w, true); c.render();
      const { sprites } = await import("/src/sprites.js"), b = c.buffer, t = c.ui.theme;
      for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) b.set(x, y, " ", t.foreground, t.background);
      const text = (x, y, s) => [...s].forEach((ch, i) => b.set(x + i, y, ch, t.foreground, t.background));
      text(3, 0, "47 compact sprites / native character size");
      sprites.forEach((sprite, i) => { const x = 3 + i % 6 * 24, y = 3 + Math.floor(i / 6) * 5; sprite.art.split("\n").forEach((line, j) => text(x, y + j, line)); text(x + 8, y + 1, sprite.name.slice(0, 15)); });
      b.draw();
    });
  });
  await writeFile(".impeccable/review/computer-captures.json", JSON.stringify(captures, null, 2));
  if (captures.some(c => c.errors.length)) throw new Error(JSON.stringify(captures.filter(c => c.errors.length)));
  console.log(JSON.stringify(captures));
} finally { await browser.close(); }
