# mcpskills

A sans-I/O Blood package for the [Skills beta](https://github.com/modelcontextprotocol/ext-skills/blob/main/specification/beta/skills.mdx) on MCP 2026-07-28. This package handles a static server catalog. It requests no system capabilities.

## Integrate

1. Add the package directory to `workspace.blood` and depend on `Dep { name: "mcpskills", source: .Path { path: "pkg/skills" }, caps: [] }`. Blood reserves the `mcp.*` namespace for the installed dependency.
2. Snapshot trusted files before accepting requests. Use `parse_frontmatter` for the YAML between the fences, `FileInfo.new` on the exact bytes you serve, and one `Skill` per entry. Supply one `Directory` per directory, with its direct children in stable order. Maintain the same files in your MCP resources catalog. See [the template loader](../../src/skills.blood).
3. Register the same snapshot for both transports. With 0.0.25, call `catalog.respond(request, frame, config)` after feeding a request to `mcp.Session`. Pass the corresponding unframed response and session config. Return the original frame when the result is `.None`. See [the wire adapter](../../src/wire.blood). The regular MCP handler still owns `resources/read`.
4. In a core with an extension registry, advertise `io.modelcontextprotocol/skills` with `directoryRead: true` alongside `resources` and call `catalog.query(method, params, config)` directly **after** protocol validation and authorization. The result is a JSON value or a typed `jsonrpc.RpcError`. Omit discovery and method registration when there are no skills.

## Test

From the workspace root run `blood check pkg/skills`, `blood lint pkg/skills` and `blood test pkg/skills`. The [transport tests](../../tests/src/skills_tests.blood) and [official client tests](../../widgets/tests/skills.spec.ts) additionally exercise protocol negotiation, caching and content verification.

The package serves complete static manifests. Dynamically generated skills with no stable digests and client-side approval or execution policy are outside its scope.
