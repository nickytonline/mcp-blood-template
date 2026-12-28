import { build } from "esbuild";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";

await mkdir("dist", { recursive: true });
const sources = await readdir("static");
// A removed template must disappear from the public catalog on the next build.
for (const name of await readdir("dist")) {
  if (name.endsWith(".html") && !sources.includes(name)) await unlink("dist/" + name);
}
for (const name of sources) {
  if (!name.endsWith(".html")) continue;
  const entry = `src/${name.slice(0, -5)}.ts`;
  let html = await readFile(`static/${name}`, "utf8");
  if (existsSync(entry)) {
    const bundle = await build({
      entryPoints: [entry],
      bundle: true,
      platform: "browser",
      format: "iife",
      target: "es2022",
      minify: true,
      legalComments: "inline",
      supported: { "inline-script": true },
      write: false,
    });
    if (!html.includes("</body>")) throw new Error(`Missing </body> in ${name}`);
    // Function replacement preserves dollar signs in the generated JavaScript.
    html = html.replace("</body>", () => `<script data-mcp-app>${bundle.outputFiles[0].text}</script></body>`);
  }
  await writeFile(`dist/${name}`, html);
  console.log(`${name} (${Buffer.byteLength(html)} bytes)`);
}
