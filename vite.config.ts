/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative paths, so the built site works from any folder, e.g. GitHub Pages at /hand-magic/.
  base: "./",
  build: { target: "safari16", chunkSizeWarningLimit: 1500, rollupOptions: { input: { main: "index.html", guide: "guide.html" } } },
  test: { environment: "node" },
});
