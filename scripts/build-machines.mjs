// Run from the repository root with node scripts/build-machines.mjs.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

const template = readFileSync("scripts/machines.html", "utf8");
const moduleTag = /<script type="module">([\s\S]*?)<\/script>/;
const [, input] = template.match(moduleTag);
const bundle = execSync(
  "npm exec --yes --package=esbuild@0.28.2 -- esbuild --bundle --minify --loader=js",
  {
    input,
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
  },
);
writeFileSync(
  "machines.html",
  template.replace(moduleTag, () => "<script>" + bundle + "</script>"),
);
