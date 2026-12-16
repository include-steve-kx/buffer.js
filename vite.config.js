import { defineConfig } from "vite";
import { legacyPlayroomRedirect } from "./scripts/legacy-playroom.mjs";
import { retiredDemos } from "./scripts/retired-demos.mjs";
import { collectBuildInfo, buildInfoPlugin } from "./scripts/build-info.mjs";
export default defineConfig(({ command }) => ({
  define: { __BUFFER_BUILD__: JSON.stringify(collectBuildInfo({ mode:command==='build'?'production':'development' })) },
  build: { rollupOptions: { input: { index: "index.html", computer: "computer.html" } } },
  plugins: [
    buildInfoPlugin(),
    legacyPlayroomRedirect(),
    retiredDemos(),
  ],
}));
