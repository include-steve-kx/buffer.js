import { test, expect } from "@playwright/test";
import { signIn } from "./computer-session.js";
import { revealScrollControl } from "./scrollbar-helpers.js";
import { defaultPreferences, preferencesRevision } from "../src/preferences.js";

async function arrive(page, route = "/computer.html", motion = false) {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer);
  await page.evaluate(async motion => { const c = bufferComputer; await c.setSetting("idleEnabled", false); await c.setSetting("motion", motion); await c.setSetting("display", { ...c.settings.display, enabled: false }); c.render(); }, motion);
  await page.waitForFunction(() => bufferComputer.login.state === "ready");
}
async function click(page, id) {
  const p = await page.evaluate(async id => {
    const c = bufferComputer; await c.screen.typographyReady; await new Promise(requestAnimationFrame); await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
    const r = c.ui.regions.find(r => r.id === id); if (!r) throw Error("Missing control " + id);
    return c.screen.client(r.x + Math.min(2, r.width / 2), r.y + .5);
  }, id);
  await page.mouse.click(p.x, p.y); await page.evaluate(() => new Promise(requestAnimationFrame));
}
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("promoted local defaults reach fresh and restored sessions only once", async ({ page }) => {
  await page.goto("/"); await page.waitForFunction(() => window.bufferComputer?.login.state === "ready");
  const snapshot = () => page.evaluate(() => {
    const c = bufferComputer, style = getComputedStyle(document.getElementById("stage"));
    return { settings: c.settings, fontSize: style.fontSize, fontWeight: style.fontWeight,
      highlight: style.getPropertyValue("--highlightBackground").trim(), renderer: c.screen.rendererInfo.effective };
  });
  expect(await snapshot()).toEqual({ settings: defaultPreferences(), fontSize: "18px", fontWeight: "400", highlight: "#a9aec1", renderer: "webgl2" });
  await signIn(page);
  await page.evaluate(() => {
    const c = bufferComputer;
    c.openApp("notebook", { text: "Keep this unfinished document", dirty: true }, { animate: false }); c.saveSession();
    const saved = JSON.parse(localStorage.getItem("buffer-computer-session-v2"));
    saved.preferencesRevision = "playroom-2026-12-01";
    saved.settings = { ...saved.settings, theme: "paper", font: "iosevka-fixed", characterSize: 12, fontWeight: 300, display: { enabled: false } };
    localStorage.setItem("buffer-computer-session-v2", JSON.stringify(saved));
  });
  // Seed on load because pagehide normally saves the in-memory profile.
  const oldSession = await page.evaluate(() => localStorage.getItem("buffer-computer-session-v2"));
  await page.addInitScript(saved => localStorage.setItem("buffer-computer-session-v2", saved), oldSession);
  await page.reload(); await page.waitForFunction(() => window.bufferComputer?.login.state === "ready");
  expect(await snapshot()).toEqual({ settings: defaultPreferences(), fontSize: "18px", fontWeight: "400", highlight: "#a9aec1", renderer: "webgl2" });
  expect(await page.evaluate(() => bufferComputer.manager.windows.some(w => w.app === "notebook" && w.data.text === "Keep this unfinished document" && w.data.dirty))).toBe(true);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("buffer-computer-session-v2")).preferencesRevision)).toBe(preferencesRevision);
  await page.evaluate(async () => { await bufferComputer.setSetting("theme", "orchid"); bufferComputer.saveSession(); });
  // A new page in the same context keeps storage but avoids replaying the old fixture.
  const later = await page.context().newPage();
  await later.goto("/computer.html"); await later.waitForFunction(() => window.bufferComputer);
  expect(await later.evaluate(() => bufferComputer.settings.theme)).toBe("orchid"); await later.close();
});

test("account icon signs in without a password by click, Enter or Space", async ({ page }) => {
  for (const submit of ["icon", "Enter", "Space"]) {
    await arrive(page, "/computer.html", true);
    expect(await page.evaluate(() => ({ user: bufferComputer.login.username, password: bufferComputer.login.password, controls: bufferComputer.ui.controls().map(r => r.id) }))).toEqual({ user: "admin", password: "", controls: ["login-user", "login-back", "login-submit"] });
    expect(await page.evaluate(() => ({ width: bufferComputer.login.surface.width, effect: bufferComputer.screensaverEffect, dock: bufferComputer.ui.regions.some(r => r.id.startsWith("dock-")) }))).toMatchObject({ width: 32, effect: expect.any(String), dock: false });
    expect(await page.evaluate(() => bufferComputer.ui.regions.some(r => r.input))).toBe(false);
    if (submit === "icon") await click(page, "login-user"); else await page.keyboard.press(submit);
    await page.waitForFunction(() => !bufferComputer.login.active);
    expect(await page.evaluate(() => bufferComputer.ui.controls().some(r => r.id.startsWith("dock-")))).toBe(true);
    expect(await page.locator('[data-password-editor]').inputValue()).toBe("");
    await page.reload(); await page.waitForFunction(() => window.bufferComputer?.login.state === "ready");
    expect(await page.evaluate(() => bufferComputer.login.username)).toBe("admin");
    await expect(page.locator('#stage canvas.terminal-webgl')).toHaveCount(1);
    await expect(page.locator('#stage [data-buffer-y], #stage video, #stage select, #stage iframe')).toHaveCount(0);
  }
});

test("login owns input and hides its password field until a password is set", async ({ page }) => {
  await arrive(page);
  const count = await page.evaluate(() => bufferComputer.manager.windows.length);
  for (const key of ["F10", "Control+n", "Control+Enter", "Control+Alt+Shift+KeyK"]) await page.keyboard.press(key);
  await page.mouse.click(15, 15, { button: "right" }); await page.mouse.wheel(0, 200);
  expect(await page.evaluate(() => ({ count: bufferComputer.manager.windows.length, menu: bufferComputer.menus.opened, dialog: bufferComputer.dialog }))).toEqual({ count, menu: false, dialog: null });
  expect(await page.evaluate(() => bufferComputer.ui.regions.some(r => r.id === "login-password"))).toBe(false);
  for (let i = 0; i < 6; i++) { await page.keyboard.press("Tab"); expect(await page.evaluate(() => bufferComputer.ui.focus)).toMatch(/^login-/); }
  await click(page, "login-user"); await page.waitForFunction(() => !bufferComputer.login.active);
});

test("wake hint is bottom-centered with an opaque highlight in every theme and on a narrow grid", async ({ page }) => {
  await arrive(page); await signIn(page);
  for (const viewport of [{ width: 1440, height: 960 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    for (const theme of ["blue", "orchid", "phosphor", "amber", "paper"]) {
      await page.evaluate(async theme => { const c = bufferComputer; await c.setSetting("theme", theme); c.startSaver("virus"); c.render(); }, theme);
      const hint = await page.evaluate(() => {
        const c = bufferComputer; c.render(); const y = c.screen.rows - 2;
        const x = Math.floor((c.screen.cols - 30) / 2), cells = Array.from({ length: 30 }, (_, i) => c.buffer.get(x + i, y));
        return { text: cells.map(p => p.c).join(""), colors: cells.map(p => [p.color, p.backgroundColor]), theme: c.ui.theme, controls: c.ui.controls().length };
      });
      expect(hint.text.trim()).toBe("Move or press a key to wake"); expect(hint.controls).toBe(0);
      expect(hint.colors.every(([fg, bg]) => fg === hint.theme.ink && bg === hint.theme.panel)).toBe(true);
      await page.keyboard.press("Escape"); await page.waitForFunction(() => bufferComputer.login.state === "ready"); await signIn(page);
    }
  }
});

test("a held wake/submit key cannot sign in or activate the desktop twice", async ({ page }) => {
  await arrive(page, "/computer.html", true); await signIn(page);
  await page.evaluate(() => { const c = bufferComputer; c.startSaver("ten-print"); c.render(); });
  await page.keyboard.down("Enter"); await page.waitForFunction(() => bufferComputer.login.state === "ready");
  await page.keyboard.down("Enter"); expect(await page.evaluate(() => bufferComputer.login.state)).toBe("ready");
  await page.keyboard.up("Enter"); await page.keyboard.down("Enter");
  await page.waitForFunction(() => !bufferComputer.login.active);
  const count = await page.evaluate(() => bufferComputer.manager.windows.length);
  await page.keyboard.down("Enter"); await page.keyboard.up("Enter");
  expect(await page.evaluate(() => bufferComputer.manager.windows.length)).toBe(count);
});

test("screensaver movement opens login without click-through and restores unfinished text and selection", async ({ page }) => {
  await arrive(page); await signIn(page);
  const id = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("code", { text: "alpha bravo charlie", dirty: true }, { animate: false }); c.render(); return w.id; });
  await click(page, id + "-source"); await page.locator("textarea").evaluate(el => { el.setSelectionRange(6, 11); el.dispatchEvent(new Event("select")); });
  await page.evaluate(() => { const c = bufferComputer; c.startSaver("virus"); c.render(); });
  await page.mouse.move(12, 12); await page.mouse.click(12, 12);
  await page.waitForFunction(() => bufferComputer.login.state === "ready");
  expect(await page.evaluate(() => bufferComputer.screensaverEffect)).toBe("virus");
  expect(await page.evaluate(() => bufferComputer.menus.opened)).toBe(false);
  await signIn(page);
  expect(await page.locator("textarea").evaluate(el => [document.activeElement === el, el.selectionStart, el.selectionEnd])).toEqual([true, 6, 11]);
  await page.keyboard.type("B");
  expect(await page.evaluate(id => bufferComputer.manager.windows.find(w => w.id === id).data.text, id)).toBe("alpha B charlie");
});

test("coarse typography, fisheye, resizing and reduced motion keep login controls aligned", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await arrive(page);
  await page.evaluate(async () => { const c = bufferComputer; await c.setSetting("font", "turret-road"); await c.setSetting("characterSize", 24); await c.setSetting("display", { ...c.settings.display, enabled: true, fisheye: true }); c.render(); });
  expect(await page.evaluate(() => bufferComputer.ui.controls().some(r => r.id === "login-user"))).toBe(true);
  await page.setViewportSize({ width: 160, height: 160 }); await page.waitForTimeout(100);
  expect(await page.evaluate(() => bufferComputer.ui.controls().length)).toBe(0);
  await page.keyboard.press("Enter"); expect(await page.evaluate(() => bufferComputer.login.active)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(100);
  await click(page, "login-user"); await page.waitForFunction(() => !bufferComputer.login.active);
});


test("protected account expands its password below the icon, focuses it and verifies only after submission", async ({ page }) => {
  await arrive(page, "/", true);
  await page.evaluate(async () => {
    const c=bufferComputer;await c.account.change({username:"admin", password:"avatar-fixture", replacePassword:true});
    const verify=c.account.verify.bind(c.account);window.avatarVerifications=0;c.account.verify=(...args)=>{window.avatarVerifications++;return verify(...args);};
    c.login.open(performance.now());c.render();
  });
  await page.waitForFunction(()=>bufferComputer.login.state === "ready");
  const before=await page.evaluate(()=>{const c=bufferComputer,r=c.ui.regions.find(r=>r.id === "login-user");return {x:r.x,y:r.y,height:c.login.surface.height};});
  expect(await page.evaluate(()=>bufferComputer.ui.controls().some(r=>r.input))).toBe(false);
  await click(page,"login-user");await page.waitForFunction(()=>bufferComputer.login.passwordReveal === 1);
  const after=await page.evaluate(()=>{const c=bufferComputer,r=c.ui.regions.find(r=>r.id === "login-user");return {x:r.x,y:r.y,height:c.login.surface.height,calls:window.avatarVerifications};});
  expect(after).toMatchObject({x:before.x,y:before.y,calls:0});expect(after.height).toBeGreaterThan(before.height);
  await expect(page.locator('[data-password-editor]')).toBeFocused();
  await click(page,"login-user");
  expect(await page.evaluate(()=>({calls:window.avatarVerifications,error:bufferComputer.login.error}))).toEqual({calls:0,error:""});
  await expect(page.locator('[data-password-editor]')).toBeFocused();
  expect(await page.evaluate(()=>bufferComputer.ui.regions.some(r=>r.id === "login-username"))).toBe(false);
  await page.locator('[data-password-editor]').fill("wrong");await page.keyboard.press("Enter");
  await expect.poll(()=>page.evaluate(()=>bufferComputer.login.error)).toContain("Incorrect");
  await page.locator('[data-password-editor]').fill("avatar-fixture");
  await click(page,"login-password-visibility");await expect(page.locator('[data-password-editor]')).toHaveAttribute("type","text");
  await click(page,"login-password-visibility");await expect(page.locator('[data-password-editor]')).toHaveAttribute("type","password");
  await click(page,"login-submit");await page.waitForFunction(()=>bufferComputer.login.state === "signed-in");
  expect(await page.evaluate(()=>({calls:window.avatarVerifications,password:bufferComputer.login.password}))).toEqual({calls:2,password:""});
});
