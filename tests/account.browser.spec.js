import { test, expect } from "@playwright/test";
import { signIn } from "./computer-session.js";
import { revealScrollControl } from "./scrollbar-helpers.js";

async function ready(page, route = "/computer.html") {
  await page.goto(route); await page.waitForFunction(() => window.bufferComputer);
  await page.evaluate(async () => { const c = bufferComputer; await c.setSetting("motion", false); await c.setSetting("idleEnabled", false); await c.setSetting("display", { enabled: false }); c.render(); });
  await signIn(page);
}
async function click(page, id) {
  const p = await page.evaluate(async id => {
    const c = bufferComputer; await new Promise(requestAnimationFrame); await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render();
    const r = c.ui.controls().find(r => r.id === id); if (!r) throw Error("Missing control " + id);
    return c.screen.client(r.x + r.width / 2, r.y + .5);
  }, id);
  await page.mouse.click(p.x, p.y); await page.evaluate(() => new Promise(requestAnimationFrame));
}
async function settings(page) {
  const id = await page.evaluate(() => { const c = bufferComputer, w = c.openApp("settings", {}, { animate: false, bounds: { x: 8, y: 3, width: 56, height: 29 } }); c.render(); return w.id; });
  await click(page, id + "-account-jump"); return id;
}
async function edit(page, id, name, value) {
  const control = `${id}-account-${name}`;
  if (!await page.evaluate(control => bufferComputer.ui.controls().some(r => r.id === control), control)) await revealScrollControl(page, id, control);
  await click(page, control);
  await page.locator(name === "username" ? "textarea" : "[data-password-editor]").fill(value);
}
async function save(page, id, remove = false) {
  const control = id + (remove ? "-account-remove" : "-account-save");
  if (!await page.evaluate(control => bufferComputer.ui.controls().some(r => r.id === control), control)) await revealScrollControl(page, id, control);
  await click(page, control);
  await page.waitForFunction(() => !bufferComputer.account.pending);
  await page.evaluate(() => new Promise(requestAnimationFrame));
}
async function lock(page) {
  await page.evaluate(() => { const c = bufferComputer; c.startSaver("virus"); c.render(); });
  await page.keyboard.press("Escape"); await page.waitForFunction(() => bufferComputer.login.state === "ready");
}
test.beforeEach(({ page }) => { page.errors = []; page.on("pageerror", e => page.errors.push(e.message)); });
test.afterEach(({ page }) => expect(page.errors).toEqual([]));

test("Settings changes the shared username and persists it across reload", async ({ page }) => {
  await ready(page); const id = await settings(page);
  await edit(page, id, "username", "steve"); await save(page, id);
  expect(await page.evaluate(() => [bufferComputer.account.username, bufferComputer.account.hasPassword])).toEqual(["steve", false]);
  await page.reload(); await page.waitForFunction(() => window.bufferComputer?.login.state === "ready");
  expect(await page.evaluate(() => bufferComputer.login.username)).toBe("steve");
  expect(await page.evaluate(() => bufferComputer.ui.controls().some(r => r.id === "login-password"))).toBe(false);
  await signIn(page); await ready(page, "/computer.html");
  expect(await page.evaluate(() => bufferComputer.account.username)).toBe("steve");
});

test("password creation, masking, Show/Hide, verification, reload and removal work through the character UI", async ({ page }) => {
  await ready(page); const id = await settings(page), password = "secret-fixture";
  await edit(page, id, "password", password);
  await page.locator("[data-password-editor]").evaluate(el => el.setSelectionRange(2, 5));
  await click(page, id + "-account-password-visibility");
  expect(await page.locator("[data-password-editor]").getAttribute("type")).toBe("text");
  expect(await page.locator("[data-password-editor]").evaluate(el => [document.activeElement === el, el.selectionStart, el.selectionEnd])).toEqual([true, 2, 5]);
  expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain(password);
  await click(page, id + "-account-password-visibility");
  expect(await page.locator("[data-password-editor]").getAttribute("type")).toBe("password");
  await edit(page, id, "confirmation", "wrong"); await save(page, id);
  expect(await page.evaluate(() => bufferComputer.account.hasPassword)).toBe(false);
  expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain("do not match");
  await edit(page, id, "confirmation", password);
  const secrecy = await page.evaluate(() => { const c = bufferComputer; c.saveSession(); c.render(); return [c.buffer.text(), document.querySelector("#stage").textContent, localStorage.getItem("buffer-computer-session-v2")]; });
  for (const value of secrecy) expect(value).not.toContain(password);
  await save(page, id); expect(await page.evaluate(() => bufferComputer.account.hasPassword)).toBe(true);
  const saved = await page.evaluate(() => localStorage.getItem("buffer-computer-account-v1"));
  expect(saved).not.toContain(password); expect(JSON.parse(saved).verifier.iterations).toBe(600000);
  await lock(page);
  expect(await page.evaluate(() => bufferComputer.ui.controls().some(r => r.id === "login-password"))).toBe(false);
  await click(page, "login-user"); await page.waitForFunction(() => bufferComputer.login.passwordReveal === 1);
  expect(await page.evaluate(() => bufferComputer.ui.controls().some(r => r.id === "login-password"))).toBe(true);
  await page.locator("[data-password-editor]").fill(password);
  await click(page, "login-password-visibility"); expect(await page.evaluate(() => bufferComputer.buffer.text())).toContain(password);
  await click(page, "login-password-visibility"); expect(await page.evaluate(() => bufferComputer.buffer.text())).not.toContain(password);
  await page.keyboard.press("Tab"); expect(await page.evaluate(() => bufferComputer.ui.focus)).toBe("login-password-visibility");
  await page.keyboard.press("Enter"); expect(await page.evaluate(() => [bufferComputer.login.state, bufferComputer.login.showPassword])).toEqual(["ready", true]);
  await page.keyboard.press("Space"); expect(await page.evaluate(() => bufferComputer.login.showPassword)).toBe(false);
  await page.keyboard.press("Shift+Tab");
  await page.locator("[data-password-editor]").fill("incorrect"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => bufferComputer.login.state === "ready" && !!bufferComputer.login.error);
  expect(await page.evaluate(() => bufferComputer.login.error)).toContain("Incorrect");
  await signIn(page, { password });
  await page.reload(); await page.waitForFunction(() => window.bufferComputer?.login.state === "ready"); await signIn(page, { password });
  const next = await settings(page);
  await edit(page, next, "current", "incorrect"); await save(page, next, true);
  expect(await page.evaluate(() => bufferComputer.account.hasPassword)).toBe(true);
  await edit(page, next, "current", password); await save(page, next, true);
  expect(await page.evaluate(() => bufferComputer.account.hasPassword)).toBe(false);
  await lock(page); expect(await page.evaluate(() => bufferComputer.ui.controls().some(r => r.id === "login-password"))).toBe(false);
  await signIn(page);
});

test("account updates in another page refresh an open login without losing desktop models", async ({ page, context }) => {
  await ready(page); const count = await page.evaluate(() => bufferComputer.manager.windows.length);
  await lock(page);
  const other = await context.newPage(); await ready(other, "/computer.html"); const id = await settings(other);
  await edit(other, id, "username", "shared-admin"); await edit(other, id, "password", "shared-secret"); await edit(other, id, "confirmation", "shared-secret"); await save(other, id);
  await page.bringToFront(); await page.waitForFunction(() => bufferComputer.login.state === "ready" && bufferComputer.account.username === "shared-admin");
  expect(await page.evaluate(() => [bufferComputer.login.username, bufferComputer.manager.windows.length])).toEqual(["shared-admin", count]);
  await signIn(page, { password: "shared-secret" }); await other.close();
});

test("failed account storage leaves the previous login usable and Settings password controls remain reachable on small grids", async ({ page }) => {
  await ready(page); await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => bufferComputer.setSetting("characterSize", 24)); const id = await settings(page);
  await edit(page, id, "username", "unsaved-name");
  await page.evaluate(() => { bufferComputer.account.storage = { setItem() { throw Error("storage full fixture"); } }; });
  await save(page, id); expect(await page.evaluate(() => bufferComputer.account.username)).toBe("admin");
  await revealScrollControl(page, id, id + "-account-password-visibility"); await click(page, id + "-account-password-visibility");
  expect(await page.evaluate(id => bufferComputer.ui.regions.find(r => r.id === id + "-account-password").revealed, id)).toBe(true);
  await lock(page); await signIn(page);
});
