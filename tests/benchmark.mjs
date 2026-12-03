import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
const original = execFileSync("git", ["show", "cc06b71:renderer/Buffer.js"], {
  encoding: "utf8",
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  await page.goto(process.env.LAB_URL ?? "http://127.0.0.1:5180");
  await page.waitForFunction(() => window.bufferDesktop);
  const results = await page.evaluate(async (source) => {
    window.bufferDesktop.state.paused = true;
    const { Buffer: Modern } = await import("/src/index.js");
    const Legacy = Function(source + ";return Buffer")();
    const cases = [];
    for (const [name, Type] of [
      ["original", Legacy],
      ["optimized", Modern],
    ]) {
      const target = document.createElement("div");
      target.style.cssText =
        "position:fixed;inset:0;background:black;white-space:pre;font:13px/16px monospace;z-index:9000";
      document.body.append(target);
      const b = new Type(200, 60, target);
      const times = [];
      for (let frame = 0; frame < 36; frame++) {
        const start = performance.now();
        for (let y = 0; y < 60; y++)
          for (let x = 0; x < 200; x++)
            b.set(x, y, ".,:;=+*#%@"[(x + y + frame) % 10], "white", "black");
        b.draw();
        void target.offsetHeight;
        if (frame >= 6) times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      const nodes = target.querySelectorAll("span").length;
      const before = b.stats?.totalLineWrites;
      b.draw();
      const idleWrites =
        before === undefined ? 60 : b.stats.totalLineWrites - before;
      cases.push({
        name,
        cells: 12000,
        spans: nodes,
        medianMs: times[Math.floor(times.length * 0.5)],
        p95Ms: times[Math.floor(times.length * 0.95)],
        idleLineWrites: idleWrites,
        samples: times.length,
      });
      b.dispose?.();
      target.remove();
    }
    return { userAgent: navigator.userAgent, cases };
  }, original);
  const data = {
    method:
      "Installed headless Chrome. 200 x 60 uniform-style non-space characters. Six warmup frames; thirty measured frames per renderer. Includes CPU authoring, DOM update and forced layout; excludes presentation timing. Original implementation loaded from commit cc06b71. This is a fixture comparison, not a universal frame-rate claim.",
    ...results,
  };
  await writeFile("docs/benchmark.json", JSON.stringify(data, null, 2));
  console.log(JSON.stringify(data, null, 2));
} finally {
  await browser.close();
}
