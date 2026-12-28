# Blood upstream notes

Tested with [Blood v0.0.25](https://github.com/anomalyco/blood/releases/tag/v0.0.25), commit [427981f](https://github.com/anomalyco/blood/tree/427981f4d5a53da52eaa1f70b75170bd23c2de46), on macOS arm64 and in an Ubuntu 24.04 arm64 container. These are independent topics for the [Blood issue tracker](https://github.com/anomalyco/blood/issues). Check for existing issues before filing.

## Feature request — support MCP multi-round input

The [MCP README](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/README.md) explicitly excludes `input_required`. [Tool.Result](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/types.blood) models success and error. The application cannot return an embedded elicitation request or inspect typed retry responses through [Tool.Call](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/session.blood).

A useful test would call a tool with no arguments, receive a form request, then retry on a fresh 2026 session with `inputResponses`. Include accept, decline, cancel, malformed accepted content and clients without elicitation support. The API needs capability information and typed request and response values. Legacy server-initiated requests would need separate correlation support. The template currently retains the original request alongside each Session reply. [The local module](../pkg/elicitation/form.blood) decodes a keyed, typed retry and replaces only the SDK's completed result when the tool asks for a form. [The stdio layer](../src/wire.blood) uses `mcp.LineFramer` and `Runner.flush` because `Runner.next` consumes the request bytes. A native typed `Session` reply and request metadata API would let us remove that extra handling.

## Feature request — register extension capabilities and methods

Compare a plain Blood 0.0.25 Session with this template using the same two messages. Send one line per message to `./server --stdio`.

```jsonl
{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
{"jsonrpc":"2.0","id":2,"method":"skills/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
```

With the unmodified core alone, discovery has no extension map and the second response is `-32601`. The template's [compatibility adapter](../pkg/skills/src/extension.blood) handles that specific response and exposes the extension when the catalog has skills. [Catalog.Spec](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/catalog.blood) has no registry for extensions. [Session](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/session.blood) consumes unknown methods before application dispatch.

Allow a server to declare `io.modelcontextprotocol/skills` with a capability object, opt into `skills/list`, `skills/get` and optionally `resources/directory/read`, and receive a method, parameters, metadata and call handle. A generic reply operation should retain request correlation, error handling and modern cacheable-result fields. Unregistered methods should still yield `-32601`. In this template the manifest is a separate resource because `mcp.Resource` also lacks a digest field.

## Observability — expose the wire request ID to handlers

`mcp.Tool.Call.id` is a session-local opaque `CallId`. The original JSON-RPC string or integer is unavailable to a handler served by `mcp.stdio.Runner`. A read-only accessor from the in-flight call handle to the original ID would let structured application logs correlate with client traces. The template currently generates a process-local execution number.

## Runtime diagnostics — uncaught typed failures lose the message

Reproduced on macOS arm64 with Blood 0.0.25, store vintage `#e480e909`. In an empty folder create `package.blood` containing `Package { name: "repro", entry: "repro.main" }` and this `main.blood`.

```blood
namespace repro

@derive(Show)
priv struct InvalidConfig { message: str }

pub fn main() fails { InvalidConfig } {
    fail InvalidConfig { message: "PORT must be in 1..65535" }
}
```

`blood check` passes and `blood run` exits 1 with only `blood failure: repro.InvalidConfig`. An opt-in diagnostic that uses `Show` would help during development. The template catches failures in `main` and emits explicit, safe messages on stderr.

## Linux linker warning

The Docker build on Ubuntu 24.04 arm64 emitted `/usr/bin/ld: warning: -z pack-relative-relocs ignored` during `blood --frozen build -o /server`. The binary passed the container health check and a real MCP call. Investigate whether the linker flag should be gated on target support. This warning did not block the build.

## Allow extension metadata in the MCP catalog

Blood 0.0.25 [Tool and Resource.Contents](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/types.blood) have no extension metadata field. Try registering a tool with `_meta.ui.resourceUri` and reading a UI resource that declares `_meta.ui.csp`. The schema and annotations API cannot express these fields. Session answers `tools/list` from the encoded catalog before the application receives an event.

Request an optional validated metadata object on tool declarations, resource declarations and resource contents. Preserve it through Catalog encoding and resource replies in both protocol eras. A round-trip test should keep a tool's annotations, its UI pointer and namespaced application metadata intact.

Until then [apps.blood](../src/apps.blood) uses `std.json.Cursor` on outbound catalog replies to add only a missing `_meta` to a tool with an actual UI file. Both HTTP and the [stdio runner](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/stdio/runner.blood) use it. The stdio layer depends on one complete frame per protected write in this release. The helper skips tools with existing metadata. Switch to the native field and remove the adapter when upgrading. The example inlines its assets and requests no external origins or device permissions.

## Events adapter in this branch

The [Events beta](https://github.com/modelcontextprotocol/ext-events/blob/537c03d/specification/beta/events/events.mdx) needs custom method registration plus a way to tie a stream of notifications to a live request. Blood's `mcp.Event` is an internal dispatch enum. It has no `events/list`, `events/poll` or `events/stream` variants.

The HTTP adapter calls `Session.feed` first and only claims recognized modern Events requests after `-32601`. The local package uses `pkg/jsonrpc` for envelopes. A generic extension registry would remove the need to recover that rejected request, patch the discovery response, and supply `serverInfo` explicitly. The stdio runner needs an equivalent request hook and cancellation-aware notification delivery to support Events there.

One encoding detail matters for extensions. On 0.0.25, `@std.Json(rename_all: "camelCase")` encodes a field called `_meta` as `meta`. Use `@std.Json(rename: "_meta")` on the field. The package tests check the spelling and preserve both numeric and string subscription IDs.

## HTTP streaming and signal handling

An idle `http.StreamApp` SSE connection closes immediately when `http.SignalCycle.begin` receives SIGTERM. The stream disappears before the application can send a required final JSON-RPC result. Reproduce this with the shutdown case in [the Events transport tests](../tests/src/events_tests.blood) by replacing the explicit reactor wait with `cycle.begin`. A pre-drain hook would let stream handlers enqueue their final frames. The template currently uses `Reactor.wait_until`, checks signals, sends the result, then calls `SignalCycle.end` with `.Stop`.
