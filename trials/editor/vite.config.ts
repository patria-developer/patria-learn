import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const pages = ["index", "tiptap", "blocknote", "tiptap-reader", "blocknote-reader", "tiptap-static-json", "tiptap-static-pm", "baseline"];

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    outDir: resolve(import.meta.dirname, "../../docs/trials/editor"),
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    rollupOptions: { input: Object.fromEntries(pages.map((p) => [p, resolve(import.meta.dirname, `${p}.html`)])) },
  },
});
