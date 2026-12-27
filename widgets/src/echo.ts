import { App, type McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import type { CallToolResult } from "@modelcontextprotocol/client";

const app = new App({ name: "Echo", version: "0.1.0" });
const root = document.documentElement;
const message = document.querySelector("textarea")!;
const output = document.querySelector("output")!;
const compose = document.querySelector<HTMLElement>("#compose")!;
const status = document.querySelector("#status")!;
const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!;
let context: McpUiHostContext = {};
let localTheme: "light" | "dark" | undefined;
let echo: string | undefined;

function renderContext(change: McpUiHostContext) {
  context = { ...context, ...change };
  const theme = localTheme ?? context.theme ?? "light";
  root.style.colorScheme = theme;
  button("theme").textContent = theme === "dark" ? "Light mode" : "Dark mode";
  button("mode").hidden = !context.availableDisplayModes?.includes("fullscreen");
  button("mode").textContent = context.displayMode === "fullscreen" ? "Collapse" : "Expand";
  const area = context.safeAreaInsets;
  if (area) document.body.style.padding = `${area.top}px ${area.right}px ${area.bottom}px ${area.left}px`;
}

function display(value?: string) {
  echo = value;
  output.textContent = value === undefined ? "No message yet" : value || "(empty message)";
  const caps = app.getHostCapabilities();
  button("send").hidden = !value || !caps?.message?.text;
  const update = caps?.updateModelContext;
  button("context").hidden = !value || !(update?.structuredContent || update?.text);
  status.textContent = "";
}

function receive(result: CallToolResult) {
  const data = result.structuredContent;
  const value = data && typeof data === "object" && "echo" in data ? data.echo : undefined;
  if (result.isError || typeof value !== "string") {
    display();
    status.textContent = "Echo did not return a message. Try again.";
    return;
  }
  display(value);
}

async function perform(control: HTMLButtonElement, task: () => Promise<void>) {
  control.disabled = true;
  status.textContent = "";
  try {
    await task();
  } catch {
    status.textContent = "The host could not complete this action.";
  } finally {
    control.disabled = false;
  }
}

button("run").onclick = () => {
  if (!message.reportValidity()) return;
  const text = message.value;
  void perform(button("run"), async () => {
    const result = await app.callServerTool({ name: "echo", arguments: { message: text } });
    receive(result);
    if (echo === text && message.value === text) message.value = "";
  });
};

button("clear").onclick = () => {
  message.value = "";
  display();
  message.focus();
};
button("theme").onclick = () => {
  localTheme = root.style.colorScheme === "dark" ? "light" : "dark";
  renderContext({});
};
button("mode").onclick = () => perform(button("mode"), async () => {
  const mode = context.displayMode === "fullscreen" ? "inline" : "fullscreen";
  const response = await app.requestDisplayMode({ mode });
  renderContext({ displayMode: response.mode });
  if (response.mode !== mode) status.textContent = "The host kept the current display mode.";
});
button("docs").onclick = () => perform(button("docs"), async () => {
  const result = await app.openLink({ url: "https://modelcontextprotocol.io/extensions/apps/overview" });
  if (result.isError) status.textContent = "The host declined to open the link.";
});
button("send").onclick = () => perform(button("send"), async () => {
  if (!echo) return;
  const result = await app.sendMessage({ role: "user", content: [{ type: "text", text: echo }] });
  status.textContent = result.isError ? "The host declined the message." : "Sent to chat.";
});
button("context").onclick = () => perform(button("context"), async () => {
  if (!echo) return;
  const caps = app.getHostCapabilities()?.updateModelContext;
  await app.updateModelContext({
    content: caps?.text ? [{ type: "text", text: echo }] : undefined,
    structuredContent: caps?.structuredContent ? { echo } : undefined,
  });
  status.textContent = "Added to model context.";
});

// Install handlers before connecting. The host can send the result immediately.
app.ontoolresult = receive;
app.onhostcontextchanged = renderContext;
app.ontoolcancelled = () => {
  display();
  status.textContent = "Echo was cancelled.";
};
app.connect().then(() => {
  const caps = app.getHostCapabilities();
  renderContext(app.getHostContext() ?? {});
  document.querySelector("#label")!.textContent = "Echo result";
  document.querySelector("#hint")!.remove();
  document.querySelector("nav")!.hidden = false;
  document.querySelector("footer")!.hidden = false;
  button("docs").hidden = !caps?.openLinks;
  compose.hidden = !caps?.serverTools;
  display(echo);
}).catch(() => {
  status.textContent = "Open this example in an MCP Apps host to run it interactively.";
});
