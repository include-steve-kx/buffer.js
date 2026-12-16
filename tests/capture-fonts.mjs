import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const point = (id) => page.evaluate((id) => {
  const d = window.bufferDesktop;
  d.render();
  const r = d.ui.regions.find((r) => r.id === id);
  if (!r) throw new Error("Missing control " + id);
  return d.screen.client(r.x + 2, r.y + 0.5);
}, id);
const capture = async (name) => {
  await page.waitForTimeout(120);
  await page.screenshot({ path: `.impeccable/review/font-${name}.png` });
};
try {
  await page.goto("http://127.0.0.1:5180/");
  await page.waitForFunction(() => !!window.bufferDesktop);
  await page.evaluate(() => { window.bufferDesktop.state.paused = true; });
  await page.mouse.move(550, 420);
  await capture("default");
  await page.evaluate(() => window.bufferDesktop.openWindow("display"));
  let p = await point("font-weight");
  await page.mouse.click(p.x, p.y);
  await capture("settings");
  await page.keyboard.press("Escape");
  await page.evaluate(async () => {
    const d = window.bufferDesktop;
    d.windows.clear(); d.setFontWeight(700);
    await document.fonts.load('700 16px "IBM Plex Mono"');
  });
  await page.mouse.move(550, 420);
  await capture("bold");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => {
    const d = window.bufferDesktop;
    d.setFontWeight(300); d.setCharacterSize(24); d.openWindow("display");
    await document.fonts.load('300 24px "IBM Plex Mono"');
  });
  await page.waitForTimeout(120);
  p = await point("font-weight");
  await page.mouse.click(p.x, p.y);
  await capture("mobile");
} finally {
  await browser.close();
}
