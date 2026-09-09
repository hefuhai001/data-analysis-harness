# 多 Docker 主机调度改造计划（方案二：负载均衡 + 数据库记账）

> 状态：待实施 ｜ 前置：MinIO 对象存储已落地（沙箱文件不依赖本地磁盘）

## 一、目标与最终形态

- 沙箱容器分布在 N 台 Docker 主机上，app 按**实时负载**挑选创建位置；
- 每个项目的容器归属**记在数据库**，机器故障时可精准迁移，不影响其他项目；
- 文件依然全部走 MinIO（已就绪），任何主机上的沙箱都能拉取输入、回传产出；
- 后台可视化管理主机池（增删、启停、健康状态、当前容器数）。

## 二、核心数据流

```mermaid
flowchart TD
    A["对话触发 run_command"] --> B{"projects.docker_host_id<br/>已有归属？"}
    B -->|有| C["用该主机的 dockerode<br/>ensureContainer + 执行"]
    B -->|无（首次/迁移）| D["调度器 pickHost()<br/>逐台查 running 容器数<br/>选最少且 < maxContainers"]
    D --> E["写入 projects.docker_host_id"]
    E --> C
    C -->|主机失联/超时| F["清空归属 → 重新走 D<br/>（MinIO 数据不丢，容器重建）"]
    C --> G["执行命令<br/>前后 mc 同步 MinIO"]
```

**关键设计：归属记录在 `projects` 表**（而不是独立表）——一个项目同时只在一个主机上有容器，一一对应即可；为空 = 从未创建过或待迁移。

## 三、模块拆分

### M1 主机池数据模型

`lib/db/schema.ts` 新增：

```typescript
export const dockerHosts = mysqlTable('docker_hosts', {
  id, name,                                  // 别名，如 "主机A"
  url: varchar(255),                         // 如 tcp://192.168.1.10:2376
  ca / cert / key: text,                     // TLS 三件套（明文 2375 可留空）
  maxContainers: int default 10,             // 容量上限
  enabled: boolean default true,
  createdAt,
});
```

`projects` 表加一列 `dockerHostId: bigint null`（null = 未分配）。`npx drizzle-kit push` 同步。

### M2 dockerode 连接池 `lib/docker-pool.ts`

- `getDocker(host: DockerHostRow): Docker`——按主机 URL + TLS 证书创建实例，模块级 Map 缓存；
- `listEnabledHosts()`——查表返回启用主机；
- `countSandboxes(host): number`——`docker.listContainers({filters: {label: ['simple-agent=sandbox']}})` 统计运行数；
- `isAlive(host): boolean`——`docker.ping()`，带 3s 超时（调度时剔除失联主机）。

旧的全局 `getDocker()`（`DOCKER_HOST` 单机模式）保留为兜底：**主机池表为空时回退现状**，保证零配置机器不炸。

### M3 调度器（并入 docker-pool.ts）

```typescript
async function pickHost(): Promise<DockerHostRow | null> {
  // 1. listEnabledHosts + isAlive 过滤
  // 2. 并行 countSandboxes
  // 3. 选 running 数 < maxContainers 中最小者；全满/全失联 → null
}
```

### M4 `sandbox.ts` 多主机化（主体改造）

- `SandboxCtx` 不变；内部新增 `resolveDocker(ctx)`：
  1. 读 `projects.docker_host_id`；
  2. 有 → 取对应实例（主机 disabled/失联 → 进入迁移流程）；
  3. 无 → `pickHost()` → 写回 `projects.docker_host_id`；
- `ensureContainer / runCommand / writeSkillFiles / removeSandbox` 全部改用 resolveDocker 返回的实例；
- **故障迁移**：执行 docker API 时捕获连接类错误（ECONNREFUSED/超时）→ 清空 `docker_host_id` → 重新调度 → 新主机上重建容器再执行（MinIO 里的文件不受影响）；单次请求最多迁移 1 次，防止雪崩；
- 空闲回收器 `startIdleReaper`：改为遍历所有启用主机逐台查询带 label 的容器（`lastUsed` 记录加主机维度）。

### M5 后台管理页 `/admin/hosts`

- 列表：名称、URL、运行容器数/上限、是否存活（实时 ping）、启停、删除；
- 新增/编辑表单：name、url、TLS 三件套（textarea，可空）、maxContainers；
- API：`/api/admin/hosts`（GET/POST）+ `[id]`（PATCH/DELETE），鉴权复用 `requireAdmin`；
- 导航加一项。

### M6 测试与迁移脚本

- `tests/docker-pool.test.ts`：调度策略单测（mock dockerode——满载跳过、失联剔除、全满返回 null）、归属迁移逻辑；
- 迁移兼容：现存的 `agent-sandbox-*` 容器不带主机归属——首次执行时 `docker_host_id` 为空会触发一次 pickHost，新容器名与旧容器同名可能冲突 → 部署时清理一次旧容器（提供命令）。

### M7 运维配套（文档 + 检查清单）

- 每台沙箱主机的前置条件：Docker API 暴露（推荐 TLS 2376）、`agent-sandbox:latest` 镜像就绪、能访问 MinIO（`mc` 从容器内连通）、`dataBinds` 无挂载（MinIO 模式天然满足）；
- README 新增「多机部署」章节。

## 四、实施顺序与依赖

M1 → M2/M3（并行）→ M4 → M5 → M6 → M7。M4 是大头（sandbox.ts 现有函数签名重构），但所有改动集中在这一个文件 + docker-pool。

## 五、明确不做（本期边界）

- 不做容器跨机热迁移（机器挂了 = 容器重建，文件靠 MinIO 恢复）；
- 不做动态扩缩容/自动注册主机（主机手工在后台维护）；
- 不做跨主机镜像自动分发（镜像手动构建或后续接 registry）。

## 六、待确认参数

1. 各台沙箱主机用明文 2375 还是 TLS 2376？
2. 单机容量上限（maxContainers）默认 10 是否合适？
