/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig, runnerImport, type Plugin } from "vite";
import type { Theme } from "./src/game/themes/theme";

/**
 * What a phone needs to put the game on its Home Screen as an app. Made here,
 * so that the name of the game stands only in the theme. Addresses in it are
 * relative to the file itself, whatever path the site is served at.
 */
const manifest = async (): Promise<Plugin> => {
  const { DUNE } = (await runnerImport<{ DUNE: Theme }>("/src/game/themes/dune.ts")).module;
  const source = JSON.stringify({
    name: DUNE.title,
    short_name: DUNE.title,
    description: DUNE.tagline,
    start_url: "./",
    scope: "./",
    display: "standalone",
    background_color: "#17212b",
    theme_color: "#17212b",
    icons: [
      { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  });
  return {
    name: "manifest",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "manifest.webmanifest", source });
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.split("?")[0].endsWith("/manifest.webmanifest")) return next();
        res.setHeader("Content-Type", "application/manifest+json");
        res.end(source);
      });
    },
  };
};

// GitHub Pages serves a project site at /<repo>/. BASE_PATH lets the workflow
// pass the path it gets from Pages (or "/" for a custom domain).
export default defineConfig({
  base: process.env.BASE_PATH ?? "/emperor-is-dead/",
  plugins: [react(), manifest()],
  test: {
    globals: true,
    // Most tests need no browser: a test file that does says so in its first
    // line, `// @vitest-environment jsdom`.
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "trial/**/*.test.ts", "server/src/**/*.test.ts"],
  },
});
