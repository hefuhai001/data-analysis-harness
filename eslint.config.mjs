// ESLint 配置文件：基于 eslint-config-next 规则（core-web-vitals + TypeScript）并自定义忽略项。
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // 测试覆盖率报告产物
    "coverage/**",
  ]),
]);

export default eslintConfig;
