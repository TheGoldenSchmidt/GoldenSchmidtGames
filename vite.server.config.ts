import { defineConfig } from "vite";

/**
 * The server as one file for the container image (Dockerfile): it starts with a fraction of the work and memory of
 * `npm start`, which translates the TypeScript sources at every start. Local runs and most tests keep using the sources.
 *
 * Only our own code goes into the file. The packages stay as npm installs them: bundled, `ws` lost its fallback for a
 * missing native module and ended the server at the first longer message.
 */
export default defineConfig({
  publicDir: false,
  build: { ssr: "server/index.ts", outDir: "dist-server", target: "node22", minify: false }
});
