import { test, expect, type Page } from "@playwright/test";
import { build } from "esbuild";
import { createServer } from "node:http";
import { once } from "node:events";
import { login, oauth, server } from "./oauth";

let accessToken: string;
const host = createServer((_, response) => {
  response.setHeader("Content-Type", "text/html");
  response.end('<main id="app-root"></main>');
});
let origin: string;
let script: string;

test.beforeAll(async ({ browser }) => {
  if (oauth) {
    const page = await browser.newPage();
    accessToken = (await login(page)).access_token;
    await page.close();
  }
  const result = await build({
    entryPoints: ["tests/host.ts"], bundle: true, platform: "browser", write: false,
    define: { WIDGET_ORIGIN: JSON.stringify(server) },
  });
  script = result.outputFiles[0].text;
  host.listen(0, "127.0.0.1");
  await once(host, "listening");
  const address = host.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP host");
  origin = "http://127.0.0.1:" + address.port;
});

test.afterAll(() => { host.close(); });

async function openHost(page: Page, query = "") {
  // The test host owns its native MCP connection. The sandbox never receives
  // its credentials, nor does Blood need to relax the Origin policy on /mcp.
  await page.route(origin + "/mcp", async route => {
    const request = route.request();
    const headers = Object.fromEntries(Object.entries(request.headers()).filter(
      ([name]) => name.startsWith("mcp-") || ["accept", "content-type"].includes(name)
    ));
    if (oauth) headers.authorization = "Bearer " + accessToken;
    const response = await page.request.fetch(server + "/mcp", {
      method: request.method(), headers, data: request.postDataBuffer() ?? undefined,
    });
    await route.fulfill({ response });
  });
  await page.goto(origin + "/" + query);
  await page.addScriptTag({ content: script });
  await expect.poll(() => page.evaluate(() => window.__e2e.error ?? window.__e2e.ready)).toBe(true);
  const frame = page.frameLocator("#widget-frame");
  const expectedLabel = new URLSearchParams(query).get("label") ?? "Lab console";
  await expect(frame.locator("output")).toHaveJSProperty("textContent", expectedLabel);
  await expect(frame.locator("#pulse")).toHaveText("Alive");
  await expect(frame.locator("#uptime")).toHaveText(/^Uptime \d+.*s$/);
  await expect(frame.locator("#round-trip")).toBeEmpty();
  return frame;
}

test("pulse label uses a single-line input and submits on Enter", async ({ page }) => {
  const initial = "Two lines\nfrom the host";
  const frame = await openHost(page, "?label=" + encodeURIComponent(initial));
  const label = frame.getByRole("textbox", { name: "Label" });
  await expect(label).toHaveJSProperty("type", "text");
  await label.fill("Probe");
  await label.press("Enter");
  await expect(frame.locator("output")).toHaveText("Probe");
  await expect(label).toHaveValue("");
});

test("MCP resource renders the result and can call Blood through the host", async ({ page }, info) => {
  const frame = await openHost(page);
  await frame.locator("main").screenshot({ path: info.outputPath("pulse.png") });
  const text = '<img src=x onerror="alert(1)"> 🩸';
  await frame.getByLabel("Label", { exact: true }).fill(text);
  await frame.locator("#run").click();
  await expect(frame.locator("output")).toHaveJSProperty("textContent", text);
  await expect(frame.locator("#round-trip")).toHaveText(/^Client round trip \d+ ms$/);
  const stamp = await frame.locator("time").getAttribute("datetime");
  const uptime = await frame.locator("#uptime").innerText();
  await expect(frame.locator("img")).toHaveCount(0);
  await frame.getByText("Send to chat").click();
  await expect(frame.getByText("Sent to chat.")).toBeVisible();
  await frame.getByText("Add to context").click();
  await expect(frame.getByText("Added to model context.")).toBeVisible();
  await frame.getByText("App docs").click();
  await frame.getByText("Dark mode").click();
  await frame.getByText("Expand").click();
  await expect(frame.getByText("Collapse")).toBeVisible();
  const events = await page.evaluate(() => window.__e2e);
  const summary = [text, "Server is alive", uptime, stamp].join(" · ");
  expect(events.messages[0]).toEqual({ role: "user", content: [{ type: "text", text: summary }] });
  expect(events.contextUpdates[0].structuredContent).toEqual({
    pulse: "alive", label: text, timestampMs: Date.parse(stamp!), uptimeMs: expect.any(Number),
  });
  expect(events.openLinks[0].url).toContain("modelcontextprotocol.io/extensions/apps");
  expect(events.displayModeRequests[0].mode).toBe("fullscreen");
  await frame.getByText("Clear").click();
  await expect(frame.locator("output")).toHaveText("No pulse check yet");
  await expect(frame.getByText("Send to chat")).toBeHidden();
  await expect(frame.locator("#uptime")).toBeEmpty();
  await frame.locator("#run").click();
  await expect(frame.locator("output")).toHaveText("Server is alive");
});

test("public iframe loads across origins without credentials and handles denial", async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 780 });
  const response = page.waitForResponse(server + "/widgets/pulse.html");
  const frame = await openHost(page, "?public&decline");
  const document = await response;
  expect(document.status()).toBe(200);
  const headers = await document.request().allHeaders();
  expect(headers.authorization).toBeUndefined();
  expect(headers.cookie).toBeUndefined();
  await frame.getByLabel("Label", { exact: true }).fill("From a public widget");
  await frame.locator("#run").click();
  await expect(frame.locator("output")).toHaveText("From a public widget");
  await frame.getByText("Send to chat").click();
  await expect(frame.getByText("The host declined the message.")).toBeVisible();
  expect(await frame.locator("html").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});
