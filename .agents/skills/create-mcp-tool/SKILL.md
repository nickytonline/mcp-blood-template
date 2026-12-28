---
name: create-mcp-tool
description: Add or change a typed MCP tool in this Blood template, including catalog registration, needs and fails effects, result encoding, logging and transport tests.
---

# Add a Blood MCP tool

Use this workflow for tools in `src/tools.blood`. Read `src/server.blood` and [Blood's MCP package](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/README.md) before changing dispatch.

## 1. Define the contract

Write a test for the wire result first. Define input and output objects in the `template` namespace. Reject unknown fields when the schema sets `additionalProperties` to false.

```blood
@derive(std.Json)
@std.Json(deny_unknown_fields)
priv struct CountArgs { text: str }

@derive(Copy, std.Json)
priv struct CountOutput { bytes: u64 }
```

## 2. Register once

In `register_tools`, build both schemas before the returned vector.

```blood
let input = mcp.Schema.parse(
    r#"{"type":"object","properties":{"text":{"type":"string"}},"required":["text"],"additionalProperties":false}"#,
)?
let output = mcp.Schema.parse(
    r#"{"type":"object","properties":{"bytes":{"type":"integer","minimum":0}},"required":["bytes"]}"#,
)?
```

Append the tool to the `tools` vector, alongside `check_pulse`. Keep the final `tools` return value. Use the shared annotations only when the tool is read-only, idempotent and closed-world.

```blood
mcp.Tool.new("count_bytes", "Count UTF-8 bytes.", move input)
    .with_title("Count bytes")
    .with_output_schema(move output)
    .with_annotations(read_only()),
```

`mcp.Schema.parse` checks JSON and the top-level object type. Enforce constraints in the handler, including bounds or formats that a derived decoder cannot check.

## 3. Execute and recover

Add a matching arm to `execute` before the fallback.

```blood
"count_bytes" => {
    let args = call.decode<CountArgs>()?
    mcp.Tool.Result.structured(CountOutput { bytes: args.text.len() })?
}
```

For external work, define a service with a typed failure, request it in `needs` and provide its live layer in `src/main.blood`. For a typed failure example, see `elicitation.answer` in `pkg/elicitation/form.blood`. Propagate new effects through `execute`, `call_tool`, `dispatch` and the transport layer signatures as needed. Supply a deterministic layer in tests. For a clock example, see `check_pulse` and `ProcessUptime` in `src/tools.blood`.

Map expected failures to safe `mcp.Tool.Result.error` messages in `call_tool`. Successful negative outcomes belong in the output schema. Keep the shared logging path and omit raw arguments. Let `mcp.Session` report protocol failures. Avoid hand-built JSON-RPC and separate per-transport registrations.

For a 2026-07-28 form round trip, follow `elicit_draw_sample` in `src/elicitation.blood`. Call `elicitation.answer<T>` with the original request and the same key on every attempt. On `.Ask`, set `ask` to a typed form with a flat schema. On `.Accept`, validate the answer. Handle `.Decline` and `.Cancel` as normal outcomes. Never collect secrets or rely on the client to authorize an action. Add HTTP and stdio tests under `tests/src/elicitation_tests.blood`.

For an optional HTML view, follow [add-widget](../add-widget/SKILL.md). Keep text and structured output usable on their own.

## 4. Verify both transports

- Use `register_server` in `src/server_tests.blood`. Cover discovery, annotations, structured output, the JSON text fallback, invalid input, typed failures and a successful call after failure.
- For array assertions, use `std.json.Cursor.index(i)` on a cursor. To check the length or find a tool by name, parse the frame with `std.json.Value.parse`, then use `len()` and `at(i)` as in `find_item` in the transport tests.
- Extend `tests/src/transport_tests.blood`, including the expected tool count and names. Test the additional tool with `modern(port, "tools/call", fields)` and `stdio(rpc("tools/call", fields))`. For `count_bytes`, use a multibyte input such as `é` and assert `bytes == 2`.
- Update `README.md`. Only change a published skill under `skills/` if its workflow uses the new tool. Run the checks in `AGENTS.md`.
