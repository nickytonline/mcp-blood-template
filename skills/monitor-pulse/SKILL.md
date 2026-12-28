---
name: monitor-pulse
description: Check Blood Lab server uptime and availability, or watch a short series of server pulse events when someone asks to monitor the connection.
---

# Monitor the server pulse

The pulse describes the running MCP server. It has no medical meaning.

## Take a reading

1. Call `check_pulse` with `{}`. Include a non-sensitive `label` only if the user supplied one.
2. Report the returned `pulse`, convert `uptimeMs` to a duration, and format `timestampMs` in the user's time zone if known. Uptime belongs to the process that served the request.
3. If the user asked for latency, use a client-measured round trip when available. The Pulse widget measures it on button clicks. Server uptime and the wall clock cannot tell you the round trip.

## Watch the connection

For a live demonstration, check whether the client supports MCP Events over HTTP and the server lists `lab.pulse`.

- Use the requested interval from 1 to 60 seconds. For a short demonstration, watch three events at two-second intervals with `{"everySeconds":2}`.
- Count distinct event IDs. Compare successive `data.unixSeconds` values with the requested interval. Ignore transport heartbeats.
- Stop the watch when the requested count is reached or the user cancels. Report any gaps without assuming their cause.
- If a watch is unavailable, take one reading and explain that it is a snapshot.
