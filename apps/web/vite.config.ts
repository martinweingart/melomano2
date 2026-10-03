import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  // Same .env as the server (repo root), to proxy the API to its port.
  const env = loadEnv(mode, "../..", "MELOMANO_");
  const port = env.MELOMANO_PORT || "4747";
  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: { "/api": `http://localhost:${port}` },
    },
  };
});
