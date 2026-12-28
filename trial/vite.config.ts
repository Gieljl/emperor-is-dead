// `yarn trial` serves the site as `yarn dev` does, with the trial version at
// /emperor-is-dead/trial/; `yarn trial:build` builds only the trial version,
// with relative paths, so that it opens from any folder or as an artifact.
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const repo = path.resolve(import.meta.dirname, "..");

export default defineConfig(({ command }) => ({
  root: command === "build" ? import.meta.dirname : repo,
  base: command === "build" ? "./" : "/emperor-is-dead/",
  publicDir: command === "build" ? false : path.join(repo, "public"),
  // Not the one of `yarn dev`: two servers at work in one cache get in each other's way.
  cacheDir: path.join(repo, "node_modules/.vite-trial"),
  plugins: [react()],
  build: { outDir: process.env.TRIAL_OUT ?? path.join(repo, "dist-trial"), emptyOutDir: true },
}));
