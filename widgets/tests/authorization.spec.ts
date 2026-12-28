import { expect, test } from "@playwright/test";
import { cimd, clientId, documentUrl, issuer, login, oauth, redirect, server } from "./oauth";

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

function authorize(fields: Record<string, string>, pkce = true) {
  const url = new URL(issuer + "/protocol/openid-connect/auth");
  url.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: "code",
    scope: "mcp:access", resource: server + "/mcp", state: "test",
    ...(pkce ? { code_challenge_method: "S256", code_challenge: "a".repeat(43) } : {}),
    ...fields,
  }).toString();
  return fetch(url, { redirect: "manual" });
}

test("the issuer advertises the selected client policy and exposes no registration API", async () => {
  const origin = new URL(issuer).origin;
  const metadata = await (await fetch(origin + "/.well-known/oauth-authorization-server/realms/mcp")).json();
  expect(metadata.issuer).toBe(issuer);
  expect(metadata.client_id_metadata_document_supported ?? false).toBe(cimd);
  expect(metadata.registration_endpoint).toBeUndefined();
  const registration = await fetch(issuer + "/clients-registrations/openid-connect", {
    method: "POST", redirect: "manual",
  });
  expect(registration.status).toBe(404);
  if (!cimd) {
    expect((await authorize({ client_id: documentUrl })).status).toBe(400);
  }
});

test("CIMD enforces the document identity, redirect and resource allowlist before login", async () => {
  test.skip(!cimd, "CIMD is disabled");
  const res = await fetch(documentUrl, { redirect: "error" });
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("application/json");
  expect(res.headers.get("cache-control")).toContain("max-age=300");
  const doc = await res.json();
  expect(doc).toMatchObject({
    client_id: documentUrl, client_name: expect.any(String),
    redirect_uris: [redirect], token_endpoint_auth_method: "none",
  });
  // nginx returns the same bytes for the encoded path. The client IDs still differ.
  const alias = documentUrl.replace(".json", "%2Ejson");
  expect(await (await fetch(alias)).json()).toEqual(doc);
  const rejected: Record<string, string>[] = [
    { client_id: alias },
    { client_id: documentUrl.replace("https:", "http:") },
    { redirect_uri: redirect + "/wrong" },
    { resource: "https://other.example.test/mcp" },
  ];
  for (const fields of rejected) {
    const denied = await authorize(fields);
    expect(denied.status).toBe(400);
    expect(denied.headers.has("location")).toBe(false);
  }
});

test("the issuer rejects missing PKCE and the static client cannot request an unknown resource", async ({ page }) => {
  const res = await authorize({}, false);
  const location = new URL(res.headers.get("location")!);
  expect(location.origin + location.pathname).toBe(redirect);
  expect(location.searchParams.get("error")).toBe("invalid_request");
  await expect(login(page, "https://other.example.test/mcp", "blood-inspector")).rejects.toThrow("invalid_target");
});

test("public discovery, code + PKCE, refresh, revocation and public HTML", async ({ page }) => {
  expect((await fetch(server + "/health")).status).toBe(200);
  const widget = server + "/widgets/pulse.html";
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

test("OAuth protects event discovery and live delivery while the iframe remains public", async ({ page }) => {
  test.setTimeout(60_000);
  function events(method: "events/list" | "events/stream", token?: string) {
    const stream = method === "events/stream";
    return fetch(server + "/mcp", {
      method: "POST",
      signal: AbortSignal.timeout(stream ? 45_000 : 8_000),
      headers: {
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": "2026-07-28",
        "Mcp-Method": method,
        ...(stream ? { "Mcp-Name": "lab.pulse" } : {}),
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0", id: "live", method, params: {
          ...(stream ? { name: "lab.pulse" } : {}),
          _meta: {
            "io.modelcontextprotocol/protocolVersion": "2026-07-28",
            "io.modelcontextprotocol/clientCapabilities": {},
          },
        },
      }),
    });
  }

  expect((await events("events/list")).status).toBe(401);
  expect((await events("events/stream")).status).toBe(401);
  const session = await login(page);
  const listing = await events("events/list", session.access_token);
  expect((await listing.json()).result.events).toContainEqual(expect.objectContaining({ name: "lab.pulse" }));
  const res = await events("events/stream", session.access_token);
  expect(res.headers.get("content-type")).toContain("text/event-stream");
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  try {
    let text = "";
    while (!text.includes("notifications/events/event") || !text.endsWith("\n\n")) {
      const { value, done } = await reader.read();
      if (done) throw new Error("Early end of stream");
      text += value;
    }
    const frames = text.split("\n").filter(line => line.startsWith("data: ")).map(line => JSON.parse(line.slice(6)));
    expect(frames[0].method).toBe("notifications/events/active");
    expect(frames[1].params._meta["io.modelcontextprotocol/subscriptionId"]).toBe("live");
    expect((await fetch(server + "/widgets/pulse.html")).status).toBe(200);
    // The token outlives the 30-second stream grant. Completion must be
    // delivered exactly once, followed by EOF without a client cancellation.
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      text += value;
    }
    const all = text.split("\n").filter(line => line.startsWith("data: ")).map(line => JSON.parse(line.slice(6)));
    expect(all.filter(frame => frame.result)).toHaveLength(1);
    expect(all.at(-1)).toMatchObject({ id: "live", result: { resultType: "complete" } });
    expect((await fetch(server + "/health")).status).toBe(200);
  } finally {
    await reader.cancel();
  }
  await session.revoke(session.access_token);
  expect((await events("events/stream", session.access_token)).status).toBe(401);
});
