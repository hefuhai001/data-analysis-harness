# 网页版数据分析 Agent 平台设计文档

日期：2026-08-31
状态：已与用户确认

## 1. 背景与目标

在现有 Next.js 空项目（simple-agent）上实现一个最小化的网页版 Agent 平台，模仿 Claude Code 的 Agent 派发模式，面向大数据分析场景：

- 主代理通过 tool use 派发子代理完成任务
- 子代理可在 Docker 沙箱容器中执行命令运行代码
- 后台可管理模型（OpenAI 兼容 API）并一键切换全局默认模型
- 用户按 token 计费，余额不足不可用，支持易支付在线充值

## 2. 技术栈与总体架构

单 Next.js 应用（App Router，全部 Node runtime），方案 A（已确认）：

- **AI SDK**：`ai` + `@ai-sdk/openai-compatible`，主代理用 `streamText` + `stopWhen: stepCountIs(N)` 跑多步工具循环，SSE 流式返回
- **ORM**：`drizzle-orm` + `mysql2`，连接用户本机 MySQL
- **认证**：`bcryptjs` 密码哈希 + `jose` 签发的 JWT 放 httpOnly cookie session
- **Docker**：`dockerode` 管理沙箱容器（create/start/exec/stop）
- **搜索**：Tavily API（key 由后台配置）
- **支付**：易支付（彩虹易支付）MD5 签名对接
- **前端**：React 19 + Tailwind 4，聊天页用 AI SDK 的 `useChat` 渲染流式消息

## 3. 数据模型（MySQL / Drizzle）

| 表 | 字段 |
|---|---|
| `users` | id, email(唯一), password_hash, balance DECIMAL(12,4), role ENUM(user/admin), disabled BOOL, created_at |
| `models` | id, name, display_name, base_url, api_key, input_price DECIMAL（元/百万输入token）, output_price DECIMAL（元/百万输出token）, enabled BOOL, created_at |
| `settings` | key VARCHAR 主键, value TEXT（JSON 或纯文本） |
| `conversations` | id, user_id, title, created_at |
| `messages` | id, conversation_id, role, parts JSON（AI SDK message parts，含工具调用/子代理卡片）, created_at |
| `usage_records` | id, user_id, conversation_id, model_id, input_tokens INT, output_tokens INT, cost DECIMAL(12,6), created_at |
| `orders` | id, user_id, out_trade_no(唯一), amount DECIMAL(10,2), status ENUM(pending/paid/failed), channel, paid_at, created_at |

`settings` 初始键：`defaultModelId`、`tavilyApiKey`、`epayGateway`、`epayPid`、`epayKey`、`containerIdleStopMinutes`(默认10)、`commandTimeoutSeconds`(默认60)、`uploadLimitMb`(默认50)、`maxSubagentsPerMessage`(默认10)。

初始 admin 通过环境变量 seed：`ADMIN_EMAIL`、`ADMIN_PASSWORD`（首次启动时若 users 表为空则创建）。

## 4. Agent 循环与工具

### 主代理
- system prompt：说明自己是数据分析助手，可用工具及使用时机
- 工具：
  - `task`：派发子代理。参数：`description`（给用户看的任务摘要）、`prompt`（给子代理的完整任务指令）。实现：内部新建一轮 AI SDK 调用，独立 system prompt + 子代理工具集，`stopWhen: stepCountIs(15)`，最终结果摘要作为 tool result 返回主代理。子代理不能再派发（深度固定 1）。每次主代理消息最多派发 `maxSubagentsPerMessage` 个。
- 模型：全局统一，取 `settings.defaultModelId` 对应的启用模型。

### 子代理
- system prompt：专注执行单一任务、汇报结果的助手
- 工具：`run_command`、`tavily_search`
- 无 `task` 工具，不可递归派发

### 工具实现
- `run_command(command, timeoutSeconds?)`：在该用户沙箱容器内 `sh -c` 执行；单命令超时默认 `commandTimeoutSeconds`；超时/输出截断（保留头尾各 4000 字符，中间标注省略）；返回 stdout+stderr 合并文本与退出码
- `tavily_search(query)`：调 Tavily REST API，返回标题/URL/摘要列表；key 未配置时返回友好提示而非抛错
- 同一用户的容器命令走**串行队列**（Promise chain），主/子代理并发调用时排队执行，避免并发写坏容器状态

## 5. Docker 沙箱

- **镜像**：自定义镜像 `agent-sandbox:latest`，基于 alpine，预装 python3、py3-pip、pandas、numpy、pyarrow；apk 用阿里云镜像源、pip 用清华 PyPI 镜像源（Dockerfile 随项目提供，另附 build 脚本）
- **容器**：每用户一个，命名 `agent-sandbox-<userId>`；首次执行命令时不存在则创建（带内存 2G / CPU 1 核限制，有网络），存在但 stopped 则 start
- **空闲回收**：容器带 last-used 时间戳（内存 Map 记录），后台定时器检查空闲超过 `containerIdleStopMinutes` 则 `docker stop`（不删除，保留状态）
- **数据卷**：宿主机 `./data/<userId>/` 挂载为容器内 `/data`，agent 通过 shell 读写
- **路径安全**：仅通过 dockerode exec 在容器内执行命令，不在宿主机执行任何用户内容；容器资源限制兜底

## 6. 计费流程

1. 请求前检查：用户未禁用且 `balance > 0`，否则拒绝并提示充值
2. 每轮 LLM 调用（主代理每步、子代理整体）从 AI SDK response 拿 `usage`（prompt/completion tokens）
3. `费用 = input_tokens/1e6 × input_price + output_tokens/1e6 × output_price`
4. 原子扣减：`UPDATE users SET balance = balance - ? WHERE id = ? AND balance >= ?`；影响行数 0 → 余额不足：中断 agent 循环，向用户返回「余额不足，请充值」提示；已保存的对话保留
5. 每次扣减同步写一条 `usage_records`
6. 主/子代理共用同一模型与单价

## 7. 充值流程（易支付）

1. 用户在账单页选预设档位金额 → 创建 `order(pending)`，生成唯一 `out_trade_no`
2. 按彩虹易支付协议（MD5 签名，参数名 ASCII 排序拼接 + key）构造跳转 URL，浏览器跳到网关支付
3. 异步 `notify` 回调（`/api/pay/notify`）：验签 → 校验订单存在且金额一致 → 幂等处理（status 已是 paid 则直接返回 success）→ 事务内：订单置 paid、记录 paid_at、用户余额原子增加
4. 回调返回 `"success"` 纯文本；验签失败返回 fail 且不改动数据
5. 前端支付后轮询 `/api/pay/status?outTradeNo=` 刷新余额

## 8. 认证与权限

- 注册：邮箱 + 密码（bcryptjs 哈希），普通用户 role=user
- 登录：校验后签发 JWT（jose，HS256，7 天有效）放 httpOnly + SameSite=Lax cookie
- 所有 API 路由中间层校验 session；`/admin/**` 额外校验 role=admin
- Rate：登录/注册接口做简单内存级限流防爆破

## 9. 页面结构

| 路由 | 内容 |
|---|---|
| `/login` `/register` | 邮箱密码注册登录 |
| `/` | 聊天页：左侧会话列表（新建/切换/删除），右侧消息流；工具调用折叠展示；子代理以卡片形式显示（任务描述、内部命令执行过程、结果摘要）；顶部显示当前模型与余额；支持拖拽/点选上传数据文件（→ `/data`），上传大小受 `uploadLimitMb` 限制 |
| `/billing` | 余额、充值档位（跳易支付）、用量明细（usage_records 分页）、订单列表 |
| `/admin/models` | 模型 CRUD：名称、baseURL、key、输入/输出单价、启用开关、设为默认 |
| `/admin/settings` | Tavily key、易支付网关/pid/key、容器配置（空闲时间、命令超时、上传限制、子代理数量上限） |
| `/admin/users` | 用户列表、余额调整、禁用/启用 |
| `/admin/orders` | 订单列表与状态 |

## 10. 错误处理

- 未配置默认模型或默认模型被禁用：聊天请求直接返回明确提示「管理员尚未配置可用模型」
- 模型 API 报错：错误信息透传展示（脱敏 api_key），消息保留已生成部分
- 余额不足：中断循环并明确提示
- 容器不存在/启动失败：返回可读错误，提示管理员检查 Docker
- Tavily 未配置：工具返回提示文本，agent 可继续其他路径
- 易支付验签失败：拒绝处理并记录日志
- Docker 不可用（本机未启动）：聊天仍可用（仅派发/搜索），`run_command` 报错

## 11. 测试策略

- 单测（vitest）：
  - 计费：原子扣减 SQL（含并发）、费用计算精度（DECIMAL）
  - 易支付：签名生成与验签、回调幂等、金额校验
  - `run_command`：超时中断、输出截断、串行队列
  - 认证：JWT 签发/校验、admin 权限拦截
- Agent 循环：用 AI SDK 的 MockProvider（模拟 tool calls）验证派发与计费触发
- 手工验收清单：注册→充值（易支付沙箱/模拟回调）→上传 CSV→对话派发子代理→容器内跑 pandas→余额扣减正确

## 12. 非目标（本期不做）

- 在线支付多渠道（仅易支付）
- 用户自选模型、主/子代理分别配模型
- 容器编排/多机调度、K8s
- 对话分享、多人协作
- Spark/Hadoop 等分布式栈

## 13. 实施注意事项

- 本项目 Next.js 为 16.3.3，与常见版本有 breaking changes，实施前必须阅读 `node_modules/next/dist/docs/` 内相关文档（路由、route handlers、session/cookies 等），以文档为准
- 包管理器用 pnpm
