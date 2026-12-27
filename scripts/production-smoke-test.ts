import {CHARACTERS,CLASSIC_CHARACTERS,RIGGED_CHARACTERS,characterPortrait,type CharacterId} from "../shared/characters";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { get, type IncomingMessage } from "node:http";
import path from "node:path";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { io } from "socket.io-client";
import type { createSpielraumServer as CreateServer } from "../server/index";
import { UNITY_BUILD, UNITY_GAMES } from "../src/unityGames";

// What the container image runs (Dockerfile): the bundled server with packed files, built by pretest:production.
const BUNDLE = "../dist-server/index.js";
const { createSpielraumServer } = await import(BUNDLE) as { createSpielraumServer: typeof CreateServer };
const server = createSpielraumServer();
const port = await server.listen(0);
const origin = `http://127.0.0.1:${port}`;
/** The answer as it travels, without the unpacking of fetch. */
const raw = (address: string, headers: Record<string, string> = {}, method = "GET") => new Promise<{ status: number; headers: IncomingMessage["headers"]; body: Buffer }>((resolve, reject) => {
  get(origin + address, { headers, method }, answer => {
    const parts: Buffer[] = []; answer.on("data", part => parts.push(part)); answer.on("error", reject);
    answer.on("end", () => resolve({ status: answer.statusCode!, headers: answer.headers, body: Buffer.concat(parts) }));
  }).on("error", reject);
});

try {
  const [page, manifest, serviceWorker, health] = await Promise.all([
    fetch(`${origin}/`),
    fetch(`${origin}/manifest.webmanifest`),
    fetch(`${origin}/sw.js`),
    fetch(`${origin}/api/health`)
  ]);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /<title>GoldenSchmidtGames<\/title>/);
  // Die ausgelieferte Version steht in der HTML, damit installierte Apps ihren eigenen Stand zeigen.
  assert.match(html, /<meta name="gsg-build" content="(PR #\d+|[0-9a-f]{7,})"/);
  assert.equal(await (await fetch(`${origin}/index.html?__WB_REVISION__=1`)).text(), html, "Service-Worker-Vorabspeicher erhält dieselbe gestempelte HTML");
  // Messenger lesen das HTML ohne JavaScript und laden das Vorschaubild separat.
  const metadata = Object.fromEntries([...html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"/g)].map(([, key, value]) => [key, value]));
  assert.equal(metadata["og:title"], "GoldenSchmidtGames");
  assert.equal(metadata["og:site_name"], "GoldenSchmidtGames");
  const shareImageUrl = new URL(metadata["og:image"]);
  assert.equal(shareImageUrl.protocol, "https:");
  assert.equal(shareImageUrl.origin, new URL(metadata["og:url"]).origin);
  const shareImage = await fetch(`${origin}${shareImageUrl.pathname}`, { headers: { "User-Agent": "WhatsApp/2.0" } });
  assert.equal(shareImage.status, 200);
  assert.match(shareImage.headers.get("content-type") ?? "", /image\/png/);
  const imageData = Buffer.from(await shareImage.arrayBuffer());
  assert.equal(imageData.readUInt32BE(16), Number(metadata["og:image:width"]));
  assert.equal(imageData.readUInt32BE(20), Number(metadata["og:image:height"]));
  assert.ok(imageData.readUInt32BE(16) >= 200, "Das Vorschaubild muss auch als Messenger-Miniatur lesbar sein");
  assert.equal(manifest.status, 200);
  const manifestData = await manifest.json() as { name?: string; short_name?: string; icons?: unknown[]; display?: string };
  assert.equal(manifestData.name, "GoldenSchmidtGames");
  assert.equal(manifestData.short_name, "GSG");
  assert.equal(manifestData.display, "standalone");
  assert.ok((manifestData.icons?.length ?? 0) >= 3);
  assert.equal(serviceWorker.status, 200);
  assert.match(serviceWorker.headers.get("content-type") ?? "", /javascript/);
  const workerSource = await serviceWorker.text();
  // Jede ausgelieferte Version ist ein Service-Worker-Update, damit die Versionsanzeige nachzieht.
  const shownVersion = /<meta name="gsg-build" content="([^"]*)"/.exec(html)![1].replace(/[^\w.-]/g, "");
  assert.match(workerSource, new RegExp(`\\{url:"index\\.html",revision:"[0-9a-f]+-${shownVersion}"`));
  assert.match(workerSource, /SKIP_WAITING/, "Manuelle Update-Aktivierung muss im Worker vorhanden sein");
  const worldModules=[...new Set(workerSource.match(/assets\/(?:sceneKit|boardWorld|arenaWorld|fightWorld)-[A-Za-z0-9_-]+\.js/g)??[])];
  assert.equal(worldModules.length,4,"Alle nachgeladenen 3D-Module müssen im PWA-Cache liegen");
  assert.match(workerSource,/assets\/characterPreview-[A-Za-z0-9_-]+\.js/,"Auch die Figuren-Vorschau muss im PWA-Cache liegen");
  for(const file of ["body_m.glb","body_f.glb","anims.glb","hair_buns.glb","tex/body_m_light.jpg","tex/outfit_f.png","max_hornhelm.glb","tex/max_hornhelm.png","TheGoldenSchmidt_Sonnenschmied_Mobile.glb"]){
    assert.ok(workerSource.includes(`models/${file}`),`Figurendatei ${file} muss im PWA-Cache liegen`);
    const response=await fetch(`${origin}/models/${file}`);assert.equal(response.status,200,`${file} wird ausgeliefert`);assert.ok((await response.arrayBuffer()).byteLength>500);
  }
  for (const pack of ["fight_anims", "max_fight"]) {
    const file = workerSource.match(new RegExp("assets/" + pack + "-[A-Za-z0-9_-]+[.]glb"))?.[0];
    assert.ok(file, pack + " fehlt im PWA-Cache");
    const response = await fetch(origin + "/" + file);
    assert.equal(response.status, 200);
    assert.equal(Buffer.from(await response.arrayBuffer()).toString("ascii", 0, 4), "glTF");
  }
  // The larger figures, the drafts and the clip libraries of the developer gallery (combat.*) stay outside the precache; a figure once played is kept (runtime cache). Both combat packs ship with the game.
  const figureFiles=await readdir("dist/models/lab"),drafts=(await readdir("dist/characters/lab")).filter(file=>!CHARACTERS.some(entry=>characterPortrait(entry.id).endsWith(`/${file}`)));
  for(const file of [...figureFiles.map(name=>`models/lab/${name}`),"models/combat.kit.glb","models/combat.max.glb","models/tex/lab/",...drafts.map(name=>`characters/lab/${name}`)])assert.ok(!workerSource.includes(file),`${file} gehört nicht in den PWA-Cache`);
  assert.match(workerSource,/gsg-figuren/,"gespielte Figuren bleiben für Offline-Spiele erhalten");
  for(const file of ["models/combat.kit.glb","models/combat.max.glb","models/lab/max_hornhelm.claude.glb","models/lab/max_hornhelm.quaternius.glb","models/lab/max_claude.glb","models/tex/lab/max_claude.png","characters/lab/lab_max_claude.webp","models/lab/max_claude_q.glb","models/tex/lab/max_claude_q.png","characters/lab/lab_max_q.webp","models/lab/mili.glb","models/lab/mili.quaternius.glb","characters/lab/lab_mili.webp",...["schmidt_forge","wikinger_forge","lil_forge","kroesus","goldie_forge","combat-pilot4.kit","combat-pilot4.max"].map(f=>`models/lab/${f}.glb`),...["schmidt_forge","max_forge","lil_forge","kroesus","goldie_forge"].map(f=>`characters/lab/lab_${f}.webp`)]){const response=await fetch(`${origin}/${file}`);assert.equal(response.status,200,`${file} wird ausgeliefert`);assert.ok((await response.arrayBuffer()).byteLength>100);}
  for(const response of await Promise.all(worldModules.map(module=>fetch(`${origin}/${module}`)))){
    assert.equal(response.status,200);assert.match(response.headers.get("content-type")??"",/javascript/);assert.ok((await response.text()).length>1000);
  }
  for(const entry of [...CHARACTERS,...RIGGED_CHARACTERS,...CLASSIC_CHARACTERS]){
    const file=characterPortrait(entry.id as CharacterId).slice(1);
    assert.ok(workerSource.includes(file),`${entry.name}: portrait in offline cache`);
    // Classic figures ship one data module each; rigged ones share the files in models/, the others load theirs from models/lab/ (checked above).
    if(entry.id.startsWith("alpha_"))assert.match(workerSource,new RegExp(`assets/${entry.id}-[A-Za-z0-9_-]+\\.js`),`${entry.name}: model in offline cache`);
    const portrait=await fetch(`${origin}/${file}`);assert.equal(portrait.status,200);assert.match(portrait.headers.get("content-type")??"",/image\/webp/);
  }
  assert.equal(health.status, 200);
  assert.equal((await health.json() as { ok?: boolean }).ok, true);

  // The app itself stays strict: no WebAssembly compilation, no blob scripts, no framing.
  const appPolicy = page.headers.get("content-security-policy") ?? "";
  assert.match(appPolicy, /script-src 'self';/);
  assert.match(appPolicy, /frame-ancestors 'none'/);
  assert.equal(page.headers.get("x-frame-options"), "DENY");
  // Unity test games: separate builds, relaxed policy only below /unity/, never in the offline cache.
  assert.ok(!/["']unity\//.test(workerSource), "Unity-Builds gehören nicht in den PWA-Cache");
  assert.match(workerSource, /unity/, "Navigationen nach /unity/ dürfen nicht auf die App umgeleitet werden");
  // One shared Unity build for all Unity games and the Roll It Up! board; ?spiel= picks the game.
  const entry = await fetch(`${origin}${UNITY_BUILD}?spiel=${UNITY_GAMES[0].id}`);
  assert.equal(entry.status, 200, "Unity-Seite wird ausgeliefert");
  const policy = entry.headers.get("content-security-policy") ?? "";
  assert.match(policy, /script-src 'self' blob: 'wasm-unsafe-eval'/, "Unity: WebAssembly erlaubt");
  assert.match(policy, /frame-ancestors 'self'/, "Unity: nur im eigenen App-Rahmen");
  assert.equal(entry.headers.get("x-frame-options"), "SAMEORIGIN");
  const unityHtml = await entry.text();
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(unityHtml), "Unity: kein Inline-Skript (CSP)");
  const files = [...unityHtml.matchAll(/data-(?:loader|data|framework|code)="(Build\/[^"]+)"/g)].map(match => match[1]);
  assert.equal(files.length, 4, "Unity: Loader, Daten, Framework und Code verlinkt");
  const folder = UNITY_BUILD.slice(0, UNITY_BUILD.lastIndexOf("/") + 1);
  for (const file of [...files, "TemplateData/boot.js"]) {
    const response = await fetch(`${origin}${folder}${file}`, { method: "HEAD" });
    assert.equal(response.status, 200, `Unity: ${file} vorhanden`);
    if (file.startsWith("Build/")) assert.match(response.headers.get("cache-control") ?? "", /immutable/, `Unity: ${file} mit Inhalts-Hash dauerhaft cachebar`);
    // gzip files are unpacked by the browser itself; WebAssembly compiles while it streams in.
    if (file.endsWith(".unityweb")) assert.equal(response.headers.get("content-encoding"), "gzip", `Unity: ${file} mit Content-Encoding gzip`);
    // boot.js finds the engine's timer ticks by this name (frame pacing on 90 and 144 Hz screens).
    if (file.includes(".framework.js")) assert.match(await (await fetch(`${origin}${folder}${file}`)).text(), /function MainLoop_runner\(/, "Unity: boot.js erkennt den Bildtakt der Engine nicht mehr");
    if (file.endsWith(".wasm.unityweb")) assert.equal(response.headers.get("content-type"), "application/wasm", `Unity: ${file} als WebAssembly`);
  }
  // Every file arrives with exactly its content, whatever the browser can unpack, and is named by its content.
  const built = (await readdir("dist", { recursive: true, withFileTypes: true })).filter(entry => entry.isFile())
    .map(entry => "/" + path.relative("dist", path.join(entry.parentPath, entry.name)).split(path.sep).join("/")).filter(file => !["/index.html", "/sw.js"].includes(file));
  let packed = 0, unityPacked = 0;
  for (const file of built) {
    const content = await readFile(path.join("dist", file)), unityFile = file.endsWith(".unityweb"), plain = unityFile ? gunzipSync(content) : content, types = new Set<string>();
    for (const accept of ["gzip, deflate, br, zstd", "gzip", "identity"]) {
      const answer = await raw(encodeURI(file), { "accept-encoding": accept }), encoding = answer.headers["content-encoding"];
      assert.equal(answer.status, 200, file); types.add(answer.headers["content-type"]!);
      assert.ok(!encoding || accept.includes(encoding) || unityFile && encoding === "gzip", `${file}: ${encoding} nicht verlangt`);
      const body = encoding === "br" ? brotliDecompressSync(answer.body) : encoding === "gzip" ? gunzipSync(answer.body) : answer.body;
      assert.ok(body.equals(plain), `${file} (${accept}): anderer Inhalt`);
      assert.ok(answer.body.length <= content.length, `${file} (${accept}): größer als die Datei`);
      if (encoding === "br") { packed++; if (unityFile) unityPacked++; assert.match(answer.headers.vary ?? "", /accept-encoding/i, file); }
      const tag = answer.headers.etag!; assert.match(tag, /^"[\w-]{22}(-br|-gzip)?"$/, `${file}: ETag nach Inhalt`);
      assert.equal(answer.headers["last-modified"], undefined, `${file}: das Datum ändert sich mit jeder Auslieferung`);
      if (accept.includes("br")) for (const known of [tag, `W/${tag}`]) assert.equal((await raw(encodeURI(file), { "accept-encoding": accept, "if-none-match": known })).status, 304, `${file}: unverändert`);
    }
    assert.equal(types.size, 1, `${file}: ein Dateityp für alle Fassungen`);
  }
  assert.ok(packed > 100 && unityPacked === 3, `${packed} gepackte Dateien, davon ${unityPacked} von Unity`);
  const model = "/models/anims.glb", part = await raw(model, { "accept-encoding": "br", range: "bytes=0-3" });
  assert.equal(part.status, 206); assert.equal(part.headers["content-encoding"], undefined); assert.equal(part.body.toString("ascii"), "glTF");
  const head = await raw(model, { "accept-encoding": "br" }, "HEAD"); assert.equal(head.headers["content-encoding"], "br"); assert.equal(head.body.length, 0);
  assert.equal((await raw("/models/%2e%2e/%2e%2e/package.json", { accept: "*/*" })).body.includes("devDependencies"), false);

  // The image starts this file directly: ready within seconds, and it ends by itself when Render stops it.
  const child = spawn(process.execPath, ["dist-server/index.js"], { stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, PORT: "0", GSG_DATABASE_FILE: ":memory:", TURSO_DATABASE_URL: "", TURSO_AUTH_TOKEN: "", GSG_ADMIN_INVITE: "" } });
  try {
    const address = await new Promise<string>((resolve, reject) => {
      const late = setTimeout(() => reject(new Error("Gebündelter Server startet nicht")), 20000); let text = "";
      child.stdout.on("data", data => { text += data; const found = /http:\/\/localhost:\d+/.exec(text); if (found) { clearTimeout(late); resolve(found[0]); } });
      child.once("exit", code => { clearTimeout(late); reject(new Error(`Gebündelter Server endet mit ${code}`)); });
    });
    assert.equal((await fetch(`${address}/api/health`)).status, 200);
    // A room over a real WebSocket: a bundled socket library once started fine and broke at the first longer message.
    const socket = io(address.replace("localhost", "127.0.0.1"), { transports: ["websocket"], reconnection: false });
    try {
      const created = await socket.timeout(5000).emitWithAck("room:create", { playerId: "produktion-1", name: "Produktionsprüfung mit längerem Namen", characterId: CHARACTERS[0].id }) as { ok: boolean; error?: string; data?: { code?: string } };
      assert.ok(created.ok, created.error); assert.match(created.data?.code ?? "", /^\w{5}$/);
    } finally { socket.disconnect(); }
    const ended = new Promise(resolve => child.once("exit", (code, signal) => resolve(code ?? signal)));
    child.kill("SIGTERM"); assert.equal(await ended, 0, "Ende nach SIGTERM");
  } finally { child.kill("SIGKILL"); }
  console.log(`Produktionsprüfung erfolgreich: HTML, Manifest, Service Worker, 3D-Module im PWA-Cache, Unity-Tests, gepackte Dateien, Online-Raum am gebündelten Server, Health-Check auf Port ${port}`);
} finally {
  await server.close();
}
