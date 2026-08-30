import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema';

const globalForDb = globalThis as unknown as { __pool?: mysql.Pool };
export const pool =
  globalForDb.__pool ?? (globalForDb.__pool = mysql.createPool(process.env.DATABASE_URL!));
export const db = drizzle(pool, { schema, mode: 'default' });
