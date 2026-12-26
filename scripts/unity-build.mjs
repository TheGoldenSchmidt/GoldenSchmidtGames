// From the repository root in the licensed Unity environment: xvfb-run -a node scripts/unity-build.mjs
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { sourceOf } from "./assets/build-unity-sonnenschmied.mjs";

const project = resolve("unity/GoldenSchmidtUnity");
const assets = join(project, "Assets/GSG");
const output = join(project, "Builds/spiele");
const live = resolve("public/unity/spiele");
const read = file => readFileSync(file, "utf8");
const version = /^m_EditorVersion: (\S+)/m.exec(read(join(project, "ProjectSettings/ProjectVersion.txt")))[1];
const editor = process.env.UNITY_EDITOR || join(homedir(), "Unity/Hub/Editor", version, "Editor/Unity");
const model = "TheGoldenSchmidt_Sonnenschmied_Mobile.glb";
const glb = readFileSync(join(assets, "Models", model));
if (JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8")).asset.extras?.source !== sourceOf(readFileSync(join("public/models", model))))
  throw Error("Die Unity-Fassung des Sonnenschmieds gehört zu einem anderen Stand: node scripts/assets/build-unity-sonnenschmied.mjs");
const scenes = [...read(join(project, "ProjectSettings/EditorBuildSettings.asset"))
  .matchAll(/- enabled: 1\s+path: (.+)/g)].map(m => m[1].trim());
if (scenes[0] !== "Assets/GSG/Scenes/Start.unity" || scenes.some(s => !existsSync(join(project, s))))
  throw Error("Startszene oder aktive Build-Szene fehlt.");
console.log(`Unity ${version}, ${scenes.length} Szenen, Sonnenschmied (${glb.length} Bytes) aus dem aktuellen Original.`);
if (process.argv.length === 3 && process.argv[2] === "--check") process.exit(0);
if (process.argv.length !== 2) throw Error("Aufruf: node scripts/unity-build.mjs [--check]");
if (!existsSync(editor)) throw Error(`Unity ${version} mit WebGL benötigt. UNITY_EDITOR auf die ausführbare Datei setzen.`);
function checkClean() {
  if (execFileSync("git", ["status", "--porcelain", "--", "public/unity/spiele"], { encoding: "utf8" }).trim())
    throw Error("Lokale Änderungen in public/unity/spiele vor dem Ersetzen sichern.");
}
checkClean();
const result = spawnSync(editor, ["-batchmode", "-quit", "-projectPath", project, "-buildTarget", "WebGL",
  "-executeMethod", "GSG.EditorTools.GSGSetup.BuildWebGL", "-logFile", "-"], { stdio: "inherit" });
if (result.error) throw result.error;
if (result.status !== 0) throw Error(`Unity-Build fehlgeschlagen (${result.status ?? result.signal}).`);

// Only publish files referenced by this build, even if Builds/spiele contains older hashes.
for (const path of ["Figures/Figur_rig_sonnenschmied.controller", "Resources/GSG/Figures/rig_sonnenschmied.prefab"])
  for (const suffix of ["", ".meta"]) if (!statSync(join(assets, path + suffix)).size) throw Error(path + suffix + " leer");
const html = read(join(output, "index.html"));
const files = ["index.html", "TemplateData/boot.js", "TemplateData/style.css"];
for (const [key, ext] of Object.entries({loader:"loader.js", data:"data.unityweb", framework:"framework.js.unityweb", code:"wasm.unityweb"})) {
  const file = new RegExp(`data-${key}="(Build/[a-f0-9]{32}\\.[a-z.]+)"`).exec(html)?.[1];
  if (!file || file.slice(file.indexOf(".") + 1) !== ext) throw Error("Ungültiger WebGL-Verweis: " + key);
  files.push(file);
}
const staging = mkdtempSync(join(project, "Builds/export-"));
const next = join(staging, "next");
const previous = join(staging, "previous");
mkdirSync(join(next, "Build"), {recursive:true});
mkdirSync(join(next, "TemplateData"));
for (const file of files) {
  const source = join(output, file);
  if (!statSync(source).size) throw Error(file + " leer");
  copyFileSync(source, join(next, file));
}
checkClean();
renameSync(live, previous);
try {
  renameSync(next, live);
} catch (error) {
  renameSync(previous, live);
  throw error;
}
console.log(`WebGL in public/unity/spiele aktualisiert. Vorherige Fassung unter ${previous}`);
