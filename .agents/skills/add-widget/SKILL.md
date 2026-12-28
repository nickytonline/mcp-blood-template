---
name: add-widget
description: Add a public HTML view to an existing Blood MCP tool, with optional CSS and JavaScript, and verify discovery and sandboxed rendering.
---

# Add a tool view

1. Pick a registered tool in `src/tools.blood`. If needed, follow [create-mcp-tool](../create-mcp-tool/SKILL.md) first. Retain useful text and structured output for clients without Apps support.
2. Create `widgets/static/<tool>.html` with the exact tool name, e.g. `count_bytes.html`. If a tool needs a distinct public name, add a unique mapping to `widget_name` in `src/apps.blood` and use that name consistently for the files and resource. For example, `check_pulse` maps to `pulse.html` and `ui://pulse`. Use a full document with UTF-8, viewport, a meaningful title and a visible static example. Inline optional CSS. Use `WIDGETS_DIR=widgets/static blood run` to serve it directly.
3. For interactivity, create `widgets/src/<tool>.ts`. Use the SDK's `App` as in `pulse.ts`. Install callbacks before `connect()`, validate `structuredContent` and assign untrusted strings with `textContent`. Use the host bridge for tool calls, links, context and chat. Handle unsupported or declined actions. A plain HTML view stays available as a preview. Only a host-connected app should advertise the UI binding.
4. From the repository root, install with `npm --prefix widgets ci --ignore-scripts`. Run `npm --prefix widgets run build` and restart Blood. The build inserts each matching entry before `</body>` and marks the script with `<script data-mcp-app>`. Blood looks for that exact marker before advertising a UI. Output in `widgets/dist` is generated. Keep each document below 1 MiB.
5. After building an interactive view, check `tools/list` for `_meta.ui.resourceUri`, read `ui://<tool>` and compare it with `GET /widgets/<tool>.html`. The HTTP copy must be safe to serve without authentication. Avoid tokens, user information and third-party assets. Never mount the source directory.
6. Update `tests/src/apps_tests.blood` and `widgets/tests` for the new binding and behavior. Follow the checks in `AGENTS.md` and [the Inspector walkthrough](../../../docs/MCP_APPS.md#verify).
