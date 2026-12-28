/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// GitHub Pages serves a project site at /<repo>/. BASE_PATH lets the workflow
// pass the path it gets from Pages (or "/" for a custom domain).
export default defineConfig({
  base: process.env.BASE_PATH ?? "/emperor-is-dead/",
  plugins: [react()],
  test: {
    globals: true,
    // Most tests need no browser: a test file that does says so in its first
    // line, `// @vitest-environment jsdom`.
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "trial/**/*.test.ts"],
  },
});
