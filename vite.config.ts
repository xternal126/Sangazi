import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { renameSync, existsSync } from "node:fs";

// 결과물: 외부 요청 없는 단일 HTML (dist/sangaji.html)
// --mode tension: 산판의 긴장 체험판 (dist/sangaji-tension.html, 저장 따로)
// 화면에 보이는 빌드 표시 (폰에서 새 파일을 열었는지 확인용)
const stamp = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");

export default defineConfig(({ mode }) => {
  // --mode lab: UI 실험판 (dist/sangaji-ui.html, lab.html → src/lab/)
  const variant = mode === "tension" ? "tension" : mode === "lab" ? "ui" : "";
  const out = variant ? `dist/sangaji-${variant}.html` : "dist/sangaji.html";
  const src = mode === "lab" ? "dist/lab.html" : "dist/index.html";
  return {
    base: "./",
    define: { __BUILD__: JSON.stringify(stamp), __VARIANT__: JSON.stringify(variant) },
    plugins: [
      viteSingleFile(),
      {
        name: "rename-output",
        closeBundle() {
          if (existsSync(src)) renameSync(src, out);
        },
      },
    ],
    build: { outDir: "dist", emptyOutDir: !variant, assetsInlineLimit: 100_000_000, rollupOptions: mode === "lab" ? { input: "lab.html" } : undefined },
    test: { include: ["test/**/*.test.ts"] },
  };
});
