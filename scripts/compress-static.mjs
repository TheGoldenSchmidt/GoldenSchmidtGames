/**
 * Packs the files of a folder once, as small as possible, so that the server only hands them out (server/staticFiles.ts):
 *
 *   node scripts/compress-static.mjs <folder> <store> [--fast]
 *
 * The store holds `<content hash>.<level>.br` and `.gz` plus files.json (address → hash and packed versions). A file
 * whose content is already in the store is not packed again; the Dockerfile uses that for the Unity build, which takes
 * about a minute and rarely changes. `--fast` packs weakly, for tests.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gunzipSync, gzip } from "node:zlib";

const [folder, store] = process.argv.slice(2).filter(arg => !arg.startsWith("--")), fast = process.argv.includes("--fast");
if (!folder || !store) throw new Error("Aufruf: node scripts/compress-static.mjs <Ordner> <Ziel> [--fast]");
/** Pictures and fonts are packed already. */
const PACK = /\.(js|css|html|json|webmanifest|svg|glb|bin|unityweb)$/;
/** The server writes its version into these two at every start (server/version.ts). */
const STAMPED = new Set(["/index.html", "/sw.js"]);
/** The strongest level makes models only 6 % smaller, but takes minutes of computing. */
const level = name => fast && !name.endsWith(".unityweb") ? 4 : fast || /\.(glb|bin)$/.test(name) ? 9 : 11;
const SMALLEST = 1024, WORTH = .97;

const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
  .map(entry => "/" + path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
  .filter(name => !STAMPED.has(name)).sort();
mkdirSync(store, { recursive: true });
const list = {}, running = new Map(), used = new Set(["files.json"]); let packed = 0, from = 0, to = 0;

/** Stores one packed version unless it exists; answers whether it is worth sending instead of `size` bytes. */
async function keep(file, size, pack) {
  const target = path.join(store, file); used.add(file);
  // Some files exist twice under different names.
  if (!running.has(file)) running.set(file, (async () => {
    if (existsSync(target)) return;
    const bytes = await pack();
    // An empty file remembers that packing does not help. Renamed at the end: an interrupted run leaves no half file.
    writeFileSync(`${target}.tmp`, bytes.length < size * WORTH ? bytes : ""); renameSync(`${target}.tmp`, target); packed++;
  })());
  await running.get(file);
  return statSync(target).size;
}

async function add(name) {
  const bytes = readFileSync(path.join(folder, name)), hash = createHash("sha256").update(bytes).digest("base64url").slice(0, 22);
  const entry = list[name] = { hash };
  if (!PACK.test(name) || bytes.length < SMALLEST) return;
  // Unity builds are gzip files already.
  const unity = name.endsWith(".unityweb"), quality = level(name), plain = () => unity ? gunzipSync(bytes) : bytes;
  const br = `${hash}.${quality}.br`, gz = `${hash}.9.gz`;
  const brSize = await keep(br, bytes.length, () => { const raw = plain(); return promisify(brotliCompress)(raw, { params: {
    [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_LGWIN]: constants.BROTLI_MAX_WINDOW_BITS, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }); });
  if (brSize) entry.br = br;
  if (!unity && await keep(gz, bytes.length, () => promisify(gzip)(bytes, { level: 9 }))) entry.gz = gz;
  from += bytes.length; to += brSize || bytes.length;
}

// The largest first: they decide how long it takes.
const queue = files.map(name => [name, statSync(path.join(folder, name)).size]).sort((a, b) => b[1] - a[1]).map(([name]) => name);
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => { for (let name; (name = queue.shift());) await add(name); }));
for (const file of readdirSync(store)) if (!used.has(file)) rmSync(path.join(store, file));
writeFileSync(path.join(store, "files.json"), JSON.stringify(Object.fromEntries(files.map(name => [name, list[name]]))));
console.log(`${files.length} Dateien, ${packed} neu gepackt: ${(from / 1e6).toFixed(1)} → ${(to / 1e6).toFixed(1)} MB (Brotli)`);
