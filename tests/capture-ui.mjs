import { chromium } from "@playwright/test";

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const hover = async (id) => {
  const point = await page.evaluate((id) => {
    const d = window.bufferDesktop;
    d.render();
    const r = d.ui.regions.find((r) => r.id === id);
    return d.screen.client(r.x + 1, r.y + 0.5);
  }, id);
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(700);
};
const capture = async (name) => {
  await page.waitForTimeout(60);
  await page.screenshot({ path: `.impeccable/review/ui-${name}.png` });
};
try {
  await page.goto("http://127.0.0.1:5180/");
  await page.waitForFunction(() => !!window.bufferDesktop);
  await page.evaluate(() => { window.bufferDesktop.state.paused = true; });
  await page.mouse.move(550, 420);
  await capture("desktop");
  await hover("tool-brush");
  await capture("tool-tooltip");
  await hover("bar-File");
  await capture("top-tooltip");
  await hover("bar-Edit");
  await page.mouse.down(); await page.mouse.up();
  await capture("clear-menu");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Alt+Enter");
  await page.waitForFunction(() => document.fullscreenElement?.id === "stage" &&
    window.bufferDesktop.ui.regions.find((r) => r.id === "fullscreen")?.description === "Exit fullscreen");
  await page.mouse.move(500, 400);
  await capture("fullscreen");
  await page.keyboard.press("Alt+Enter");
  await page.waitForFunction(() => !document.fullscreenElement);
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.setTheme("paper"); d.clearContent("all"); d.state.paused = false;
  });
  await page.mouse.move(500, 400);
  await capture("paper-status");
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.setTheme("blue"); d.setEffect("cube3d"); d.state.paused = true;
  });
  await page.mouse.move(500, 400);
  await capture("tablet");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await page.mouse.move(200, 500);
  await hover("bar-File");
  await page.waitForFunction(() => window.bufferDesktop.tooltips.layout?.id === "bar-File");
  await capture("mobile");
  await page.evaluate(() => {
    const d = window.bufferDesktop;
    d.state.inspector = false; d.setCharacterSize(24);
  });
  await hover("fullscreen");
  await capture("coarse-mobile");
} finally {
  await browser.close();
}
