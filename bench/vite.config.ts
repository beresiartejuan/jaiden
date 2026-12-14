import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
export default defineConfig({
  root: "bench",
  plugins: [svelte()],
  server: { port: 1499, strictPort: true, fs: { allow: [".."] } },
});
