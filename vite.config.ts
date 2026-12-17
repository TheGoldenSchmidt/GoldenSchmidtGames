import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["gsg-icon-32.png", "gsg-steinwappen-192.png", "gsg-steinwappen-512.png", "gsg-apple-touch-icon.png", "characters/*.png", "models/*.glb", "models/tex/*"],
      manifest: {
        id: "/",
        name: "GoldenSchmidtGames",
        short_name: "GSG",
        description: "Deine Sammlung für lokale und gemeinsame Spiele.",
        lang: "de-DE",
        categories: ["games", "entertainment"],
        theme_color: "#12172f",
        background_color: "#12172f",
        display: "standalone",
        display_override: ["window-controls-overlay", "standalone"],
        orientation: "portrait-primary",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "/gsg-steinwappen-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/gsg-steinwappen-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any"
          },
          {
            src: "/gsg-steinwappen-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          }
        ]
      },
      workbox: {
        // Fonts and the rendered start screen layers are part of the offline app shell.
        globPatterns: ["**/*.{js,css,html,woff2,webp,wav}", "assets/*.glb"],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // Unity test builds (≈14 MB each) load only on demand and never become part of the app shell.
        globIgnores: ["unity/**"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/unity\//],
        skipWaiting: false,
        clientsClaim: true
      }
    })
  ],
  server: {
    port: 5173,
    proxy: {
      "/socket.io": {
        target: "http://localhost:3001",
        ws: true
      },
      "/api": "http://localhost:3001"
    }
  }
});
