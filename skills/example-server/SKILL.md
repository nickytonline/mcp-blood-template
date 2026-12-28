---
name: example-server
description: Check an MCP connection, watch a simulated lab event, inspect a fictional MCP sample or verify the bundled skill files.
---

# Example MCP server

Use this guide when the connected server lists `check_pulse`. If the tools have changed, follow the current server's tool descriptions and guidance.

## Check the server pulse

Call `check_pulse` with `{}` or a non-sensitive label such as `{"label":"Lab console"}`. A successful result contains `pulse: "alive"`, the label, `timestampMs` from the server clock and `uptimeMs` since server startup. Report uptime as a duration and the check time in the user’s time zone. This measures server liveness only.

## Draw a fictional sample

Call `draw_sample` with `{}`. If the user wants to label the sample and the client supports form elicitation on 2026-07-28, use `draw_labeled_sample` with `{}` instead. Let the host ask for a short fictional label. Never enter personal or medical information or invent an answer. The label appears only on the receipt. If the user declines or cancels, no sample is drawn. Report the outcome and stop.

## Watch a fictional sample

When the user wants to test Events, check that the modern HTTP server advertises `io.modelcontextprotocol/events` and lists `lab.sample_ready`. Immediately after a draw, subscribe to `lab.sample_ready` with the returned `sampleId`. Use push or start polling with a null cursor before the 20-second deadline. Pass the supplied cursor on later polls. When the matching event arrives, call `inspect_sample` with the original ID and stop watching.

If the client has no Events support or misses the deadline, use `inspect_sample` to check the status directly. This demo has no medical meaning. Only use the fictional IDs from this server.

## Verify the bundled skill

1. Use `skills/list` for discovery and `skills/get` with `{"uri":"skill://example-server/SKILL.md"}` for the manifest. If the client lacks Skills support, read `skill://example-server/manifest.json` with `resources/read`.
2. Find the entry for `skill://example-server/SKILL.md` in `resources`. Read that URI and compare the UTF-8 byte count and SHA-256 digest with the manifest. Preserve whitespace and line endings.
3. If the bytes differ, refresh the manifest and resource together. Report a persistent mismatch to the host.

A matching digest shows consistency with the server's manifest. The host decides whether to trust, approve and load the skill. Reading it grants no permissions.

## Adapt this example

Replace this directory with `skills/<name>/SKILL.md` and matching frontmatter. Update the instructions for the new tools and restart the server. Keep coding guides under `.agents/skills/` so they stay local.
