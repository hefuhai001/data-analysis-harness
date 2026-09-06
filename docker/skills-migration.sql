-- Skill 系统迁移脚本：在部署环境（MySQL 可用）执行一次
-- 也可以用 npx drizzle-kit push 自动同步，此文件作为手工备选
CREATE TABLE IF NOT EXISTS `skills` (
  `id` bigint AUTO_INCREMENT NOT NULL,
  `name` varchar(64) NOT NULL,
  `description` varchar(512) NOT NULL,
  `content` text NOT NULL,
  `scripts` json NOT NULL,
  `enabled` boolean DEFAULT true NOT NULL,
  `created_at` timestamp DEFAULT (now()) NOT NULL,
  `updated_at` timestamp DEFAULT (now()) NOT NULL,
  CONSTRAINT `skills_id` PRIMARY KEY (`id`),
  CONSTRAINT `skills_name_unique` UNIQUE(`name`)
);
