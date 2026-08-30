import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { config } from 'dotenv';

// 测试环境加载 .env.local（Next.js 运行时会自动加载，vitest 不会）
config({ path: '.env.local', quiet: true });

export default defineConfig({
  test: { environment: 'node' },
  resolve: { alias: { '@': path.resolve(__dirname) } },
});
