import { expect, test } from "@playwright/test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { SkillsClient } from "@modelcontextprotocol/client/ext/skills";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { login, oauth, server } from "./oauth";

for (const mode of ["HTTP", "stdio"] as const) {
  test(`official SkillsClient verifies files and metadata over ${mode}`, async ({ page }) => {
    test.skip(oauth && mode === "stdio", "OAuth only applies to HTTP");
    const session = oauth ? await login(page) : undefined;
    const transport = mode === "stdio"
      ? new StdioClientTransport({ command: "./server", args: ["--stdio"], cwd: ".." })
      : new StreamableHTTPClientTransport(new URL(server + "/mcp"), {
          requestInit: session ? { headers: { Authorization: "Bearer " + session.access_token } } : {},
        });
    const client = new Client({ name: "skills-test", version: "1" }, {
      versionNegotiation: { mode: "auto" },
      enforceStrictCapabilities: true,
    });
    const skills = new SkillsClient(client);
    try {
      await client.connect(transport);
      expect(skills.supported).toBe(true);
      expect(skills.directoryRead).toBe(true);
      const cache = { ttlMs: 300_000, cacheScope: oauth ? "private" : "public" };
      const list = await skills.list();
      expect(list).toMatchObject({ ...cache, invalid: [] });
      for (const name of ["draw-blood", "monitor-pulse"]) {
        const uri = `skill://${name}/SKILL.md`;
        const found = await skills.get(uri);
        expect(found).toMatchObject(cache);
        expect(found.skill.frontmatter.name).toBe(name);
        expect(list.skills).toContainEqual(found.skill);
        const directory = await skills.readDirectory(`skill://${name}`);
        expect(directory).toMatchObject(cache);
        expect(directory.resources.map(item => item.uri)).toContain(uri);
        const file = await skills.read(found.skill);
        expect(file.verified).toBe(true);
        expect(file.frontmatter).toEqual(found.skill.frontmatter);
      }
    } finally {
      await client.close();
      if (session) await session.revoke(session.access_token);
    }
  });
}
