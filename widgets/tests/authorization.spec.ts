import { expect, test } from "@playwright/test";
import { login, oauth, server } from "./oauth";

test.skip(!oauth, "Requires the local OAuth Compose stack");

async function call(token?: string) {
  return fetch(server + "/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "MCP-Protocol-Version": "2026-07-28",
      "Mcp-Method": "tools/list",
      Accept: "application/json, text/event-stream",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "tools/list", params: {
        _meta: {
          "io.modelcontextprotocol/protocolVersion": "2026-07-28",
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
}

test("the demo issuer rejects a missing PKCE challenge and an unknown resource", async ({ page }) => {
  const url = new URL("https://localhost:8443/realms/mcp/protocol/openid-connect/auth");
  const redirect = "http://127.0.0.1:6276/oauth/callback";
  url.search = new URLSearchParams({
    client_id: "blood-inspector", redirect_uri: redirect, response_type: "code",
    scope: "mcp:access", resource: server + "/mcp", state: "test",
  }).toString();
  const res = await fetch(url, { redirect: "manual" });
  const location = new URL(res.headers.get("location")!);
  expect(location.origin + location.pathname).toBe(redirect);
  expect(location.searchParams.get("error")).toBe("invalid_request");
  await expect(login(page, "https://other.example.test/mcp")).rejects.toThrow("invalid_target");
});

test("public discovery, code + PKCE, refresh, revocation and public HTML", async ({ page }) => {
  expect((await fetch(server + "/health")).status).toBe(200);
  const widget = server + "/widgets/echo.html";
  const before = await fetch(widget, { redirect: "error" });
  expect(before.status).toBe(200);
  expect(before.headers.has("set-cookie")).toBe(false);
  const html = await before.text();
  expect((await call()).status).toBe(401);
  const invalid = await call("not-an-access-token");
  expect(invalid.status).toBe(401);
  expect(invalid.headers.get("www-authenticate")).toContain('error="invalid_token"');
  const session = await login(page);
  const allowed = await call(session.access_token);
  expect(allowed.status).toBe(200);
  expect((await allowed.json()).result.cacheScope).toBe("private");
  expect((await call(session.refresh_token)).status).toBe(401);
  const next = await session.refresh();
  expect(next.refresh_token !== session.refresh_token).toBe(true);
  expect((await call(next.access_token)).status).toBe(200);
  await session.revoke(next.access_token);
  expect((await call(next.access_token)).status).toBe(401);
  const after = await fetch(widget, { redirect: "error" });
  expect(after.status).toBe(200);
  expect((await after.text()) === html).toBe(true);
});
