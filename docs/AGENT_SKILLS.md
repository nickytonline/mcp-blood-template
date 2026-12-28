# Bundled Agent Skills

The server scans `SKILLS_DIR` once at startup. The default is `skills/`. The separate `.agents/skills/` tree contains development instructions and stays outside the runtime image.

## Publish a skill

1. Create `skills/<name>/SKILL.md`. Use 1–64 lowercase letters, digits and single hyphens. Start and end with a letter or digit.
2. Give the file YAML frontmatter delimited by `---` lines. Set `name` to the directory name. Write a nonblank `description` of up to 1024 characters that explains when to use the skill.
3. Add supporting files under the same directory. Paths are sorted and percent-encoded in URIs. Hidden entries and symlinks are skipped. The root filename `manifest.json` is reserved for generated metadata.
4. Restart the process or rebuild the container. Verify the skill with `resources/list` and `resources/read`.

Each skill may include up to 512 regular files and 16 MiB of raw data. Markdown, JSON and TXT files must be UTF-8. Other files use base64 blob contents. Missing or malformed documents fail startup. To publish none, keep an empty directory (or a hidden `.gitkeep`). The server then disables resources. Remove the example manifest tool when it no longer serves a purpose.

## Retrieve and verify

On `2026-07-28` use `server/discover`. On a 2025 connection use `initialize`. The instructions include each document URI. The [Blood session API](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/session.blood) has a closed set of methods. Discovery therefore uses standard MCP resources across revisions.

1. Find `skill://example-server/manifest.json` via `resources/list`. Read it using `resources/read` with `{"uri":"skill://example-server/manifest.json"}`, adding the usual modern metadata when required. Parse `contents[0].text` as JSON. Alternatively call `skill_manifest` with `{"name":"example-server"}` and use `structuredContent`.
2. The manifest gives the entry `uri`, `frontmatter.name`, `frontmatter.description` and a `resources` array. Each entry has `uri`, `size` in bytes and `digest` in the form `sha256:<lowercase hex>`. The generated manifest excludes itself.
3. Read each exact URI. Encode text as UTF-8 without changing whitespace, or decode the blob from base64. Compare length and SHA-256 against the manifest. The [Blood transport tests](../tests/src/transport_tests.blood) check the digest independently with `openssl dgst -sha256`.
4. Refresh manifest and content together if they disagree. Unknown resource URIs return `-32002` on 2025 requests and `-32602` on 2026 requests.

The process serves a snapshot. Changes ship with the next restart. Modern discovery, lists and reads have a five-minute cache policy. Blood applies a single policy to the session. The public template uses `.Public` and [OAuth](OAUTH.md) uses `.Private`. Keep any user-specific results private.

## Trust boundary

Only package files you intend to share. Clients can read every listed file. Requests look up URIs in the startup snapshot and never open client-provided paths. Digest verification detects mismatched bytes from the same server. It cannot authenticate that server. Keep the server identity with each resource URI, treat remote text as untrusted and apply the host's approval policy before loading it.
