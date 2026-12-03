import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";
import { revealScrollControl } from "./scrollbar-helpers.js";
import { fonts } from "../src/fonts.js";

const routes = ["/", "/computer.html"], families = ["ibm-plex-mono", "iosevka-fixed", "turret-road"];
async function settle(page) { await page.evaluate(async () => { const c = window.bufferComputer ?? window.bufferDesktop; await c.screen.typographyReady; await new Promise(requestAnimationFrame); await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render(); }); }
async function ready(page, route = "/computer.html") {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async () => { const c = window.bufferComputer ?? window.bufferDesktop; if (window.bufferComputer) { await c.setSetting("idleEnabled", false); await c.setSetting("motion", false); for (const w of [...c.manager.windows]) c.closeWindow(w, true); } else c.state.paused = true; });
  await settle(page);
}
async function setFont(page, font) { await page.evaluate(async font => { const c = window.bufferComputer ?? window.bufferDesktop; if (window.bufferComputer) await c.setSetting("font", font); else await c.setFont(font); }, font); await settle(page); }
async function click(page, id) {
  await settle(page);
  const p = await page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop, r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing control " + id); return c.screen.client(r.x + Math.min(1.5, r.width / 2), r.y + .5); }, id);
  await page.mouse.click(p.x, p.y); await settle(page);
}
async function menu(page, label) {
  const id = await page.evaluate(label => (window.bufferComputer ?? window.bufferDesktop).ui.controls().find(r => r.id.startsWith("menu-") && r.label.trim().replace(/^\*\s*/, "") === label)?.id, label);
  if (!id) throw Error("Missing menu item " + label); await click(page, id);
}
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("both pages switch fonts atomically, preserve models and keep centered picking aligned", async ({ page }) => {
  test.setTimeout(60000);
  for (const route of routes) {
    await ready(page, route);
    const original = await page.evaluate(() => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      if (window.bufferComputer) {
        const w = c.openApp("effects", { effect: "axes3d", paused: true, frozen: 2, camera: { x: 3.5, y: -4.75, zoom: 1.3 } }, { animate: false });
        return { id: w.id, camera: w.data.camera };
      }
      c.layers.get("Drawing").set(10000, -222, "Z"); c.viewport.pan(7.25, -3.5); c.viewport.setZoom(1.3); return { project: c.project() };
    });
    const grids = [];
    for (const font of families) {
      await setFont(page, font);
      const state = await page.evaluate(original => {
        const c = window.bufferComputer ?? window.bufferDesktop, s = c.screen;
        const picking = [[0.5, .5], [5.5, 5.5], [s.cols - .5, s.rows - .5]].map(([x, y]) => { const p = s.client(x, y); return { x, y, actual: s.point(p.x, p.y) }; });
        const before = s.typographyStats; c.render(); c.render();
        return { font: s.typography, grid: [s.cols, s.rows], gap: [s.gapX, s.gapY], width: s.element.getBoundingClientRect().width, picking, before, after: s.typographyStats,
          camera: window.bufferComputer ? c.manager.windows.find(w => w.id === original.id).data.camera : c.project().view,
          layers: window.bufferDesktop?.project().layers };
      }, original);
      expect(state.font.font).toBe(font); expect(state.gap.every(n => n >= 0)).toBe(true);
      for (const p of state.picking) expect(p.actual).toMatchObject({ x: Math.floor(p.x), y: Math.floor(p.y) });
      expect(state.after).toEqual(state.before);
      expect(state.camera).toEqual(original.camera ?? original.project.view);
      if (original.project) expect(state.layers).toEqual(original.project.layers);
      grids.push(state.grid);
    }
    expect(new Set(grids.map(g => g.join(","))).size).toBe(3);
    expect(await page.locator("[data-font-probe]").count()).toBe(0);
    expect(await page.locator("#stage canvas:not(.terminal-webgl), #stage button, #stage select").count()).toBe(0);
  }
});

test("every offered weight uses a real face and all style runs stay on measured cell boundaries", async ({ page }) => {
  test.setTimeout(60000); await ready(page, "/");
  await page.evaluate(async () => { await bufferDesktop.screen.setRenderer("html"); });
  const result = await page.evaluate(async () => {
    const c = bufferDesktop; await c.setDisplayEffects({ enabled: false }); const result = [];
    for (const font of c.screen.fonts) for (const weight of font.weights) {
      await c.setTypography({ font: font.id, size: 16, weight });
      const s = c.screen; c.buffer.clearAll();
      for (let x = 0; x < s.cols; x++) c.buffer.set(x, 5, "M", x % 2 ? "#fff" : "#000", "#111");
      c.buffer.draw(); const row = document.querySelector('[data-buffer-y="5"]'), left = row.getBoundingClientRect().left;
      const deltas = [0, 10, 50, s.cols - 1].map(x => Math.abs(row.children[x].getBoundingClientRect().left - left - x * s.cellWidth));
      result.push({ font: font.id, weight, cols: s.cols, loaded: [...document.fonts].some(f => f.family.replaceAll('"', '') === font.family && f.weight === String(weight) && f.status === "loaded"), delta: Math.max(...deltas) });
    }
    return result;
  });
  expect(result.length).toBe(fonts.reduce((sum, font) => sum + font.weights.length, 0));
  for (const item of result) { expect(item.loaded, item.font + item.weight).toBe(true); expect(item.delta, item.font + item.weight).toBeLessThan(.04); if (item.font === "ibm-plex-mono") expect(item.cols).toBe(150); }
});

test("View and settings font selectors are stage controls and weight choices follow the family", async ({ page }) => {
  for (const route of routes) {
    await ready(page, route); await click(page, "bar-View"); await menu(page, "Font"); await menu(page, "Turret Road");
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.typography.font)).toBe("turret-road");
    await click(page, "bar-View"); await menu(page, "Font weight");
    const choices = await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).ui.controls().filter(r => r.id.startsWith("menu-")).map(r => r.label));
    expect(choices.some(s => s.includes("Extra bold (800)"))).toBe(true); expect(choices.some(s => s.includes("Semi bold (600)"))).toBe(false);
    await menu(page, "Extra bold (800)");
    let control;
    if (route === "/") { await page.evaluate(() => bufferDesktop.openWindow("display")); control = "font-family"; }
    else { const id = await page.evaluate(() => bufferComputer.openApp("settings", {}, { animate: false }).id); await settle(page); await revealScrollControl(page, id, id + "-font"); control = id + "-font"; }
    await click(page, control); await menu(page, "Iosevka Fixed");
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.typography)).toEqual({ font: "iosevka-fixed", size: 16, weight: 300 });
  }
});

test("delayed and superseded font requests never change the visible font or overwrite the last selection", async ({ page }) => {
  await ready(page); let release; const gate = new Promise(resolve => release = resolve), requests = [];
  await page.route("**/fonts/iosevka-fixed/**", async route => { requests.push(route.request().url()); await gate; await route.continue(); });
  await page.evaluate(() => { const c = bufferComputer; window.fontRequests = [c.setSetting("font", "iosevka-fixed"), c.setSetting("characterSize", 20), c.setSetting("fontWeight", 700)]; });
  await expect.poll(() => requests.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => bufferComputer.screen.typography)).toEqual({ font: "ibm-plex-mono", size: 16, weight: 300 });
  await setFont(page, "turret-road"); release(); await page.evaluate(() => Promise.all(fontRequests));
  expect(await page.evaluate(() => bufferComputer.screen.typography)).toEqual({ font: "turret-road", size: 20, weight: 700 });
});

test("failed font loading rolls back cleanly and a later retry succeeds", async ({ page }) => {
  await ready(page, "/"); let fail = true;
  await page.route("**/fonts/iosevka-fixed/**", route => fail ? route.abort() : route.continue());
  const before = await page.evaluate(() => bufferDesktop.project());
  const error = await page.evaluate(() => bufferDesktop.setFont("iosevka-fixed").then(() => "", e => e.message));
  expect(error).toContain("Choose it again to retry"); expect(await page.evaluate(() => bufferDesktop.project())).toEqual(before);
  const restored = await page.evaluate(async () => {
    const c = bufferDesktop, original = c.project(); c.layers.get("Drawing").set(55, 55, "K"); const imported = c.project(); await c.importProject(original);
    imported.state.font = "iosevka-fixed"; const result = await c.importProject(imported);
    return { result, cell: c.layers.get("Drawing").get(55,55)?.c, font: c.screen.typography.font };
  });
  expect(restored).toEqual({ result: null, cell: "K", font: "ibm-plex-mono" });
  fail = false; await setFont(page, "iosevka-fixed");
  expect(await page.evaluate(() => bufferDesktop.screen.typographyStatus)).toBe("");
});

test("composition defers reflow without losing text, focus or selection", async ({ page }) => {
  await ready(page); const id = await page.evaluate(() => bufferComputer.openApp("notebook", { text: "before" }, { animate: false }).id);
  await click(page, id + "-source");
  await page.evaluate(() => { const e = document.querySelector("textarea"); e.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true })); e.value = "before composing"; e.setSelectionRange(4, 9); e.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertCompositionText", isComposing: true })); window.pendingFont = bufferComputer.setSetting("font", "turret-road"); });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => bufferComputer.screen.typography.font)).toBe("ibm-plex-mono");
  await page.evaluate(() => document.querySelector("textarea").dispatchEvent(new CompositionEvent("compositionend", { bubbles: true })));
  await page.evaluate(() => pendingFont); await settle(page);
  expect(await page.evaluate(id => ({ text: bufferComputer.manager.windows.find(w => w.id === id).data.text, value: document.querySelector("textarea").value, start: document.querySelector("textarea").selectionStart, end: document.querySelector("textarea").selectionEnd, focused: document.activeElement === document.querySelector("textarea") }), id)).toEqual({ text: "before composing", value: "before composing", start: 4, end: 9, focused: true });
});

test("font persistence and temporary smaller grids retain preferred window bounds and unsaved content", async ({ page }) => {
  for (const route of ["/computer.html"]) {
    await ready(page, route);
    const before = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("notebook", { text: "unsaved", dirty: true }, { animate: false, bounds: { x: 65, y: 7, width: 80, height: 30 } }); return { id: w.id, bounds: w.bounds }; });
    await page.setViewportSize({ width: 390, height: 844 }); await setFont(page, "turret-road"); await page.evaluate(() => bufferComputer.setSetting("characterSize", 24)); await settle(page);
    await page.evaluate(() => bufferComputer.saveSession()); await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page); await settle(page);
    expect(await page.evaluate(() => bufferComputer.settings.font)).toBe("turret-road");
    await page.setViewportSize({ width: 1440, height: 960 }); await page.evaluate(() => bufferComputer.setSetting("characterSize", 16)); await setFont(page, "ibm-plex-mono");
    expect(await page.evaluate(() => { const w = bufferComputer.manager.windows.find(w => w.app === "notebook"); return { bounds: w.bounds, text: w.data.text, dirty: w.data.dirty }; })).toEqual({ bounds: before.bounds, text: "unsaved", dirty: true });
  }
});

test("unknown saved fonts retain documents and invalid explicit project imports cannot partially mutate", async ({ page }) => {
  for (const route of routes) {
    await ready(page, route);
    await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; if (window.bufferComputer) { c.openApp("notebook", { text: "keep me", dirty: true }, { animate: false }); c.saveSession(); const key = "buffer-computer-session-v2", data = JSON.parse(localStorage.getItem(key)); data.settings.font = "future-font"; localStorage.setItem(key, JSON.stringify(data)); } else { c.layers.get("Drawing").set(1234, -23, "Z"); const data = c.project(); data.state.font = "future-font"; localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(data)); } });
    await page.reload(); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page); await settle(page);
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.typography.font)).toBe("ibm-plex-mono");
    expect(await page.evaluate(() => window.bufferComputer ? bufferComputer.manager.windows.some(w => w.data.text === "keep me") : bufferDesktop.layers.get("Drawing").get(1234, -23)?.c === "Z")).toBe(true);
  }
  await ready(page, "/");
  expect(await page.evaluate(() => { const c = bufferDesktop, before = JSON.stringify(c.project()), invalid = c.project(); invalid.state.font = "unknown"; invalid.layers.drawing = []; try { c.importProject(invalid); return false; } catch { return JSON.stringify(c.project()) === before; } })).toBe(true);
});

test("fractional display scales and embedded grids preserve font picking and symmetric margins", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 820 }, deviceScaleFactor: 1.5 }), page = await context.newPage();
  try {
    await ready(page, "/");
    await page.evaluate(() => { const s = document.getElementById("stage"); s.style.inset = "auto"; s.style.left = "17.25px"; s.style.top = "11.5px"; s.style.width = "1001.5px"; s.style.height = "777.25px"; });
    for (const font of families) {
      await setFont(page, font); await page.evaluate(() => bufferDesktop.setCharacterSize(13)); await settle(page);
      const result = await page.evaluate(() => { const c = bufferDesktop, s = c.screen, r = s.element.getBoundingClientRect(), samples = []; for (const [x, y] of [[.5,.5],[1.5,1.5],[s.cols-.5,s.rows-.5]]) { const p = s.client(x, y); samples.push({ expected: [Math.floor(x),Math.floor(y)], actual: s.point(p.x,p.y) }); } return { samples, left: s.gapX, right: r.width-s.cols*s.cellWidth-s.gapX, top: s.gapY, bottom: r.height-s.rows*s.cellHeight-s.menuInset*2-s.gapY }; });
      expect(result.left).toBeCloseTo(result.right, 8); expect(result.top).toBeCloseTo(result.bottom, 8);
      for (const p of result.samples) expect([p.actual.x,p.actual.y]).toEqual(p.expected);
    }
  } finally { await context.close(); }
});

test("cached fonts and repeated unchanged selections perform no font work or HTML writes", async ({ page }) => {
  await ready(page, "/"); for (const font of families) await setFont(page, font); await setFont(page, "ibm-plex-mono");
  const result = await page.evaluate(async () => { const c = bufferDesktop, before = c.screen.typographyStats; c.render(); const writes = c.buffer.stats.totalLineWrites; for (let i=0;i<10;i++) { await c.setFont("ibm-plex-mono"); c.render(); } return { before, after: c.screen.typographyStats, writes: c.buffer.stats.totalLineWrites - writes, probes: document.querySelectorAll("[data-font-probe]").length }; });
  expect(result.after).toEqual(result.before); expect(result.writes).toBe(0); expect(result.probes).toBe(0);
});

test("Turret Road Extra Bold restores on every page and unsupported weights reject without mutation", async ({ page }) => {
  for (const route of routes) {
    await ready(page, route); await setFont(page, "turret-road");
    await page.evaluate(async () => { const c = window.bufferComputer ?? window.bufferDesktop; if (window.bufferComputer) { await c.setSetting("fontWeight", 800); c.saveSession(); } else { await c.setFontWeight(800); localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(c.project())); } });
    await page.reload(); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page); await settle(page);
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.typography)).toEqual({ font: "turret-road", size: 16, weight: 800 });
    const result = await page.evaluate(async () => { const c = window.bufferComputer ?? window.bufferDesktop, before = c.screen.typography; try { if (window.bufferComputer) await c.setSetting("fontWeight", 600); else await c.setFontWeight(600); return false; } catch { return JSON.stringify(before) === JSON.stringify(c.screen.typography); } });
    expect(result).toBe(true);
  }
});

test("zero-sized and disposed font hosts resolve readiness without promise cycles or late commits", async ({ page }) => {
  await ready(page);
  const result = await page.evaluate(async () => {
    const host = document.createElement("div"); host.style.cssText = "position:fixed;width:0;height:0;visibility:hidden"; document.body.append(host);
    const screen = new bufferComputer.screen.constructor(host); const initiallyReady = await screen.display.ready;
    host.style.width = "480px"; host.style.height = "320px"; screen.measure(); await screen.display.ready;
    await screen.setTypography({ font: "turret-road", weight: 300 }); const restored = { active: !!screen.display.map, font: screen.typography.font, fits: screen.cols > 1 && screen.rows > 1 };
    const pending = screen.setTypography({ font: "iosevka-fixed" }); screen.dispose(); host.remove();
    return { initiallyReady, restored, canceled: await pending, probes: document.querySelectorAll("[data-font-probe]").length };
  });
  expect(result).toEqual({ initiallyReady: false, restored: { active: true, font: "turret-road", fits: true }, canceled: null, probes: 0 });
});
