---
name: example-server
description: Use the Blood template's echo and skill_manifest tools to check an MCP connection, inspect the bundled skill, or verify that a client received the expected files.
---

# Example MCP server

Use this guide when the connected server lists `echo` and `skill_manifest`. If the tools have changed, follow the current server's tool descriptions and guidance.

## Check a connection

Call `echo` with `{"message":"Hello, Blood!"}`. Expect `structuredContent` to contain `{"echo":"Hello, Blood!"}`. The text block contains the same object as JSON. Use a non-sensitive message.

## Verify the bundled skill

1. Call `skill_manifest` with `{"name":"example-server"}` or read `skill://example-server/manifest.json` using `resources/read`.
2. Find the entry for `skill://example-server/SKILL.md` in `resources`. Read that URI and compare the UTF-8 byte count and SHA-256 digest with the manifest. Preserve whitespace and line endings.
3. If the bytes differ, refresh the manifest and resource together. Report a persistent mismatch to the host. An unknown skill name returns a tool error.

A matching digest shows consistency with the server's manifest. The host decides whether to trust, approve and load the skill. Reading it grants no permissions.

## Adapt this example

Replace this directory with `skills/<name>/SKILL.md` and matching frontmatter. Update the instructions for the new tools and restart the server. Keep coding guides under `.agents/skills/` so they stay local.
