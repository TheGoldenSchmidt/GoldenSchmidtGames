import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const out=process.argv[2];if(!out)throw Error("Ausgabeverzeichnis angeben");
mkdirSync(out,{recursive:true});
const js=(await build({entryPoints:["scripts/assets/sonnenschmied-preview.mjs"],bundle:true,format:"esm",minify:true,write:false})).outputFiles[0].text;
const data=readFileSync("public/models/TheGoldenSchmidt_Sonnenschmied_Mobile.glb").toString("base64");
writeFileSync(join(out,"Sonnenschmied.html"),`<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Der Sonnenschmied · GoldenSchmidtGames</title>
<style>*{box-sizing:border-box}body{margin:0;background:#243b40;color:#fff4d8;font:16px system-ui;display:flex;flex-direction:column;height:100dvh}header,nav{padding:10px max(16px,env(safe-area-inset-left));background:#182e33}h1{font:600 1.45rem Georgia;margin:0}header small{color:#e6c481}canvas{display:block;width:100%;height:0;flex:1;touch-action:none}nav{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;padding-bottom:max(12px,env(safe-area-inset-bottom))}select,button{padding:0 12px;color:#fff4dc;background:#2c4a4b;border:1px solid #9a8b68;border-radius:8px;min-height:44px;font:inherit}button[aria-pressed=true]{border-color:#f5ce71}</style>
<header><h1>Der Sonnenschmied</h1><small>TheGoldenSchmidt</small></header><canvas aria-label="Drehbare 3D-Figur"></canvas><nav aria-label="Modellansicht"><select aria-label="Animation"></select><button id="pause">Pause</button><button id="zoom">Gesicht</button><button id="glasses" aria-pressed="true">Brille</button></nav>
<script type="application/octet-stream" id="model-data">${data}</script><script type="module">${js.replace(/<\/script/gi,"<\\/script")}</script></html>`);
