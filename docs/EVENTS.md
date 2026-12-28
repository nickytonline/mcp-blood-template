# MCP Events

The server implements the [Events beta at 537c03d](https://github.com/modelcontextprotocol/ext-events/blob/537c03d/specification/beta/events/events.mdx) over [Streamable HTTP](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http). On protocol `2026-07-28`, `server/discover` advertises `capabilities.extensions["io.modelcontextprotocol/events"] = {}`. The catalog is static. Client declaration of the extension is optional.

| Event | Arguments | Occurrence |
| --- | --- | --- |
| `lab.pulse` | Optional `everySeconds`, integer from 1 through 60, default 1 | Each UTC second divisible by the interval, with `unixSeconds` |
| `lab.sample_ready` | `sampleId` from `draw_sample` or `draw_labeled_sample` | One fictional sample becomes ready 20 seconds after the draw |

Each event offers poll and push. The `lab.pulse` stream demonstrates event delivery while `check_pulse` returns server uptime on demand. `lab.sample_ready` never includes a sample label. The beta allows any nonempty subset of modes. This example never stores callback URLs or contacts webhooks. Subscribe and unsubscribe requests for webhook delivery return `-32026`. Legacy clients and stdio can use the example tools without Events.

## Try it locally

Start `blood run` at the repository root. Inspector 2.21.0 supports listing and polling in modern mode.

```sh
npx -y @modelcontextprotocol/inspector@2.21.0 --cli http://127.0.0.1:3000/mcp \
  --protocol-era modern --method events/list
npx -y @modelcontextprotocol/inspector@2.21.0 --cli http://127.0.0.1:3000/mcp \
  --protocol-era modern --method events/poll --event-name lab.pulse
```

Wait a second and repeat the second command with `--cursor '<returned cursor>'`. A fresh poll always starts at the current time. For a push subscription, run this command and press Ctrl+C to cancel.

```sh
curl -fsSN http://127.0.0.1:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'MCP-Protocol-Version: 2026-07-28' \
  -H 'Mcp-Method: events/stream' \
  -H 'Mcp-Name: lab.pulse' \
  -d '{"jsonrpc":"2.0","id":"watch","method":"events/stream","params":{
    "name":"lab.pulse","arguments":{"everySeconds":5},"heartbeatMs":2000,
    "_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28",
             "io.modelcontextprotocol/clientCapabilities":{}}}}'
```

The first SSE message is `notifications/events/active`. Each subsequent event or heartbeat includes a cursor and the original request ID in `params._meta["io.modelcontextprotocol/subscriptionId"]`. Mirror the method in `Mcp-Method` and the event name in `Mcp-Name` on all named requests. Omit `Mcp-Name` on `events/list`. The server decodes the Base64 sentinel and rejects missing, duplicate or mismatched routing headers with HTTP 400 and JSON-RPC `-32020`.

## Watch a sample in OpenCode

Connect the HTTP endpoint under the name `blood` in an environment with MCP Events and automations enabled. Ask the agent to list the MCP events. Then try this prompt.

> Call blood_draw_sample once. Immediately create a one-time watch for blood's lab.sample_ready using the exact returned sampleId. When it fires, call blood_inspect_sample with that ID, report the status and remove the watch.

Inspect the sample directly if setup takes longer than 20 seconds. A new subscription skips historical events. The OpenCode 2.6.7 smoke test used a deterministic local model driver with the real OpenCode automation and HTTP server. The watch received the matching event after 20 seconds and inspection returned `ready`. The separate Playwright suite covers OAuth and public iframe HTML.

The random suffix distinguishes handles generated at the same instant. The timestamp in the handle determines the result, so another process can answer after a restart. The handle is forgeable by design. Everything is fictional, with blood type `MCP`. Never enter patient information or use the handle as proof of access.

## Delivery and recovery

- `events/list` returns both descriptors in one page. `events/poll` and `events/stream` take a subscription name and optional arguments. Unknown names return `-32023`, invalid arguments and malformed cursors return `-32602`.
- A missing or null cursor starts now. Persist the latest cursor per event name and arguments. Both modes share cursors and stable event IDs. Deduplicate by `eventId` within each subscription.
- Replay covers at most one hour. `maxAgeMs` can reduce the window. If a cursor falls behind the floor, `truncated: true` signals a possible gap. Use `inspect_sample` to recover authoritative demo state.
- Polls return at most 64 events or a smaller positive `maxEvents`. If `hasMore` is true, poll immediately with the intermediate cursor. Otherwise wait `nextPollMs`. Stop polling to unsubscribe.
- Push uses one HTTP POST per subscription. Wait for `active`, persist its cursor, then advance with events and heartbeats. The server clamps `heartbeatMs` to 1–30 seconds and defaults to 30 seconds. Each connection has a 64 KiB unsent queue. Closing the POST releases the stream. On graceful shutdown the server queues a final JSON-RPC result for writable streams before draining. Reopen with the last cursor after a disconnect.
- With [OAuth](OAUTH.md), every POST requires a valid bearer token. Public widget GETs stay independent. A protected stream rotates at token expiry or after at most 30 seconds. Reopen with a valid token and the last cursor to recheck authorization. This bounds the delay before revocation takes effect on existing streams. The server never stores bearer tokens in subscriptions.
- No dynamic list changes, callback delivery or stdio subscriptions are advertised. Extend [the package](../pkg/events/README.md) and the [HTTP adapter](../src/events_http.blood) together if you add a mode.

## Tests

Run `blood check`, `blood lint`, `blood test`, `blood build -o server`, then `(cd tests && BLOOD_NO_VERDICT_CACHE=1 blood test)`. The socket tests use real curl processes on temporary ports to check concurrent subscriptions, correlation, heartbeat progress and replay across delivery modes. The OAuth demo checks denial without credentials, authenticated SSE, public widget access during the stream and denial after revocation.
