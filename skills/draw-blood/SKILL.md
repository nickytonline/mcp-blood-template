---
name: draw-blood
description: Choose a fictional Blood Lab test, draw a demo sample, or track its simulated result when the user asks to draw blood or check a sample.
---

# Draw blood in Blood Lab

Use only simulated data. Never request personal or medical information.

## Start or resume

- If the user has a sample ID, pass it to `inspect_sample`. Do not draw a replacement.
- If the user named a test, call `draw_sample` once. Map “blood type” to `{"test":"blood_type"}` and “glow reaction” to `{"test":"glow_reaction"}`.
- If the user says “I'd like to draw a sample” without naming a test, call `elicit_draw_sample` with `{}`. Let the user choose. Never guess a test. An accepted form draws the sample itself. Do not call `draw_sample` again.
- If the user declines or cancels, stop. If form elicitation is unsupported, ask which of the two tests to run in chat. Wait for the answer before using `draw_sample`.

## Deliver the result

1. Keep the returned `sampleId` and `readyAt`. Tell the user the sample is pending.
2. Immediately watch `lab.sample_ready` once on this server, passing only the returned `sampleId`. The result arrives 20 seconds after the draw. Ignore heartbeats and unrelated IDs.
3. If Events are unavailable or the watch missed the deadline, use `inspect_sample` with the same ID at or after `readyAt`. If the client cannot wait, give the user the ID and time to check back.
4. Report the test and `result` only for a matching ID with `status` set to `ready`. Clearly identify it as a fictional Blood Lab result. Give no medical interpretation.
