# Repository guidelines

This is a Blood 0.0.25 MCP server. Start with `blood guide`, `blood guide effects` and the [official skill](https://github.com/anomalyco/blood/blob/v0.0.25/skills/blood/SKILL.md). APIs change quickly. Check signatures with `blood show` against the pinned release.

## Starting a project

When asked to remove the bundled examples, preview `scripts/strip-demo --dry-run` in a clean checkout before adding custom tools. Review the preview before running `scripts/strip-demo --apply`. Review the diff and run the checks below. Use [create-mcp-tool](.agents/skills/create-mcp-tool/SKILL.md) for a new tool and [add-widget](.agents/skills/add-widget/SKILL.md) for an optional MCP App.

## Commands

```sh
blood pkg fetch
blood run
blood run -- --stdio
```

Before submitting, run these from the repository root. The separate Blood package under `tests/` uses `curl` and `openssl` against the compiled binary. Disable verdict caching for that suite so it also catches changes to the binary and bundled assets.

```sh
blood check
blood lint
blood test
blood build -o server
(cd tests && blood check && blood lint && BLOOD_NO_VERDICT_CACHE=1 blood test)
npm --prefix widgets ci --ignore-scripts
npm --prefix widgets run check
widgets/node_modules/.bin/playwright install --only-shell chromium
npm --prefix widgets test
```

Use `blood test -k "fragment"` while iterating. Add a failing reproduction first for a bug. For packaging changes run `docker compose up --build --wait`, check `/health`, read the packaged skill and compare `/widgets/pulse.html` to `widgets/dist/pulse.html`, then run `docker compose down`.

For HTTP access, discovery or widget changes, run the [OAuth demo](docs/OAUTH.md) as well.

```sh
sh scripts/oauth-demo.sh up
sh scripts/oauth-demo.sh test
sh scripts/oauth-demo.sh down
```

Repeat those commands with `MCP_CIMD=0` when changing the issuer, client policy or login tests. The demo defaults to CIMD. Keep the [issuer policy](oauth/cimd/policy.json) and [client document](oauth/cimd/inspector.json) separate from the Blood resource server. Leave dynamic registration disabled.

## Design

- `src/main.blood` provides `std.sys.Host` at the root. Keep dependencies explicit with `needs` and expected errors in `fails`. Tests should provide memory, fixed or capture layers whenever possible.
- `src/config.blood` validates environment and flags. Change identity defaults here and in `package.blood` together. The default implementation name shows the demo title Blood Lab in `src/server.blood`. The OpenCode examples use the client alias `blood-lab`. Update the README for every variable.
- `src/server.blood` owns `register_server`, `new_session` and `dispatch`. Every transport and test uses this registration path. Let `mcp.Session` handle negotiation, framing at the JSON-RPC layer, validation and response envelopes.
- `src/wire.blood` applies the same extensions to HTTP and stdio after `mcp.Session` validates the request. The stdio path uses `mcp.LineFramer` and `mcp.stdio.Runner.flush`. Keep requests paired with their own replies, including when multiple lines arrive in one read.
- `pkg/elicitation` is a capability-free workspace package for 2026-07-28 form inputs. `src/elicitation.blood` defines `elicit_draw_sample`. The picker and direct draw decode the same `DrawArgs` in `src/lab.blood`. Keep both tests aligned with the schema, sample handle, event payload and `draw-blood` skill. Check support on every attempt, return a normal result on decline or cancellation and avoid sensitive data. Never log raw requests or submitted form values.
- `src/authorization.blood` defines the HTTP access policy. Compose a layer at startup, keep `/health`, widget GETs and OAuth discovery public, and authorize before reading or mutating MCP sessions. Test with `http.Client.Stub`. Never log tokens, login URLs, introspection replies or secrets.
- `src/http.blood` owns the shared HTTP endpoint, statuses and session policy. `src/headers.blood` checks modern HTTP metadata before dispatch. `src/stream.blood` runs `/mcp` on `http.WorkerPool` and keeps the public routes, live event delivery and graceful shutdown on `http.Exchange`’s reactor. Keep blocking work off the reactor. Only 2025 initialization creates a stored session. Never attach business state to a 2026 request. Use explicit handles if a workflow needs continuity.
- `pkg/events` is a reusable, capability-free workspace member. Keep lab data and clocks in the application. Register types in `src/events.blood`. Check [Events](docs/EVENTS.md) and preserve auth checks before opening a stream. Every new source needs replay, schema and transport tests.
- `src/tools.blood` owns tool definitions and handlers. Keep `check_pulse` uptime monotonic via `ProcessUptime` and use the wall clock only for the timestamp. Follow [create-mcp-tool](.agents/skills/create-mcp-tool/SKILL.md). Return `mcp.Tool.Result.structured` on success and `mcp.Tool.Result.error` on genuine execution failures.
- `pkg/skills` owns the Skills beta wire contract. Keep the package free of I/O and template dependencies. `src/skills.blood` owns the startup snapshot, manifest generation and URI lookup. Run the official SDK verification with `npm --prefix widgets test` after changing either. Document changes in [the skill guide](docs/AGENT_SKILLS.md). Keep `.agents/skills/` separate from published `skills/`.
- `src/apps.blood` loads optional HTML for registered tools. `widget_name` maps `check_pulse` to the public `pulse` document. Preserve plain HTML as a preview. Only mark a document as an MCP App if its script handles initialization. Follow [add-widget](.agents/skills/add-widget/SKILL.md). Keep the public route independent of authentication and tool data. No secrets in HTML or bundled scripts. Use the SDK bridge for host actions. See [MCP Apps](docs/MCP_APPS.md).
- Keep stdout exclusive to the stdio runner. Use `Log.write` with safe, bounded fields. Do not log tool inputs, resource bodies, session identifiers or secrets.

## Editing and review

Use explicit `priv` or `pub`, snake_case functions, PascalCase types and four-space indentation. Keep tests beside the source in `*_tests.blood`. Prefer recoverable accessors to unchecked indexing of external data. Derive `std.Json` for wire types. Match schemas, typed decoding and actual encoded output in tests.

Keep the compiler pin in `workspace.blood`, installer digests and lockfile synchronized. When upgrading, review [known gaps](docs/UPSTREAM.md), run `blood pkg update`, inspect capability grants and test both transports. Use conventional commit subjects and describe protocol changes, environment variables and verification in pull requests.
