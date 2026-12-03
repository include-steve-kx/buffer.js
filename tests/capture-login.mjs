import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { signIn } from "./computer-session.js";

const directory = ".impeccable/review/login", records = [], errors = [];
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const fixture of [
    { name: "default", theme: "blue", effect: "starfield" },
    { name: "password", theme: "blue", effect: "ten-print", password: true },
    { name: "purple", theme: "orchid", effect: "axes3d", route: "/playroom.html" },
    { name: "green", theme: "phosphor", effect: "ten-print", password: true },
    { name: "paper", theme: "paper", effect: "starfield" },
    { name: "narrow", theme: "blue", effect: "ten-print", password: true, width: 390, height: 844, size: 24, font: "turret-road" },
    { name: "wake-hint", theme: "orchid", effect: "virus", hint: true },
    { name: "account-settings", theme: "blue", settings: true },
  ]) {
    const page = await browser.newPage({ viewport: { width: fixture.width ?? 1440, height: fixture.height ?? 960 } });
    page.on("pageerror", error => errors.push(fixture.name + ": " + error.message));
    await page.goto((process.env.LOGIN_URL ?? "http://127.0.0.1:5183") + (fixture.route ?? "/computer.html"));
    await page.waitForFunction(() => window.bufferComputer);
    await page.evaluate(async fixture => {
      const c = bufferComputer;
      await c.setSetting("motion", false); await c.setSetting("idleEnabled", false);
      await c.setSetting("theme", fixture.theme); await c.setSetting("font", fixture.font ?? "ibm-plex-mono");
      await c.setSetting("characterSize", fixture.size ?? 16); c.render();
    }, fixture);
    await signIn(page);
    await page.evaluate(async fixture => {
      const c = bufferComputer;
      if (fixture.password) await c.account.change({ username: "admin", password: "example-password", replacePassword: true });
      if (fixture.settings) { const w = c.openApp("settings", {}, { animate: false, bounds: { x: 46, y: 8, width: 56, height: 29 } }); w.data.scroll = 32; c.render(); }
      else { c.startSaver(fixture.effect); c.render(); }
    }, fixture);
    if (!fixture.hint && !fixture.settings) {
      await page.keyboard.press("Escape"); await page.waitForFunction(() => bufferComputer.login.state === "ready");
    }
    await page.evaluate(async () => { const c = bufferComputer; await c.screen.display.ready; await new Promise(requestAnimationFrame); c.render(); });
    const path = `${directory}/${fixture.name}.png`;
    await page.screenshot({ path });
    records.push({ ...fixture, path, ...await page.evaluate(() => ({ grid: [bufferComputer.screen.cols, bufferComputer.screen.rows], login: bufferComputer.login.state, popup: [bufferComputer.login.surface.width, bufferComputer.login.surface.height] })) });
    await page.close();
  }
  await writeFile(directory + "/captures.json", JSON.stringify({ records, errors }, null, 2));
  if (errors.length) throw Error(errors.join("\n"));
  console.log(JSON.stringify({ directory, captures: records.length, errors }));
} finally { await browser.close(); }
