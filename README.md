# Simple Agent

网页版数据分析 Agent 平台：主代理通过 tool use 派发子代理，子代理在 Docker 沙箱容器中执行命令运行代码，支持 OpenAI 兼容模型管理、按 token 计费与易支付在线充值。

## 功能特性

- **Agent 循环**：基于 AI SDK 的多步工具循环，SSE 流式返回；主代理可派发子代理（`task` 工具），深度固定为 1，每条消息子代理数量可在后台配置
- **Docker 沙箱**：每用户一个独立容器（内存 2G / CPU 1 核），子代理通过 `run_command` 在容器内执行 shell 命令；空闲自动停止回收；宿主机 `./data/<userId>/` 挂载为容器内 `/data` 用于文件上传与读写
- **联网搜索**：`tavily_search` 工具（Tavily API key 在后台配置）
- **模型管理**：管理员在后台添加 OpenAI 兼容模型（baseURL + key + 输入/输出单价），一键切换全局默认模型
- **计费系统**：按 token 计费，每轮调用原子扣减余额并记录用量；余额不足中断并提示充值
- **在线充值**：易支付（彩虹易支付）MD5 签名对接，账单页选档位下单，回调自动到账
- **用户体系**：注册 / 登录（bcrypt + JWT httpOnly cookie）、管理员可禁用用户、查看订单与用量

## 技术栈

- Next.js 16（App Router，全 Node runtime）+ React 19 + Tailwind CSS 4
- AI SDK（`ai` + `@ai-sdk/openai-compatible`）
- Drizzle ORM + MySQL 8
- dockerode（沙箱容器管理）
- jose + bcryptjs（认证）
- Vitest（单元测试）

## 项目结构

```
app/                 # 页面与 API 路由（聊天 / 账单 / 登录注册 / 管理后台）
components/          # 前端组件（ChatClient、BillingClient、Admin* 等）
lib/
  agent.ts           # 主代理 / 子代理循环与工具编排
  sandbox.ts         # Docker 沙箱容器管理（创建/执行/空闲回收）
  billing.ts         # 计费与原子扣减
  epay.ts            # 易支付对接
  db/schema.ts       # Drizzle 数据模型
docker/              # 沙箱镜像 Dockerfile 与构建脚本（alpine + python3/pandas/numpy）
tests/               # Vitest 单元测试
docs/                # 设计文档与实现计划
docker-compose.yml   # 应用一键编排（沙箱直连宿主机 Docker，数据库用外部 MySQL，配置读 .env.local）
```

## 本地开发

前置要求：Node.js 20+、pnpm、MySQL 8、Docker（用于沙箱）。

1. 复制 `.env.example` 为 `.env.local`，填入 MySQL 密码与 `AUTH_SECRET`
2. 创建数据库：`CREATE DATABASE simple_agent DEFAULT CHARACTER SET utf8mb4;`
3. `pnpm install` 安装依赖
4. `pnpm db:push` 建表（drizzle-kit push）
5. `bash docker/build.sh` 构建沙箱镜像（需 Docker 运行中）
6. `pnpm dev` 启动；首次启动自动用 `ADMIN_EMAIL`/`ADMIN_PASSWORD` 创建管理员
7. 管理员登录 → 后台添加模型（OpenAI 兼容 baseURL + key + 单价）并设为默认
8. 用户注册 → 充值（需在设置中配置易支付）→ 聊天

其他常用命令：

```bash
pnpm test    # 运行单元测试
pnpm lint    # ESLint 检查
pnpm build   # 生产构建
```

## Docker Compose 一键运行

配置唯一来源是 `.env.local`（与本地开发共用一份，**无需再维护 `.env`**）：

```env
DB_HOST=你的MySQL地址        # 数据库跑在本机就直接填 127.0.0.1，容器内会自动改写
DB_USER=root
DB_PASSWORD=你的密码
DB_NAME=simple_agent
AUTH_SECRET=一串长随机字符串
```

```bash
# 前置：宿主机 Docker 已以 tcp://2375 暴露，且已构建沙箱镜像
bash docker/build.sh

docker compose up -d --build
```

- 自动完成：等待数据库可用 → 建表（`drizzle-kit push`，含重试等待）→ 启动应用；沙箱容器直接创建在宿主机 Docker 上（无 Docker-in-Docker）
- 打开 http://localhost:3000 ，首次启动自动创建管理员（`ADMIN_EMAIL`/`ADMIN_PASSWORD`），登录后在后台添加模型即可使用
- 用户上传数据保存在 named volume `sandbox-data`，与沙箱容器共享（容器内均为 `/data`）；`docker compose down -v` 会清空沙箱数据

## 环境变量

| 变量 | 说明 | 默认值 |
|---|---|---|
| `DB_HOST` / `DB_PORT` | MySQL 地址与端口 | `localhost` / `3306` |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | MySQL 账号、密码、库名（密码无需 URL 编码） | `root` / `change-me` / `simple_agent` |
| `AUTH_SECRET` | JWT 签名密钥（长随机字符串） | — |
| `ADMIN_EMAIL` | 初始管理员邮箱 | `admin@example.com` |
| `ADMIN_PASSWORD` | 初始管理员密码 | `admin123` |
| `DATA_DIR` | 用户上传数据目录 | `./data` |
| `DOCKER_HOST` | Docker 守护进程地址 | `tcp://localhost:2375` |

Compose 额外支持：`APP_PORT`（可在项目根目录 `.env.local` 中覆盖，默认 3000）。

## 安全说明

- 用户命令仅通过 dockerode exec 在沙箱容器内执行，不在宿主机运行任何用户内容
- 沙箱容器带内存 / CPU 限制，命令超时与输出截断由后台设置控制
- 生产部署请务必修改默认管理员密码与 `AUTH_SECRET`
