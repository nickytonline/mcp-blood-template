# Server reference

[Start the server](../README.md#start-the-server) before trying the HTTP examples. Run all commands from the repository root.

## Call a tool with curl

```sh
curl -fsS http://127.0.0.1:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: tools/call' \
  -H 'Mcp-Name: check_pulse' \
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

Look in `structuredContent` for `pulse` set to `alive`, your label, the server clock (`timestampMs`) and elapsed time since startup (`uptimeMs`). To explore other methods, remove the `Mcp-Name` header. Set both `Mcp-Method` and the JSON method to `server/discover`, `tools/list` or `resources/list` and keep only `_meta` in `params`.

## Local stdio clients

```sh
blood build -o server
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}' | ./server --stdio
```

For clients that use `mcpServers` JSON, replace the HTTP entry with the following configuration. Use absolute paths so the client can launch the binary from any directory. Use `widgets/static` for the plain HTML preview. For MCP Apps, [build the interactive widget](../README.md#mcp-apps) and set `WIDGETS_DIR` to the absolute path to `widgets/dist`. An explicit path disables fallback.

```json
{
  "mcpServers": {
    "blood-lab": {
      "command": "/absolute/path/to/mcp-blood-template/server",
      "args": ["--stdio"],
      "env": {
        "SKILLS_DIR": "/absolute/path/to/mcp-blood-template/skills",
        "WIDGETS_DIR": "/absolute/path/to/mcp-blood-template/widgets/static"
      }
    }
  }
}
```

[The stdio adapter](../src/wire.blood) uses Blood's bounded `mcp.LineFramer` for input and [`mcp.stdio.Runner.flush`](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/stdio/runner.blood) for output and broken pipes. Only JSON-RPC goes to stdout. For development, `blood run -- --stdio` also works.

## Protocol and transport

| Revision | How to connect |
| --- | --- |
| `2026-07-28` | Send `params._meta` with the protocol version and client capabilities on each request. Mirror the version and method in `MCP-Protocol-Version` and `Mcp-Method`. Send `Mcp-Name` for tool calls, resource reads and named Events requests. Use `server/discover`. HTTP creates a fresh session without a handshake or session ID. |
| `2025-11-25` and `2025-06-18` | Send `initialize` with `protocolVersion`, `clientInfo` and `capabilities`, then `notifications/initialized`. On HTTP, return the received `Mcp-Session-Id` and negotiated `MCP-Protocol-Version` on subsequent requests. On stdio, keep the process open. |

`POST /mcp` accepts `application/json`. Most requests receive JSON. A valid `events/stream` POST opens an SSE response. Accepted notifications receive an empty `202`. `GET /mcp` returns `405`. Use `GET /health` for liveness. Requests with a browser `Origin` are rejected on `/mcp`. Use a native client or a trusted proxy with its own origin policy.

The 2025 HTTP adapter keeps up to 128 in-memory sessions. Idle sessions expire after 15 minutes. New connections receive `503` when all slots are in use. `DELETE /mcp` with the session ID releases one early. Reinitialize after `404` or a restart. Keep requests for a legacy session on the same process. HTTP drains on SIGINT or SIGTERM.

## Tools and skills

| Tool | Arguments | Successful structured value |
| --- | --- | --- |
| `check_pulse` | `{}` or `{"label":"Lab console"}` | `{"pulse":"alive","label":"Lab console","timestampMs":1798425559809,"uptimeMs":83562}` |
| `draw_sample` | `{"test":"blood_type"}` or `{"test":"glow_reaction"}` | Pending receipt with `sampleId`, `test`, `drawnAt`, `readyAt` and `status` |
| `elicit_draw_sample` | `{}` | Asks the user to pick a test. Returns the same receipt on acceptance or `{"sampleId":null,"reason":"…"}` if skipped. |
| `inspect_sample` | `{"sampleId":"<ID from either draw>"}` | The original receipt with the current status. The `result` field appears only after 20 seconds. |

`check_pulse` reads the server’s wall clock for the Unix timestamp and a monotonic clock for uptime. The uptime applies to the process serving this request. Omit `label` for an empty string. `lab.pulse` is a separate event for testing live delivery.

All tools publish object input/output schemas. The hints for `check_pulse` and `inspect_sample` are `readOnlyHint: true`, `idempotentHint: true` and `openWorldHint: false`. Each success also includes a JSON text block. Invalid typed arguments and malformed sample IDs produce tool results with `isError: true`. The session core handles protocol errors, including unknown tool names.

### Skills over MCP

On `2026-07-28`, `server/discover` advertises [the Skills beta](https://github.com/modelcontextprotocol/ext-skills/blob/main/specification/beta/skills.mdx) when there are bundled skills. Use `skills/list`, get a single entry with `skills/get` by its exact `SKILL.md` URI, or use `resources/directory/read` for one directory level. Both transports use the local [mcpskills package](../pkg/skills). Try all four requests with [the example](AGENT_SKILLS.md#try-the-extension).

[draw-blood](../skills/draw-blood/SKILL.md) guides the two draw paths and result delivery. [monitor-pulse](../skills/monitor-pulse/SKILL.md) checks uptime and watches the server clock. Published skills guide the client without adding tools to the catalog.

On all three revisions, list the files with `resources/list` and read `skill://draw-blood/SKILL.md` or `skill://monitor-pulse/SKILL.md` with `resources/read`. Each directory also exposes `manifest.json`. Modern cacheable results include `ttlMs: 300000` and `cacheScope: "public"` by default. The OAuth layer switches the MCP cache scope to `private`. The [skill guide](AGENT_SKILLS.md) explains packaging, verification and trust.

## Form elicitation

Use [pkg/elicitation](../pkg/elicitation) for typed forms on the 2026 protocol. The [tool guide](../.agents/skills/create-mcp-tool/SKILL.md) explains how to handle retries, declines and cancellation.

<!-- blood-lab -->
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
<!-- end blood-lab -->

## MCP Events

<!-- blood-lab -->
On modern HTTP, subscribe to `lab.sample_ready` immediately after either successful draw. Use the returned `sampleId` as the only event argument. At `readyAt`, the event and `inspect_sample` return the same sample with `status: "ready"` and a fictional `result`. Blood type returns `MCP`. Glow reaction returns `Crimson glow`. Fresh subscriptions skip past events, so inspect directly if you missed the deadline.
<!-- end blood-lab -->

Subscribe to `lab.pulse` to watch the server clock over HTTP. Polling and push share the same cursor.

Follow [the Events guide](EVENTS.md) for Inspector and curl examples, OAuth behavior and replay limits. The [standalone package](../pkg/events/README.md) supplies the protocol types and routing. The clock runs locally.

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

## Docker image

The multi-stage build includes the native binary, `skills/` and built interactive documents in the runtime image. Node only runs in a build stage. The process runs as an unprivileged user. Compose publishes only to host loopback. `PORT=3100 docker compose up --build --wait` changes the published port. Both health checks use `/health`.

## Optional OAuth

OAuth is optional. **Client ID Metadata Documents (CIMD) are enabled by default in the OAuth demo.** Inspector uses a public HTTPS URL as its client ID. Keycloak reads the document and checks the callback. The demo also accepts a pre-registered client and exposes no Dynamic Client Registration (DCR) endpoint.

Use Docker Compose, OpenSSL 3+ and `jq` for the local HTTPS demo.

```sh
sh scripts/oauth-demo.sh up
curl --cacert .oauth/ca.pem -i -X POST https://localhost:3200/mcp
curl --cacert .oauth/ca.pem -I https://localhost:3200/widgets/pulse.html
```

Expect a `401` challenge with `resource_metadata` on the first request and a public `200` on the second. See [the OAuth guide](OAUTH.md) for Inspector, browser checks and external issuers. Stop the stack with `sh scripts/oauth-demo.sh down`. Start with `MCP_CIMD=0 sh scripts/oauth-demo.sh up` for pre-registration only. This switch configures the local issuer. An external issuer controls its own client policy.

`MCP_AUTH=oauth` selects a Blood authorization layer for HTTP. It validates bearer tokens via authenticated introspection before MCP dispatch. The original `blood run` and `docker compose up` paths stay open. Stdio runs locally without the HTTP authorization flow.
