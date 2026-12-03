import { chromium } from "@playwright/test";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const capture = async (name, effect, theme = "blue", text = "0123456789") => {
  await page.evaluate(({ effect, theme, text }) => {
    const d = window.bufferDesktop;
    d.state.paused = true; d.state.text = text;
    d.setTheme(theme); d.setEffect(effect); d.render();
    d.ui.regions.find((r) => r.id === "restart")?.action();
    d.render();
  }, { effect, theme, text });
  await page.mouse.move(100, 800);
  await page.waitForTimeout(100);
  await page.screenshot({ path: `.impeccable/review/effect-${name}.png` });
};
try {
  await page.goto("http://127.0.0.1:5180/");
  await page.waitForFunction(() => !!window.bufferDesktop);
  await capture("axes", "axes3d");
  await capture("globe", "sphere3d");
  await capture("torus", "torus3d", "orchid");
  await capture("city", "city3d", "phosphor");
  await capture("rain", "rain", "amber");
  await capture("terrain", "terrain", "paper");
  await capture("type", "type", "blue", "HELLO WORLD");
  await capture("interference", "interference");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(async () => {
    const d = window.bufferDesktop;
    d.state.inspector = false;
    await d.setCharacterSize(24);
    d.setEffect("axes3d"); d.render();
  });
  await page.mouse.move(380, 780);
  await page.waitForTimeout(100);
  await page.screenshot({ path: ".impeccable/review/effect-mobile.png" });
} finally {
  await browser.close();
}
