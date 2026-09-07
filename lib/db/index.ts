/**
 * 作用：按 DB_* 环境变量创建 MySQL 连接池，导出全局 Drizzle 实例。
 * 位置：所有读写数据库的模块（lib/*、app/api/**）。
 * 输入：DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME。
 * 输出：pool（连接池）、db（Drizzle 实例）；配置缺失时抛 Error。
 */
import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema';

function createPool(): mysql.Pool {
  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  const database = process.env.DB_NAME;
  if (!host || !user || !database) {
    throw new Error('DB_HOST / DB_USER / DB_PASSWORD / DB_NAME 未配置完整，请检查 .env.local');
  }
  return mysql.createPool({
    host,
    port: Number(process.env.DB_PORT || 3306),
    user,
    password,
    database,
  });
}

const globalForDb = globalThis as unknown as { __pool?: mysql.Pool };
export const pool =
  globalForDb.__pool ?? (globalForDb.__pool = createPool());
export const db = drizzle(pool, { schema, mode: 'default' });
