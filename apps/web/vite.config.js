import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";
export default defineConfig({
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url))
        }
    },
    plugins: [
        react(),
        VitePWA({
            registerType: "autoUpdate",
            manifest: {
                name: "Developer Command Center",
                short_name: "Command",
                description: "Centrum prowadzenia pracy i nauki",
                theme_color: "#07111f",
                background_color: "#07111f",
                display: "standalone",
                lang: "pl",
                start_url: "/",
                icons: [
                    { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }
                ]
            },
            workbox: {
                importScripts: ["/push-handler.js"],
                navigateFallback: "/index.html",
                globPatterns: ["**/*.{js,css,html,svg,woff2,webmanifest}"]
            }
        })
    ],
    build: { manifest: true },
    test: {
        environment: "jsdom",
        setupFiles: "./src/test/setup.ts",
        coverage: {
            provider: "v8",
            reporter: ["text", "html", "json-summary"],
            include: ["src/**/*.{ts,tsx}"],
            exclude: ["src/main.tsx", "src/**/*.test.{ts,tsx}", "src/test/**", "src/domain/types.ts"],
            thresholds: {
                // Ratchet from the verified post-migration baseline; never lower these.
                statements: 65,
                branches: 60,
                functions: 55,
                lines: 76
            }
        }
    }
});
