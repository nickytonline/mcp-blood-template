import { defineConfig } from "@playwright/test";
import { createHash, X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";

const oauth = process.env.TEST_OAUTH === "1";
// Trust only this disposable certificate in the test browser. Node and Blood
// validate the chain against the isolated demo CA.
function demoPin() {
  const cert = new X509Certificate(readFileSync("../.oauth/localhost.pem"));
  const key = cert.publicKey.export({ type: "spki", format: "der" });
  return createHash("sha256").update(key).digest("base64");
}

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    browserName: "chromium",
    launchOptions: oauth ? { args: ["--ignore-certificate-errors-spki-list=" + demoPin()] } : {},
  },
  webServer: oauth ? undefined : {
    command: "cd .. && ./server",
    env: { HOST: "127.0.0.1", PORT: "33111", WIDGETS_DIR: "widgets/dist" },
    url: "http://127.0.0.1:33111/health",
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
