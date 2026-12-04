import { defineConfig } from "vite";
import { cpSync } from "node:fs";
import { legacyPlayroomRedirect } from "./scripts/legacy-playroom.mjs";
import { collectBuildInfo, buildInfoPlugin } from "./scripts/build-info.mjs";
export default defineConfig(({ command }) => ({
  define: { __BUFFER_BUILD__: JSON.stringify(collectBuildInfo({ mode:command==='build'?'production':'development' })) },
  build: { rollupOptions: { input: { playground: "index.html", computer: "computer.html" } } },
  plugins: [
    buildInfoPlugin(),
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
}));
