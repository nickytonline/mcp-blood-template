# MCP Apps and public hosting

## How a tool gets a view

At startup, `register_server` builds the tool list and uses the same names to look up HTML. For a registered `echo` tool, Blood checks `widgets/dist/echo.html` and falls back to `widgets/static/echo.html`. An explicit `WIDGETS_DIR` replaces both locations. An empty setting disables widgets. Each document must be nonempty UTF-8 and at most 1 MiB. No directory is mounted as a file server.

The [MCP Apps specification](https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx) associates a tool with a UI resource via `_meta.ui.resourceUri`. An Apps host discovers `ui://echo` in `tools/list` and reads the document using `resources/read`. The resource and its listing use `text/html;profile=mcp-app`. The host can preload this document before it has any tool results.

For an interactive app, the host loads the HTML in a sandboxed iframe. The [Apps SDK](https://github.com/modelcontextprotocol/ext-apps) connects to the parent with `postMessage` and receives the tool result. The result stays in the frame and the host. A second call goes through `app.callServerTool`, using the host's MCP connection. The widget never calls `/mcp` directly.

## What is public

This example requires no credentials. Keep the default loopback binding during local development. The browser Origin restriction on `/mcp` still applies. It is independent of user authentication.

When deploying with OAuth, the [Pomerium template](https://github.com/pomerium/mcp-app-typescript-template#production-deployment) separates protected MCP traffic from public widget assets. The same split works with a reverse proxy here.

| Route | Policy when adding OAuth |
| --- | --- |
| `/mcp` | Protect all MCP methods, including `resources/read`. The host supplies its authorization. |
| `GET /widgets/<tool>.html` | Allow anonymous requests with no redirect to login. Preserve the HTML content type. The response allows cross-origin reads without credentials. |
| `GET /health` | Allow the health checker to reach it. |

If you prefer a separate public hostname, route only the widget paths to Blood or publish the built HTML files on a static host. Keep any other paths on that hostname closed. Use HTTPS for browser-facing URLs. The MCP protocol uses the `ui://` resource. The public HTTP copy is a deployment option for clients and iframe loaders that fetch assets separately.

Blood serves only known UI entries from the startup snapshot. It does not use incoming URLs as file paths. Tool inputs, results, skill files, source maps and configuration never belong in this snapshot of public HTML. Only install trusted templates. Keep the host's iframe sandbox in place. Do not log or interpolate user data into HTML.

## Edit a view

- Plain HTML works without Node. Use `WIDGETS_DIR=widgets/static blood run` to force the source templates. A script-free template can show instructions or reference content. It cannot negotiate the Apps handshake or receive live tool results. Some hosts wait for that handshake.
- For interaction, edit `widgets/src/echo.ts` and `widgets/static/echo.html`. From the root run `npm --prefix widgets ci --ignore-scripts` once, then `npm --prefix widgets run build`. Restart the server to load the new bytes. Refresh cached resources if a client still displays an old view.
- The build inlines the matching TypeScript entry with esbuild. CSS lives inside the document. This keeps the runtime independent of a JS server, a CDN and WebAssembly. The example uses the browser DOM directly. Render messages with `textContent`. Only enable actions advertised by the host, and send chat or context changes on explicit clicks.
- To add another tool and UI, see [add-widget](../.agents/skills/add-widget/SKILL.md). See [Blood API gaps](UPSTREAM.md) before adding external scripts, permissions or network calls.

The example adapts the echo workflow and browser test from [Pomerium's TypeScript template](https://github.com/pomerium/mcp-app-typescript-template/tree/94b0e01b51e009857ed33043692a1646f144a47f). The [test host](../widgets/tests/host.ts) is adapted under [Apache-2.0](../widgets/tests/LICENSE). The Blood tool keeps its original `{ "echo": "…" }` contract for every client.

## Verify

Start the server with `blood run`. The CLI probe in [MCP Inspector](https://github.com/modelcontextprotocol/inspector) 2.21.0 reports `hasApp: true`, `ui://echo` and the resource MIME type. Run the second command to actually call the tool.

```sh
npx -y @modelcontextprotocol/inspector@2.21.0 --cli --protocol-era modern --format json \
  --method tools/call --tool-name echo --app-info --advertise-apps \
  --transport http --server-url http://127.0.0.1:3000/mcp

npx -y @modelcontextprotocol/inspector@2.21.0 --cli --protocol-era modern --format json \
  --method tools/call --tool-name echo --tool-args-json '{"message":"Hello, Blood!"}' \
  --transport http --server-url http://127.0.0.1:3000/mcp
```

For the 2025 handshake, use `--protocol-era legacy`. For stdio, replace the final transport line with `./server --stdio` after compiling. To compare public bytes with the local interactive build, use `curl -fsS http://127.0.0.1:3000/widgets/echo.html | cmp - widgets/dist/echo.html`.

The CLI probes metadata. To test rendering, run the [browser suite](../README.md#develop-and-test). It starts a compiled server on loopback port 33111 and uses Chromium, the official TypeScript client and AppBridge. One test loads the MCP resource in a sandboxed iframe. Another opens the public URL across origins with no cookie or authorization header. The host records requests to chat, links and context locally.
