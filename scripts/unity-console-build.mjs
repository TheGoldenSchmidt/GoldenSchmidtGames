import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";

// --admin adds The Hot Mili (admins only), --linux-check builds the same player for a test run without a Windows PC.
const flags = new Set(process.argv.slice(2));
if (flags.size !== process.argv.length - 2 || [...flags].some(f => !["--check", "--web-check", "--linux-check", "--admin"].includes(f))
  || flags.size > (flags.has("--admin") && !flags.has("--web-check") ? 2 : 1))
  throw Error("node scripts/unity-console-build.mjs [--admin] [--check | --linux-check] | --web-check");
const web = flags.has("--web-check"), linuxPlayer = flags.has("--linux-check"), admin = flags.has("--admin");
const windows = process.platform === "win32";
const project = resolve("unity/GoldenSchmidtUnity");
const read = file => readFileSync(join(project, file), "utf8");
const version = /^m_EditorVersion: (\S+)/m.exec(read("ProjectSettings/ProjectVersion.txt"))[1];
const binary = windows ? "Editor/Unity.exe" : "Editor/Unity";
const editor = process.env.UNITY_EDITOR || [
  join(process.env.ProgramFiles || "C:/Program Files", "Unity/Hub/Editor", version, binary),
  join(homedir(), "Unity/Hub/Editor", version, binary),
  join(homedir(), "Unity", version, binary),
].find(file => existsSync(file));
function requireFile(file) {
  if (!existsSync(file) || !statSync(file).isFile() || !statSync(file).size) throw Error("Fehlt oder leer: " + file);
}
for (const path of ["Scenes/ConsoleStart.unity", "Scenes/GoldenKombat.unity",
  "Scenes/KartAdventure.unity", "Scenes/TrickyTracks.unity", "Models/max_fight.glb",
  "Models/max_hornhelm.glb", "Models/TheGoldenSchmidt_Sonnenschmied_Mobile.glb",
  ...["rig_max", "rig_sonnenschmied"].flatMap(id => ["Resources/GSG/Figures/" + id + ".prefab", "Figures/Figur_" + id + ".controller"])])
  for (const suffix of ["", ".meta"]) requireFile(join(project, "Assets/GSG", path + suffix));
// Not in the Unity build: portraits of the choice and the files of the forge figures (LabFigures.Specs), as the app has them.
const figures = [
  ["characters/rig_max.png", "portraits/rig_max.png"],
  ["characters/rig_sonnenschmied.png", "portraits/rig_sonnenschmied.png"],
  ...["lab_schmidt_forge", "lab_max_forge", "lab_kroesus", ...admin ? ["lab_mili"] : []]
    .map(id => [`characters/lab/${id}.png`, `portraits/${id}.png`]),
  ...["schmidt_forge", "wikinger_forge", "kroesus", ...admin ? ["mili", "mili.fight"] : []]
    .map(file => [`models/lab/${file}.glb`, `models/lab/${file}.glb`]),
];
for (const [source] of figures) requireFile(resolve("public", source));
const scenes = read("ProjectSettings/EditorBuildSettings.asset");
if (!/- enabled: 1\s+path: Assets\/GSG\/Scenes\/Start.unity/.test(scenes) || scenes.includes("ConsoleStart.unity"))
  throw Error("WebGL-Szenenliste prüfen.");
if (process.arch !== "x64" || !["win32", "linux"].includes(process.platform)) throw Error("Windows oder Linux x64 erforderlich.");
if (!editor) throw Error(`UNITY_EDITOR auf ${binary} ${version} setzen.`);
requireFile(editor);
const info = windows ? spawnSync("powershell.exe", ["-NoProfile", "-Command",
  "[Console]::Write([Diagnostics.FileVersionInfo]::GetVersionInfo($env:GSG_CHECK_EDITOR).ProductVersion)"],
  { env: { ...process.env, GSG_CHECK_EDITOR: editor }, encoding: "utf8", windowsHide: true })
  : spawnSync(editor, ["-version"], { encoding: "utf8" });
if (info.status !== 0 || !info.stdout.trim().startsWith(version)) throw Error("Falscher Unity-Editor: " + info.stdout + ", erwartet " + version);
const module = web ? "WebGL" : linuxPlayer ? "LinuxStandalone" : "WindowsStandalone";
requireFile(join(dirname(editor), "Data/PlaybackEngines", module + "Support", `UnityEditor.${module}.Extensions.dll`));
const target = web ? "WebGL" : linuxPlayer ? "StandaloneLinux64" : "StandaloneWindows64";
console.log("Projekt", version, target, editor, "· Szenen, Modul und Figuren-Dateien vorhanden.");
if (flags.has("--check")) process.exit(0);
const builds = join(project, "Builds/Console");
mkdirSync(builds, { recursive: true });
const out = mkdtempSync(join(builds, web ? "web-" : linuxPlayer ? "linux-" : "win-"));
const log = join(out, "editor.log");
console.log("Ausgabe", out);
function run(file, args) {
  const result = spawnSync(file, args, { stdio: "inherit", windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(file + " fehlgeschlagen (" + result.status + "). Siehe " + log);
}
run(editor, ["-batchmode", "-quit", "-projectPath", project, "-buildTarget", web ? "WebGL" : linuxPlayer ? "Linux64" : "Win64",
  "-executeMethod", "GSG.EditorTools.GSGConsoleBuild.Build", "-gsgOutput", out, "-logFile", log,
  ...(web ? ["-gsgWebCheck"] : linuxPlayer ? ["-gsgLinuxCheck"] : [])]);
const report = readFileSync(join(out, "report.txt"), "utf8");
if (!report.startsWith(version + " " + target + " Succeeded ") || !(Number(report.split(" ")[3]) > 0))
  throw Error("BuildReport fehlt oder passt nicht: " + report);
if (web) requireFile(join(out, "WebCheck/index.html"));
else {
  const player = join(out, "Player");
  for (const file of [...linuxPlayer ? ["GSGConsole.x86_64", "UnityPlayer.so"] : ["GSGConsole.exe", "UnityPlayer.dll"],
    "GSGConsole_Data/globalgamemanagers", ...[0, 1, 2, 3].map(level => "GSGConsole_Data/level" + level)])
    requireFile(join(player, file));
  for (const [source, file] of figures) {
    const copy = join(player, "GSGConsole_Data/StreamingAssets/Console", file);
    mkdirSync(dirname(copy), { recursive: true });
    copyFileSync(resolve("public", source), copy);
  }
  const name = `GSGConsole-0.4${admin ? "-Admin" : ""}-${linuxPlayer ? "Linux64" : "Win64"}`;
  if (windows) run("powershell.exe", ["-NoProfile", "-File", resolve("scripts/console-package.ps1"), "-Player", player, "-Name", name]);
  else run("python3", [resolve("scripts/console-package.py"), player, name]);
}
console.log(report, out);
