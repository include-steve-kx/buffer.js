import { test, expect } from "@playwright/test";
const ready = async (page) => {
  await page.goto("/");
  await page.waitForFunction(() => !!window.bufferDesktop);
};
const region = async (page, id) =>
  page.evaluate((id) => {
    const d = window.bufferDesktop;
    d.render();
    const r = d.ui.regions.find((r) => r.id === id);
    if (!r) throw new Error("Missing control " + id);
    return d.screen.client(r.x + Math.min(r.width / 2, 3), r.y + 0.5);
  }, id);
const click = async (page, id) => {
  const p = await region(page, id);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(40);
};
const findMenu = async (page, label) =>
  page.evaluate((label) => {
    const d = window.bufferDesktop;
    d.render();
    const r = [...d.ui.regions]
      .reverse()
      .find(
        (r) =>
          r.id.startsWith("menu-") && r.label.replace(/^[*\s]+/g, "") === label,
      );
    if (!r) throw new Error("Missing menu item " + label);
    return d.screen.client(r.x + 3, r.y + 0.5);
  }, label);
const menuClick = async (page, label) => {
  const p = await findMenu(page, label);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(40);
};
test.beforeEach(async ({ page }) => {
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e)));
});
test.afterEach(async ({ page }) => expect(page.errors).toEqual([]));
test("XYZ demo is selectable, highlights remain in stage, and pause and clear cover its labels", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => { window.bufferDesktop.state.paused = true; });
  await click(page, "effect-choice");
  await menuClick(page, "3D XYZ axes");
  await page.mouse.move(500, 800);
  await page.evaluate(() => {
    window.sceneHighlights = () => {
      const d = window.bufferDesktop, style = getComputedStyle(document.getElementById("stage"));
      const ink = style.getPropertyValue("--ink").trim(), panel = style.getPropertyValue("--panel").trim();
      const cells = [];
      for (let y = 1; y < d.screen.rows - 1; y++)
        for (let x = 0; x < d.screen.cols; x++) {
          const c = d.buffer.get(x, y);
          if (c.color === ink && c.backgroundColor === panel && !d.ui.hit(x, y)) cells.push([x, y, c.c]);
        }
      return cells;
    };
    window.bufferDesktop.render();
  });
  const before = await page.evaluate(() => window.sceneHighlights());
  expect(before.length).toBeGreaterThan(15);
  for (const axis of ["X", "Y", "Z"]) expect(before.some((c) => c[2] === axis), axis).toBe(true);
  expect(await page.evaluate(() => window.bufferDesktop.buffer.text())).toContain("(0,0,0)");
  expect(await page.locator("canvas,svg:not(.terminal-filter-definitions),button,select").count()).toBe(0);
  await page.waitForTimeout(350);
  await page.evaluate(() => window.bufferDesktop.render());
  expect(await page.evaluate(() => window.sceneHighlights())).toEqual(before);
  await page.evaluate(() => { window.bufferDesktop.clearContent("effect"); window.bufferDesktop.render(); });
  expect(await page.evaluate(() => window.sceneHighlights().length)).toBe(0);
  await page.evaluate(() => { window.bufferDesktop.history.undo(); window.bufferDesktop.render(); });
  expect(await page.evaluate(() => window.sceneHighlights().length)).toBeGreaterThan(15);
});
test("every dynamic effect has theme-palette highlights and authored layers draw above them", async ({ page }) => {
  await ready(page);
  await page.mouse.move(500, 800);
  const result = await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    const results = [];
    for (const theme of ["blue", "orchid", "phosphor", "amber", "paper"])
      for (const effect of d.effects) {
        d.setTheme(theme); d.setEffect(effect.id); d.render();
        const style = getComputedStyle(document.getElementById("stage"));
        const ink = style.getPropertyValue("--ink").trim(), panel = style.getPropertyValue("--panel").trim();
        let count = 0;
        for (let y = 1; y < d.screen.rows - 1; y++)
          for (let x = 0; x < d.screen.cols; x++) {
            const cell = d.buffer.get(x, y);
            if (cell.color === ink && cell.backgroundColor === panel && !d.ui.hit(x, y)) count++;
          }
        results.push({ theme, id: effect.id, count });
      }
    d.setTheme("blue"); d.setEffect("sphere3d"); d.render();
    return { results, globe: d.buffer.text(), authored: d.layers.get("Drawing").cells.size + d.layers.get("Sprites").cells.size };
  });
  for (const item of result.results) expect(item.count, item.theme + ":" + item.id).toBeGreaterThan(0);
  expect(result.globe).toMatch(/Cape Town|Dakar|Rio de Janeiro|Cairo|London|New York|Tokyo|Sydney|Delhi|Singapore|Honolulu|Santiago|Auckland/);
  expect(result.authored).toBe(0);
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.inspector = false; d.setEffect("axes3d"); d.render();
    const style = getComputedStyle(document.getElementById("stage"));
    const panel = style.getPropertyValue("--panel").trim(), backgroundColor = style.getPropertyValue("--background").trim();
    for (let y = 2; y < d.screen.rows - 1; y++)
      for (let x = 10; x < d.screen.cols; x++)
        if (d.buffer.get(x, y).backgroundColor === panel && !d.ui.hit(x, y)) {
          const p = d.camera.screenToWorld(x + 0.5, y + 0.5);
          d.layers.get("Drawing").set(Math.floor(p.x), Math.floor(p.y), { c: "!", color: style.getPropertyValue("--foreground").trim(), backgroundColor });
          d.render();
          return d.buffer.get(x, y).c === "!" && d.buffer.get(x, y).backgroundColor === backgroundColor;
        }
    return false;
  })).toBe(true);
});
test("font weight defaults to Light and can be changed in shared-grid Display settings and saved", async ({ page }) => {
  await ready(page);
  expect(await page.locator("#stage").evaluate((el) => getComputedStyle(el).fontWeight)).toBe("300");
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    d.viewport.pan(7.25, -3.5); d.viewport.setZoom(1.3);
    d.layers.get("Drawing").set(10000, -222, "Z");
  });
  const before = await page.evaluate(() => window.bufferDesktop.project());
  await click(page, "bar-View");
  await menuClick(page, "Display settings");
  await click(page, "font-weight");
  await menuClick(page, "Extra light (200)");
  expect(await page.locator("#stage").evaluate((el) => getComputedStyle(el).fontWeight)).toBe("200");
  const after = await page.evaluate(() => window.bufferDesktop.project());
  expect(after.state.fontWeight).toBe(200);
  expect(after.state.characterSize).toBe(before.state.characterSize);
  expect(after.view).toEqual(before.view);
  expect(after.layers).toEqual(before.layers);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("buffer-js-desktop-v4") ?? "{}").state?.fontWeight)).toBe(200);
  await page.reload();
  await page.waitForFunction(() => !!window.bufferDesktop);
  expect(await page.locator("#stage").evaluate((el) => getComputedStyle(el).fontWeight)).toBe("200");
  await page.evaluate(async () => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    const legacy = d.project(); delete legacy.state.fontWeight;
    await d.importProject(legacy);
  });
  expect(await page.evaluate(() => window.bufferDesktop.state.fontWeight)).toBe(300);
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop, before = JSON.stringify(d.project());
    const invalid = d.project(); invalid.state.fontWeight = 450;
    try { d.importProject(invalid); return false; }
    catch { return JSON.stringify(d.project()) === before; }
  })).toBe(true);
  await page.evaluate(async () => {
    const d = window.bufferDesktop;
    d.setCharacterSize(20); await d.setFontWeight(700); d.openWindow("display");
  });
  await click(page, "character-default");
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop;
    return [d.state.characterSize, d.state.fontWeight];
  })).toEqual([16, 300]);
});
test("all bundled weights load real faces and preserve grid geometry, picking and world data", async ({ page }) => {
  await ready(page);
  await page.mouse.move(500, 400);
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true; d.viewport.setZoom(1.3); d.layers.get("Drawing").set(-10000, 222, "Z");
    document.getElementById("stage").addEventListener("pointermove", (e) => {
      window.fontTestPointer = { x: e.clientX, y: e.clientY };
    });
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate((size) => window.bufferDesktop.setCharacterSize(size), width === 390 ? 24 : 16);
    await page.mouse.move(Math.min(width - 30, 500), 400);
    const before = await page.evaluate(() => {
      const d = window.bufferDesktop;
      return { size: d.state.characterSize, cols: d.screen.cols, rows: d.screen.rows, view: d.project().view };
    });
    for (const weight of [100, 200, 300, 400, 500, 600, 700]) {
      const result = await page.evaluate(async (weight) => {
        const d = window.bufferDesktop;
        await d.setFontWeight(weight);
        await document.fonts.load(`${weight} ${d.state.characterSize}px "IBM Plex Mono"`);
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        d.render();
        const start = d.screen.client(0, 0), end = d.screen.client(d.screen.cols, d.screen.rows);
        const rect = document.getElementById("stage").getBoundingClientRect();
        const point = d.screen.client(5.5, 10.5), hit = d.screen.point(point.x, point.y);
        return {
          weight: getComputedStyle(document.getElementById("stage")).fontWeight,
          loaded: [...document.fonts].some((f) => f.family.includes("IBM Plex Mono") && f.weight === String(weight) && f.status === "loaded"),
          size: d.state.characterSize, cols: d.screen.cols, rows: d.screen.rows,
          view: d.project().view, cell: d.layers.get("Drawing").get(-10000, 222).c,
          hit, pointer: d.pointer, expectedPointer: d.screen.point(window.fontTestPointer.x, window.fontTestPointer.y),
          gapX: [start.x - rect.left, rect.right - end.x],
          gapY: [start.y - rect.top, rect.bottom - end.y],
          controlsValid: d.ui.regions.every((r) => r.x >= 0 && r.y >= 0 && r.x + r.width <= d.screen.cols && r.y + r.height <= d.screen.rows),
        };
      }, weight);
      expect(result.weight).toBe(String(weight)); expect(result.loaded).toBe(true);
      expect(result.size).toBe(before.size);
      expect(result.cols).toBe(before.cols); expect(result.rows).toBe(before.rows);
      expect(result.view).toEqual(before.view); expect(result.cell).toBe("Z");
      expect(result.hit.x).toBe(5); expect(result.hit.y).toBe(10);
      expect(result.pointer).toEqual(result.expectedPointer);
      expect(result.gapX[0]).toBeCloseTo(result.gapX[1], 6);
      expect(result.gapY[0]).toBeCloseTo(result.gapY[1], 6);
      expect(result.controlsValid).toBe(true);
    }
  }
});
test("hover help is delayed, painted in stage cells, and never intercepts clicks", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => { window.bufferDesktop.state.paused = true; });
  const file = await region(page, "bar-File");
  await page.mouse.move(file.x, file.y);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.bufferDesktop.tooltips.visible)).toBe(false);
  await expect.poll(() => page.evaluate(() => window.bufferDesktop.tooltips.layout?.id)).toBe("bar-File");
  expect(await page.evaluate(() => window.bufferDesktop.buffer.text())).toContain("New drawing, save, or import");
  await page.setViewportSize({ width: 1442, height: 962 });
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.bufferDesktop.tooltips.visible)).toBe(false);
  await expect.poll(() => page.evaluate(() => window.bufferDesktop.tooltips.layout?.id)).toBe("bar-File");
  expect(await page.locator("[title], [role=tooltip]").count()).toBe(0);
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop;
    return d.ui.hit(d.pointer.x, d.pointer.y).id;
  })).toBe("bar-File");
  await page.mouse.click(file.x, file.y);
  expect(await page.evaluate(() => window.bufferDesktop.tooltips.visible)).toBe(false);
  expect(await page.evaluate(() => window.bufferDesktop.menus.opened)).toBe(true);
  await page.keyboard.press("Escape");
  const brush = await region(page, "tool-brush");
  await page.mouse.move(brush.x, brush.y);
  await expect.poll(() => page.evaluate(() => window.bufferDesktop.tooltips.layout?.id)).toBe("tool-brush");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(650);
  expect(await page.evaluate(() => window.bufferDesktop.tooltips.visible)).toBe(false);
  await page.mouse.click(brush.x, brush.y);
  expect(await page.evaluate(() => window.bufferDesktop.state.tool)).toBe("brush");
  expect(await page.locator("#grid-control-tool-brush").getAttribute("aria-description")).toContain("Draw (B)");
});
test("one top row and floating bottom status preserve scene backgrounds in every theme", async ({ page }) => {
  await ready(page);
  const result = await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.clearContent("all"); d.state.inspector = false; d.state.paused = false;
    return ["blue", "orchid", "phosphor", "amber", "paper"].map((name) => {
      d.setTheme(name); d.render();
      const row = d.screen.rows - 1;
      return {
        theme: name,
        topHeight: d.ui.regions.find((r) => r.id === "menubar").height,
        oldBar: d.ui.regions.some((r) => r.id === "statusbar"),
        extraTop: d.buffer.get(30, 1).c,
        aboveBottom: d.buffer.get(30, row - 1).c,
        background: d.buffer.get(30, row - 1).backgroundColor,
        status: d.buffer.get(1, row),
        text: d.buffer.text().split("\n")[row],
        fullscreen: d.ui.regions.find((r) => r.id === "fullscreen"),
        cols: d.screen.cols, row,
      };
    });
  });
  for (const item of result) {
    expect(item.topHeight).toBe(1);
    expect(item.oldBar).toBe(false);
    expect(item.extraTop).toBe(" ");
    expect(item.aboveBottom).toBe(" ");
    expect(item.status.backgroundColor).toBe(item.background);
    expect(item.status.color).not.toBe(item.background);
    const light = (color) => [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
      const c = parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
      return sum + weight * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    }, 0);
    const a = light(item.status.color), b = light(item.background);
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
    expect(item.text).toContain("[RUNNING]");
    expect(item.fullscreen.x).toBe(item.cols - 4);
    expect(item.fullscreen.y).toBe(item.row);
  }
  await page.evaluate(() => { window.bufferDesktop.setTool("brush"); });
  const p = await page.evaluate(() => {
    const d = window.bufferDesktop;
    return d.screen.client(50.5, d.screen.rows - 1.5);
  });
  await page.mouse.click(p.x, p.y);
  expect(await page.evaluate(() => window.bufferDesktop.layers.get("Drawing").cells.size)).toBe(1);
});
test("clear actions cover machines and all scene content, with undo, redo and persistence", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true; d.setMode("automata"); d.setTool("interact");
    d.automaton.clear(); d.automaton.set(10000, -10000, 1);
    d.layers.get("Drawing").set(2, 3, "D");
    d.layers.get("Sprites").set(5, 6, "S");
    d.layers.add("User notes", { zIndex: 35 }).set(7, 8, "N");
  });
  await click(page, "bar-Edit");
  await menuClick(page, "Clear machines & circuits");
  expect(await page.evaluate(() => window.bufferDesktop.automaton.cells.size)).toBe(0);
  expect(await page.evaluate(() => window.bufferDesktop.layers.get("Drawing").cells.size)).toBe(1);
  expect(await page.evaluate(() => window.bufferDesktop.layers.get("Sprites").cells.size)).toBe(1);
  await page.evaluate(() => window.bufferDesktop.history.undo());
  expect(await page.evaluate(() => window.bufferDesktop.automaton.get(10000, -10000))).toBe(1);
  await click(page, "bar-Edit");
  await menuClick(page, "Clear all");
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop;
    return [d.automaton.cells.size, d.layers.get("Drawing").cells.size,
      d.layers.get("Sprites").cells.size, d.layers.get("User notes").cells.size,
      d.state.effectEnabled, d.state.simulationEnabled, d.history.capture().pulses.length];
  })).toEqual([0, 0, 0, 0, false, false, 0]);
  await page.evaluate(() => window.bufferDesktop.history.undo());
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop;
    return [d.automaton.get(10000, -10000), d.layers.get("Drawing").get(2, 3).c,
      d.layers.get("Sprites").get(5, 6).c, d.layers.get("User notes").get(7, 8).c,
      d.state.effectEnabled, d.state.simulationEnabled];
  })).toEqual([1, "D", "S", "N", true, true]);
  await page.evaluate(() => window.bufferDesktop.history.redo());
  await page.waitForTimeout(550);
  await page.reload();
  await page.waitForFunction(() => !!window.bufferDesktop);
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.setMode("effects"); d.setMode("automata");
    return [d.state.effectEnabled, d.state.simulationEnabled, d.automaton.cells.size];
  })).toEqual([false, false, 0]);
  await page.evaluate(() => window.bufferDesktop.loadMachine("wire-clock"));
  expect(await page.evaluate(() => window.bufferDesktop.state.simulationEnabled)).toBe(true);
  expect(await page.evaluate(() => window.bufferDesktop.automaton.cells.size)).toBeGreaterThan(0);
});
test("clearing effects, click waves, sprites and drawing affects only its chosen content", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    d.layers.get("Drawing").set(0, 0, "D"); d.layers.get("Sprites").set(1, 0, "S");
  });
  await page.mouse.click(550, 500);
  expect(await page.evaluate(() => window.bufferDesktop.history.capture().pulses.length)).toBe(1);
  await click(page, "bar-Edit"); await menuClick(page, "Clear click waves");
  expect(await page.evaluate(() => window.bufferDesktop.history.capture().pulses.length)).toBe(0);
  await page.evaluate(() => window.bufferDesktop.history.undo());
  expect(await page.evaluate(() => window.bufferDesktop.history.capture().pulses.length)).toBe(1);
  await click(page, "clear-effect");
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop;
    return [d.state.effectEnabled, d.layers.get("Drawing").get(0, 0).c, d.layers.get("Sprites").get(1, 0).c];
  })).toEqual([false, "D", "S"]);
  await click(page, "restart");
  expect(await page.evaluate(() => window.bufferDesktop.state.effectEnabled)).toBe(true);
  await page.evaluate(() => window.bufferDesktop.clearContent("sprites"));
  expect(await page.evaluate(() => window.bufferDesktop.layers.get("Drawing").cells.size)).toBe(1);
  await page.evaluate(() => window.bufferDesktop.clearContent("drawing"));
  expect(await page.evaluate(() => window.bufferDesktop.layers.get("Drawing").cells.size)).toBe(0);
  expect(await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.layers.get("Dynamic effect").visible = false;
    d.layers.get("Drawing").set(4, 4, "X");
    d.clearContent("drawing"); d.history.undo();
    return d.layers.get("Dynamic effect").visible;
  })).toBe(false);
});
test("tooltips clamp to a narrow coarse grid and fullscreen stays at the bottom right", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true; d.state.inspector = false; d.setCharacterSize(24);
  });
  const p = await region(page, "fullscreen");
  await page.mouse.move(p.x, p.y);
  await expect.poll(() => page.evaluate(() => window.bufferDesktop.tooltips.layout?.id)).toBe("fullscreen");
  const r = await page.evaluate(() => {
    const d = window.bufferDesktop;
    return { ...d.tooltips.layout, cols: d.screen.cols, rows: d.screen.rows };
  });
  expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThan(0);
  expect(r.x + r.width).toBeLessThan(r.cols);
  expect(r.y + r.height).toBeLessThan(r.rows);
  await page.mouse.click(180, 300);
  expect(await page.evaluate(() => window.bufferDesktop.tooltips.visible)).toBe(false);
});
test("fullscreen uses the stage, supports Alt Enter, and refreshes layout and picking", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "chrome", "Native fullscreen automation is verified in Chrome.");
  await ready(page);
  await click(page, "fullscreen");
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe("stage");
  await expect.poll(() => page.evaluate(() => window.bufferDesktop.ui.regions.find((r) => r.id === "fullscreen")?.description)).toBe("Exit fullscreen");
  const result = await page.evaluate(() => {
    const d = window.bufferDesktop, p = d.screen.client(30.5, 20.5);
    return { point: d.screen.point(p.x, p.y), cells: d.buffer.width * d.buffer.height,
      expected: d.screen.cols * d.screen.rows, label: d.ui.regions.find((r) => r.id === "fullscreen").description };
  });
  expect(result.point.x).toBe(30); expect(result.point.y).toBe(20);
  expect(result.cells).toBe(result.expected); expect(result.label).toBe("Exit fullscreen");
  await page.keyboard.press("Alt+Enter");
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  await click(page, "effect-text");
  await page.keyboard.press("Alt+Enter");
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe("stage");
  await page.keyboard.press("Alt+Enter");
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
});
test("unavailable fullscreen reports an in-stage error without breaking controls", async ({ page }) => {
  await ready(page);
  await page.evaluate(() => Object.defineProperty(document.getElementById("stage"), "requestFullscreen", {
    configurable: true, value: () => Promise.reject(new DOMException("Fullscreen blocked by browser", "NotAllowedError")),
  }));
  await click(page, "fullscreen");
  await expect(page.locator("[aria-live]")).toContainText("Could not change fullscreen");
  expect(await page.evaluate(() => window.bufferDesktop.buffer.text())).toContain("Could not change fullscreen");
  await click(page, "tool-brush");
  expect(await page.evaluate(() => window.bufferDesktop.state.tool)).toBe("brush");
});
test("all visible UI, windows, controls and debug text share the stage cell buffer", async ({
  page,
}) => {
  await ready(page);
  await click(page, "show-layers");
  await page.evaluate(() => window.bufferDesktop.openWindow("debug"));
  await page.waitForTimeout(60);
  await page.mouse.move(100, 800);
  await page.waitForTimeout(40);
  const r = await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.render();
    return {
      outside: [...document.body.children].filter(
        (e) => e !== document.querySelector("#stage") && e.tagName !== "SCRIPT" && !e.matches(".desktop-cursor"),
      ).length,
      native: document.querySelectorAll(
        "header,footer,aside,button,select,canvas,svg:not(.terminal-filter-definitions)",
      ).length,
      text: d.buffer.text(),
      rows: document.querySelectorAll("#stage .terminal-ink > [data-buffer-y]").length,
      expected: d.screen.rows,
    };
  });
  expect(r.outside).toBe(0);
  expect(r.native).toBe(0);
  expect(r.rows).toBe(r.expected);
  expect(r.text).toContain("Diagnostics");
  expect(r.text).toContain("Layer");
  expect(r.text).not.toMatch(
    /buffer\.js|EVERY CELL|HTML CHARACTER DESKTOP|TEXT EFFECT\s*\//i,
  );
});
test("a detached HTML image cursor leaves only its highlighted target in the stage buffer", async ({
  page,
}) => {
  await ready(page);
  await page.mouse.move(500, 400);
  await page.waitForTimeout(70);
  const r = await page.evaluate(() => {
    const d = window.bufferDesktop,
      p = d.pointer;
    return {
      background: d.buffer.get(p.x, p.y).backgroundColor,
      accent: getComputedStyle(document.querySelector("#stage"))
        .getPropertyValue("--accent")
        .trim(),
      cursor: getComputedStyle(document.querySelector("#stage .terminal-ink > span")).cursor,
      rootCursor: getComputedStyle(document.documentElement).cursor,
      assets: Object.values(d.cursor.images).map((i) => [i.complete, i.naturalWidth, i.naturalHeight]),
    };
  });
  expect(r.background).toBe(r.accent);
  expect(r.cursor).toBe("none");
  expect(r.cursor).toBe(r.rootCursor);
  expect(r.assets).toHaveLength(11);
  expect(r.assets.every(([ready, w, h]) => ready && w === 16 && h === 16)).toBe(true);
});
test("cell-rendered selectors and hidden text editing operate without HTML form chrome", async ({
  page,
}) => {
  await ready(page);
  await click(page, "effect-choice");
  await menuClick(page, "Digital rain");
  await click(page, "effect-text");
  await page.locator(".terminal-input").fill("HELLO");
  expect(await page.evaluate(() => window.bufferDesktop.state.text)).toBe(
    "HELLO",
  );
  await page.keyboard.press("Enter");
  await click(page, "theme-choice");
  await menuClick(page, "Purple");
  expect(await page.locator("#stage").getAttribute("data-theme")).toBe(
    "orchid",
  );
});
test("nested menus are cells, can overlap windows, and support keyboard navigation", async ({
  page,
}) => {
  await ready(page);
  await click(page, "bar-Experiments");
  const p = await findMenu(page, "Dynamic effects");
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(80);
  expect(
    await page.evaluate(() => window.bufferDesktop.menus.stack.length),
  ).toBe(2);
  await menuClick(page, "Text tunnel");
  expect(await page.evaluate(() => window.bufferDesktop.state.effect)).toBe(
    "tunnel",
  );
  await page.keyboard.press("F10");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.bufferDesktop.menus.opened)).toBe(
    false,
  );
});
test("middle drag pans even when started over controls; screen UI stays anchored", async ({
  page,
}) => {
  await ready(page);
  const p = await region(page, "effect-choice"),
    before = await page.evaluate(() => ({
      x: window.bufferDesktop.camera.x,
      rect: window.bufferDesktop.ui.regions.find(
        (r) => r.id === "effect-choice",
      ).x,
    }));
  await page.mouse.move(p.x, p.y);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(p.x - 130, p.y + 55, { steps: 5 });
  await page.mouse.up({ button: "middle" });
  const after = await page.evaluate(() => ({
    x: window.bufferDesktop.camera.x,
    rect: window.bufferDesktop.ui.regions.find((r) => r.id === "effect-choice")
      .x,
  }));
  expect(after.x).toBeGreaterThan(before.x + 10);
  expect(after.rect).toBe(before.rect);
});
test("space drag pans without toggling pause and pointer cancellation leaves the next drag usable", async ({
  page,
}) => {
  await ready(page);
  await page.locator("#stage").focus();
  const paused = await page.evaluate(() => window.bufferDesktop.state.paused);
  await page.keyboard.down("Space");
  await page.mouse.move(430, 350);
  await page.mouse.down();
  await page.mouse.move(580, 410, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up("Space");
  expect(await page.evaluate(() => window.bufferDesktop.state.paused)).toBe(
    paused,
  );
  await page.evaluate(() => window.bufferDesktop.setTool("pan"));
  await page.mouse.move(430, 350);
  await page.mouse.down();
  await page.dispatchEvent("#stage", "pointercancel", {
    pointerId: 1,
    clientX: 430,
    clientY: 350,
  });
  await page.mouse.up();
  const before = await page.evaluate(() => window.bufferDesktop.camera.x);
  await page.mouse.move(400, 350);
  await page.mouse.down();
  await page.mouse.move(550, 350, { steps: 4 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.bufferDesktop.camera.x)).toBeLessThan(
    before - 10,
  );
});
test("wheel pans, tiny modified-wheel zoom is continuous and preserves the exact pointer anchor", async ({
  page,
}) => {
  await ready(page);
  await page.mouse.move(500, 400);
  const before = await page.evaluate(() => ({
    y: window.bufferDesktop.camera.y,
    z: window.bufferDesktop.camera.zoom,
  }));
  await page.mouse.wheel(15, 20);
  await page.waitForTimeout(50);
  expect(
    await page.evaluate(() => window.bufferDesktop.camera.y),
  ).toBeGreaterThan(before.y);
  expect(await page.evaluate(() => window.bufferDesktop.camera.zoom)).toBe(
    before.z,
  );
  const anchor = await page.evaluate(() => {
    const d = window.bufferDesktop,
      p = d.screen.point(500, 400);
    return d.camera.screenToWorld(p.fx, p.fy);
  });
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -1);
  await page.keyboard.up("Control");
  await page.waitForTimeout(50);
  const after = await page.evaluate(() => {
    const d = window.bufferDesktop,
      p = d.screen.point(500, 400);
    return { ...d.camera.screenToWorld(p.fx, p.fy), zoom: d.camera.zoom };
  });
  expect(after.zoom).toBeGreaterThan(before.z);
  expect(after.zoom).toBeLessThan(before.z + 0.01);
  expect(after.x).toBeCloseTo(anchor.x, 8);
  expect(after.y).toBeCloseTo(anchor.y, 8);
});
test("zoom controls do not resize the stage grid or move its menus", async ({
  page,
}) => {
  await ready(page);
  const before = await page.evaluate(() => ({
    cols: window.bufferDesktop.screen.cols,
    size: window.bufferDesktop.screen.cellWidth,
  }));
  await click(page, "zoom-in");
  const after = await page.evaluate(() => ({
    cols: window.bufferDesktop.screen.cols,
    size: window.bufferDesktop.screen.cellWidth,
    zoom: window.bufferDesktop.camera.zoom,
  }));
  expect(after.cols).toBe(before.cols);
  expect(after.size).toBe(before.size);
  expect(after.zoom).toBeGreaterThan(1);
});
test("drawing, single-stroke undo and transparent layers still work in world coordinates", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => {
    window.bufferDesktop.state.paused = true;
    window.bufferDesktop.setTool("brush");
  });
  await page.mouse.move(430, 380);
  await page.mouse.down();
  await page.mouse.move(580, 410, { steps: 7 });
  await page.mouse.up();
  const count = await page.evaluate(
    () => window.bufferDesktop.layers.get("Drawing").cells.size,
  );
  expect(count).toBeGreaterThan(10);
  await page.evaluate(() => window.bufferDesktop.history.undo());
  expect(
    await page.evaluate(
      () => window.bufferDesktop.layers.get("Drawing").cells.size,
    ),
  ).toBe(0);
  await page.evaluate(() => window.bufferDesktop.history.redo());
  expect(
    await page.evaluate(
      () => window.bufferDesktop.layers.get("Drawing").cells.size,
    ),
  ).toBe(count);
});
test("automata work offscreen and starting patterns can be selected and stamped", async ({
  page,
}) => {
  await ready(page);
  await click(page, "automata-tab");
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    d.automaton.clear();
    for (let x = 10000; x < 10003; x++) d.automaton.set(x, 10000, 1);
    d.step();
  });
  expect(
    await page.evaluate(() => window.bufferDesktop.automaton.get(10001, 9999)),
  ).toBe(1);
  await click(page, "pattern-choice");
  await menuClick(page, "Pulsar");
  expect(await page.evaluate(() => window.bufferDesktop.state.pattern)).toBe(
    "pulsar",
  );
  await page.mouse.click(500, 450);
  expect(
    await page.evaluate(() => window.bufferDesktop.automaton.cells.size),
  ).toBeGreaterThan(40);
});
test("a context menu stamps on top and a window title drags by grid cells", async ({
  page,
}) => {
  await ready(page);
  await page.mouse.click(500, 400, { button: "right" });
  await page.waitForTimeout(60);
  expect(
    await page.evaluate(
      () => window.bufferDesktop.menus.stack[0]?.items[0].label,
    ),
  ).toBe("Place Robot");
  await menuClick(page, "Place Robot");
  expect(
    await page.evaluate(
      () => window.bufferDesktop.layers.get("Sprites").cells.size,
    ),
  ).toBeGreaterThan(5);
  await click(page, "choose-sprites");
  const before = await page.evaluate(
    () => window.bufferDesktop.windows.get("sprites").x,
  );
  const p = await region(page, "window-sprites");
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x + 100, p.y + 32, { steps: 5 });
  await page.mouse.up();
  expect(
    await page.evaluate(() => window.bufferDesktop.windows.get("sprites").x),
  ).toBeGreaterThan(before + 10);
});
test("camera position, authored cells and project imports round trip without partial mutation", async ({
  page,
}) => {
  await ready(page);
  const r = await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.layers.get("Drawing").set(-100, 30, "<");
    d.camera.x = 21.375;
    d.camera.y = -13.5;
    d.camera.zoomAt(1.173);
    const p = d.project();
    d.layers.get("Drawing").clear();
    d.importProject(p);
    let rejected = false;
    try {
      d.importProject({
        ...p,
        automaton: { ...p.automaton, cells: [[null, 0, 1]] },
      });
    } catch {
      rejected = true;
    }
    return {
      cell: d.layers.get("Drawing").get(-100, 30).c,
      rejected,
      x: d.camera.x,
      y: d.camera.y,
      zoom: d.camera.zoom,
    };
  });
  expect(r).toMatchObject({
    cell: "<",
    rejected: true,
    x: 21.375,
    y: -13.5,
    zoom: 1.173,
  });
  await page.locator("#stage").focus();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("buffer-js-desktop-v4") ?? "{}").view
            ?.x,
      ),
    )
    .toBeGreaterThan(21.375);
  const saved = await page.evaluate(() => window.bufferDesktop.project().view);
  await page.reload();
  await page.waitForFunction(() => window.bufferDesktop);
  expect(
    await page.evaluate(() => window.bufferDesktop.project().view),
  ).toEqual(saved);
});
test("RLE is editable in a grid field and sparse large patterns remain bounded", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => window.bufferDesktop.openWindow("rule"));
  await page.waitForTimeout(30);
  await click(page, "rle");
  await page.locator(".terminal-input").fill("o100000bo100000$o!");
  await page.keyboard.press("Escape");
  await click(page, "apply-rle");
  expect(
    await page.evaluate(
      () => window.bufferDesktop.patterns.at(-1).cells.length,
    ),
  ).toBe(3);
  expect(await page.evaluate(() => window.bufferDesktop.state.tool)).toBe(
    "stamp",
  );
});
test("small viewports use the same grid and can hide controls without overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await page.mouse.move(60, 500);
  await click(page, "close-controls");
  expect(await page.evaluate(() => window.bufferDesktop.state.inspector)).toBe(
    false,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(await page.locator("body > :not(#stage):not(script):not(.desktop-cursor)").count()).toBe(0);
});
test("unchanged buffer draws skip DOM writes and HTML-like characters remain text", async ({
  page,
}) => {
  await ready(page);
  const r = await page.evaluate(async () => {
    const Buffer = window.bufferDesktop.buffer.constructor;
    const el = document.createElement("div");
    el.hidden = true;
    document.querySelector("#stage").append(el);
    const b = new Buffer(100, 8, el);
    b.writeText(0, 0, "<script>");
    b.draw();
    const writes = b.stats.totalLineWrites;
    b.draw();
    const r = {
      same: writes === b.stats.totalLineWrites,
      scripts: el.querySelectorAll("script").length,
    };
    b.dispose();
    el.remove();
    return r;
  });
  expect(r).toEqual({ same: true, scripts: 0 });
});
test("the original software 3D example still renders", async ({ page }) => {
  await page.goto("/classic.html");
  await expect(page.locator("#buffer-container > span").first()).toBeVisible();
  expect(
    (await page.locator("#buffer-container").textContent()).length,
  ).toBeGreaterThan(1000);
});

test("two-finger touch pinch zooms and pans, then releases cleanly", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Multi-touch input is driven through Chrome DevTools.",
  );
  await ready(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: 350, y: 400, id: 0 },
      { x: 650, y: 400, id: 1 },
    ],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: 300, y: 450, id: 0 },
      { x: 700, y: 450, id: 1 },
    ],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await page.waitForTimeout(50);
  const cam = await page.evaluate(() => window.bufferDesktop.project().view);
  expect(cam.zoom).toBeGreaterThan(1.2);
  expect(cam.y).toBeLessThan(0);
  await page.evaluate(() => window.bufferDesktop.setTool("pan"));
  await page.mouse.move(400, 350);
  await page.mouse.down();
  await page.mouse.move(500, 350, { steps: 3 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.bufferDesktop.camera.x)).toBeLessThan(
    cam.x,
  );
});

test("previous desktop arrangement is painted into the same rows as the scene", async ({
  page,
}) => {
  await ready(page);
  const r = await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    d.render();
    const get = (id) => d.ui.regions.find((r) => r.id === id);
    const first = d.screen.client(0, 0),
      last = d.screen.client(d.screen.cols, d.screen.rows);
    return {
      toolbar: get("tool-palette").x,
      inspector: get("surface-controls").x,
      menu: get("bar-File").y,
      tabs: get("effects-tab").y,
      screenWidth: d.screen.cols,
      rows: d.screen.rows,
      direct: [...document.querySelector("#stage").children].filter(
        (e) =>
          !e.matches("[data-buffer-y],.terminal-input,.terminal-accessibility,.terminal-presentation,.terminal-display-texture,.terminal-filter-definitions"),
      ).length,
      visible: [...document.querySelectorAll("#stage .terminal-ink > [data-buffer-y]")]
        .map((e) => e.textContent)
        .join("\n"),
      expected: d.buffer.text(),
      left: first.x,
      right: innerWidth - last.x,
      top: first.y,
      bottom: innerHeight - last.y,
    };
  });
  expect(r.toolbar).toBeLessThan(5);
  expect(r.inspector).toBeGreaterThan(r.screenWidth - 45);
  expect(r.menu).toBe(0);
  expect(r.tabs).toBeLessThan(8);
  expect(r.direct).toBe(0);
  expect(r.visible).toBe(r.expected);
  expect(r.left).toBeCloseTo(r.right, 6);
  expect(r.top).toBeCloseTo(r.bottom, 6);
});

test("wheel over short inspector scrolls its content while world and tabs stay still", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 550 });
  await ready(page);
  await click(page, "automata-tab");
  await page.evaluate(() => {
    window.bufferDesktop.state.paused = true;
    window.bufferDesktop.render();
  });
  const before = await page.evaluate(() => {
    const d = window.bufferDesktop;
    return {
      view: d.project().view,
      tabs: d.ui.regions.find((r) => r.id === "automata-tab"),
    };
  });
  const p = await region(page, "surface-controls");
  await page.mouse.move(p.x + 80, p.y + 90);
  await page.mouse.wheel(0, 650);
  await page.waitForTimeout(70);
  const after = await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.render();
    return {
      view: d.project().view,
      tabs: d.ui.regions.find((r) => r.id === "automata-tab"),
      palette: !!d.ui.regions.find((r) => r.id === "theme-choice"),
    };
  });
  expect(after.view).toEqual(before.view);
  expect(after.tabs.y).toBe(before.tabs.y);
  expect(after.palette).toBe(true);
  await click(page, "theme-choice");
  await menuClick(page, "Purple");
  expect(await page.evaluate(() => window.bufferDesktop.state.theme)).toBe(
    "orchid",
  );
});

test("controls, menu layers and empty window interiors never paint through to the world", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    d.setTool("brush");
  });
  await click(page, "choose-sprites");
  await page.waitForTimeout(30);
  const p = await region(page, "surface-sprites");
  await page.mouse.click(p.x, p.y + 55);
  await click(page, "bar-Experiments");
  await menuClick(page, "Dynamic effects");
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(
      () => window.bufferDesktop.layers.get("Drawing").cells.size,
    ),
  ).toBe(0);
});

test("picking and centered edge gaps stay aligned when stage is embedded at a fractional size", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => {
    const el = document.querySelector("#stage");
    Object.assign(el.style, {
      left: "70px",
      top: "40px",
      right: "auto",
      bottom: "auto",
      width: "1001px",
      height: "701px",
    });
    const d = window.bufferDesktop;
    d.state.paused = true;
    d.viewport.measure();
    d.render();
  });
  await page.evaluate(async () => {
    await window.bufferDesktop.screen.display.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.mouse.move(500, 400);
  await expect.poll(() => page.evaluate(() => !!window.bufferDesktop.pointer)).toBe(true);
  const r = await page.evaluate(() => {
    const d = window.bufferDesktop,
      p = d.pointer;
    const q = d.screen.client(p.x, p.y),
      r = d.screen.client(p.x + 1, p.y + 1);
    return {
      q,
      r,
      p,
      highlight: d.buffer.get(p.x, p.y).backgroundColor,
      accent: getComputedStyle(document.querySelector("#stage"))
        .getPropertyValue("--accent")
        .trim(),
    };
  });
  expect(r.q.x).toBeLessThanOrEqual(500);
  expect(r.r.x).toBeGreaterThan(500);
  expect(r.q.y).toBeLessThanOrEqual(400);
  expect(r.r.y).toBeGreaterThan(400);
  expect(r.highlight).toBe(r.accent);
});

test("a hidden procedural layer stays hidden and screen-space declarative overlays stay anchored", async ({
  page,
}) => {
  await ready(page);
  const r = await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    d.state.inspector = false;
    d.layers.get("Dynamic effect").visible = false;
    const l = d.layers.add("Screen note", { zIndex: 100, space: "screen" });
    l.writeText(30, 25, "NOTE", { color: "#ff00ff" });
    d.render();
    const before = d.buffer.get(30, 25).c;
    d.viewport.pan(10.5, -2.25);
    d.render();
    return {
      before,
      after: d.buffer.get(30, 25).c,
      visible: d.layers.get("Dynamic effect").visible,
    };
  });
  expect(r).toEqual({ before: "N", after: "N", visible: false });
});

test("a context menu opened before the first left click handles Escape", async ({
  page,
}) => {
  await ready(page);
  await page.mouse.click(500, 400, { button: "right" });
  await page.waitForTimeout(40);
  expect(await page.evaluate(() => bufferDesktop.menus.opened)).toBe(true);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => bufferDesktop.menus.opened)).toBe(false);
});

test("touch drags scroll the inspector without painting, panning or leaving a mouse cursor", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Real multi-touch input uses Chrome DevTools.",
  );
  await page.setViewportSize({ width: 1024, height: 550 });
  await ready(page);
  await click(page, "automata-tab");
  await page.evaluate(() => {
    bufferDesktop.state.paused = true;
    bufferDesktop.render();
  });
  const p = await region(page, "surface-controls");
  const x = p.x + 80,
    y = p.y + 200;
  const before = await page.evaluate(() => bufferDesktop.project().view);
  const cdp = await page.context().newCDPSession(page);
  // The padded menu leaves one fewer content row at this height. Reach the
  // inspector's end with real swipes instead of assuming three is sufficient.
  for (let swipe = 0; swipe < 4; swipe++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 0 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: y - 200, id: 0 }],
    });
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  await page.waitForTimeout(60);
  const r = await page.evaluate(() => {
    const d = bufferDesktop;
    d.render();
    return {
      view: d.project().view,
      palette: !!d.ui.regions.find((r) => r.id === "theme-choice"),
      drawn: d.layers.get("Drawing").cells.size,
      blackPixels: d.buffer.b
        .flat()
        .filter((p) => p.color === "#000000" || p.backgroundColor === "#000000")
        .length,
    };
  });
  expect(r.view).toEqual(before);
  expect(r.palette).toBe(true);
  expect(r.drawn).toBe(0);
  expect(r.blackPixels).toBe(0);
});

test("Tab focus stays visible on both grid sliders and arrow keys adjust values without panning", async ({
  page,
}) => {
  await ready(page);
  await page.locator("#stage").focus();
  for (const [mode, id, setting] of [
    ["effects", "effect-speed", "effectSpeed"],
    ["automata", "step-rate", "speed"],
  ]) {
    await page.evaluate((mode) => {
      const d = bufferDesktop;
      d.setMode(mode);
      d.state.paused = true;
      d.ui.focus = null;
      d.render();
    }, mode);
    let found = false;
    for (let n = 0; n < 50; n++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((id) => bufferDesktop.ui.focus === id, id)) {
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
    const before = await page.evaluate(
      ({ id, setting }) => {
        const d = bufferDesktop;
        d.render();
        const r = d.ui.regions.find((r) => r.id === id),
          c = d.buffer.get(r.x, r.y);
        return {
          color: c.color,
          bg: c.backgroundColor,
          theme: getComputedStyle(document.querySelector("#stage"))
            .getPropertyValue("--selected")
            .trim(),
          value: d.state[setting],
          view: d.project().view,
        };
      },
      { id, setting },
    );
    expect(before.bg).toBe(before.theme);
    await page.keyboard.press("ArrowRight");
    const after = await page.evaluate(
      (setting) => ({
        value: bufferDesktop.state[setting],
        view: bufferDesktop.project().view,
      }),
      setting,
    );
    expect(after.value).toBeGreaterThan(before.value);
    expect(after.view).toEqual(before.view);
  }
});

test("View character size changes actual cell count independently of world zoom and survives reload", async ({
  page,
}) => {
  await ready(page);
  await page.mouse.move(500, 400);
  await page.evaluate(() => {
    const d = bufferDesktop;
    d.state.paused = true;
    d.viewport.pan(7.25, -3.5);
    d.viewport.setZoom(1.3);
    d.layers.get("Drawing").set(10000, -222, "Z");
    d.render();
  });
  const before = await page.evaluate(() => ({
    view: bufferDesktop.project().view,
    cols: bufferDesktop.screen.cols,
    rows: bufferDesktop.screen.rows,
    size: bufferDesktop.state.characterSize,
  }));
  expect(before.size).toBe(16);
  await click(page, "bar-View");
  const p = await findMenu(page, "Character size");
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(50);
  await menuClick(page, "20 px");
  const after = await page.evaluate(() => {
    const d = bufferDesktop;
    return {
      view: d.project().view,
      cols: d.screen.cols,
      rows: d.screen.rows,
      size: d.state.characterSize,
      cell: d.layers.get("Drawing").get(10000, -222).c,
      pointer: d.pointer,
      point: d.screen.point(500, 400),
    };
  });
  expect(after.view).toEqual(before.view);
  expect(after.cols).toBeLessThan(before.cols);
  expect(after.rows).toBeLessThan(before.rows);
  expect(after.cell).toBe("Z");
  expect(after.size).toBe(20);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("buffer-js-desktop-v4") ?? "{}").state
            ?.characterSize,
      ),
    )
    .toBe(20);
  await page.reload();
  await page.waitForFunction(() => bufferDesktop);
  expect(await page.evaluate(() => bufferDesktop.state.characterSize)).toBe(20);
});

test("character sizing keeps hit regions, source cells and centered margins consistent at desktop and narrow widths", async ({
  page,
}) => {
  await ready(page);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of [10, 16, 20, 24]) {
      const result = await page.evaluate(async (size) => {
        const d = bufferDesktop;
        await d.setCharacterSize(size);
        await d.screen.display.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        d.state.paused = true;
        d.render();
        const r = document.querySelector("#stage").getBoundingClientRect(),
          p = d.screen.client(5.5, 10.5),
          hit = d.screen.point(p.x, p.y);
        const end = d.screen.client(d.screen.cols, d.screen.rows),
          start = d.screen.client(0, 0);
        return {
          hit,
          valid: d.ui.regions.every(
            (c) =>
              c.x >= 0 &&
              c.y >= 0 &&
              c.x + c.width <= d.screen.cols &&
              c.y + c.height <= d.screen.rows,
          ),
          gapX: [start.x - r.left, r.right - end.x],
          gapY: [start.y - r.top, r.bottom - end.y],
          overflow: document.documentElement.scrollWidth > innerWidth,
        };
      }, size);
      expect(result.hit.x).toBe(5);
      expect(result.hit.y).toBe(10);
      expect(result.valid).toBe(true);
      expect(result.overflow).toBe(false);
      expect(result.gapX[0]).toBeCloseTo(result.gapX[1], 6);
      expect(result.gapY[0]).toBeCloseTo(result.gapY[1], 6);
    }
  }
});

test("artwork import, search, transparent stamping and project export retain text and credit", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => {
    bufferDesktop.state.paused = true;
    bufferDesktop.openWindow("art-import");
    bufferDesktop.render();
  });
  await click(page, "ascii-name");
  await page.locator(".terminal-input").fill("Archive test");
  await page.keyboard.press("Escape");
  await click(page, "ascii-source");
  await page.locator(".terminal-input").fill("Artist / source");
  await page.keyboard.press("Escape");
  await click(page, "ascii-art");
  await page.locator(".terminal-input").fill("  <X>\n  /|\\");
  await page.keyboard.press("Escape");
  await click(page, "ascii-add");
  const r = await page.evaluate(() => {
    const d = bufferDesktop,
      p = d.project();
    const a = d.sprites.find((s) => s.id === d.state.sprite);
    d.importProject(p);
    return {
      a,
      restored: d.sprites.find((s) => s.id === a.id),
      version: p.version,
    };
  });
  expect(r.a.art).toBe("  <X>\n  /|\\");
  expect(r.restored.source).toBe("Artist / source");
  expect(r.version).toBe(4);
  await page.evaluate(() => {
    bufferDesktop.openWindow("sprites");
    bufferDesktop.render();
  });
  await click(page, "sprite-search");
  await page.locator(".terminal-input").fill("Archive test");
  await page.keyboard.press("Escape");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          bufferDesktop.ui.regions.filter((r) =>
            r.id.startsWith("sprite-imported-"),
          ).length,
      ),
    )
    .toBe(1);
});

test("machine gallery loads a real periodic Wireworld clock and preserves authored drawing", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => {
    const d = bufferDesktop;
    d.layers.get("Drawing").set(-400, 100, "D");
    d.openWindow("machines");
    d.render();
  });
  await click(page, "machine-wire-clock");
  const r = await page.evaluate(() => {
    const d = bufferDesktop;
    const encode = () =>
      JSON.stringify(
        [...d.automaton.cells.values()].sort((a, b) => a.y - b.y || a.x - b.x),
      );
    const before = encode();
    for (let i = 0; i < 68; i++) d.step();
    return {
      same: encode() === before,
      rule: d.automaton.rule.kind,
      mode: d.state.mode,
      paused: d.state.paused,
      drawing: d.layers.get("Drawing").get(-400, 100).c,
    };
  });
  expect(r).toEqual({
    same: true,
    rule: "wire",
    mode: "automata",
    paused: true,
    drawing: "D",
  });
});

test("RLE import applies declared Wireworld states and rejects unsupported rules before mutation", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => {
    bufferDesktop.openWindow("rule");
    bufferDesktop.render();
  });
  await click(page, "rle");
  await page
    .locator(".terminal-input")
    .fill("#N Signal\nx = 7, y = 1, rule = Wireworld\n2AB4A!");
  await click(page, "apply-rle");
  expect(
    await page.evaluate(() => ({
      rule: bufferDesktop.automaton.rule.kind,
      name: bufferDesktop.patterns.at(-1).name,
      states: bufferDesktop.patterns.at(-1).cells.map((c) => c[2]),
    })),
  ).toEqual({ rule: "wire", name: "Signal", states: [1, 1, 2, 1, 1, 1, 1] });
  await page.evaluate(() => {
    bufferDesktop.state.paused = true;
  });
  const before = await page.evaluate(() => bufferDesktop.project());
  await page.evaluate(() => {
    bufferDesktop.openWindow("rule");
    bufferDesktop.render();
  });
  await click(page, "rle");
  await page
    .locator(".terminal-input")
    .fill("x = 1,y = 1,rule = LifeHistory\no!");
  await click(page, "apply-rle");
  const after = await page.evaluate(() => bufferDesktop.project());
  expect(after.customPatterns).toEqual(before.customPatterns);
  expect(after.automaton).toEqual(before.automaton);
});

test("cursor states follow tools, controls and captured drags without grid snapping", async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => {
    bufferDesktop.state.paused = true;
    bufferDesktop.clearContent("all");
  });
  const root = page.locator("html");
  const p = await page.evaluate(() => bufferDesktop.screen.client(45.15, 18.5));
  await page.mouse.move(p.x, p.y);
  await page.locator("#stage").focus();
  const before = await page.evaluate(() => ({ ...bufferDesktop.pointer }));
  await page.mouse.move(p.x + 3, p.y);
  const after = await page.evaluate(() => ({ ...bufferDesktop.pointer }));
  expect(after.x).toBe(before.x);
  expect(after.fx).toBeGreaterThan(before.fx);
  for (const [key, state] of [["b", "pencil"], ["e", "eraser"], ["s", "crosshair"], ["t", "text"], ["v", "grab"], ["i", "arrow"]]) {
    await page.keyboard.press(key);
    await expect(root).toHaveAttribute("data-cursor", state);
    await expect(page.locator("img.desktop-cursor")).toBeVisible();
    await expect(page.locator("img.desktop-cursor")).toHaveAttribute("src", new RegExp("/" + state + "\\.png$"));
  }
  const control = await region(page, "bar-File");
  await page.mouse.move(control.x, control.y);
  await expect(root).toHaveAttribute("data-cursor", "link");
  await page.keyboard.down("Space");
  await expect(root).toHaveAttribute("data-cursor", "grab");
  await page.mouse.down();
  await expect(root).toHaveAttribute("data-cursor", "grabbing");
  await page.mouse.move(0, 0);
  await expect(root).toHaveAttribute("data-cursor", "grabbing");
  await page.mouse.up();
  await page.keyboard.up("Space");
  await page.mouse.move(0, 0);
  await expect(root).toHaveAttribute("data-cursor", "arrow");
  expect(await page.evaluate(() => bufferDesktop.pointer)).toBeNull();
  expect(await page.evaluate(() => bufferDesktop.buffer.b.flat().some((p) => p.color === "#000000"))).toBe(false);
});

// These cases inspect HTML/SVG internals. WebGL has its own equally strict contract checks.
test.beforeEach(async ({page}) => { await page.addInitScript(() => localStorage.setItem("buffer-renderer-v1", "html")); });
