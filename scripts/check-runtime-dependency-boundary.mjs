import fs from "node:fs";
import { versionAtLeast } from "./version-at-least.mjs";

const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
if (lock.lockfileVersion !== 3) throw new Error("Expected npm lockfile version 3.");

const minimatch = lock.packages["node_modules/minimatch"];
if (!minimatch?.version || !versionAtLeast(minimatch.version, "11.0.10")) {
  throw new Error(`minimatch must remain at or above the patched 11.0.10 release; found ${minimatch?.version ?? "missing"}.`);
}

const crossSpawn = lock.packages["node_modules/cross-spawn"];
if (!crossSpawn?.version || !versionAtLeast(crossSpawn.version, "7.1.2")) {
  throw new Error(`cross-spawn must remain at or above the patched 7.1.2 release; found ${crossSpawn?.version ?? "missing"}.`);
}

const forbiddenPackages = new Set(["picomatch", "vite", "vite-plugin-pwa", "vitest", "workbox-build"]);
const found = Object.entries(lock.packages ?? {}).filter(([path]) => {
  const name = path.split("node_modules/").at(-1);
  return forbiddenPackages.has(name);
});

if (found.length > 0) {
  console.error("Packages removed for dependency-risk reduction are still present in the lockfile:");
  for (const [path, entry] of found) console.error(` - ${path} (${entry.version})`);
  process.exit(1);
}

const web = lock.packages["apps/web"];
const domain = lock.packages["packages/domain"];
if (!web || !domain) throw new Error("Missing workspace entries in package-lock.json.");
for (const [workspace, entry] of [["apps/web", web], ["packages/domain", domain]]) {
  for (const name of ["vite", "vite-plugin-pwa", "vitest", "picomatch"]) {
    if (entry.dependencies?.[name]) throw new Error(`${name} must not be a runtime dependency of ${workspace}`);
  }
}

console.log("Dependency boundary passed: removed build packages are absent and cross-spawn is at least 7.1.2.");
