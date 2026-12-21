// Check the index, including staged changes. Do not count untracked Unity caches or .git history.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (!existsSync(".git")) {
  console.log("Kein Git-Checkout – Größenprüfung übersprungen.");
  process.exit(0);
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
const mib = bytes => (bytes / 1024 ** 2).toFixed(1) + " MiB";
const root = "public/unity/spiele/";
const entry = git("show", ":" + root + "index.html");
const expected = new Set([...entry.matchAll(/data-(?:loader|data|framework|code)="(Build\/[^"]+)"/g)]
  .map(match => root + match[1]));
if (expected.size !== 4) throw Error("Unity: vier verschiedene Build-Dateien in index.html erwartet.");

const errors = [];
let total = 0;
for (const row of git("ls-files", "-z", "--format=%(objectsize) %(path)").split("\0")) {
  if (!row) continue;
  const separator = row.indexOf(" ");
  const path = row.slice(separator + 1);
  const bytes = Number(row.slice(0, separator));
  if (!Number.isFinite(bytes)) continue; // Submodule
  total += bytes;
  if (bytes > 10 * 1024 ** 2) console.warn("Große Datei im Git-Index:", mib(bytes), path);
  if (path.startsWith(root + "Build/")) {
    if (!expected.delete(path)) errors.push("Veraltete oder nicht referenzierte Unity-Datei: " + path);
    if (!bytes) errors.push("Leere Unity-Datei: " + path);
  }
  if (/^unity\/GoldenSchmidtUnity\/Builds?\//i.test(path) ||
      /(^|\/)GSGConsole[^/]*\.(exe|zip)$/i.test(path) || /(^|\/)GSGConsole_Data\//i.test(path)) {
    errors.push("Lokalen Player außerhalb von Git ablegen: " + path);
  }
}
for (const missing of expected) errors.push("Im Git-Index fehlt: " + missing);
console.log("Dateistand laut Git-Index:", mib(total));
if (total > 200 * 1024 ** 2) console.warn("Über 200 MiB – große Quelldaten und Exporte prüfen.");
if (errors.length) throw Error(errors.join("\n"));
