import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: { browserName: "chromium" },
  webServer: {
    command: "cd .. && ./server",
    env: { HOST: "127.0.0.1", PORT: "33111", WIDGETS_DIR: "widgets/dist" },
    url: "http://127.0.0.1:33111/health",
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
