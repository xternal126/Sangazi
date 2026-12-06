import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { renameSync, existsSync } from "node:fs";

// 결과물: 외부 요청 없는 단일 HTML (dist/sangaji.html)
// 화면에 보이는 빌드 표시 (폰에서 새 파일을 열었는지 확인용)
const stamp = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");

export default defineConfig({
  base: "./",
  define: { __BUILD__: JSON.stringify(stamp) },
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
