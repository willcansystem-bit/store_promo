import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const source = "supabase/functions/storepromo-checkout/";
const { imports } = JSON.parse(await readFile(source + "deno.json", "utf8"));
const result = await build({
  entryPoints: [source + "index.ts"],
  bundle: true,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  packages: "external",
  write: false,
  legalComments: "none",
});

let code = result.outputFiles[0].text;
for (const [name, version] of Object.entries(imports)) {
  code = code.replaceAll('from "' + name + '"', 'from "' + version + '"');
}

const destination = "dist/edge/storepromo-checkout";
await mkdir(destination, { recursive: true });
await writeFile(destination + "/index.ts", code);
console.log("Arquivo para o editor do Supabase gerado em " + destination + "/index.ts");
