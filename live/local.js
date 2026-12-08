import fs from "node:fs";
import { spawn } from "node:child_process";
const config = JSON.parse(fs.readFileSync("wrangler.jsonc", "utf8"));
delete config.routes;
fs.writeFileSync("wrangler.local.json", JSON.stringify(config));
const child = spawn(
  "wrangler",
  [
    "dev",
    "--local",
    "--config",
    "wrangler.local.json",
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
);
child.on("exit", (code) => (process.exitCode = code ?? 0));
