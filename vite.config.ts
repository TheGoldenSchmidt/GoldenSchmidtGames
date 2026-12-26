import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["gsg-icon-32.png", "gsg-steinwappen-192.png", "models/!(combat.*).glb", "models/tex/*"],
      // The browser fetches the launcher icons itself while installing the app.
      includeManifestIcons: false,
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
        globPatterns: ["**/*.{js,css,html,woff2,webp,wav,bin}", "assets/*.glb"],
        // The largest file is the fight pack of the base figures (≈ 3.1 MB); Golden Kombat needs it offline.
        maximumFileSizeToCacheInBytes: 3.5 * 1024 * 1024,
        // Unity test builds (≈14 MB each), the larger figures (below) and drafts load only on demand and never become part of the app shell.
        globIgnores: ["unity/**", "models/lab/**", "characters/lab/lab_max_{claude,q}.webp"],
        // Six of the eight figures (≈ 3 MB each) and the clip libraries of the developer gallery stay out of the app shell:
        // loaded when somebody plays or opens them, then kept for offline use.
        runtimeCaching: [{
          urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/models\/(lab\/|combat\.)/.test(url.pathname),
          handler: "NetworkFirst",
          options: { cacheName: "gsg-figuren", networkTimeoutSeconds: 8, cacheableResponse: { statuses: [200] } }
        }],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/unity\//],
        skipWaiting: false,
        clientsClaim: true
      }
    })
  ],
  // The quiz questions are two thirds of the phone host: a file of their own, so that an app update does not load them again.
  worker: { format: "es", rollupOptions: { output: { manualChunks: id => id.includes("/shared/quizPack/") ? "quizPack" : undefined } } },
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
