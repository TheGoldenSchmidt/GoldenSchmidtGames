import type { RequestHandler, Response } from "express";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** One file of the build: hash of its content and the names of its packed versions (scripts/compress-static.mjs). */
interface PackedFile { hash: string; br?: string; gz?: string }

/** How long and as what a file of the build is kept; `name` is its path below dist. */
export function fileHeaders(response: Response, name: string) {
  const parts = name.split(/[\\/]/);
  if (/(^|[\\/])(sw\.js|manifest\.webmanifest|index\.html)$/.test(name)) response.setHeader("Cache-Control", "no-cache");
  // Vite assets and Unity build files carry content hashes in their names.
  else if (parts.includes("assets") || (parts.includes("unity") && parts.includes("Build"))) response.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  // Unity builds are gzip files (.unityweb): let the browser unpack them natively and compile
  // WebAssembly while it streams in, instead of unpacking in JavaScript after the download.
  if (parts.includes("unity") && name.endsWith(".unityweb")) {
    if (!response.getHeader("Content-Encoding")) response.setHeader("Content-Encoding", "gzip");
    response.setHeader("Content-Type", name.endsWith(".wasm.unityweb") ? "application/wasm" : name.endsWith(".js.unityweb") ? "application/javascript" : "application/octet-stream");
  }
}

/**
 * Sends the packed version of a file to browsers that can read it, and names every file by its content: a deployment
 * gives all files a new date, but phones keep those that did not change. Without a store (local runs) it does nothing.
 */
export function packedFiles(store: string): RequestHandler | undefined {
  const index = path.join(store, "files.json");
  if (!existsSync(index)) return undefined;
  const files = new Map(Object.entries(JSON.parse(readFileSync(index, "utf8")) as Record<string, PackedFile>));
  return (request, response, next) => {
    const file = request.method === "GET" || request.method === "HEAD" ? files.get(request.path) : undefined;
    if (!file) return next();
    response.setHeader("ETag", `"${file.hash}"`);
    if (!file.br && !file.gz) return next();
    response.vary("Accept-Encoding");
    // A part of a file (Range) means the file itself.
    const encoding = request.headers.range ? undefined : file.br && request.acceptsEncodings("br") ? "br" : file.gz && request.acceptsEncodings("gzip") ? "gzip" : undefined;
    if (!encoding) return next();
    response.setHeader("Content-Encoding", encoding);
    response.setHeader("ETag", `"${file.hash}-${encoding}"`);
    response.type(path.extname(request.path));
    response.setHeader("Cache-Control", "public, max-age=3600");
    fileHeaders(response, request.path);
    response.sendFile(encoding === "br" ? file.br! : file.gz!, { root: store, cacheControl: false, lastModified: false }, error => {
      if (!error || response.headersSent) return;
      for (const name of ["Content-Encoding", "Content-Type", "Cache-Control"]) response.removeHeader(name);
      response.setHeader("ETag", `"${file.hash}"`);
      next();
    });
  };
}
