# Optional MCP authorization

The Blood binary can serve either public HTTP or a protected OAuth resource. Choose one policy at startup. Stdio stays local. The browser never needs OAuth credentials to load a widget.

## Try the complete flow locally

From the repository root, use Docker Compose v2, OpenSSL 3+ and a POSIX shell.

```sh
sh scripts/oauth-demo.sh up
curl --cacert .oauth/ca.pem -i -X POST https://localhost:3200/mcp
curl --cacert .oauth/ca.pem -fsS https://localhost:3200/.well-known/oauth-protected-resource/mcp
curl --cacert .oauth/ca.pem -I https://localhost:3200/widgets/echo.html
```

Expect a Bearer challenge, a resource metadata document, then public HTML. [The standalone Compose file](../docker-compose.oauth.yml) starts Blood, Keycloak and a TLS proxy. It publishes only two loopback listeners. Blood and Keycloak share the proxy's network namespace and bind their internal HTTP sockets to loopback.

| Setting | Local demo |
| --- | --- |
| MCP resource and audience | `https://localhost:3200/mcp` |
| Authorization server issuer | `https://localhost:8443/realms/mcp` |
| Public Inspector client ID | `blood-inspector` |
| Registered loopback callback | `http://127.0.0.1:6276/oauth/callback` |
| Required scope | `mcp:access` |
| Username | `demo` |

The launcher generates a private `.env.oauth` file with random development credentials. It also creates a local CA and a short-lived localhost certificate under `.oauth/`. Git and the Docker build context exclude both. Keep them private. The demo never installs a root in your operating system or browser.

### MCP Inspector

Use Node 24+ and an available port 6276. In a trusted terminal, read the generated demo password with `sed -n 's/^MCP_DEMO_PASSWORD=//p' .env.oauth`. Avoid sharing the output. For interactive login use a dedicated browser profile that trusts the demo CA certificate `.oauth/ca.pem`. Keep the CA private key out of the browser. The automated checks below use an isolated test browser with a pin for this one certificate.

```sh
NODE_EXTRA_CA_CERTS="$PWD/.oauth/ca.pem" \
  npx -y @modelcontextprotocol/inspector@2.21.0 --cli \
  --transport http --server-url https://localhost:3200/mcp \
  --client-id blood-inspector --protocol-era modern --advertise-apps \
  --method tools/call --tool-name echo --app-info
```

Sign in as `demo`, review the permissions and approve. Inspector requests `offline_access` in addition to `mcp:access`. The demo grants that optional scope only to its configured test user and client. Inspect the app result for `ui://echo` and `text/html;profile=mcp-app`. Repeat with `legacy` for the 2025 handshake. To execute a call, replace `--app-info` with `--tool-args-json '{"message":"hello"}'`. To fetch the view, use `--method resources/read --uri ui://echo` instead of the last line. Inspector may persist test credentials. Use an isolated Inspector profile when appropriate.

### Automated checks

Stop other listeners on the test callback port before running this suite. The demo must be up. No manual sign-in is required.

```sh
npm --prefix widgets ci --ignore-scripts
widgets/node_modules/.bin/playwright install --only-shell chromium
sh scripts/oauth-demo.sh test
sh scripts/oauth-demo.sh down
```

The browser suite signs in through Keycloak and follows the registered loopback callback. It checks discovery, missing PKCE, an invalid resource, token refresh and revocation. It exercises both the MCP resource and the public URL in sandboxed iframes. The host attaches the access token only to MCP traffic. The public iframe request has no authorization header or cookie, and its tool call goes back through the host. Blood unit tests exercise inactive, expired, premature, mis-scoped and wrongly targeted tokens, ambiguous headers, unavailable introspection and session isolation.

`down` removes the demo containers and their disposable realm state. It keeps the ignored local credentials and certificates for the next run. After changing the [realm import](../oauth/mcp-realm.json), use `down` then `up` so Keycloak imports the new configuration. The launcher renews expiring certificates on startup.

## Use an existing authorization server

Only the local example depends on Keycloak. Configure an OAuth 2.1 authorization server with HTTPS discovery, a public client using authorization code with S256 PKCE, an exact redirect URI and an audience matching the public MCP URL. Register the Blood resource server separately for authenticated token introspection. Supply the following variables to the Blood process through the deployment environment. Store the secret in your secret manager.

```sh
export MCP_AUTH=oauth
export MCP_PUBLIC_URL=https://tools.example.com/mcp
export OAUTH_ISSUER=https://login.example.com
export OAUTH_INTROSPECTION_URL=https://login.example.com/oauth2/introspect
export OAUTH_CLIENT_ID=blood-resource
export OAUTH_SCOPE=mcp:access
# Supply OAUTH_CLIENT_SECRET separately.
blood run
```

Terminate TLS in front of the loopback HTTP listener and prevent direct access to the upstream. Keep the canonical path `/mcp`. Discovery uses configured URLs, independent of the incoming Host and forwarded headers. The default origin policy accepts native MCP clients. A browser-based host should use a trusted backend with its own origin checks. The public widget URL supports credential-free cross-origin reads.

The [RFC 7662](https://www.rfc-editor.org/rfc/rfc7662) adapter sends a single form-encoded HTTPS POST with `client_secret_basic` authentication. Its endpoint is configured by the operator. Redirects are disabled, total timeout is three seconds and replies are limited to 64 KiB. The pinned Blood client supports IPv4 and TLS 1.3. Private IPs are enabled only for the local `localhost` issuer endpoint. The local container uses the isolated demo CA. Use normal trusted roots for an external issuer.

For an active access token, the issuer must return `active: true`, `token_type: Bearer`, an exact `iss`, a matching `aud` string or array, `exp`, `sub`, `client_id` and a space-delimited `scope` including the required scope. The server enforces `nbf` when present and rejects sender-constrained tokens because this adapter implements bearer authentication only. An inactive response may consist of `{"active":false}`. Adapt the verification layer if your provider uses a different introspection profile. Never substitute an unverified JWT payload.

## Access policy and extension points

| Request | OAuth mode |
| --- | --- |
| `GET /.well-known/oauth-protected-resource/mcp` and root fallback | Public protected resource metadata with the resource, issuer, bearer method and scope. |
| `GET /widgets/<tool>.html` and `GET /health` | Public, no login redirects. The document is the same static snapshot served by `resources/read`. |
| `/mcp` without credentials | `401` with the metadata URL and required scope in `WWW-Authenticate`. |
| Malformed or duplicate bearer credentials, query parameters on `/mcp` | `400 invalid_request`. Tokens must be sent in the authorization header. |
| Inactive, expired, unbound or otherwise invalid token | `401 invalid_token`. |
| Valid token missing the required scope | `403 insufficient_scope` with the full scope challenge for reauthorization. |
| Introspection unavailable or response unreadable | `503`. Access stays closed. |
| Authorized MCP request | Existing MCP behavior. The 2026 cache scope is private. The 2025 session is bound to both subject and client ID. |

Every request, including initialized notifications and session deletion, goes through [Authorization](../src/authorization.blood) before touching the session table. The [OAuth layer](../src/oauth.blood) supplies a verified principal or an HTTP response through Blood effects. [The entry point](../src/main.blood) selects the layer. Add a different policy there without editing the catalog, tools, skills or widgets. No token is passed to tools or stored in a session. Setting `MCP_AUTH=public` disables this layer completely.

## Standards and limits

This example follows the MCP [authorization flow](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [discovery rules](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/authorization-server-discovery) and [security requirements](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations), with [2025 client compatibility](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization). The local client is pre-registered. The template does not require dynamic registration or fetch client metadata documents. An issuer can offer other client registration options independently.

The demo uses [Keycloak's experimental resource indicators](https://www.keycloak.org/securing-apps/mcp-authz-server). Its introspection client ID equals the canonical resource URL so Keycloak can enforce the audience check as well. Access tokens last five minutes. Refresh tokens rotate. The realm uses development mode and a disposable test account. Blood 0.0.25 TLS and cryptography are pre-alpha and unaudited. Review the provider, TLS boundary, application and access policies before production use.
