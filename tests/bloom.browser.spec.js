import { test, expect } from "@playwright/test";
import { signIn } from "./computer-session.js";

async function ready(page, route = "/computer.html") {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async () => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    if (window.bufferComputer) { await c.setSetting("idleEnabled", false); await c.setSetting("motion", false); }
    else c.state.paused = true;
    await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
  });
}
async function apply(page, value) {
  await page.evaluate(async value => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    await (c.setDisplayEffects ? c.setDisplayEffects(value) : c.setSetting("display", value));
  }, value);
}
async function click(page, label, id = null) {
  const point = await page.evaluate(async ({ label, id }) => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    await new Promise(requestAnimationFrame); await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
    const r = c.ui.controls().find(r => id ? r.id === id : r.id.startsWith("menu-") && r.label.trim().replace(/^\* /, "") === label);
    if (!r) throw Error("Missing control " + (id ?? label));
    return { ...c.screen.client(r.x + Math.min(2, r.width / 2), r.y + .5), id: r.id };
  }, { label, id });
  await page.mouse.move(point.x, point.y); await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect.poll(() => page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; return c.pointer && c.ui.hit(c.pointer.x, c.pointer.y)?.id; })).toBe(point.id);
  await page.mouse.down(); await page.mouse.up(); await page.evaluate(() => new Promise(requestAnimationFrame));
}
async function bloomMenu(page, control, value) {
  const direct = await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).ui.controls().some(r => r.id === "bar-View"));
  if (direct) await click(page, null, "bar-View"); else { await click(page, null, "bar-more"); await click(page, "View"); }
  await click(page, "Display effects"); await click(page, "Bloom");
  if (control) await click(page, control);
  if (value) await click(page, value);
}
async function fixture(page) {
  await apply(page, { enabled: true, led: false, scanlines: false, vignette: false, fisheye: false, bloom: false });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await page.waitForTimeout(60);
  return page.evaluate(() => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    c.screen.display.presentation.style.backgroundColor = "#000000";
    for (let y = 0; y < c.screen.rows; y++) for (let x = 0; x < c.screen.cols; x++) c.buffer.set(x, y, " ", "#000000", "#000000");
    for (const [x, color] of [[10, "#ffffff"], [22, "#bbbbbb"], [34, "#00ff00"], [50, "#07130c"]]) for (let y = 9; y < 14; y++) for (let i = 0; i < 4; i++) c.buffer.set(x + i, y, " ", color, color);
    c.buffer.draw();
    return { white: c.screen.client(14, 11.5), dim: c.screen.client(26, 11.5), colored: c.screen.client(38, 11.5), dark: c.screen.client(52, 11.5), dpr: devicePixelRatio };
  });
}
async function samples(page, png, points) {
  return page.evaluate(async ({ base64, points }) => {
    const image = new Image(); image.src = "data:image/png;base64," + base64; await image.decode();
    const canvas = document.createElement("canvas"); canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext("2d"); context.drawImage(image, 0, 0);
    return points.map(({ x, y }) => [...context.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3));
  }, { base64: png.toString("base64"), points });
}
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("both interfaces expose live bloom controls, save them and restore complete defaults", async ({ page }) => {
  for (const route of ["/", "/computer.html"]) {
    await ready(page, route);
    await bloomMenu(page, "Strength", "50%");
    await bloomMenu(page, "Spread (framebuffer px)", "4 px");
    await bloomMenu(page, "Brightness threshold", "25%");
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.display.settings)).toMatchObject({ bloom: true, bloomStrength: .5, bloomRadius: 4, bloomThreshold: .25 });
    await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; if (c.saveSession) c.saveSession(); else localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(c.project())); });
    await page.reload(); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.display.settings)).toMatchObject({ bloomStrength: .5, bloomRadius: 4, bloomThreshold: .25 });
    await bloomMenu(page, "Enabled"); expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.display.settings.bloom)).toBe(false);
    await click(page, null, "bar-View"); await click(page, "Display effects"); await click(page, "Reset display effects");
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.display.settings)).toMatchObject({ bloom: true, bloomStrength: 1, bloomRadius: 8, bloomThreshold: .25 });
  }
});

test("real rendered bloom adds a colored halo, respects brightness threshold and has a clean bypass", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 }); await ready(page);
  const { white, dim, colored, dark, dpr } = await fixture(page);
  const points = [white, dim, colored].map(p => ({ x: p.x * dpr + 3, y: p.y * dpr }));
  points.push({ x: dark.x * dpr, y: dark.y * dpr });
  const baseline = await samples(page, await page.screenshot(), points);
  await apply(page, { bloom: true, bloomStrength: 1, bloomRadius: 4, bloomThreshold: .2 });
  const glow = await samples(page, await page.screenshot(), points);
  expect(glow[0][0] - baseline[0][0]).toBeGreaterThan(20);
  expect(glow[1][0] - baseline[1][0]).toBeGreaterThan(5);
  expect(glow[2][1] - glow[2][0]).toBeGreaterThan(5);
  for (let channel = 0; channel < 3; channel++) expect(Math.abs(glow[3][channel] - baseline[3][channel])).toBeLessThanOrEqual(1);
  expect(Math.max(...glow[0]) - Math.min(...glow[0])).toBeLessThan(3);
  await apply(page, { bloomThreshold: .6 });
  const threshold = await samples(page, await page.screenshot(), points);
  expect(threshold[0][0]).toBeGreaterThan(20); expect(threshold[1][0]).toBeLessThan(3);
  await apply(page, { bloomStrength: 0 });
  expect(await samples(page, await page.screenshot(), points)).toEqual(baseline);
  expect(await page.locator("svg.terminal-filter-definitions").count()).toBe(0);
  await apply(page, { bloomStrength: 1, bloomThreshold: 1 });
  expect(await page.locator("svg.terminal-filter-definitions").count()).toBe(0);
});

test("bloom changes reuse the filter and lens, preserve exact picking and master bypass releases every effect", async ({ page }) => {
  await ready(page);
  const before = await page.evaluate(() => {
    const c = bufferComputer, d = c.screen.display;
    window.filterFixture = { svg: d.svg, filter: d.filter, image: d.nodes.image, map: d.map };
    return { builds: d.builds, filterBuilds: d.filterBuilds, point: c.screen.client(30.5, 12.5) };
  });
  for (const patch of [{ bloomStrength: 1.5 }, { bloomRadius: 16 }, { bloomThreshold: .85 }]) await apply(page, patch);
  expect(await page.evaluate(() => { const d = bufferComputer.screen.display, s = filterFixture; return { same: d.svg === s.svg && d.filter === s.filter && d.nodes.image === s.image && d.map === s.map, builds: d.builds, filterBuilds: d.filterBuilds }; })).toEqual({ same: true, builds: before.builds, filterBuilds: before.filterBuilds });
  await page.mouse.move(before.point.x, before.point.y);
  expect(await page.evaluate(() => ({ x: bufferComputer.pointer.x, y: bufferComputer.pointer.y }))).toEqual({ x: 30, y: 12 });
  await apply(page, { bloom: false });
  expect(await page.evaluate(() => bufferComputer.screen.display.map === filterFixture.map)).toBe(true);
  expect(await page.locator("svg.terminal-filter-definitions").count()).toBe(1);
  await apply(page, { enabled: false });
  expect(await page.evaluate(() => ({ filter: getComputedStyle(bufferComputer.screen.display.presentation).filter, map: bufferComputer.screen.display.map, bloom: document.querySelector("#stage").dataset.bloom }))).toEqual({ filter: "none", map: null, bloom: undefined });
  expect(await page.locator("svg.terminal-filter-definitions").count()).toBe(0);
  await apply(page, { enabled: true });
  expect(await page.locator("svg.terminal-filter-definitions").count()).toBe(1);
});

test("spread stays in framebuffer pixels at fractional DPR and bloom never changes the grid transform", async ({ browser }) => {
  const profiles = [];
  for (const dpr of [1, 2, 2.4]) {
    const context = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: dpr }), page = await context.newPage();
    try {
      await ready(page); await apply(page, { fisheye: false });
      const before = await page.evaluate(() => { const s = bufferComputer.screen; return { grid: [s.cols, s.rows], point: s.client(10.5, 10.5) }; });
      await apply(page, { fisheye: false, bloomRadius: 6 });
      expect(await page.evaluate(() => Number(bufferComputer.screen.display.nodes.blur.getAttribute("stdDeviation")))).toBeCloseTo(6 / dpr, 5);
      expect(await page.evaluate(() => [bufferComputer.screen.cols, bufferComputer.screen.rows])).toEqual(before.grid);
      expect(await page.evaluate(() => bufferComputer.screen.client(10.5, 10.5))).toEqual(before.point);
      await apply(page, { bloomRadius: 2 });
      expect(await page.evaluate(() => Number(bufferComputer.screen.display.nodes.blur.getAttribute("stdDeviation")))).toBeCloseTo(2 / dpr, 5);
      const scene = await fixture(page);
      await apply(page, { bloom: true, bloomRadius: 4, bloomStrength: 1.5, bloomThreshold: .2 });
      const profile = await samples(page, await page.screenshot(), [3, 8].map(offset => ({ x: scene.white.x * scene.dpr + offset, y: scene.white.y * scene.dpr })));
      expect(profile[0][0]).toBeGreaterThan(20); expect(profile[1][0]).toBeGreaterThan(5); profiles.push(profile[1][0]);
    } finally { await context.close(); }
  }
  expect(Math.max(...profiles) - Math.min(...profiles)).toBeLessThan(18);
});

test("pending lens work survives bloom edits and resizing, zero-size hosts and disposal leave no orphan filters", async ({ page }) => {
  await ready(page);
  expect(await page.evaluate(async () => {
    const c = bufferComputer, d = c.screen.display;
    const lens = c.setSetting("display", { fisheyeStrength: .18 });
    const request = d.request, promise = d.ready;
    await c.setSetting("display", { bloomRadius: 8, bloomStrength: .5 }); await lens;
    return { sameRequest: d.request === request && d.ready === promise, strength: d.map.strength, blur: Number(d.nodes.blur.getAttribute("stdDeviation")) };
  })).toEqual({ sameRequest: true, strength: .18, blur: 8 });
  await page.setViewportSize({ width: 1001, height: 777 });
  await page.waitForFunction(() => bufferComputer.screen.display.map?.width === 1001);
  expect(await page.locator("svg.terminal-filter-definitions").count()).toBe(1);
  const zero = await page.evaluate(async () => {
    const host = document.createElement("div"); host.style.cssText = "position:fixed;width:0;height:0;overflow:hidden"; document.body.append(host);
    const screen = new bufferComputer.screen.constructor(host);
    await screen.display.configure({ fisheye: false, bloom: true });
    const count = host.querySelectorAll("svg").length; screen.dispose(); host.remove(); return count;
  });
  expect(zero).toBe(0);
  await page.evaluate(async () => { const d = bufferComputer.screen.display, pending = d.configure({ fisheyeStrength: .35 }); bufferComputer.dispose(); await pending; await d.configure({ bloom: true }); });
  expect(await page.locator(".terminal-presentation,.terminal-display-texture,svg.terminal-filter-definitions").count()).toBe(0);
});

test("coarse narrow grids reach bloom controls through overflowing top menus on all pages", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ["/", "/computer.html"]) {
    await ready(page, route);
    await page.evaluate(async () => { const c = window.bufferComputer ?? window.bufferDesktop; await (c.setCharacterSize ? c.setCharacterSize(24) : c.setSetting("characterSize", 24)); c.render(); });
    await bloomMenu(page, "Spread (framebuffer px)", "12 px");
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.display.settings.bloomRadius)).toBe(12);
    await bloomMenu(page, "Brightness threshold", "75%");
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.display.settings.bloomThreshold)).toBe(.75);
  }
});

test("older saved display profiles gain bloom defaults while retaining the other display choices", async ({ page }) => {
  for (const route of ["/", "/computer.html"]) {
    await ready(page, route); await apply(page, { led: false, scanlinePitch: 12, bloom: false, bloomStrength: 1 });
    const saved = await page.evaluate(() => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      let key, data, settings;
      if (window.bufferComputer) {
        c.saveSession(); key = "buffer-computer-session-v2";
        data = JSON.parse(localStorage.getItem(key)); settings = data.settings.display;
      } else { key = "buffer-js-desktop-v4"; data = c.project(); settings = data.state.display; }
      for (const name of ["bloom", "bloomStrength", "bloomRadius", "bloomThreshold"]) delete settings[name];
      return { key, value: JSON.stringify(data) };
    });
    await page.addInitScript(({ key, value }) => localStorage.setItem(key, value), saved);
    await page.reload(); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).screen.display.settings)).toMatchObject({ led: false, scanlinePitch: 12, bloom: true, bloomStrength: 1, bloomRadius: 8, bloomThreshold: .25 });
  }
});

// These cases inspect HTML/SVG internals. WebGL has its own equally strict contract checks.
test.beforeEach(async ({page}) => { await page.addInitScript(() => localStorage.setItem("buffer-renderer-v1", "html")); });
