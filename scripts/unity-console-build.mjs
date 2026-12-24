import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { homedir } from "node:os";

const mode = process.argv[2];
if (process.argv.length > 3 || (mode && !["--check", "--web-check"].includes(mode)))
  throw Error("node scripts/unity-console-build.mjs [--check | --web-check]");
const web = mode === "--web-check";
const project = resolve("unity/GoldenSchmidtUnity");
const read = file => readFileSync(join(project, file), "utf8");
const version = /^m_EditorVersion: (\S+)/m.exec(read("ProjectSettings/ProjectVersion.txt"))[1];
const editor = process.env.UNITY_EDITOR || [
  join(process.env.ProgramFiles || "C:/Program Files", "Unity/Hub/Editor", version, "Editor/Unity.exe"),
  join(homedir(), "Unity/Hub/Editor", version, "Editor/Unity.exe"),
  join(homedir(), "Unity", version, "Editor/Unity.exe"),
].find(file => existsSync(file));
function requireFile(file) {
  if (!existsSync(file) || !statSync(file).isFile() || !statSync(file).size) throw Error("Fehlt oder leer: " + file);
}
for (const path of ["Scenes/ConsoleStart.unity", "Scenes/GoldenKombat.unity",
  "Scenes/KartAdventure.unity", "Scenes/TrickyTracks.unity", "Models/max_fight.glb",
  "Models/max_hornhelm.glb", "Models/TheGoldenSchmidt_Sonnenschmied_Mobile.glb",
  ...["rig_max", "rig_sonnenschmied"].flatMap(id => ["Resources/GSG/Figures/" + id + ".prefab", "Figures/Figur_" + id + ".controller"])])
  for (const suffix of ["", ".meta"]) requireFile(join(project, "Assets/GSG", path + suffix));
const scenes = read("ProjectSettings/EditorBuildSettings.asset");
if (!/- enabled: 1\s+path: Assets\/GSG\/Scenes\/Start.unity/.test(scenes) || scenes.includes("ConsoleStart.unity"))
  throw Error("WebGL-Szenenliste prüfen.");
if (process.platform !== "win32" || process.arch !== "x64") throw Error("Windows x64 erforderlich.");
if (!editor) throw Error("UNITY_EDITOR auf Unity.exe " + version + " setzen.");
requireFile(editor);
const info = spawnSync("powershell.exe", ["-NoProfile", "-Command",
  "[Console]::Write([Diagnostics.FileVersionInfo]::GetVersionInfo($env:GSG_CHECK_EDITOR).ProductVersion)"],
  { env: { ...process.env, GSG_CHECK_EDITOR: editor }, encoding: "utf8", windowsHide: true });
if (info.status !== 0 || !info.stdout.startsWith(version)) throw Error("Falscher Unity-Editor: " + info.stdout + ", erwartet " + version);
requireFile(join(editor,"../Data/PlaybackEngines",web ? "WebGLSupport/UnityEditor.WebGL.Extensions.dll" : "WindowsStandaloneSupport/UnityEditor.WindowsStandalone.Extensions.dll"));
const target = web ? "WebGL" : "StandaloneWindows64";
console.log("Projekt", version, target, editor, "· Szenen, Modul und Figuren-Dateien vorhanden.");
if (mode === "--check") process.exit(0);
const builds = join(project, "Builds/Console");
mkdirSync(builds, { recursive: true });
const out = mkdtempSync(join(builds, web ? "web-" : "win-"));
const log = join(out, "editor.log");
console.log("Ausgabe", out);
function run(file, args) {
  const result = spawnSync(file, args, { stdio: "inherit", windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(file + " fehlgeschlagen (" + result.status + "). Siehe " + log);
}
run(editor, ["-batchmode", "-quit", "-projectPath", project, "-buildTarget", web ? "WebGL" : "Win64",
  "-executeMethod", "GSG.EditorTools.GSGConsoleBuild.Build", "-gsgOutput", out, "-logFile", log,
  ...(web ? ["-gsgWebCheck"] : [])]);
const report = readFileSync(join(out, "report.txt"), "utf8");
if (!report.startsWith(version + " " + target + " Succeeded ") || !(Number(report.split(" ")[3]) > 0))
  throw Error("BuildReport fehlt oder passt nicht: " + report);
if (web) requireFile(join(out, "WebCheck/index.html"));
else {
  const player = join(out, "Player");
  for (const file of ["GSGConsole.exe", "UnityPlayer.dll", "GSGConsole_Data/globalgamemanagers", "GSGConsole_Data/level0", "GSGConsole_Data/level1",
    "GSGConsole_Data/level2", "GSGConsole_Data/level3"])
    requireFile(join(player, file));
  run("powershell.exe", ["-NoProfile", "-File", resolve("scripts/console-package.ps1"), "-Player", player]);
}
console.log(report, out);
