This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Simple Agent 运行说明

1. 复制 `.env.example` 为 `.env.local`，填入 MySQL 密码与 AUTH_SECRET
2. `CREATE DATABASE simple_agent DEFAULT CHARACTER SET utf8mb4;`
3. `pnpm drizzle-kit push` 建表
4. `bash docker/build.sh` 构建沙箱镜像（需 Docker 运行中）
5. `pnpm dev` 启动；首次启动自动用 ADMIN_EMAIL/ADMIN_PASSWORD 创建管理员
6. 管理员登录 → 后台添加模型（OpenAI 兼容 baseURL + key + 单价）并设为默认
7. 用户注册 → 充值（需在设置中配置易支付）→ 聊天

### Docker Compose 一键运行

```bash
docker compose up -d --build
```

- 自动完成：MySQL 启动 → dind 守护进程就绪 → 构建沙箱镜像 `agent-sandbox:latest` → 建表（`drizzle-kit push`）→ 启动应用
- 打开 http://localhost:3000 ，首次启动自动创建管理员（`ADMIN_EMAIL`/`ADMIN_PASSWORD`），登录后在后台添加模型即可使用
- 可选：在项目根目录创建 `.env`（compose 自动读取）覆盖默认值：`MYSQL_ROOT_PASSWORD`、`AUTH_SECRET`、`ADMIN_PASSWORD`、`APP_PORT`
- 数据保存在 named volume（`mysql-data` / `sandbox-data`）；`docker compose down -v` 会清空全部数据
- 应用不直接使用宿主机 Docker：沙箱容器由 `dind` 服务（需要 `privileged`）的独立守护进程管理，上传的数据通过 `sandbox-data` 卷与沙箱共享（容器内均为 `/data`）


