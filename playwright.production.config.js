import config from "./playwright.config.js";

// Keep production checks independent of an already-running development server.
export default {
  ...config,
  use: { ...config.use, baseURL: "http://127.0.0.1:5183" },
  webServer: {
    command: "npm exec vite -- preview --host 127.0.0.1 --port 5183 --strictPort",
    url: "http://127.0.0.1:5183",
    reuseExistingServer: false,
  },
};
