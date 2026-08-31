// 数据库连接模块：从 DATABASE_URL 创建 MySQL 连接池（全局单例），并导出 Drizzle ORM 实例
import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema';

function createPool(): mysql.Pool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL 未配置，请检查 .env.local');
  return mysql.createPool(url);
}

const globalForDb = globalThis as unknown as { __pool?: mysql.Pool };
export const pool =
  globalForDb.__pool ?? (globalForDb.__pool = createPool());
export const db = drizzle(pool, { schema, mode: 'default' });
