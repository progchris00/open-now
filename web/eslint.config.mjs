import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";


export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  // UI10-1: generated output and the vendored map worker are not our code.
  globalIgnores([
    ".next/**",
    "coverage/**",
    "next-env.d.ts",
    "public/map/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
