import { App, type McpUiHostContext } from "@modelcontextprotocol/ext-apps";
import type { CallToolResult } from "@modelcontextprotocol/client";

const app = new App({ name: "Check Pulse", version: "0.1.0" });
const root = document.documentElement;
const label = document.querySelector("input")!;
const output = document.querySelector("output")!;
const compose = document.querySelector<HTMLElement>("#compose")!;
const status = document.querySelector("#status")!;
const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!;
let context: McpUiHostContext = {};
let localTheme: "light" | "dark" | undefined;
const reading = document.querySelector<HTMLElement>("#reading")!;
const time = document.querySelector("time")!;
const uptime = document.querySelector("#uptime")!;
const roundTrip = document.querySelector("#round-trip")!;
type Pulse = { pulse: "alive"; label: string; timestampMs: number; uptimeMs: number };
let pulse: Pulse | undefined;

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

function formatDuration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (!seconds) return `${ms} ms`;
  return [hours && `${hours}h`, minutes && `${minutes % 60}m`, `${seconds % 60}s`].filter(Boolean).join(" ");
}

function display(value?: Pulse, elapsedMs?: number) {
  pulse = value;
  reading.hidden = !value;
  output.textContent = value ? value.label || "Server is alive" : "No pulse check yet";
  time.dateTime = value ? new Date(value.timestampMs).toISOString() : "";
  time.textContent = time.dateTime.replace("T", " ").replace("Z", " UTC");
  uptime.textContent = value ? `Uptime ${formatDuration(value.uptimeMs)}` : "";
  roundTrip.textContent = elapsedMs === undefined ? "" : `Client round trip ${Math.round(elapsedMs)} ms`;
  const caps = app.getHostCapabilities();
  button("send").hidden = !value || !caps?.message?.text;
  const update = caps?.updateModelContext;
  button("context").hidden = !value || !(update?.structuredContent || update?.text);
  status.textContent = "";
}

function receive(result: CallToolResult, elapsedMs?: number) {
  const data = result.structuredContent;
  if (result.isError || !data || typeof data !== "object" ||
      !("pulse" in data) || data.pulse !== "alive" ||
      !("uptimeMs" in data) || typeof data.uptimeMs !== "number" ||
      !Number.isSafeInteger(data.uptimeMs) || data.uptimeMs < 0 ||
      !("label" in data) || typeof data.label !== "string" || !("timestampMs" in data) ||
      typeof data.timestampMs !== "number" || !Number.isSafeInteger(data.timestampMs) ||
      !Number.isFinite(new Date(data.timestampMs).getTime())) {
    display();
    status.textContent = "Could not verify the server pulse. Try again.";
    return;
  }
  display({ pulse: data.pulse, label: data.label, timestampMs: data.timestampMs, uptimeMs: data.uptimeMs }, elapsedMs);
}

function summary(value: Pulse) {
  return [value.label, "Server is alive", `Uptime ${formatDuration(value.uptimeMs)}`, new Date(value.timestampMs).toISOString()].filter(Boolean).join(" · ");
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

// Use the host bridge even when the iframe sandbox disallows form submission.
label.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  if (!event.repeat) button("run").click();
});

button("run").onclick = () => {
  const text = label.value;
  void perform(button("run"), async () => {
    const start = performance.now();
    const result = await app.callServerTool({ name: "check_pulse", arguments: { label: text } });
    receive(result, performance.now() - start);
    if (pulse?.label === text && label.value === text) label.value = "";
  });
};

button("clear").onclick = () => {
  label.value = "";
  display();
  label.focus();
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
  if (!pulse) return;
  const result = await app.sendMessage({ role: "user", content: [{ type: "text", text: summary(pulse) }] });
  status.textContent = result.isError ? "The host declined the message." : "Sent to chat.";
});
button("context").onclick = () => perform(button("context"), async () => {
  if (!pulse) return;
  const caps = app.getHostCapabilities()?.updateModelContext;
  await app.updateModelContext({
    content: caps?.text ? [{ type: "text", text: summary(pulse) }] : undefined,
    structuredContent: caps?.structuredContent ? pulse : undefined,
  });
  status.textContent = "Added to model context.";
});

// Install handlers before connecting. The host can send the result immediately.
app.ontoolresult = (result) => receive(result);
app.onhostcontextchanged = renderContext;
app.ontoolcancelled = () => {
  display();
  status.textContent = "Pulse check was cancelled.";
};
app.connect().then(() => {
  const caps = app.getHostCapabilities();
  renderContext(app.getHostContext() ?? {});
  document.querySelector("#label")!.textContent = "Server pulse";
  document.querySelector("#hint")!.remove();
  document.querySelector("nav")!.hidden = false;
  document.querySelector("footer")!.hidden = false;
  button("docs").hidden = !caps?.openLinks;
  compose.hidden = !caps?.serverTools;
  display(pulse);
}).catch(() => {
  status.textContent = "Open this example in an MCP Apps host to run it interactively.";
});
