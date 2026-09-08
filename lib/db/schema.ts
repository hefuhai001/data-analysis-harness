/**
 * 作用：定义全部数据表结构（字段、默认值、索引），是全站 SQL 与迁移的唯一来源。
 * 位置：所有 db 查询 / drizzle 迁移；各处用 $inferSelect 推导行类型。
 * 输入：无（纯声明）。
 * 输出：users、projects、models、settings、skills、conversations、messages、usageRecords、orders 表对象。
 */
import {
  mysqlTable, bigint, varchar, text, decimal, boolean, int, timestamp, json, index,
} from 'drizzle-orm/mysql-core';

export const users = mysqlTable('users', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  balance: decimal('balance', { precision: 12, scale: 6 }).notNull().default('0'),
  role: varchar('role', { length: 16 }).notNull().default('user'),
  disabled: boolean('disabled').notNull().default(false),
  /** 用户自行选择的偏好模型（null = 跟随管理员默认模型） */
  preferredModelId: bigint('preferred_model_id', { mode: 'number' }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const projects = mysqlTable('projects', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  name: varchar('name', { length: 128 }).notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_proj_user').on(t.userId)]);

export const models = mysqlTable('models', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  name: varchar('name', { length: 128 }).notNull(),
  displayName: varchar('display_name', { length: 128 }).notNull(),
  baseUrl: varchar('base_url', { length: 512 }).notNull(),
  apiKey: varchar('api_key', { length: 512 }).notNull(),
  inputPrice: decimal('input_price', { precision: 12, scale: 4 }).notNull().default('0'),
  outputPrice: decimal('output_price', { precision: 12, scale: 4 }).notNull().default('0'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const settings = mysqlTable('settings', {
  key: varchar('key', { length: 64 }).primaryKey(),
  value: text('value').notNull(),
});

export const skills = mysqlTable('skills', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  name: varchar('name', { length: 64 }).notNull().unique(),
  description: varchar('description', { length: 512 }).notNull(),
  content: text('content').notNull(),
  scripts: json('scripts').notNull(),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const conversations = mysqlTable('conversations', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  projectId: bigint('project_id', { mode: 'number' }),
  title: varchar('title', { length: 255 }).notNull().default('新对话'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_conv_user').on(t.userId), index('idx_conv_proj').on(t.projectId)]);

export const messages = mysqlTable('messages', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  conversationId: bigint('conversation_id', { mode: 'number' }).notNull(),
  role: varchar('role', { length: 16 }).notNull(),
  parts: json('parts').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_msg_conv').on(t.conversationId)]);

export const usageRecords = mysqlTable('usage_records', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  conversationId: bigint('conversation_id', { mode: 'number' }),
  modelId: bigint('model_id', { mode: 'number' }),
  inputTokens: int('input_tokens').notNull().default(0),
  outputTokens: int('output_tokens').notNull().default(0),
  cost: decimal('cost', { precision: 12, scale: 6 }).notNull().default('0'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_usage_user').on(t.userId)]);

export const orders = mysqlTable('orders', {
  id: bigint('id', { mode: 'number' }).primaryKey().autoincrement(),
  userId: bigint('user_id', { mode: 'number' }).notNull(),
  outTradeNo: varchar('out_trade_no', { length: 64 }).notNull().unique(),
  amount: decimal('amount', { precision: 10, scale: 2 }).notNull(),
  status: varchar('status', { length: 16 }).notNull().default('pending'),
  channel: varchar('channel', { length: 16 }).notNull().default('epay'),
  paidAt: timestamp('paid_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [index('idx_order_user').on(t.userId)]);
