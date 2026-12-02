import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  assetsInclude: ["**/*.glb"],
  // @excalidraw/excalidraw reads process.env at runtime; Vite must inline it
  define: {
    "process.env.IS_PREACT": JSON.stringify("false"),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three") || id.includes("@react-three")) {
            return "vendor-three";
          }
          if (id.includes("@excalidraw")) {
            return "vendor-excalidraw";
          }
          if (id.includes("@mediapipe")) {
            return "vendor-mediapipe";
          }
          if (id.includes("node_modules/react")) {
            return "vendor-react";
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    // one origin: the frontend talks to /api/*, Vite forwards to the AI proxy
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3001",
        changeOrigin: true,
        timeout: 120000,
      },
    },
  },
});
