/** True when this browser can create a WebGL context (checked once). */
let webgl: boolean | undefined;
export function webglAvailable() {
  if (webgl !== undefined) return webgl;
  try { const c = document.createElement("canvas"); webgl = !!(c.getContext("webgl2") ?? c.getContext("webgl")); } catch { webgl = false; }
  return webgl;
}
