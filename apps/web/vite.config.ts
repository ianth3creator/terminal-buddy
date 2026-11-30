import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    // In development, the phone app talks to a locally running `tb run` agent.
    proxy: { "/ws": { target: "ws://localhost:4280", ws: true } },
  },
});
