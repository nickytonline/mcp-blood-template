# events

A sans-I/O Blood 0.0.25 package for the [MCP Events beta](https://github.com/modelcontextprotocol/ext-events/blob/537c03d/specification/beta/events/events.mdx). It depends on Blood's `mcp` and `jsonrpc` packages, has no capability grants and contains no application-specific event names.

Copy this directory into a Blood workspace. Add it to the members in `workspace.blood` and include the path dependency in your server's `package.blood`.

```blood
Dep { name: "events", source: .Path { path: "pkg/events" }, caps: [] }
```

Run `blood pkg update` from the workspace root. Keep the toolchain pin in the workspace. In this repository, root `blood test` runs the package and server tests together.

## Integration

1. Register a static `Vec<events.EventType>` with JSON input and payload schemas. Advertise only the delivery modes implemented for each source. The package handles poll and push.
2. Let `mcp.Session` validate the envelope and protocol metadata. For a successful modern discovery reply, `events.advertise` adds the capability without discarding other extensions. Only call it on transports where Events is available.
3. Blood 0.0.25 consumes unknown methods. For validated modern requests yielding `-32601`, inspect the original `jsonrpc.RequestView` with `events.recognizes`. Authenticate before dispatch and enforce transport headers. `events.decode_name` handles the Base64 header sentinel.
4. Call `events.route(request, catalog, identity)` to obtain a typed `Action` or `jsonrpc.RpcError`. Return a list result with `jsonrpc.Response.ok`. For polling and streaming, validate the selected source's arguments and authorization. Supply actual event data conforming to the advertised payload schema.
5. For time-addressable feeds with distinct millisecond positions, use `events.window` to choose the exclusive lower bound and `events.cursor` to advance it. Use a bounded, canonical subscription key. If events can share timestamps or your upstream supplies offsets, use the upstream cursor model instead.
6. Reply to polls with `events.Batch`. For push, encode `events.Active`, `events.Delivered` and `events.Heartbeat` via `events.notification`. Preserve the parent ID in `events.StreamMeta`. Send `events.Complete` on server-initiated close when writable and release resources on cancellation.

See [the lab sources](../../src/events.blood), [HTTP routing](../../src/events_http.blood) and [the SSE loop](../../src/stream.blood) for a working integration. This package provides no database, HTTP listener or subscription registry. Keep delivery state local to each live request.
