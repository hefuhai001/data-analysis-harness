/**
 * 作用：Drizzle Kit 配置，指定 schema 位置、迁移输出目录与 MySQL 连接参数。
 * 位置：drizzle-kit 迁移命令读取（pnpm db:generate / db:migrate）。
 * 输入：.env.local 中的 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME。
 * 输出：导出的 Drizzle Kit 配置对象。
 */
import { defineConfig } from 'drizzle-kit';
import { config } from 'dotenv';

config({ path: '.env.local' });

export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dialect: 'mysql',
  dbCredentials: {
    host: process.env.DB_HOST!,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER!,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME!,
  },
});
