import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      // index.html: the phone app. widget.html: the desktop widget (loaded by apps/desktop).
      input: { main: "index.html", widget: "widget.html" },
    },
  },
  server: {
    host: true,
    port: 5173,
    // In development, the phone app talks to a locally running `tb run` agent.
    proxy: { "/ws": { target: "ws://localhost:4280", ws: true } },
  },
});
