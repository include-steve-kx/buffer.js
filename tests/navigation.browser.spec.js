import { signIn } from "./computer-session.js";
import { test, expect } from "@playwright/test";

const routes = ["/", "/computer.html", "/playroom.html"];
async function ready(page, route = "/computer.html") {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
  await page.evaluate(async () => {
    const c = window.bufferComputer ?? window.bufferDesktop;
    if (window.bufferComputer) { await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); }
    else c.state.paused = true;
    await c.screen.display.ready; c.render();
  });
}
const click = async (page, id) => {
  const p = await page.evaluate(id => { const c = window.bufferComputer ?? window.bufferDesktop; c.render(); const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error(id); return c.screen.client(r.x + Math.min(2, r.width / 2), r.y + .5); }, id);
  await page.mouse.click(p.x, p.y);
};
const open = (page, app) => page.evaluate(app => {
  const c = bufferComputer; for (const w of [...c.manager.windows]) c.closeWindow(w, true);
  const w = c.openApp(app, app === "effects" ? { effect: "axes3d", paused: true, frozen: 2 } : {}, { animate: false, bounds: { x: 20, y: 6, width: 86, height: 28 } }); c.render(); return w.id;
}, app);
const canvasPoint = (page, id, x = .32, y = .63) => page.evaluate(({ id, x, y }) => { const c = bufferComputer, w = c.manager.windows.find(w => w.id === id), r = w.data.canvas; const p = c.screen.client(w.bounds.x + r.x + r.width * x, w.bounds.y + r.y + r.height * y); return { x: Math.round(p.x), y: Math.round(p.y) }; }, { id, x, y });
// Independent world-coordinate reference, including Graph's upward Y axis.
const sample = (page, id, point) => page.evaluate(({ id, point }) => {
  const c = bufferComputer, w = c.manager.windows.find(w => w.id === id), d = w.data, r = d.canvas, p = c.screen.point(point.x, point.y);
  const sx = p.fx - w.bounds.x - r.x, sy = p.fy - w.bounds.y - r.y;
  const world = w.app === "graph"
    ? { x: d.cx - d.range + sx / Math.max(1, r.width - 1) * d.range * 2, y: d.cy + d.range / 2 - sy / Math.max(1, r.height - 1) * d.range }
    : { x: d.camera.x + (sx - (w.app === "effects" ? r.width / 2 : 0)) / d.camera.zoom, y: d.camera.y + (sy - (w.app === "effects" ? r.height / 2 : 0)) / d.camera.zoom };
  return { world, zoom: w.app === "graph" ? 10 / d.range : d.camera.zoom, view: w.app === "graph" ? { x: d.cx, y: d.cy } : { x: d.camera.x, y: d.camera.y }, paused: d.paused, cells: d.cells?.size, size: c.screen.fontSize };
}, { id, point });
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("live Playroom preferences replace old per-page settings once while retaining documents and later choices", async ({ page }) => {
  await ready(page, "/");
  await page.evaluate(() => {
    const c = bufferDesktop; c.layers.get("Drawing").set(123, -77, "Z"); const project = c.project(); delete project.preferencesRevision;
    project.state = { ...project.state, theme: "paper", characterSize: 24, fontWeight: 700, display: { ...project.state.display, enabled: false } };
    localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(project));
    for (const key of ["buffer-computer-session-v1", "buffer-playroom-session-v1"]) localStorage.setItem(key, JSON.stringify({ version: 1, settings: { theme: "paper", characterSize: 24, fontWeight: 700, motion: false, minimize: "scale", idleEnabled: false, idleSeconds: 600, countdownSeconds: 60, display: { enabled: false } }, windows: [{ app: "notebook", title: "Kept note", bounds: { x: 15, y: 5, width: 65, height: 24 }, data: { text: "unsaved work", dirty: true } }] }));
  });
  for (const route of routes) {
    await page.goto(route); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    const current = await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop; return { settings: c.settings ?? c.state, kept: window.bufferComputer ? c.manager.windows.some(w => w.data.text === "unsaved work") : c.layers.get("Drawing").get(123, -77)?.c === "Z" }; });
    expect(current.kept).toBe(true);
    expect(current.settings).toMatchObject({ theme: "blue", characterSize: 16, fontWeight: 300, display: { enabled: true, led: true, ledStrength: .12, ledPitch: 5, scanlines: true, scanlineStrength: .08, scanlinePitch: 8, vignette: true, vignetteStrength: .3, fisheye: true, fisheyeStrength: .08 } });
    if (route !== "/") expect(current.settings).toMatchObject({ motion: true, minimize: "genie", idleEnabled: true, idleSeconds: 15, countdownSeconds: 10 });
    await page.evaluate(async () => { if (window.bufferComputer) { await bufferComputer.setSetting("theme", "amber"); bufferComputer.saveSession(); } else { bufferDesktop.setTheme("amber"); localStorage.setItem("buffer-js-desktop-v4", JSON.stringify(bufferDesktop.project())); } });
    await page.reload(); await page.waitForFunction(() => window.bufferComputer || window.bufferDesktop); await signIn(page);
    expect(await page.evaluate(() => (window.bufferComputer?.settings ?? window.bufferDesktop.state).theme)).toBe("amber");
  }
});

test("menu items include their top and bottom padding in hit and hover targets at every character size", async ({ page }) => {
  for (const route of routes) {
    await ready(page, route);
    for (const size of [10, 16, 24]) for (const fisheye of [false, true]) {
      await page.evaluate(async ({ size, fisheye }) => { const c = window.bufferComputer ?? window.bufferDesktop; if (window.bufferComputer) { await c.setSetting("characterSize", size); await c.setSetting("display", { fisheye }); } else { await c.setCharacterSize(size); await c.setDisplayEffects({ fisheye }); } await c.screen.display.ready; c.render(); }, { size, fisheye });
      const root = route === "/" ? "bar-File" : "bar-Computer";
      const points = await page.evaluate(root => {
        const c = window.bufferComputer ?? window.bufferDesktop, r = c.ui.regions.find(r => r.id === root), row = document.querySelector('[data-buffer-y="0"]'), next = document.querySelector('[data-buffer-y="1"]');
        return { height: row.getBoundingClientRect().height, expected: c.screen.cellHeight + 8, next: next.getBoundingClientRect().top - row.getBoundingClientRect().top, edges: [1 / c.screen.menuRowHeight, 1 - 1 / c.screen.menuRowHeight].map(y => c.screen.client(r.x + 2, y)) };
      }, root);
      expect(points.height).toBeCloseTo(points.expected, 5); expect(points.next).toBeCloseTo(points.height, 5);
      for (const p of points.edges) { await page.mouse.click(p.x, p.y); expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).menus.stack[0]?.parent)).toBe(root); await page.keyboard.press("Escape"); }
      await click(page, root);
      const p = await page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop, r = c.ui.regions.find(r => r.id === "bar-View"); return c.screen.client(r.x + 2, 1 - 1 / c.screen.menuRowHeight); });
      await page.mouse.move(p.x, p.y); expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).menus.stack[0]?.parent)).toBe("bar-View"); await page.keyboard.press("Escape");
    }
  }
});

test("Effects, Draw and Graph share anchored wheel zoom, plain-wheel pan, keyboard controls and persistence on both desktops", async ({ page }) => {
  for (const route of ["/computer.html", "/playroom.html"]) {
    await ready(page, route);
    for (const app of ["effects", "draw", "graph"]) {
      const id = await open(page, app), p = await canvasPoint(page, id); await page.mouse.move(p.x, p.y);
      const before = await sample(page, id, p); await page.keyboard.down("Control"); await page.mouse.wheel(0, -100); await page.keyboard.up("Control");
      await expect.poll(async () => (await sample(page, id, p)).zoom).toBeGreaterThan(before.zoom);
      const after = await sample(page, id, p); expect(after.world.x).toBeCloseTo(before.world.x, 6); expect(after.world.y).toBeCloseTo(before.world.y, 6); expect(after.size).toBe(before.size);
      await page.mouse.wheel(30, 50); await expect.poll(async () => (await sample(page, id, p)).view).not.toEqual(after.view); expect((await sample(page, id, p)).zoom).toBeCloseTo(after.zoom, 7);
      await page.locator("#stage").focus(); await page.keyboard.press("Home"); expect((await sample(page, id, p)).view).toEqual({ x: 0, y: 0 }); expect((await sample(page, id, p)).zoom).toBeCloseTo(after.zoom, 7);
      await page.keyboard.press("+"); expect((await sample(page, id, p)).zoom).toBeCloseTo(after.zoom * 1.2, 7);
      await page.keyboard.press("ArrowRight"); expect((await sample(page, id, p)).view.x).toBeGreaterThan(0);
      const saved = await sample(page, id, p); await page.evaluate(() => bufferComputer.saveSession());
      await page.reload(); await page.waitForFunction(() => window.bufferComputer); await signIn(page); await page.evaluate(async () => { await bufferComputer.setSetting("motion", false); await bufferComputer.setSetting("idleEnabled", false); });
      const restored = await page.evaluate(app => bufferComputer.manager.windows.find(w => w.app === app).id, app);
      const current = await sample(page, restored, await canvasPoint(page, restored)); expect(current.view).toEqual(saved.view); expect(current.zoom).toBeCloseTo(saved.zoom, 7);
    }
  }
});

test("middle/Space dragging never paints or toggles pause; cancel and blur release navigation", async ({ page }) => {
  await ready(page);
  for (const app of ["effects", "draw", "graph"]) {
    const id = await open(page, app), a = await canvasPoint(page, id), b = await canvasPoint(page, id, .5, .7), before = await sample(page, id, a);
    await page.mouse.move(a.x, a.y); await page.mouse.down({ button: "middle" }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up({ button: "middle" });
    const moved = await sample(page, id, a); expect(moved.view).not.toEqual(before.view); expect(moved.zoom).toBe(before.zoom); if (app === "draw") expect(moved.cells).toBe(0);
    await page.locator("#stage").focus(); await page.keyboard.down("Space"); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up(); await page.keyboard.up("Space");
    const spaced = await sample(page, id, a); expect(spaced.view).not.toEqual(moved.view); if (app === "effects") expect(spaced.paused).toBe(before.paused); if (app === "draw") expect(spaced.cells).toBe(0);
    await page.mouse.down({ button: "middle" }); await page.evaluate(() => window.dispatchEvent(new Event("blur"))); await page.mouse.up({ button: "middle" });
    await page.locator("#stage").focus(); await page.keyboard.press("Home"); expect((await sample(page, id, a)).view).toEqual({ x: 0, y: 0 });
  }
});

test("synthetic two-finger pinch keeps its midpoint anchored, avoids accidental Draw taps and releases both pointers", async ({ page }) => {
  await ready(page, "/playroom.html");
  for (const app of ["effects", "draw", "graph"]) {
    const id = await open(page, app);
    const result = await page.evaluate(id => {
      const c = bufferComputer, w = c.manager.windows.find(w => w.id === id), r = w.data.canvas, stage = document.querySelector("#stage");
      const send = (type, pointerId, x) => { const p = c.screen.client(w.bounds.x + r.x + r.width * x, w.bounds.y + r.y + r.height * .5); stage.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, pointerType: "touch", button: 0, clientX: p.x, clientY: p.y })); return p; };
      const world = (a, b) => { const p = c.screen.relative((a.x + b.x) / 2, (a.y + b.y) / 2), sx = p.fx - w.bounds.x - r.x, sy = p.fy - w.bounds.y - r.y, d = w.data; return w.app === "graph" ? { x: d.cx - d.range + sx / (r.width - 1) * d.range * 2, y: d.cy + d.range / 2 - sy / (r.height - 1) * d.range } : { x: d.camera.x + (sx - (w.app === "effects" ? r.width / 2 : 0)) / d.camera.zoom, y: d.camera.y + (sy - (w.app === "effects" ? r.height / 2 : 0)) / d.camera.zoom }; };
      const a = send("pointerdown", 11, .4), b = send("pointerdown", 12, .6), before = world(a, b);
      const a2 = send("pointermove", 11, .3), b2 = send("pointermove", 12, .7), after = world(a2, b2);
      const zoom = w.app === "graph" ? 10 / w.data.range : w.data.camera.zoom;
      send("pointercancel", 11, .3); send("pointerup", 12, .7);
      return { zoom, before, after, cells: w.data.cells?.size };
    }, id);
    expect(result.zoom).toBeGreaterThan(1.5); expect(result.after.x).toBeCloseTo(result.before.x, 6); expect(result.after.y).toBeCloseTo(result.before.y, 6); if (app === "draw") expect(result.cells).toBe(0);
    const a = await canvasPoint(page, id), b = await canvasPoint(page, id, .5, .7), before = await sample(page, id, a);
    await page.mouse.move(a.x, a.y); await page.mouse.down({ button: "middle" }); await page.mouse.move(b.x, b.y); await page.mouse.up({ button: "middle" }); expect((await sample(page, id, a)).view).not.toEqual(before.view);
  }
});

test("wheel deltas use the event location and line/page units; menus and controls cannot zoom a canvas beneath them", async ({ page }) => {
  for (const route of routes) {
    await ready(page, route); const computer = route !== "/", id = computer ? await open(page, "effects") : null;
    const result = await page.evaluate(({ computer, id }) => {
      const c = window.bufferComputer ?? window.bufferDesktop, win = computer && c.manager.windows.find(w => w.id === id), stage = document.querySelector("#stage");
      const control = c.ui.regions.find(r => r.id === (computer ? id + "-pause" : "effect-choice"));
      const view = computer ? c.ui.regions.find(r => r.viewport === win) : null;
      const read = () => computer ? { ...win.data.camera } : { x: c.camera.x, y: c.camera.y, zoom: c.camera.zoom };
      const send = (p, deltaY, deltaMode) => stage.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY, deltaMode, clientX: p.x, clientY: p.y }));
      const before = read(); send(c.screen.client(control.x + 1.5, control.y + .5), -4, 1); const blocked = read();
      const p = computer ? c.screen.client(view.x + view.width / 2, view.y + view.height / 2) : c.screen.client(35, c.screen.rows - 8);
      send(p, -4, 1); const zoomed = read();
      c.menus.open([{ label: "Held", children: [{ label: "Nested" }] }], 5, 5); c.render(); send(p, -1, 2);
      return { before, blocked, zoomed, menuBlocked: read() };
    }, { computer, id });
    expect(result.blocked).toEqual(result.before); expect(result.zoomed.zoom / result.before.zoom).toBeCloseTo(Math.exp(64 * .003), 6); expect(result.menuBlocked).toEqual(result.zoomed);
  }
});

test("window shadows fall on lower windows, follow stacking order and leave shadow pixels clickable through", async ({ page }) => {
  for (const route of ["/computer.html", "/playroom.html"]) {
    await ready(page, route);
    const result = await page.evaluate(() => {
      const c = bufferComputer; for (const w of [...c.manager.windows]) c.closeWindow(w, true);
      const rear = c.openApp("notebook", { text: ("R".repeat(80) + "\n").repeat(35) }, { animate: false, bounds: { x: 12, y: 4, width: 75, height: 30 } }); c.render();
      const beforeRight = c.buffer.get(72, 13), beforeBottom = c.buffer.get(27, 28);
      const front = c.openApp("notebook", { text: "Front" }, { animate: false, bounds: { x: 22, y: 8, width: 50, height: 20 } }); c.render();
      const theme = c.ui.theme, p = { x: front.bounds.x + front.bounds.width, y: front.bounds.y + 5 };
      const right = c.buffer.get(p.x, p.y), bottom = c.buffer.get(front.bounds.x + 5, front.bounds.y + front.bounds.height), hit = c.ui.hit(p.x, p.y)?.win?.id;
      c.manager.focus(rear); c.render();
      return { aspect: c.buffer.cellAspect, right, bottom, beforeRight, beforeBottom, hit, rear: rear.id, raised: c.buffer.get(p.x, p.y).backgroundColor, panel: theme.panel };
    });
    const dim = (color, distance) => "#" + color.slice(1).match(/../g).map(channel => Math.round(parseInt(channel, 16) * (1 - .3 * (1 - distance / 2) ** 2 * (1 + distance))).toString(16).padStart(2, "0")).join("");
    for (const [cell, before, distance] of [[result.right, result.beforeRight, result.aspect / 2], [result.bottom, result.beforeBottom, .5]]) {
      expect(cell.c).toBe("R"); expect(cell.c).toBe(before.c);
      expect(cell.color).toBe(dim(before.color, distance)); expect(cell.backgroundColor).toBe(dim(before.backgroundColor, distance));
    }
    expect(result.hit).toBe(result.rear); expect(result.raised).toBe(result.panel);
  }
});

test("shared panel shadows retain characters and multiply authored CSS colors without changing alpha", async ({ page }) => {
  for (const route of routes) {
    await ready(page, route);
    const result = await page.evaluate(() => {
      const c = window.bufferComputer ?? window.bufferDesktop;
      window.requestAnimationFrame = () => 0;
      for (let y = 6; y < 14; y++) for (let x = 8; x < 24; x++) c.buffer.set(x, y, "Q", "rgba(200, 100, 50, .5)", "hsl(120 100% 50%)");
      c.ui.box(10, 7, 8, 4); c.buffer.draw();
      const row = document.querySelector('[data-buffer-y="9"]');
      let offset = 0, actual;
      for (const run of row.childNodes) { if (18 >= offset && 18 < offset + run.textContent.length) { actual = getComputedStyle(run); break; } offset += run.textContent.length; }
      const normalized = value => {
        const numbers = value.match(/[\d.]+/g).map(Number);
        if (!value.startsWith("color(")) for (let i = 0; i < 3; i++) numbers[i] /= 255;
        return numbers;
      };
      const cell = c.buffer.get(18, 9), fg = normalized(actual.color), bg = normalized(actual.backgroundColor);
      c.ui.box(10, 7, 8, 4);
      const double = c.buffer.get(18, 9).color;
      return { aspect: c.buffer.cellAspect, cell, fg, bg, valid: CSS.supports("color", cell.color) && CSS.supports("color", double), double };
    });
    expect(result.cell.c).toBe("Q"); expect(result.valid).toBe(true);
    const t = 1 - result.aspect / 4, gain = 1 - .3 * t * t * (3 - 2 * t);
    for (const [i, value] of [200, 100, 50].map(n => n / 255 * gain).entries()) expect(result.fg[i]).toBeCloseTo(value, 4);
    // Chrome quantizes the origin alpha to 8 bits during relative-color conversion.
    expect(Math.abs(result.fg[3] - .5)).toBeLessThanOrEqual(1 / 255);
    for (const [i, value] of [0, gain, 0].entries()) expect(result.bg[i]).toBeCloseTo(value, 4);
    expect(result.double).not.toContain("from rgb(from");
    expect(Number(/calc\(r \* ([\d.]+)/.exec(result.double)[1])).toBeCloseTo(gain * gain, 7);
  }
});

test("opening a top or context menu during a captured pan cancels it across all pages", async ({ page }) => {
  for (const route of routes) {
    await ready(page, route); const id = route === "/" ? null : await open(page, "effects");
    const point = id ? await canvasPoint(page, id) : await page.evaluate(() => bufferDesktop.screen.client(35, 20));
    const read = () => page.evaluate(() => { const c = window.bufferComputer ?? window.bufferDesktop, view = window.bufferComputer ? c.manager.active.data.camera : c.camera; return { x: view.x, y: view.y, zoom: view.zoom }; });
    for (const menu of ["keyboard", "context"]) {
      await page.mouse.move(point.x, point.y); await page.mouse.down({ button: "middle" });
      if (menu === "keyboard") await page.keyboard.press("F10");
      else await page.evaluate(point => document.querySelector("#stage").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: point.x, clientY: point.y, button: 2 })), point);
      expect(await page.evaluate(() => (window.bufferComputer ?? window.bufferDesktop).menus.opened)).toBe(true);
      const before = await read(); await page.mouse.move(point.x + 65, point.y + 30); expect(await read()).toEqual(before);
      await page.mouse.up({ button: "middle" }); await page.keyboard.press("Escape");
      await page.mouse.move(point.x, point.y); await page.mouse.down({ button: "middle" }); await page.mouse.move(point.x + 45, point.y + 20); await page.mouse.up({ button: "middle" }); expect(await read()).not.toEqual(before);
    }
  }
});
