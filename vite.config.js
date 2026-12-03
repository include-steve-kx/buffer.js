import { defineConfig } from "vite";
import { cpSync } from "node:fs";
import { legacyPlayroomRedirect } from "./scripts/legacy-playroom.mjs";
export default defineConfig({
  build: { rollupOptions: { input: { playground: "index.html", computer: "computer.html" } } },
  plugins: [
    legacyPlayroomRedirect(),
    {
      name: "classic-assets",
      closeBundle() {
        for (const path of [
          "classic.html",
          "math",
          "renderer",
          "objects",
          "utils",
          "index.js",
          "style.css",
        ])
          cpSync(path, `dist/${path}`, { recursive: true });
      },
    },
  ],
});
