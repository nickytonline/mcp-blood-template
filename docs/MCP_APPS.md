# MCP Apps and public hosting

## How a tool gets a view

At startup, `register_server` builds the tool list. The `widget_name` function in `src/apps.blood` uses tool names as filenames by default and maps `check_pulse` to `pulse`. Blood checks `widgets/dist/pulse.html` and falls back to `widgets/static/pulse.html`. An explicit `WIDGETS_DIR` replaces both locations. An empty setting disables widgets. Each document must be nonempty UTF-8 and at most 1 MiB. No directory is mounted as a file server.

The [MCP Apps specification](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx) associates a tool with a UI resource via `_meta.ui.resourceUri`. After the widget build, an Apps host discovers `ui://pulse` in `tools/list` and reads the document using `resources/read`. The resource and its listing use `text/html;profile=mcp-app`. The host can preload this document before it has any tool results.

For an interactive app, the host loads the HTML in a sandboxed iframe. The [Apps SDK](https://github.com/modelcontextprotocol/ext-apps) connects to the parent with `postMessage` and receives the tool result. The result stays in the frame and the host. A second call goes through `app.callServerTool`, using the host's MCP connection. The widget never calls `/mcp` directly.

`check_pulse` shows the server’s UTC timestamp and uptime as measured by the Blood process. The widget measures client round trip with `performance.now()` around its own `app.callServerTool` calls. This includes the host and transport. The initial host-provided result has no client timing.

## What is public

By default this example requires no credentials. The [OAuth Compose stack](OAUTH.md) enforces the following split on HTTPS. Keep the default loopback binding during local development. The browser Origin restriction on `/mcp` still applies. It is independent of user authentication.

When deploying on your own infrastructure, preserve these route policies.

| Route | Policy with OAuth enabled |
| --- | --- |
| `/mcp` | Protect all MCP methods, including `resources/read`. The host supplies its authorization. |
| `GET /widgets/<widget>.html` | Allow anonymous requests with no redirect to login. Preserve the HTML content type. The response allows cross-origin reads without credentials. |
| `GET /health` | Allow the health checker to reach it. |

If you prefer a separate public hostname, route only the widget paths to Blood or publish the built HTML files on a static host. Keep any other paths on that hostname closed. Use HTTPS for browser-facing URLs. The MCP protocol uses the `ui://` resource. The public HTTP copy is a deployment option for clients and iframe loaders that fetch assets separately.

Blood serves only known UI entries from the startup snapshot. It does not use incoming URLs as file paths. Tool inputs, results, skill files, source maps and configuration never belong in this snapshot of public HTML. Only install trusted templates. Keep the host's iframe sandbox in place. Do not log or interpolate user data into HTML.

## Edit a view

- Plain HTML works without Node. Use `WIDGETS_DIR=widgets/static blood run` to force the source templates. A script-free template stays available via HTTP and as a `text/html` resource. Blood omits the tool’s UI binding so hosts never wait for a handshake from a static page.
- For interaction, edit `widgets/src/pulse.ts` and `widgets/static/pulse.html`. From the root run `npm --prefix widgets ci --ignore-scripts` once, then `npm --prefix widgets run build`. Restart the server to load the new bytes. Refresh cached resources if a client still displays an old view.
- The build inlines the matching TypeScript entry with esbuild and marks the script with `<script data-mcp-app>`. Blood uses that exact marker to identify interactive documents. If you supply prebuilt HTML, add the marker only to a script that implements the Apps handshake. CSS lives inside the document. This keeps the runtime independent of a JS server, a CDN and WebAssembly. The example uses the browser DOM directly. Render messages with `textContent`. Only enable actions advertised by the host, and send chat or context changes on explicit clicks.
- To add another tool and UI, see [add-widget](../.agents/skills/add-widget/SKILL.md). See [Blood API gaps](UPSTREAM.md) before adding external scripts, permissions or network calls.

The Pulse HTML and TypeScript controller implement a workflow inspired by [Pomerium's TypeScript template](https://github.com/pomerium/mcp-app-typescript-template/tree/94b0e01b51e009857ed33043692a1646f144a47f). The [test host](../widgets/tests/host.ts) adapts Pomerium’s `e2e/host/host.entry.ts` under [Apache-2.0](../widgets/tests/LICENSE). The [Pulse controller](../widgets/src/pulse.ts) uses the browser DOM and the Apps SDK directly and is covered by the repository’s [MIT license](../LICENSE).

## Verify

[Build the interactive widget](../README.md#mcp-apps) and start the server with `blood run`. The CLI probe in [MCP Inspector](https://github.com/modelcontextprotocol/inspector) 2.21.0 reports `hasApp: true`, `ui://pulse` and the resource MIME type. Run the second command to actually call the tool.

```sh
npx -y @modelcontextprotocol/inspector@2.21.0 --cli --protocol-era modern --format json \
  --method tools/call --tool-name check_pulse --app-info --advertise-apps \
  --transport http --server-url http://127.0.0.1:3000/mcp

npx -y @modelcontextprotocol/inspector@2.21.0 --cli --protocol-era modern --format json \
  --method tools/call --tool-name check_pulse --tool-args-json '{"label":"Lab console"}' \
  --transport http --server-url http://127.0.0.1:3000/mcp
```

For the 2025 handshake, use `--protocol-era legacy`. For stdio, replace the final transport line with `./server --stdio` after compiling. To compare public bytes with the local interactive build, use `curl -fsS http://127.0.0.1:3000/widgets/pulse.html | cmp - widgets/dist/pulse.html`.

The CLI probes metadata. To test rendering, run the [browser suite](DEVELOPMENT.md#develop-and-test). It starts a compiled server on loopback port 33111 and uses Chromium, the official TypeScript client and AppBridge. One test loads the MCP resource in a sandboxed iframe. Another opens the public URL across origins with no cookie or authorization header. The host records requests to chat, links and context locally.
