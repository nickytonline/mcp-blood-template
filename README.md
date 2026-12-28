# MCP Blood Template

Build a remote [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server in [Blood](https://github.com/anomalyco/blood) over Streamable HTTP. For local clients, run the same binary with `--stdio`.

This port of [mcp-typescript-template](https://github.com/nickytonline/mcp-typescript-template) uses Blood’s [`pkg/mcp`](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/mcp) for typed tools, resources and protocol negotiation.

<!-- blood-lab -->
The bundled demo, **Blood Lab**, runs fictional tests. Check the server’s pulse, draw a sample and inspect the result after 20 seconds. All sample data is simulated. Never enter personal or medical information.

[![Watch the Blood Lab demo in OpenCode on YouTube. A blood bag labeled MCP sits beside a floating red drop.](docs/images/blood-lab.jpg)](https://youtu.be/c_mwcialjyk)

<!-- end blood-lab -->

> Blood 0.0.25 is pre-alpha. Its cryptography and TLS are unaudited. Use this template for development. HTTP listens on loopback without authentication by default.

## Start the server

Clone this repository to try it, or choose **Use this template** and clone your new repository. From the project root, choose [Docker](#docker) or [run locally](#run-locally). Both serve MCP at `http://127.0.0.1:3000/mcp`.

### Docker

Docker Compose builds the server and the interactive Pulse widget. You don’t need to install Blood or Node.js on your machine.

```sh
docker compose up --build --wait
```

Continue to [check the connection](#check-the-connection). Run `docker compose down` when you’re done.

### Run locally

You’ll need Git, Clang 16+ and Blood 0.0.25 on your PATH.

<details>
<summary>Install Blood 0.0.25</summary>

To install Blood 0.0.25 on Apple Silicon macOS, Linux x86-64-v3 or Arm64, use the [official installation guide](https://github.com/anomalyco/blood/blob/v0.0.25/skills/blood/SKILL.md#install) or run the same checksum-verified installer as CI. Choose a new directory for the installation.

```sh
scripts/install-blood.sh "$HOME/blood-0.0.25"
export PATH="$HOME/blood-0.0.25:$PATH"
blood --version
```

</details>

For all tools, skills and events with a static HTML preview, run the two commands below. For the interactive widget, skip them and follow [MCP Apps](#mcp-apps) instead.

```sh
blood pkg fetch
blood run
```

#### MCP Apps

Stop Blood with Ctrl+C if it’s running. Use Node.js 24+ for a one-time widget build before starting Blood.

```sh
blood pkg fetch
npm --prefix widgets ci --ignore-scripts
npm --prefix widgets run build
blood run
```

Blood serves the [widget](docs/MCP_APPS.md) without a second web server. After editing the widget, rebuild it, restart Blood and reconnect your agent.

### Check the connection

Leave the server running. In another terminal, check that it’s responding.

```sh
curl -fsS http://127.0.0.1:3000/health
```

Expect `{"status":"ok"}`. Next, [connect your agent](#add-it-to-your-agent) or [call `check_pulse` with curl](docs/REFERENCE.md#call-a-tool-with-curl).

If port 3000 is busy, use `PORT=3100 docker compose up --build --wait` or `PORT=3100 blood run` and use 3100 in the URLs below.

## Add it to your agent

Choose one client below. Use **Streamable HTTP** with `http://127.0.0.1:3000/mcp` and name the connection `blood-lab`. If your client launches its own server process, use [stdio](docs/REFERENCE.md#local-stdio-clients) instead.

### Command line

Run one command from the project where you want to use the tools. Codex and Copilot save the connection across projects.

| Client | Command |
| --- | --- |
| [OpenCode](https://opencode.ai/docs/mcp-servers/) | `opencode mcp add blood-lab --url http://127.0.0.1:3000/mcp` |
| [Claude Code](https://code.claude.com/docs/en/mcp) | `claude mcp add --transport http blood-lab http://127.0.0.1:3000/mcp` |
| [Codex CLI](https://developers.openai.com/codex/mcp/) | `codex mcp add blood-lab --url http://127.0.0.1:3000/mcp` |
| [GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers) | `copilot mcp add --transport http blood-lab http://127.0.0.1:3000/mcp` |
| [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/) | `gemini mcp add --transport http blood-lab http://127.0.0.1:3000/mcp` |

<details>
<summary>VS Code, Cline, ChatGPT desktop and Cursor</summary>

- [VS Code with GitHub Copilot](https://code.visualstudio.com/docs/agent-customization/mcp-servers) — Run **Chat: Open Customizations** in the Command Palette. Choose **MCP Servers → Add Server (+) → HTTP**, supply the URL and name, then choose where to save it.
- [Cline](https://docs.cline.bot/mcp/mcp-overview) — Open **MCP Servers → Remote Servers**, enter the name and URL, choose **Streamable HTTP** and select **Add Server**.
- [ChatGPT desktop](https://developers.openai.com/codex/mcp/) — Open **Settings → MCP servers → Add server**, choose **Streamable HTTP**, enter the name and URL, then save and restart. The Codex CLI shares this configuration.
- [Cursor](https://cursor.com/guides/coding-agent-mcp) — Create `.cursor/mcp.json` in your project with the following JSON, or merge the entry into your existing `mcpServers` object.

```json
{
  "mcpServers": {
    "blood-lab": { "url": "http://127.0.0.1:3000/mcp" }
  }
}
```

</details>

<details>
<summary>Claude and ChatGPT web</summary>

Cloud clients cannot reach `127.0.0.1` or the local OAuth demo directly. For development, use an authenticated HTTPS endpoint ending in `/mcp` or a supported private tunnel. See [using an existing authorization server](docs/OAUTH.md#use-an-existing-authorization-server).

- [Claude](https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp) — In **Connectors**, choose **Add → Add custom connector**, enter your deployed URL and configure sign-in.
- [ChatGPT web](https://developers.openai.com/plugins/deploy/connect-chatgpt) — In **Plugins**, select **+ → Add custom MCP server**, enter the server details, choose your connection and configure authentication. Create the plugin and review the discovered tools.

</details>

### Try a tool

Review any trust prompt and try this in a new chat.

> Call `check_pulse` on `blood-lab` and report the server’s uptime.

Look for a `check_pulse` call and an uptime in the reply. If the tool is missing, check [server health](#check-the-connection), confirm the URL ends in `/mcp` and reconnect.

**Try the widget.** With [Docker](#docker) or the [local widget build](#mcp-apps), a client that supports MCP Apps can display the Pulse widget. If your client supports tool calls from the widget, wait five seconds, select **Check pulse** and confirm the uptime increases. Text-only clients still get the tool result.

## Tools and skills

See the [tool reference](docs/REFERENCE.md#tools-and-skills) for arguments and results. The [monitor-pulse](skills/monitor-pulse/SKILL.md) skill shows how to check uptime and watch for pulse events.

<!-- blood-lab -->
Try these prompts in the same chat. If your client supports [Skills over MCP](docs/AGENT_SKILLS.md), ask “What skills does Blood Lab offer?” to discover both `monitor-pulse` and [draw-blood](skills/draw-blood/SKILL.md).

| Ask | Tool | What to look for |
| --- | --- | --- |
| “Check Blood Lab’s pulse.” | `check_pulse` | Uptime and a timestamp. After the [widget build](#mcp-apps), Apps clients can show the Pulse widget. |
| “I’d like to draw a sample.” | `elicit_draw_sample` | A choice of **Blood type** or **Glow reaction** if your client supports forms. |
| “Draw a sample for blood typing and let me know when it’s ready.” | `draw_sample` | A receipt with a sample ID. Clients with MCP Events can subscribe to the result. |
| “Inspect that sample.” | `inspect_sample` | The agent reuses the ID. Expect `pending` at first. After 20 seconds the result is `MCP` for blood type or `Crimson glow` for glow reaction. |

<details>
<summary>Reproduce the OpenCode demo</summary>

Start with [Docker](#docker) or the [local widget build](#mcp-apps). In the project's `opencode.json`, set `experimental.mcp_apps` to `true` for OpenCode Desktop 2.6.7. Open the project in the desktop app and ask “Can you check Blood Lab’s pulse?” When OpenCode calls `check_pulse`, the widget appears below the call.

Start `opencode` in your terminal for the form. OpenCode 2.6.7 uses ↑/↓ to select, Enter to submit and Esc to dismiss. If it asks in chat, try “Let me pick the test using Blood Lab’s sample form.” Forms, Skills and Events require a client that supports the `2026-07-28` protocol and the corresponding feature.

</details>
<!-- end blood-lab -->

## Customize the template

<!-- blood-lab -->
Want to keep Blood Lab? [Add your own tools](#add-a-tool) alongside it. For a smaller starting point, strip the demo after trying it and before adding your own tools.

### Strip the demo

This removes the sample tools, `draw-blood`, `lab.sample_ready` and Blood Lab branding. It keeps `check_pulse`, the widget, `monitor-pulse`, the clock event (now `server.pulse`) and the reusable packages.

Both commands require a clean Git working tree, including untracked files such as `opencode.json` and `.cursor/mcp.json`. Check `git status`. Commit changes you want to share or stash them with `git stash push -u`. Keep credentials out of Git.

```sh
scripts/strip-demo --dry-run
```

If the preview looks right, apply it.

```sh
scripts/strip-demo --apply
```

Review `git diff` and [run the checks](docs/DEVELOPMENT.md). If you built the widget locally, run `npm --prefix widgets run build` again. Commit the changes when ready, then restore any stashed files with `git stash pop`.

[Reload the server](#reload-the-server). The updated examples use `my-server`. Existing connections keep their name, so use `blood-lab` in prompts if that’s what you registered.
<!-- end blood-lab -->

### Rename your server

Set `name` and `version` in [package.blood](package.blood) and the matching `Config` defaults in [src/config.blood](src/config.blood). Keep `entry` as `template.main` unless you also rename the Blood namespace. At runtime, set `SERVER_NAME` and `SERVER_VERSION` in the process environment. For Docker Compose, add them under `services.mcp.environment` in [docker-compose.yml](docker-compose.yml).

### Add a tool

To run the [development checks](docs/DEVELOPMENT.md), your agent needs Blood on its `PATH` and Node.js 24+, even if you used Docker for the demo.

Ask your coding agent to use the [create-mcp-tool skill](.agents/skills/create-mcp-tool/SKILL.md).

> Use the create-mcp-tool skill to add `count_bytes`. Take a string called `text`, return the UTF-8 byte count and test HTTP and stdio.

You can also follow the same guide manually. For an interactive MCP App, use [add-widget](.agents/skills/add-widget/SKILL.md) after registering the tool.

To publish your own agent workflows, replace or extend the [bundled skills](skills/) and update their tests.

### Reload the server

After changing tools or removing examples, restart `blood run`, rebuild with `docker compose up --build --wait`, or recompile with `blood build -o server` for stdio. If you set `PORT`, include it again when restarting. Reconnect your client and check its tool list.

## Guides

| I want to… | Guide |
| --- | --- |
| Protect tool calls while keeping HTML public | [OAuth and CIMD](docs/OAUTH.md) |
| Publish agent workflows | [Skills over MCP](docs/AGENT_SKILLS.md) |
| Stream or poll for updates | [MCP Events](docs/EVENTS.md) |
| Ask the user to choose an option | [Form elicitation](docs/REFERENCE.md#form-elicitation) |
| Set environment variables or use stdio | [Server reference](docs/REFERENCE.md) |
| Run the tests or find the code | [Development](docs/DEVELOPMENT.md) |
| Check compiler and package limitations | [Blood upstream notes](docs/UPSTREAM.md) |

Licensed under [MIT](LICENSE). The adapted [test host](widgets/tests/host.ts) retains the [Apache-2.0 license](widgets/tests/LICENSE).
