import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { parseEnv } from "node:util";
import { expect, type Page } from "@playwright/test";

export const oauth = process.env.TEST_OAUTH === "1";
export const server = oauth ? "https://localhost:3200" : "http://127.0.0.1:33111";
const resource = server + "/mcp";
export const issuer = "https://localhost:8443/realms/mcp";
export const cimd = oauth && process.env.TEST_CIMD !== "0";
export const documentUrl = "https://localhost:9443/inspector.json";
export const clientId = cimd ? documentUrl : "blood-inspector";
export const redirect = "http://127.0.0.1:6276/oauth/callback";
const scope = "mcp:access";

export async function login(page: Page, target = resource, id = clientId) {
  const challenge = await fetch(resource, { method: "POST" });
  expect(challenge.status).toBe(401);
  const header = challenge.headers.get("www-authenticate")!;
  const metadata = server + "/.well-known/oauth-protected-resource/mcp";
  expect(header).toContain(`resource_metadata="${metadata}"`);
  expect(header).toContain(`scope="${scope}"`);
  const doc = await (await fetch(metadata)).json();
  expect(doc.resource).toBe(resource);
  expect(doc.authorization_servers).toEqual([issuer]);
  expect(doc.scopes_supported).toEqual([scope]);
  const discovery = await (await fetch(issuer + "/.well-known/openid-configuration")).json();
  expect(discovery.issuer).toBe(issuer);
  expect(discovery.client_id_metadata_document_supported ?? false).toBe(cimd);
  expect(discovery.registration_endpoint).toBeUndefined();
  expect(discovery.code_challenge_methods_supported).toContain("S256");
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const challengeHash = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL(discovery.authorization_endpoint);
  expect(url.origin).toBe(new URL(issuer).origin);
  url.search = new URLSearchParams({
    redirect_uri: redirect, response_type: "code", state, client_id: id, scope, resource: target,
    code_challenge: challengeHash, code_challenge_method: "S256",
  }).toString();
  const isCallback = (url: URL) => url.origin + url.pathname === redirect;
  const listener = createServer((_, res) => res.end("Signed in"));
  listener.listen(6276, "127.0.0.1");
  await once(listener, "listening");
  try {
    await page.goto(url.href);
    const { MCP_DEMO_PASSWORD } = parseEnv(readFileSync("../.env.oauth", "utf8"));
    expect(new URL(page.url()).origin).toBe(new URL(issuer).origin);
    await page.locator("#username").fill("demo");
    await page.locator("#password").fill(MCP_DEMO_PASSWORD!);
    await page.locator("#kc-login").click();
    if (!isCallback(new URL(page.url()))) {
      await page.locator('[name="accept"]').click({ timeout: 5000 });
    }
    await page.waitForURL(isCallback, { timeout: 5000 });
  } finally {
    listener.close();
  }
  const callback = new URL(page.url()).searchParams;
  if (callback.get("state") !== state || callback.get("iss") !== issuer) {
    throw new Error("Authorization response failed state or issuer validation");
  }

  if (callback.get("error") === "invalid_target") throw new Error("invalid_target");
  if (!callback.get("code")) throw new Error("Missing authorization code");

  async function exchange(fields: Record<string, string>) {
    const endpoint = new URL(discovery.token_endpoint);
    expect(endpoint.origin).toBe(new URL(issuer).origin);
    const res = await fetch(endpoint, {
      method: "POST", redirect: "error",
      body: new URLSearchParams({ ...fields, client_id: id, resource: target }),
    });
    const tokens = await res.json();
    if (res.status === 400 && tokens.error === "invalid_target") throw new Error("invalid_target");
    expect(res.status).toBe(200);
    expect(tokens.token_type.toLowerCase()).toBe("bearer");
    return tokens as { access_token: string, refresh_token: string };
  }

  const tokens = await exchange({
    grant_type: "authorization_code", code_verifier: verifier,
    redirect_uri: redirect, code: callback.get("code")!,
  });
  return {
    ...tokens,
    refresh: () => exchange({ grant_type: "refresh_token", refresh_token: tokens.refresh_token }),
    revoke: async (token: string) => {
      const endpoint = new URL(discovery.revocation_endpoint);
      expect(endpoint.origin).toBe(new URL(issuer).origin);
      const res = await fetch(endpoint, {
        method: "POST", redirect: "error", body: new URLSearchParams({ client_id: id, token }),
      });
      expect(res.status).toBe(200);
    },
  };
}
