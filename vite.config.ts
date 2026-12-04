import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { renameSync, existsSync } from "node:fs";

// 결과물: 외부 요청 없는 단일 HTML (dist/sangaji.html)
export default defineConfig({
  base: "./",
  plugins: [
    viteSingleFile(),
    {
      name: "rename-output",
      closeBundle() {
        if (existsSync("dist/index.html")) renameSync("dist/index.html", "dist/sangaji.html");
      },
    },
  ],
  build: { outDir: "dist", emptyOutDir: true, assetsInlineLimit: 100_000_000 },
  test: { include: ["test/**/*.test.ts"] },
});
