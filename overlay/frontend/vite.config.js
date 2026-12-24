import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@tanstack/react-router": at("./src/compat/router.jsx"),
      "@tanstack/react-start": at("./src/compat/start.js"),
      "@": at("./src"),
    },
  },
  server: { port: 5173 },
});
