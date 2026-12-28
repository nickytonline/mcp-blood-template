import { expect, test } from "@playwright/test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { login, oauth, server } from "./oauth";

test("the official client completes a sample picker and inspects the same receipt", async ({ page }) => {
  const session = oauth ? await login(page) : undefined;
  const transport = new StreamableHTTPClientTransport(new URL(server + "/mcp"), {
    requestInit: session ? { headers: { Authorization: "Bearer " + session.access_token } } : {},
  });
  const client = new Client({ name: "sample-test", version: "1" }, {
    versionNegotiation: { mode: { pin: "2026-07-28" } },
    capabilities: { elicitation: { form: {} } },
  });
  let prompts = 0;
  client.setRequestHandler("elicitation/create", async ({ params }) => {
    if (params.mode === "url") throw new Error("Expected a form");
    expect(params.requestedSchema.properties.test).toMatchObject({
      type: "string",
      oneOf: [
        { const: "blood_type", title: "Blood type" },
        { const: "glow_reaction", title: "Glow reaction" },
      ],
    });
    prompts++;
    return { action: "accept", content: { test: "glow_reaction" } };
  });
  try {
    await client.connect(transport);
    await client.listTools();
    const draw = await client.callTool({ name: "elicit_draw_sample", arguments: {} });
    expect(prompts).toBe(1);
    expect(draw.structuredContent).toMatchObject({
      test: "glow_reaction", status: "pending", sampleId: expect.any(String),
    });
    expect(draw.structuredContent).not.toHaveProperty("result");
    const receipt = draw.structuredContent;
    if (!receipt || typeof receipt !== "object" || !("sampleId" in receipt) || typeof receipt.sampleId !== "string") {
      throw new Error("Expected a sample ID on the receipt");
    }
    const lookup = await client.callTool({
      name: "inspect_sample", arguments: { sampleId: receipt.sampleId },
    });
    expect(lookup.structuredContent).toEqual(draw.structuredContent);
  } finally {
    await client.close();
    if (session) await session.revoke(session.access_token);
  }
});
