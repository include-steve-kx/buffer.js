import { defineConfig } from "vite";
import { legacyPlayroomRedirect } from "./scripts/legacy-playroom.mjs";
import { retiredDemos } from "./scripts/retired-demos.mjs";
import { collectBuildInfo, buildInfoPlugin } from "./scripts/build-info.mjs";
const chatProxy = { '/api/chat': { target: `http://127.0.0.1:${process.env.CHAT_DEV_PORT ?? 8787}`, ws: true, changeOrigin: true } };
export default defineConfig(({ command }) => ({
  server: { proxy: chatProxy },
  preview: { proxy: chatProxy },
  define: { __BUFFER_BUILD__: JSON.stringify(collectBuildInfo({ mode:command==='build'?'production':'development' })) },
  build: { rollupOptions: { input: { index: "index.html", computer: "computer.html" } } },
  plugins: [
    buildInfoPlugin(),
    legacyPlayroomRedirect(),
    retiredDemos(),
  ],
}));
