# Simple Agent

网页版数据分析 Agent 平台：主代理通过 tool use 派发子代理，子代理在 Docker 沙箱容器中执行命令运行代码，支持 OpenAI 兼容模型管理、按 token 计费与易支付在线充值。

## 功能特性

- **Agent 循环**：基于 AI SDK 的多步工具循环，SSE 流式返回；主代理可派发子代理（`task` 工具），深度固定为 1，每条消息子代理数量可在后台配置
- **Docker 沙箱**：每用户一个独立容器（内存 2G / CPU 1 核），子代理通过 `run_command` 在容器内执行 shell 命令；空闲自动停止回收；MinIO 模式下沙箱无本地挂载，文件经 `mc` 与对象存储同步
- **对象存储**：`STORAGE_DRIVER=minio` 时文件统一存 MinIO（多机部署沙箱共享数据）；`local` 模式回退本地磁盘，架构不变
- **Skills**：管理员在后台导入 `SKILL.md` + 脚本，注入主代理提示词清单，模型按需 `use_skill` 加载并在沙箱执行
- **联网搜索**：`tavily_search` 工具（Tavily API key 在后台配置）
- **模型管理**：管理员在后台添加 OpenAI 兼容模型（baseURL + key + 输入/输出单价），一键切换全局默认模型
- **计费系统**：按 token 计费，每轮调用原子扣减余额并记录用量；余额不足中断并提示充值
- **在线充值**：易支付（彩虹易支付）MD5 签名对接，账单页选档位下单，回调自动到账
- **用户体系**：注册 / 登录（bcrypt + JWT httpOnly cookie）、管理员可禁用用户、查看订单与用量

## 界面预览

**登录页**

![登录页](screenshots/Snipaste_2026-12-11_14-10-04.png)

**数据分析工作台：对话与项目资源**

![数据分析工作台](screenshots/Snipaste_2026-12-11_14-12-08.png)

## 技术栈

- Next.js 16（App Router，全 Node runtime）+ React 19 + Tailwind CSS 4
- AI SDK（`ai` + `@ai-sdk/openai-compatible`）
- Drizzle ORM + MySQL 8
- dockerode（沙箱容器管理）
- jose + bcryptjs（认证）
- Vitest（单元测试）

## 系统架构

```mermaid
flowchart TB
    subgraph Client["浏览器"]
        UI["ChatClient / BillingClient<br/>Admin* 管理页面"]
    end

    subgraph App["Next.js 应用（app/ + lib/）"]
        direction TB
        API["API 路由<br/>/api/chat · upload · files · resources<br/>billing · pay · admin"]
        AGENT["agent.ts — 主代理循环<br/>tools/ — 工具注册表<br/>task(子代理派发) · run_command<br/>tavily_search · use_skill"]
        SKILLS["skills.ts — SKILL.md 解析<br/>与 Skill 清单注入"]
        STORE["storage.ts — 存储抽象层<br/>STORAGE_DRIVER = local | minio"]
        EPAY["epay.ts — 易支付签名"]
        SANDBOX["sandbox.ts — dockerode<br/>容器创建/执行/空闲回收<br/>同步钩子(mc mirror)"]
    end

    subgraph Infra["外部依赖"]
        MYSQL[("MySQL<br/>用户/会话/订单/用量<br/>models/settings/skills")]
        MINIO[("MinIO 对象存储<br/>u{userId}/p{projectId}/<br/>(STORAGE_DRIVER=minio 时)")]
        LLM["OpenAI 兼容模型 API<br/>后台可配置多模型"]
        DOCKER["宿主机 Docker<br/>(tcp://2375)"]
        EPAY["易支付平台"]
    end

    subgraph SandboxC["沙箱容器（每用户项目一个，隔离）"]
        SH["sh 命令执行<br/>python3/pandas · R/tidyverse"]
        MC["mc 客户端"]
        DATA[("/data 临时工作区")]
    end

    UI -->|SSE 流式对话 / 上传 / 充值| API
    API --> AGENT
    API --> EPAY
    API --> STORE
    AGENT --> SKILLS
    AGENT -->|generateText / streamText| LLM
    AGENT --> SANDBOX
    STORE -->|local: DATA_DIR| FS[("本地磁盘")]
    STORE -->|minio: S3 API| MINIO
    SANDBOX -->|docker exec| DOCKER
    SANDBOX -->|drizzle| MYSQL
    API --> MYSQL
    DOCKER --> SANDBOXC
    MC <-->|sync-in 拉 / sync-out 推| MINIO
    SH <--> DATA
    MC --- DATA
```

**一次典型对话的数据流（MinIO 模式）**：

1. 用户上传文件 → app 写入 MinIO `u{uid}/p{pid}/`，右侧文件面板列出；
2. 用户发送需求 → 主代理多步工具循环：`run_command` 执行前先把项目文件从 MinIO 拉进沙箱 `/data`，执行 shell/python/R 完成分析；
3. 产出的图表/CSV 由 `run_command` 后置钩子回传 MinIO，代理回复中给出 `/api/files/...` 下载链接；
4. `task` 可派发子代理并行处理子任务；`use_skill` 按需加载后台维护的 Skill；
5. 每步 token 用量实时结算扣费，余额不足自动中断。

## 项目结构

```
app/                 # 页面与 API 路由（聊天 / 账单 / 登录注册 / 管理后台）
components/          # 前端组件（ChatClient、BillingClient、Admin* 等）
lib/
  agent.ts           # 主代理 / 子代理循环与提示词（含 Skill 清单注入）
  tools/             # 工具注册表：run_command / tavily_search / task / use_skill
  sandbox.ts         # Docker 沙箱容器管理（创建/执行/空闲回收/MinIO 同步钩子）
  storage.ts         # 存储抽象层（local | minio 双驱动）
  skills.ts          # SKILL.md 解析与 Skill 查询
  resources.ts       # 用户文件列表/删除（走存储驱动）
  billing.ts         # 计费与原子扣减
  epay.ts            # 易支付对接
  db/schema.ts       # Drizzle 数据模型
docker/              # 沙箱镜像 Dockerfile（Debian + python/R 栈 + mc）与构建脚本
scripts/             # 存量数据迁移（migrate-to-minio.mts）
tests/               # Vitest 单元测试
docs/                # 设计文档与实现计划
screenshots/         # README 界面预览截图
docker-compose.yml   # 应用一键编排（沙箱直连宿主机 Docker，配置读 .env.local）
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
pnpm test           # 运行单元测试
pnpm test:coverage  # 运行单元测试并生成覆盖率报告（coverage/）
pnpm lint           # ESLint 检查
pnpm build          # 生产构建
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
| `DATA_DIR` | 本地驱动模式的用户数据目录（MinIO 模式不使用） | `./data` |
| `DOCKER_HOST` | Docker 守护进程地址 | `tcp://localhost:2375` |
| `STORAGE_DRIVER` | 存储驱动：`local`（本地磁盘）/ `minio`（对象存储） | `local` |
| `MINIO_ENDPOINT` / `MINIO_PORT` | MinIO 地址与端口（`STORAGE_DRIVER=minio` 时必填） | — / `9000` |
| `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` / `MINIO_BUCKET` | MinIO 凭证与桶名（不存在自动创建） | — / — / `simple-agent` |
| `MINIO_USE_SSL` | MinIO 走 HTTPS 时设为 `1` | `0` |
| `SANDBOX_MINIO_ENDPOINT` | 多机部署：沙箱宿主机访问 MinIO 的地址（跨机时必须覆盖） | 复用 `MINIO_ENDPOINT:MINIO_PORT` |

Compose 额外支持：`APP_PORT`（可在项目根目录 `.env.local` 中覆盖，默认 3000）。

## 安全说明

- 用户命令仅通过 dockerode exec 在沙箱容器内执行，不在宿主机运行任何用户内容
- 沙箱容器带内存 / CPU 限制，命令超时与输出截断由后台设置控制
- 生产部署请务必修改默认管理员密码与 `AUTH_SECRET`
