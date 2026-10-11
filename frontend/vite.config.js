var _a;
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
    server: {
        proxy: {
            "/api": {
                target: (_a = process.env.API_PROXY_TARGET) !== null && _a !== void 0 ? _a : "http://127.0.0.1:8123",
                rewrite: function (requestPath) { return requestPath.replace(/^\/api/, ""); },
            },
        },
    },
});
