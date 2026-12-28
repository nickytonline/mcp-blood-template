# MCP Blood Template

Build a [Model Context Protocol](https://modelcontextprotocol.io/) server in [Blood](https://github.com/anomalyco/blood). One binary serves HTTP by default and newline-delimited stdio with `--stdio`. This port of [mcp-typescript-template](https://github.com/nickytonline/mcp-typescript-template) keeps one catalog, typed tools, [form elicitation](#form-elicitation), structured logs, [Skills over MCP](#skills-over-mcp), [MCP Apps](#mcp-apps) and [MCP Events](#mcp-events).

The bundled demo, **Blood Lab**, runs fictional tests. Check the server’s pulse, choose a test in your MCP client and watch a result arrive 20 seconds later. All sample data is simulated. Never enter personal or medical information.

[![Watch the Blood Lab demo. A blood bag labeled MCP sits beside a floating red drop.](docs/images/blood-lab.jpg)][blood-lab-demo]

[Watch Blood Lab in OpenCode (1:42)][blood-lab-demo]

[blood-lab-demo]: https://v19--blood-type-mcp.netlify.app/

> Blood 0.0.25 is pre-alpha. Its cryptography and TLS are unaudited. Use this template for development. The default HTTP server binds to loopback without authentication or TLS. The [optional OAuth demo](#optional-oauth) runs over HTTPS.

## Run locally

Use **Use this template** on GitHub or clone the repository. From the project root, with Git, Clang 16+ and Blood 0.0.25 on PATH, run

```sh
blood pkg fetch
blood run
```

To install this exact version on Apple Silicon macOS, Linux x86-64-v3 or Arm64, use the [official installation guide](https://github.com/anomalyco/blood/blob/v0.0.25/skills/blood/SKILL.md#install) or run the same checksum-verified installer as CI. Choose a new directory for the installation.

```sh
scripts/install-blood.sh "$HOME/blood-0.0.25"
export PATH="$HOME/blood-0.0.25:$PATH"
blood --version
```

In another terminal, try liveness and a stateless tool call.

```sh
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -d '{
    "jsonrpc":"2.0","id":1,"method":"tools/call",
    "params":{
      "name":"check_pulse","arguments":{"label":"Lab console"},
      "_meta":{
        "io.modelcontextprotocol/protocolVersion":"2026-07-28",
        "io.modelcontextprotocol/clientCapabilities":{}
      }
    }
  }'
```

Expect `{"status":"ok"}` and a tool result with `pulse` set to `alive`, your label, the server clock (`timestampMs`) and elapsed time since startup (`uptimeMs`) in `structuredContent`. Replace the method with `server/discover`, `tools/list` or `resources/list` and keep only `_meta` in `params` to explore the catalog.

## Try Blood Lab in OpenCode

With the HTTP server running, register the server in the project where you want to use it.

```sh
opencode mcp add blood-lab --url http://127.0.0.1:3000/mcp
opencode
```

To see the interactive widget from the video, [build the widget](#mcp-apps) and restart Blood. In the project's `opencode.json`, set `experimental.mcp_apps` to `true` for OpenCode Desktop 2.6.7. Open the project in the desktop app and ask “Can you check Blood Lab’s pulse?” When OpenCode calls `check_pulse`, the widget appears below the call.

Try these prompts in separate conversations.

| Ask | Expected behavior |
| --- | --- |
| “What skills does Blood Lab offer?” | A client with Skills over MCP can discover `draw-blood` and `monitor-pulse`. |
| “Check Blood Lab’s pulse.” | The server returns uptime and a timestamp. Hosts with MCP Apps can also show the Pulse widget. |
| “I’d like to draw a sample.” | The agent can open a picker with **Blood type** and **Glow reaction**. |
| “Draw a sample for blood typing and let me know when it’s ready.” | A direct draw returns a receipt. An Events-capable client can watch for the result. |
| “Inspect that sample.” | The agent reuses the receipt’s ID. No new sample is drawn. |

OpenCode 2.6.7 shows the form in the terminal. Use ↑/↓ to select, Enter to submit or Esc to dismiss. Tool selection depends on the model. If it asks in chat, try “Let me pick the test using Blood Lab’s sample form.” Use the 2026-07-28 protocol for forms, Skills and Events.

## MCP Apps

The [Check Pulse widget](widgets/static/pulse.html) adapts the [Pomerium MCP Apps template](https://github.com/pomerium/mcp-app-typescript-template). Blood serves one HTML document with optional inline CSS and JavaScript. A fresh checkout serves a static example without a frontend build. To enable the interactive widget, use Node 24+ for the build and restart Blood.

```sh
npm --prefix widgets ci --ignore-scripts
npm --prefix widgets run build
blood run
```

Call `check_pulse` from an [MCP Apps host](https://modelcontextprotocol.io/extensions/apps/overview). The widget shows the server’s status, uptime, timestamp and your optional label. Run the check again to see the client round trip through the host. You can share the result with chat, update context, open the docs and request fullscreen when the host allows it. Ordinary clients still get text and `structuredContent`.

| Where | What it serves |
| --- | --- |
| `tools/list` | `check_pulse._meta.ui.resourceUri` points to `ui://pulse`. |
| `resources/read` | `ui://pulse` returns the HTML as `text/html;profile=mcp-app` on HTTP and stdio. |
| [GET /widgets/pulse.html](http://127.0.0.1:3000/widgets/pulse.html) | The identical public HTML over HTTP. A standalone browser tab has no MCP host connection. |

**Access is open by default.** The server listens on loopback and requires no login. With OAuth enabled, `/mcp` requires a valid access token and `GET /widgets/…` stays anonymously readable. The iframe gets tool data from the host. The public HTML never includes a result or token. See [MCP Apps and public hosting](docs/MCP_APPS.md) for Inspector commands, the routing model and how to [add a widget](.agents/skills/add-widget/SKILL.md).

## Optional OAuth

OAuth is optional. **Client ID Metadata Documents (CIMD) are enabled by default in the OAuth demo.** Inspector uses a public HTTPS URL as its client ID. Keycloak reads the document and checks the callback. The demo also accepts a pre-registered client and exposes no Dynamic Client Registration (DCR) endpoint.

Use Docker Compose, OpenSSL 3+ and `jq` for the local HTTPS demo.

```sh
sh scripts/oauth-demo.sh up
curl --cacert .oauth/ca.pem -i -X POST https://localhost:3200/mcp
curl --cacert .oauth/ca.pem -I https://localhost:3200/widgets/pulse.html
```

Expect a `401` challenge with `resource_metadata` on the first request and a public `200` on the second. See [the OAuth guide](docs/OAUTH.md) for Inspector, browser checks and external issuers. Stop the stack with `sh scripts/oauth-demo.sh down`. Start with `MCP_CIMD=0 sh scripts/oauth-demo.sh up` for pre-registration only. This switch configures the local issuer. An external issuer controls its own client policy.

`MCP_AUTH=oauth` selects a Blood authorization layer for HTTP. It validates bearer tokens via authenticated introspection before MCP dispatch. The original `blood run` and `docker compose up` paths stay open. Stdio runs locally without the HTTP authorization flow.

## Local stdio clients

```sh
blood build -o server
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}' | ./server --stdio
```

For a host that launches from a different directory, use absolute paths in its MCP configuration.

```json
{
  "mcpServers": {
    "blood-lab": {
      "command": "/absolute/path/to/mcp-blood-template/server",
      "args": ["--stdio"],
      "env": {
        "SKILLS_DIR": "/absolute/path/to/mcp-blood-template/skills",
        "WIDGETS_DIR": "/absolute/path/to/mcp-blood-template/widgets/dist"
      }
    }
  }
}
```

[The stdio adapter](src/wire.blood) uses Blood's bounded `mcp.LineFramer` for input and [`mcp.stdio.Runner.flush`](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/stdio/runner.blood) for output and broken pipes. Only JSON-RPC goes to stdout. For development, `blood run -- --stdio` also works.

## Protocol and transport

| Revision | How to connect |
| --- | --- |
| `2026-07-28` | Send `params._meta` with the protocol version and client capabilities on each request. Use `server/discover`. HTTP creates a fresh session without a handshake or session ID. |
| `2025-11-25` and `2025-06-18` | Send `initialize` with `protocolVersion`, `clientInfo` and `capabilities`, then `notifications/initialized`. On HTTP, return the received `Mcp-Session-Id` and negotiated `MCP-Protocol-Version` on subsequent requests. On stdio, keep the process open. |

`POST /mcp` accepts `application/json`. Most requests receive JSON. A valid `events/stream` POST opens an SSE response. Accepted notifications receive an empty `202`. `GET /mcp` returns `405`. Use `GET /health` for liveness. Requests with a browser `Origin` are rejected on `/mcp`. Use a native client or a trusted proxy with its own origin policy.

The 2025 HTTP adapter keeps up to 128 in-memory sessions for 15 minutes of inactivity. `DELETE /mcp` with the session ID releases one early. Reinitialize after `404` or a restart. Keep requests for a legacy session on the same process. HTTP drains on SIGINT or SIGTERM.

## MCP Events

On modern HTTP, subscribe to `lab.sample_ready` immediately after either successful draw. Use the returned `sampleId` as the only event argument. At `readyAt`, the event and `inspect_sample` return the same sample with `status: "ready"` and a fictional `result`. Blood type returns `MCP`. Glow reaction returns `Crimson glow`. Fresh subscriptions skip past events, so inspect directly if you missed the deadline. For a continuous stream, try `lab.pulse`. Both events support polling and push.

Follow [the Events guide](docs/EVENTS.md) for real Inspector, curl and OpenCode examples, OAuth behavior and replay limits. The [standalone package](pkg/events/README.md) supplies the protocol types and routing. The demo uses no external data source.

## Tools and skills

| Tool | Arguments | Successful structured value |
| --- | --- | --- |
| `check_pulse` | `{}` or `{"label":"Lab console"}` | `{"pulse":"alive","label":"Lab console","timestampMs":1798425559809,"uptimeMs":83562}` |
| `draw_sample` | `{"test":"blood_type"}` or `{"test":"glow_reaction"}` | Pending receipt with `sampleId`, `test`, `drawnAt`, `readyAt` and `status` |
| `elicit_draw_sample` | `{}` | Asks the user to pick a test. Returns the same receipt on acceptance or `{"sampleId":null,"reason":"…"}` if skipped. |
| `inspect_sample` | `{"sampleId":"<ID from either draw>"}` | The original receipt with the current status. The `result` field appears only after 20 seconds. |

`check_pulse` reads the server’s wall clock for the Unix timestamp and a monotonic clock for uptime. The uptime applies to the process serving this request. Omit `label` for an empty string. `lab.pulse` is a separate event for testing live delivery.

All tools publish object input/output schemas. `check_pulse` and `inspect_sample` use the hints `readOnlyHint: true`, `idempotentHint: true` and `openWorldHint: false`. Each success also includes a JSON text block. Invalid typed arguments and malformed sample IDs produce tool results with `isError: true`. The session core handles protocol errors, including unknown tool names.

### Skills over MCP

On `2026-07-28`, `server/discover` advertises [the Skills beta](https://github.com/modelcontextprotocol/ext-skills/blob/main/specification/beta/skills.mdx) when there are bundled skills. Use `skills/list`, get a single entry with `skills/get` by its exact `SKILL.md` URI, or use `resources/directory/read` for one directory level. Both transports use the local [mcpskills package](pkg/skills). Try all four requests with [the example](docs/AGENT_SKILLS.md#try-the-extension).

[draw-blood](skills/draw-blood/SKILL.md) guides the two draw paths and result delivery. [monitor-pulse](skills/monitor-pulse/SKILL.md) checks uptime and watches the server clock. These are discoverable skills. They add no tools to the catalog.

On all three revisions, list the files with `resources/list` and read `skill://draw-blood/SKILL.md` or `skill://monitor-pulse/SKILL.md` with `resources/read`. Each directory also exposes `manifest.json`. Modern cacheable results include `ttlMs: 300000` and `cacheScope: "public"` by default. The OAuth layer switches the MCP cache scope to `private`. The [skill guide](docs/AGENT_SKILLS.md) explains packaging, verification and trust.

### Form elicitation

`elicit_draw_sample` shows [multi-round-trip requests](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr) over HTTP and stdio. The client declares [form support](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation) on **each** request. The first reply has `resultType: "input_required"` and an `inputRequests.test` form. The host asks the user, then retries with a different ID and `params.inputResponses.test`. No server-side session or `requestState` is needed. Each HTTP round goes through the same access policy.

Try both requests after `blood build -o server`.

```sh
./server --stdio <<'EOF'
{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"elicit_draw_sample","arguments":{},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{"elicitation":{"form":{}}}}}}
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"elicit_draw_sample","arguments":{},"inputResponses":{"test":{"action":"accept","content":{"test":"glow_reaction"}}},"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{"elicitation":{"form":{}}}}}}
EOF
```

The host asks “Which test should Blood Lab run?” The required `test` field uses titled `oneOf` options with no default. Accepting the form draws one sample. Do not repeat the draw. For `decline` or `cancel`, omit `content`. Both are successful outcomes with no sample. A malformed answer returns a tool error. An empty `elicitation: {}` capability supports forms for compatibility.

If the client only supports 2025 or lacks form support, the tool returns `isError: true` with instructions to ask in chat and use `draw_sample` after the user chooses. The direct tool works in all three versions. Treat every answer as untrusted input and never use it as authorization.

### Gaps in Blood 0.0.25

- **Elicitation** is outside the [MCP core's supported surface](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/README.md). The local [Blood package](pkg/elicitation) handles typed retries. [The wire adapter](src/wire.blood) preserves the SDK response ID and server metadata when projecting an `input_required` result. Legacy server-initiated requests and URL mode are outside this implementation.
- **MCP Apps metadata** needs a compatibility adapter until `mcp.Tool` accepts `_meta`. [The adapter](src/apps.blood) adds the binding to the catalog reply on both transports. External resource domains and device permissions are outside this example.
- **Custom methods** have no registration API in [Session](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/session.blood). The Skills adapter runs after Session validation. It augments successful discovery and handles only its three modern methods when the core returns method-not-found. The [upstream notes](docs/UPSTREAM.md) describe the API needed to remove that adapter.

See [reproducers and feature requests](docs/UPSTREAM.md) before [filing an issue on anomalyco/blood](https://github.com/anomalyco/blood/issues/new).

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Use `0.0.0.0` to listen on all IPv4 interfaces. |
| `PORT` | `3000` | TCP port from 1 through 65535. |
| `SERVER_NAME` | `mcp-blood-template` | MCP implementation name. The default name also advertises the display title Blood Lab. |
| `SERVER_VERSION` | `0.1.0` | MCP implementation version. |
| `LOG_LEVEL` | `info` | Minimum stderr severity, one of `debug`, `info`, `warn` or `error`. |
| `WIDGETS_DIR` | `widgets/dist`, then `widgets/static` per tool | Set an explicit directory for standalone HTML, or an empty string to disable widgets. Files are public. Restart after changing them. |
| `MCP_AUTH` | `public` | HTTP only. Set `oauth` to enable bearer authorization. |
| `MCP_PUBLIC_URL` | unset | Canonical HTTPS resource ending in `/mcp`. Required for OAuth. |
| `OAUTH_ISSUER` | unset | Exact HTTPS authorization server issuer. Required for OAuth. |
| `OAUTH_INTROSPECTION_URL` | unset | Trusted HTTPS RFC 7662 endpoint. Required for OAuth. |
| `OAUTH_CLIENT_ID`, `OAUTH_CLIENT_SECRET` | unset | Resource server credentials for introspection. Required for OAuth. |
| `OAUTH_SCOPE` | `mcp:access` | One required scope for all MCP operations. |
| `SKILLS_DIR` | `skills` | Trusted directory read at startup, relative to the process working directory unless absolute. |

Startup validates the configuration. Tool logs include `toolName` and a process-local `requestId`. They omit arguments and results. The SDK exposes an opaque call handle, so log IDs are independent of JSON-RPC IDs.

## Develop and test

```sh
blood check
blood lint
blood test
blood build -o server
(cd tests && blood check && blood lint && BLOOD_NO_VERDICT_CACHE=1 blood test)
```

| Tests | What they check |
| --- | --- |
| [Blood](src/server_tests.blood) | Built-in `test` blocks and `assert` exercise the router, MCP sessions, stdio, skills, configuration, widgets and authorization with test effect layers. |
| [Blood transport suite](tests/src/transport_tests.blood) | Starts the compiled server, checks both protocol eras with `curl`, compares the skill digest with `openssl`, exercises real stdio pipes and verifies shutdown. [Events tests](tests/src/events_tests.blood) run concurrent SSE clients and replay events through polling. Disable verdict caching to rerun against the current binary and assets. |
| [TypeScript and Playwright](widgets/tests) | Chromium runs the interactive iframe with the official AppBridge. The official MCP client exercises skill verification and the sample picker. CI repeats the [OAuth tests](docs/OAUTH.md#automated-checks) with CIMD enabled and disabled. |

Build the native server before running the browser suite.

```sh
npm --prefix widgets ci --ignore-scripts
npm --prefix widgets run check
widgets/node_modules/.bin/playwright install --only-shell chromium
npm --prefix widgets test
```

| File | Responsibility |
| --- | --- |
| [src/main.blood](src/main.blood) | Provide host effects, load configuration and select a transport. |
| [src/server.blood](src/server.blood) | Build the shared `mcp.Catalog` and `mcp.Session.Config` and dispatch events. |
| [src/wire.blood](src/wire.blood) | Provide the original request and SDK response to the same adapters on both transports. |
| [src/lab.blood](src/lab.blood) | Decode the test, create stateless sample handles and compute the result shared by inspection and Events. |
| [src/elicitation.blood](src/elicitation.blood) and [pkg/elicitation](pkg/elicitation) | Define the test picker, check capabilities and decode typed answers. |
| [pkg/events](pkg/events) and [src/events.blood](src/events.blood) | Route Events requests and provide the fictional lab event sources. |
| [src/stream.blood](src/stream.blood) | Drive the HTTP reactor, SSE subscriptions, heartbeats and connection cleanup. |
| [src/http.blood](src/http.blood) | Route [pkg/http](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/http/README.md) requests and manage legacy sessions. |
| [src/authorization.blood](src/authorization.blood) and [src/oauth.blood](src/oauth.blood) | Select public access or validate OAuth at the HTTP boundary. |
| [oauth/cimd/](oauth/cimd/) | Compose the local client document and issuer policy for the OAuth demo. |
| [src/tools.blood](src/tools.blood) | Declare schemas, decode typed arguments, execute tools and translate failures. |
| [src/skills.blood](src/skills.blood) | Load YAML and files, build manifests and provide the `Resources` service. |
| [src/apps.blood](src/apps.blood) | Load registered tools’ HTML from disk and attach `ui://` links. |
| [src/config.blood](src/config.blood) and [src/logger.blood](src/logger.blood) | Validate environment and CLI input and log JSON to stderr. |

To adapt the template, change the package name and version in `package.blood` and the matching server defaults in `src/config.blood`. Keep `entry` aligned with the Blood namespace. Follow the [tool authoring guide](.agents/skills/create-mcp-tool/SKILL.md), replace the [demo skills](skills/) and update their tests. [workspace.blood](workspace.blood) pins the compiler and grants dependencies their capabilities. The dependencies in `package.lock` resolve to the compiler's release tag.

## Docker

```sh
docker compose up --build --wait
curl -fsS http://127.0.0.1:3000/health
docker compose down
```

The multi-stage build includes the native binary, `skills/` and built interactive documents in the runtime image. Node only runs in a build stage. The process runs as an unprivileged user. Compose publishes only to host loopback. `PORT=3100 docker compose up --build --wait` changes the published port. Both health checks use `/health`.

Licensed under [MIT](LICENSE). The adapted [test host](widgets/tests/host.ts) retains the [Apache-2.0 license](widgets/tests/LICENSE).
