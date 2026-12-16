import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
try {
  await page.goto("http://127.0.0.1:5180/");
  await page.waitForFunction(() => !!window.bufferDesktop);
  await page.evaluate(async () => {
    const d = window.bufferDesktop;
    d.state.paused = true;
    d.setEffect("axes3d");
    await d.setFontWeight(300);
    d.render();
  });
  await page.mouse.move(500, 400);
  await page.waitForTimeout(100);
  // The detached HTML image and its independent cell target are both visible.
  await page.screenshot({ path: ".impeccable/review/cursor-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => {
    const d = window.bufferDesktop;
    d.state.inspector = false;
    await d.setCharacterSize(24);
    d.render();
  });
  await page.mouse.move(340, 520);
  await page.waitForTimeout(100);
  await page.screenshot({ path: ".impeccable/review/cursor-mobile.png" });
  await page.setViewportSize({ width: 574, height: 807 });
  await page.evaluate(() => bufferDesktop.setCharacterSize(16));
  await page.mouse.move(430, 380);
  await page.waitForTimeout(80);
  await page.screenshot({ path: ".impeccable/review/cursor-user-574.png" });
  // An isolated review fixture displays each shipped image at native and 3x
  // size, on both light and dark grounds. It is not part of the application.
  const files = ["arrow", "link", "text", "pencil", "eraser", "crosshair", "grab", "grabbing", "resize-x", "forbidden", "busy"];
  const images = await Promise.all(files.map(async (name) => ({ name, data: (await readFile(`public/cursors/${name}.png`)).toString("base64") })));
  await page.setViewportSize({ width: 1210, height: 340 });
  await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;font:14px monospace;background:#10167d;color:#c9cbd0}main{display:flex;flex-wrap:wrap;padding:16px;gap:12px}section{width:185px;text-align:center}p{height:64px;margin:8px 0;padding:8px}p.light{background:#bfc3cc}img{image-rendering:pixelated;vertical-align:middle;margin:0 12px}</style><main>${images.map(({ name, data }) => `<section><div>${name}</div><p><img src="data:image/png;base64,${data}" width="16" height="16"><img src="data:image/png;base64,${data}" width="48" height="48"></p><p class="light"><img src="data:image/png;base64,${data}" width="16" height="16"><img src="data:image/png;base64,${data}" width="48" height="48"></p></section>`).join("")}</main>`);
  await page.screenshot({ path: ".impeccable/review/cursor-icons.png", fullPage: true });
} finally {
  await browser.close();
}
