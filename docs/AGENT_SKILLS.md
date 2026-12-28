# Bundled Agent Skills

The server scans `SKILLS_DIR` once at startup. The default is `skills/`. The separate `.agents/skills/` tree contains development instructions and stays outside the runtime image.

Blood Lab ships [draw-blood](../skills/draw-blood/SKILL.md) for a simulated test and [monitor-pulse](../skills/monitor-pulse/SKILL.md) for uptime and live pulse events. Ask “What skills does Blood Lab offer?” With `blood-lab` as the server alias, OpenCode can load `blood-lab:draw-blood` and `blood-lab:monitor-pulse` through its own skill loader.

## Publish a skill

1. Create `skills/<name>/SKILL.md`. Use 1–64 lowercase letters, digits and single hyphens. Start and end with a letter or digit.
2. Give the file YAML frontmatter delimited by `---` lines. Set `name` to the directory name. Write a nonblank `description` of up to 1024 characters that explains when to use the skill.
3. Add supporting files under the same directory. Paths are sorted and percent-encoded in URIs. Hidden entries and symlinks are skipped. The root filename `manifest.json` is reserved for generated metadata.
4. Restart the process or rebuild the container. Verify the manifest with `skills/list` and `skills/get`, then retrieve each file with `resources/read`.

Each skill may include up to 512 regular files and 16 MiB of raw data. Markdown, JSON and TXT files must be UTF-8. Other files use base64 blob contents. Missing or malformed documents fail startup. To publish none, keep an empty directory (or a hidden `.gitkeep`). The server then omits the Skills extension. Other resources, including widgets, remain available.

## Try the extension

The [Skills beta](https://github.com/modelcontextprotocol/ext-skills/blob/main/specification/beta/skills.mdx) targets `2026-07-28`. Over HTTP, send the same bodies after authorization. Include `MCP-Protocol-Version: 2026-07-28` and an `Mcp-Method` header matching the request. For `resources/read`, also set `Mcp-Name` to the URI. All parameters below are per request. Neither a handshake nor state from earlier requests is required.

From the repository root, build the binary and pipe four requests to it.

```sh
blood build -o server
./server --stdio <<'EOF'
{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
{"jsonrpc":"2.0","id":2,"method":"skills/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
{"jsonrpc":"2.0","id":3,"method":"skills/get","params":{"uri":"skill://draw-blood/SKILL.md","_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
{"jsonrpc":"2.0","id":4,"method":"resources/directory/read","params":{"uri":"skill://draw-blood","_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}
EOF
```

| Method | Result |
| --- | --- |
| `server/discover` | `capabilities.resources` and `capabilities.extensions["io.modelcontextprotocol/skills"].directoryRead` set to true for the example |
| `skills/list` | `skills` with complete file manifests, no file contents |
| `skills/get` | `skill` by full entry URI, even without listing first |
| `resources/directory/read` | `resources` with every direct child. Directories use `inode/directory` and omit a trailing slash. Empty directories have an empty array. |

Follow `nextCursor` as `params.cursor` on the same listing until absent. A page contains up to 32 entries. The server rejects unrelated cursors, file URIs used as directories and unknown entries with `-32602`. Directory listings give a live view. Only the held manifest authorizes files for the current use of a skill. The generated compatibility manifest lives outside that file set.

This template serves static bundles. It preserves extra YAML fields, including nested metadata and sequences. Use ordinary YAML with string keys, quote version strings and avoid anchors, aliases, tags and complex keys. Nesting is limited to 32 levels. The loader rejects ambiguous input such as duplicate keys. Nested skills count as supporting content.

## Retrieve and verify

On `2026-07-28` use `server/discover`. On a 2025 connection use `initialize`. The instructions include each document URI. Both eras support ordinary MCP resources.

1. Discover the skill with `skills/list` and use `skills/get` with `{"uri":"skill://draw-blood/SKILL.md"}` for the manifest. Use `result.skill`. If the client lacks extension support, use `resources/list` and read `skill://draw-blood/manifest.json` with `resources/read`. Parse `contents[0].text` as JSON.
2. The manifest gives the entry `uri`, `frontmatter.name`, `frontmatter.description` and a `resources` array. Each entry has `uri`, `size` in bytes and `digest` in the form `sha256:<lowercase hex>`. The generated manifest excludes itself.
3. Read only the exact URI of a file you need, when you need it. Encode text as UTF-8 without changing whitespace, or decode the blob from base64. Compare length and SHA-256 against the manifest. The [Blood transport tests](../tests/src/transport_tests.blood) check the digest independently with `openssl dgst -sha256`.
4. Compare all parsed frontmatter with the held entry. Stop on any mismatch, refresh the manifest and require fresh approval for changed contents. Unknown resource URIs return `-32002` on 2025 requests and `-32602` on 2026 requests.

The process serves a snapshot. Changes ship with the next restart. Modern discovery, lists and reads have a five-minute cache policy. Blood applies a single policy to the session. The public template uses `.Public` and [OAuth](OAUTH.md) uses `.Private`. Keep any user-specific results private.

## Trust boundary

Only package files you intend to share. Clients can read every listed file. Requests look up URIs in the startup snapshot and never open client-provided paths. Digest verification detects mismatched bytes from the same server. It cannot authenticate that server. Keep the server identity with each resource URI, treat remote text as untrusted and apply the host's approval policy before loading it. Never execute bundled scripts or expand tool permissions without explicit approval. The [official client tests](../widgets/tests/skills.spec.ts) perform verification on both transports and the OAuth stack.
