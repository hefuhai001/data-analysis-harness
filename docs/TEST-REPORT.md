# 单元测试报告

- 报告日期：2026-11-15
- 测试框架：Vitest 4.1.11 + @vitest/coverage-v8（V8 覆盖率）
- 运行环境：Node.js，`environment: node`
- 命令：`pnpm test`（功能验证）、`pnpm test:coverage`（覆盖率）

## 一、总体结果

| 指标 | 结果 |
| --- | --- |
| 测试文件 | 16 个，全部通过 |
| 测试用例 | 152 个，全部通过（0 失败、0 跳过） |
| 执行耗时 | 约 1.33s |
| 语句覆盖率 | 92.98% |
| 分支覆盖率 | 83.92% |
| 函数覆盖率 | 92.80% |
| 行覆盖率 | 94.73% |

覆盖率阈值为 60%（lines/functions/statements/branches），本次运行全部达标。

## 二、用例分布

| 测试文件 | 用例数 | 覆盖模块 |
| --- | --- | --- |
| `tests/auth.test.ts` | 15 | `lib/auth.ts`、`lib/admin.ts` |
| `tests/sandbox-docker.test.ts` | 14 | `lib/sandbox.ts`（容器生命周期层） |
| `tests/skills.test.ts` | 13 | `lib/skills.ts` |
| `tests/billing.test.ts` | 13 | `lib/billing.ts` |
| `tests/plan.test.ts` | 11 | `lib/tools/plan.ts` |
| `tests/tools.test.ts` | 10 | `lib/tools/use-skill.ts`、`lib/tools/tavily-search.ts` |
| `tests/agent.test.ts` | 10 | `lib/agent.ts` |
| `tests/projects.test.ts` | 10 | `lib/projects.ts` |
| `tests/pagination.test.ts` | 9 | `lib/pagination.ts` |
| `tests/sandbox.test.ts` | 9 | `lib/sandbox.ts`（输出截断、Docker 连接） |
| `tests/storage.test.ts` | 8 | `lib/storage.ts`（本地驱动） |
| `tests/storage-minio.test.ts` | 8 | `lib/storage.ts`（MinIO 驱动） |
| `tests/settings.test.ts` | 8 | `lib/settings.ts` |
| `tests/resources.test.ts` | 7 | `lib/resources.ts` |
| `tests/epay.test.ts` | 4 | `lib/epay.ts` |
| `tests/run-command.test.ts` | 3 | `lib/tools/run-command.ts` |

## 三、模块覆盖率明细

| 模块 | 语句 | 分支 | 函数 | 行 |
| --- | --- | --- | --- | --- |
| `lib/admin.ts` | 100 | 100 | 100 | 100 |
| `lib/billing.ts` | 100 | 100 | 100 | 100 |
| `lib/epay.ts` | 100 | 100 | 100 | 100 |
| `lib/pagination.ts` | 100 | 100 | 100 | 100 |
| `lib/projects.ts` | 100 | 100 | 100 | 100 |
| `lib/resources.ts` | 100 | 100 | 100 | 100 |
| `lib/settings.ts` | 100 | 100 | 100 | 100 |
| `lib/skills.ts` | 100 | 88.88 | 100 | 100 |
| `lib/tools/run-command.ts` | 100 | 100 | 100 | 100 |
| `lib/tools/tavily-search.ts` | 100 | 100 | 100 | 100 |
| `lib/tools/plan.ts` | 100 | 96.87 | 100 | 100 |
| `lib/tools/use-skill.ts` | 100 | 90 | 100 | 100 |
| `lib/storage.ts` | 98 | 74.41 | 92.3 | 100 |
| `lib/auth.ts` | 96.42 | 76.47 | 88.88 | 96 |
| `lib/agent.ts` | 92.3 | 90.9 | 88.88 | 90.9 |
| `lib/sandbox.ts` | 83.33 | 71.96 | 83.78 | 87.11 |

## 四、本次补充内容

新增测试文件 9 个、扩充既有测试 6 个，重点覆盖此前缺失的模块：

1. **认证与会话**：密码哈希、JWT 会话签发/校验/注销、`Secure` Cookie 判定（协议头与 `AUTH_COOKIE_SECURE` 覆盖）、禁用用户拦截、管理员权限校验。
2. **计划状态机**：按 id/序号/标题多维定位步骤、完成后自动推进下一步、失败计数与全部完成判定。
3. **项目模块**：默认项目自动创建与历史会话迁移、名称 128 字符截断、归属校验、删除时联动清理会话/消息/沙箱/磁盘文件。
4. **工具层**：`use_skill` 脚本下发成功/失败分支、`tavily_search` 未配置 key、结果截断、HTTP 错误与空结果分支、`run_command` 超时标记。
5. **沙箱**：容器复用/创建/启动、命令串行化、MinIO 模式 `ExtraHosts`、脚本 base64 下发与非法文件名校验、信息查询与销毁。
6. **存储**：本地与 MinIO 双驱动的读写删、前缀列举排序、MinIO 缺配置报错；并 mock 客户端验证 bucket 自动创建与批量删除。
7. **计费**：事务内扣款、余额不足抛 `InsufficientBalanceError`、零费用不开启事务、明细写入。
8. **代理**：系统提示词内容、Skill 清单注入、模型选取优先级（用户偏好 → 管理员默认 → 首个启用）。

## 五、已知缺口

- `lib/sandbox.ts` 分支覆盖率 71.96%：超时终止、Docker 守护进程异常重试等路径依赖真实容器环境，仅在集成测试中覆盖。
- `lib/storage.ts` 分支 74.41%：MinIO 流式读取的具体错误分支（非 `NoSuchKey`）难以稳定构造。
- `lib/auth.ts` 未覆盖第 20 行：`AUTH_COOKIE_SECURE` 非法值回退分支。

## 六、复现方式

```bash
pnpm install
pnpm test            # 功能用例
pnpm test:coverage   # 覆盖率 + HTML 报告（coverage/index.html）
```
