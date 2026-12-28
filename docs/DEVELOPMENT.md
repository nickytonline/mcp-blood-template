# Development

Use the [quick start](../README.md#start-the-server) to install the pinned toolchain. Run the following commands from the repository root.

## Develop and test

Install `curl` and `openssl` for the transport suite.

```sh
blood pkg fetch
blood check
blood lint
blood test
blood build -o server
(cd tests && blood check && blood lint && BLOOD_NO_VERDICT_CACHE=1 blood test)
```

| Tests | What they check |
| --- | --- |
| [Blood](../src/server_tests.blood) | Built-in `test` blocks and `assert` exercise the router, MCP sessions, stdio, skills, configuration, widgets and authorization with test effect layers. |
| [Blood transport suite](../tests/src/transport_tests.blood) | Starts the compiled server, checks both protocol eras with `curl`, compares the skill digest with `openssl`, exercises real stdio pipes and verifies shutdown. [Events tests](../tests/src/events_tests.blood) run concurrent SSE clients and replay events through polling. Disable verdict caching to rerun against the current binary and assets. |
| [TypeScript and Playwright](../widgets/tests) | Chromium runs the interactive iframe with the official AppBridge. The official MCP client exercises skill verification and the sample picker. CI repeats the [OAuth tests](OAUTH.md#automated-checks) with CIMD enabled and disabled. |

Build the native server before running the browser suite.

```sh
npm --prefix widgets ci --ignore-scripts
npm --prefix widgets run check
widgets/node_modules/.bin/playwright install --only-shell chromium
npm --prefix widgets test
```

## Source map

| File | Responsibility |
| --- | --- |
| [src/main.blood](../src/main.blood) | Provide host effects, load configuration and select a transport. |
| [src/server.blood](../src/server.blood) | Build the shared `mcp.Catalog` and `mcp.Session.Config` and dispatch events. |
| [src/wire.blood](../src/wire.blood) | Provide the original request and SDK response to the same adapters on both transports. |
| [src/lab.blood](../src/lab.blood) | Decode the test, create stateless sample handles and compute the result shared by inspection and Events. |
| [src/elicitation.blood](../src/elicitation.blood) and [pkg/elicitation](../pkg/elicitation) | Define the test picker, check capabilities and decode typed answers. |
| [pkg/events](../pkg/events) and [src/events.blood](../src/events.blood) | Route Events requests and provide the fictional lab event sources. |
| [src/stream.blood](../src/stream.blood) | Drive the HTTP reactor, SSE subscriptions, heartbeats and connection cleanup. |
| [src/headers.blood](../src/headers.blood) | Check HTTP routing metadata against the modern request before dispatch. |
| [src/http.blood](../src/http.blood) | Route [pkg/http](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/http/README.md) requests and manage legacy sessions. |
| [src/authorization.blood](../src/authorization.blood) and [src/oauth.blood](../src/oauth.blood) | Select public access or validate OAuth at the HTTP boundary. |
| [oauth/cimd/](../oauth/cimd/) | Compose the local client document and issuer policy for the OAuth demo. |
| [src/tools.blood](../src/tools.blood) | Declare schemas, decode typed arguments, execute tools and translate failures. |
| [src/skills.blood](../src/skills.blood) | Load YAML and files, build manifests and provide the `Resources` service. |
| [src/apps.blood](../src/apps.blood) | Load registered tools’ HTML from disk and attach `ui://` links. |
| [src/config.blood](../src/config.blood) and [src/logger.blood](../src/logger.blood) | Validate environment and CLI input and log JSON to stderr. |

[workspace.blood](../workspace.blood) pins the compiler and grants dependencies their capabilities. The dependencies in `package.lock` resolve to the compiler's release tag.

## Gaps in Blood 0.0.25

- **Elicitation** is outside the [MCP core's supported surface](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/README.md). The local [Blood package](../pkg/elicitation) handles typed retries. [The wire adapter](../src/wire.blood) preserves the SDK response ID and server metadata when projecting an `input_required` result. Legacy server-initiated requests and URL mode are outside this implementation.
- **MCP Apps metadata** needs a compatibility adapter until `mcp.Tool` accepts `_meta`. [The adapter](../src/apps.blood) adds the binding to the catalog reply on both transports. External resource domains and device permissions are outside this example.
- **Custom methods** have no registration API in [Session](https://github.com/anomalyco/blood/blob/v0.0.25/pkg/mcp/session.blood). The Skills adapter runs after Session validation. It augments successful discovery and handles only its three modern methods when the core returns method-not-found. The [upstream notes](UPSTREAM.md) describe the API needed to remove that adapter.

See [reproducers and feature requests](UPSTREAM.md) before [filing an issue on anomalyco/blood](https://github.com/anomalyco/blood/issues/new).
