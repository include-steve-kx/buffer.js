import { test, expect } from "@playwright/test";
import { terminalFonts } from "../src/terminal-fonts.js";
import { signIn } from "./computer-session.js";

async function settle(page) {
  await page.evaluate(async () => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    await c.screen.typographyReady; await c.screen.display.ready;
    c.render(); await new Promise(requestAnimationFrame);
  });
}
async function ready(page, route) {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop);
  await signIn(page);
  await page.evaluate(async () => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    if (window.bufferComputer) { await c.setSetting("idleEnabled", false); await c.setSetting("motion", false); for (const win of [...c.manager.windows]) c.closeWindow(win, true); }
    else c.state.paused = true;
  });
  await settle(page);
}
async function click(page, id) {
  await settle(page);
  const p = await page.evaluate(id => {
    const c = window.bufferComputer ?? window.bufferDesktop, r = c.ui.regions.find(r => r.id === id);
    if (!r) throw Error("Missing control " + id);
    return c.screen.client(r.x + r.width / 2, r.y + .5);
  }, id);
  await page.mouse.move(p.x, p.y);
  await page.waitForFunction(id => { const c = window.bufferComputer ?? window.bufferDesktop; return c.ui.hit(c.pointer?.x, c.pointer?.y)?.id === id; }, id);
  await page.mouse.down(); await page.mouse.up(); await settle(page);
}
async function choose(page, label) {
  const id = await page.evaluate(label => (window.bufferComputer ?? window.bufferDesktop).ui.controls().find(r => r.id.startsWith("menu-") && r.label.trim().replace(/^\*\s*/, "") === label)?.id, label);
  if (!id) throw Error("Missing menu item " + label);
  await click(page, id);
}
async function viewMenu(page) {
  const direct = await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).ui.controls().some(r => r.id === "bar-View"));
  if (direct) await click(page, "bar-View");
  else { await click(page, "bar-more"); await choose(page, "View"); }
}
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", error => page.errors.push(error.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("article fonts load on both interfaces with aligned symbols, picking and preserved content", async ({ page }) => {
  test.setTimeout(60000);
  for (const route of ["/computer.html"]) {
    await ready(page, route);
    const before = await page.evaluate(() => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      if (window.bufferComputer) { const w = c.openApp("notebook", { text: "keep this text", dirty: true }, { animate: false }); return { id: w.id, bounds: w.bounds }; }
      c.layers.get("Drawing").set(10000, -222, "Z"); c.viewport.pan(7.25, -3.5); c.viewport.setZoom(1.3);
      return { project: c.project() };
    });
    for (const font of terminalFonts) {
      const result = await page.evaluate(async ({ font, before }) => {
        const c = window.bufferComputer ?? window.bufferDesktop, s = c.screen;
        await s.setTypography({ font: font.id, weight: font.defaultWeight, size: 16 });
        c.render();
        const r = s.element.getBoundingClientRect(), points = [[.5,.5],[5.5,5.5],[s.cols-.5,s.rows-.5]].map(([x,y]) => { const p = s.client(x,y); return { expected: [Math.floor(x),Math.floor(y)], actual: s.point(p.x,p.y) }; });
        const w = window.bufferComputer && c.manager.windows.find(w => w.id === before.id);
        return { font: s.typography, width: s.cellWidth, height: s.cellHeight, gaps: [s.gapX, r.width-s.cols*s.cellWidth-s.gapX, s.gapY, r.height-s.rows*s.cellHeight-s.menuInset*2-s.gapY], points,
          content: w ? { text: w.data.text, dirty: w.data.dirty, bounds: w.bounds } : c.project(),
          loaded: [font, font.supplement].filter(Boolean).every(face => [...document.fonts].some(f => f.family.replaceAll('"', '') === face.family && f.weight === String(font.defaultWeight) && f.status === "loaded")) };
      }, { font, before });
      expect(result.font).toEqual({ font: font.id, weight: font.defaultWeight, size: 16 });
      expect(result.loaded, font.name).toBe(true); expect(result.width).toBeGreaterThan(0); expect(result.height).toBeGreaterThan(0);
      expect(result.gaps[0]).toBeCloseTo(result.gaps[1], 8); expect(result.gaps[2]).toBeCloseTo(result.gaps[3], 8);
      for (const p of result.points) expect([p.actual.x,p.actual.y], font.name).toEqual(p.expected);
      if (before.project) { expect(result.content.layers).toEqual(before.project.layers); expect(result.content.view).toEqual(before.project.view); }
      else { expect(result.content.text).toBe("keep this text"); expect(result.content.dirty).toBe(true); }
      if (route === "/computer.html" && ["vt323", "victor-mono-italic"].includes(font.id)) await page.screenshot({ path: `.impeccable/review/terminal-fonts-${font.id}.png` });
    }
    expect(await page.locator("[data-font-probe], #stage canvas:not(.terminal-webgl), #stage select").count()).toBe(0);
  }
});



test("extended font menus select bottom entries, use real fallback weights and persist", async ({ page }) => {
  for (const route of ["/computer.html"]) {
    await ready(page, route);
    await viewMenu(page); await choose(page, "Font"); await choose(page, "Inconsolata");
    await click(page, "bar-View"); await choose(page, "Font weight"); await choose(page, "Black (900)");
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.typography)).toEqual({ font: "inconsolata", size: 16, weight: 900 });
    await click(page, "bar-View"); await choose(page, "Font"); await choose(page, "VT323");
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.typography.weight)).toBe(400);
    await click(page, "bar-View"); await choose(page, "Font"); await choose(page, "Victor Mono Italic");
    await page.evaluate(() => { if (window.bufferComputer) bufferComputer.saveSession(); else localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(bufferDesktop.project())); });
    await page.reload(); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page); await settle(page);
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.typography)).toEqual({ font: "victor-mono-italic", size: 16, weight: 400 });
  }
});

test("new fonts fit compact menus and keep picking at character-size limits", async ({ page }) => {
  await ready(page, "/computer.html"); await page.setViewportSize({ width: 390, height: 844 });
  for (const value of [{ font: "vt323", weight: 400, size: 10 }, { font: "victor-mono-italic", weight: 300, size: 24 }]) {
    await page.evaluate(async value => { await bufferComputer.screen.setTypography(value); bufferComputer.render(); }, value); await settle(page);
    const result = await page.evaluate(() => { const s = bufferComputer.screen, p = s.client(s.cols-.5,s.rows-.5); return { point: s.point(p.x,p.y), expected: [s.cols-1,s.rows-1], status: s.typographyStatus }; });
    expect([result.point.x,result.point.y]).toEqual(result.expected); expect(result.status).toBe("");
    await viewMenu(page); await choose(page, "Font"); await choose(page, "Inconsolata");
    expect(await page.evaluate(() => bufferComputer.screen.typography.font)).toBe("inconsolata");
  }
});

test("all article font weights are genuine loaded faces with consistent styled-run advances", async ({ page }) => {
  test.setTimeout(60000); await ready(page, "/computer.html");
  await page.evaluate(async () => { await bufferComputer.screen.setRenderer("html"); });
  const result = await page.evaluate(async ids => {
    const c = bufferComputer; await c.setSetting("display", { enabled: false }); const result = [];
    for (const font of c.screen.fonts.filter(f => ids.includes(f.id))) for (const weight of font.weights) {
      await c.screen.setTypography({ font: font.id, size: 16, weight });
      const s = c.screen; c.buffer.clearAll();
      for (let x=0; x<s.cols; x++) c.buffer.set(x, 5, "M", x%2 ? "#fff" : "#000", "#111");
      c.buffer.draw(); const row = document.querySelector('[data-buffer-y="5"]'), left = row.getBoundingClientRect().left;
      const delta = Math.max(...[0,10,50,s.cols-1].map(x => Math.abs(row.children[x].getBoundingClientRect().left-left-x*s.cellWidth)));
      result.push({ font: font.id, weight, delta, loaded: [...document.fonts].some(f => f.family.replaceAll('"', '') === font.family && f.weight === String(weight) && f.status === "loaded"), synthesis: getComputedStyle(row).fontSynthesis });
    }
    return result;
  }, terminalFonts.map(f => f.id));
  expect(result).toHaveLength(terminalFonts.reduce((sum, f) => sum+f.weights.length, 0));
  for (const r of result) { expect(r.loaded, r.font+r.weight).toBe(true); expect(r.delta, r.font+r.weight).toBeLessThan(.04); expect(r.synthesis).toBe("none"); }
});
