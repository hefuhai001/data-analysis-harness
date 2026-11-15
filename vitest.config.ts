// Vitest 单元测试配置文件：设置测试环境、路径别名与覆盖率报告。
import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { config } from 'dotenv';

// 测试环境加载 .env.local（Next.js 运行时会自动加载，vitest 不会）
config({ path: '.env.local', quiet: true });

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json', 'json-summary'],
      reportsDirectory: 'coverage',
      include: ['lib/**/*.ts'],
      exclude: ['lib/db/**', 'lib/tools/registry.ts', 'lib/tools/index.ts', 'lib/tools/types.ts', 'lib/tools/subagent.ts', 'lib/tools/task.ts'],
      thresholds: {
        lines: 60,
        functions: 60,
        statements: 60,
        branches: 60,
      },
    },
  },
  resolve: { alias: { '@': path.resolve(__dirname) } },
});
