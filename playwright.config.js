import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: ["mobile-keyboard.browser.spec.js", "chat.browser.spec.js", "contrast.browser.spec.js", "pages.browser.spec.js", "about.browser.spec.js", "document-lifecycle.browser.spec.js", "filesystem.browser.spec.js", "webgl.browser.spec.js", "bloom-methods.browser.spec.js", "window-interaction.browser.spec.js", "terminal-fonts.browser.spec.js", "shuffle-login.browser.spec.js", "pointer-highlight.browser.spec.js", "entry.browser.spec.js", "bloom.browser.spec.js", "account.browser.spec.js", "login.browser.spec.js", "computer.browser.spec.js", "computer-expansion.browser.spec.js", "creative.browser.spec.js", "display.browser.spec.js", "menus.browser.spec.js", "navigation.browser.spec.js", "window-headers.browser.spec.js", "desktop-refinement.browser.spec.js", "dock.browser.spec.js", "help.browser.spec.js", "scrollbars.browser.spec.js", "terminal-effects.browser.spec.js", "typography.browser.spec.js"],
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: process.env.BUFFER_TEST_URL ?? "http://127.0.0.1:5180",
    viewport: { width: 1440, height: 960 },
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev",
    url: process.env.BUFFER_TEST_URL ?? "http://127.0.0.1:5180",
    reuseExistingServer: true,
  },
  projects: [
    { name: "chrome", use: { browserName: "chromium", channel: "chrome" } },
    { name: "webkit", use: { browserName: "webkit" } },
    { name: "firefox", use: { browserName: "firefox" } },
  ],
});
