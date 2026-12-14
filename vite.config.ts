import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import { renameSync, existsSync } from "node:fs";

// 결과물: 외부 요청 없는 단일 HTML (dist/sangaji.html)
// --mode tension: 산판의 긴장 체험판 (dist/sangaji-tension.html, 저장 따로)
// --mode v4: 나누기 공격 v4 체험판 (dist/sangaji-v4.html, v4.html → src/ui4)
// --mode lab: v4 UI 실험판 (dist/sangaji-ui.html, lab.html → src/lab4)
// 화면에 보이는 빌드 표시 (폰에서 새 파일을 열었는지 확인용)
const stamp = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ");

export default defineConfig(({ mode }) => {
  const variant = mode === "tension" ? "tension" : mode === "v4" ? "v4" : mode === "lab" ? "ui" : "";
  const html = mode === "v4" ? "v4.html" : mode === "lab" ? "lab.html" : "index.html";
  const out = variant ? `dist/sangaji-${variant}.html` : "dist/sangaji.html";
  return {
    base: "./",
    define: { __BUILD__: JSON.stringify(stamp), __VARIANT__: JSON.stringify(variant) },
    plugins: [
      viteSingleFile(),
      {
        name: "rename-output",
        closeBundle() {
          if (existsSync(`dist/${html}`)) renameSync(`dist/${html}`, out);
        },
      },
    ],
    build: { outDir: "dist", emptyOutDir: !variant, assetsInlineLimit: 100_000_000, rollupOptions: { input: html } },
    test: { include: ["test/**/*.test.ts"] },
  };
});
