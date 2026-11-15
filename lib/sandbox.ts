/**
 * 作用：为「用户+项目」管理常驻 Docker 沙箱，串行执行命令（含超时与输出截断），
 *       并下发 skill 脚本、销毁容器、定时回收空闲容器。
 * 位置：lib/tools/run-command.ts、use-skill.ts、lib/projects.ts、instrumentation.ts。
 * 输入：SandboxCtx { userId, projectId } 与命令、超时秒数、脚本字典。
 * 输出：runCommand→CommandResult { output, exitCode, timedOut }；writeSkillFiles→容器内目录；removeSandbox→void。
 */
import Docker from 'dockerode';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { Writable } from 'node:stream';
import { getSetting } from '@/lib/settings';

export function getDocker(): Docker {
  const host = process.env.DOCKER_HOST;
  if (!host) return new Docker();
  // 支持 tcp://host:port 形式
  const m = host.match(/^tcp:\/\/([^:]+):(\d+)$/);
  if (m) return new Docker({ host: m[1], port: Number(m[2]) });
  return new Docker();
}

const docker = getDocker();
const IMAGE = 'agent-sandbox:latest';

/** 沙箱上下文：每个用户项目一个容器 */
export interface SandboxCtx {
  userId: number;
  projectId: number;
}

const ctxKey = (ctx: SandboxCtx) => `u${ctx.userId}-p${ctx.projectId}`;
const containerName = (ctx: SandboxCtx) => `agent-sandbox-${ctxKey(ctx)}`;

/** 本地驱动下项目的 bind 源目录（key 布局与存储驱动一致：DATA_DIR/u{uid}/p{pid}） */
function dataDir(ctx: SandboxCtx): string {
  const p = path.resolve(process.env.DATA_DIR ?? './data', `u${ctx.userId}`, `p${ctx.projectId}`);
  // dockerd 运行在 WSL 内：Windows 侧路径需转换为 /mnt/<drive> 形式才能 bind
  if (process.platform === 'win32') {
    const m = p.match(/^([A-Za-z]):[\\/](.*)$/);
    if (m) return `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, '/')}`;
  }
  return p;
}

export interface OutputCapture {
  write(chunk: Buffer | string): void;
  text(): string;
}

/** 流式收集输出：只保留头尾，避免长时间运行命令时内存无界增长 */
export function createOutputCapture(keep = 4000): OutputCapture {
  const LIMIT = keep * 2 + 100;
  let raw = ''; // 未超限时为完整输出；超限后停止追加，仅作为头部来源
  let tail = ''; // 滑动窗口，始终维护最近 keep 个字符
  let total = 0;
  return {
    write(chunk) {
      const s = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      total += s.length;
      if (raw.length < LIMIT) raw += s;
      tail = (tail + s).slice(-keep);
    },
    text() {
      if (total <= LIMIT) return raw;
      const omitted = total - keep * 2;
      return `${raw.slice(0, keep)}\n...[中间省略 ${omitted} 字符]...\n${tail}`;
    },
  };
}

export function headTail(output: string, keep = 4000): string {
  const capture = createOutputCapture(keep);
  capture.write(output);
  return capture.text();
}

const lastUsed = new Map<string, number>();
/** 每项目命令串行队列 */
const queues = new Map<string, Promise<unknown>>();
function enqueue<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(key, next.catch(() => {}));
  return next;
}

/**
 * 沙箱 /data 挂载配置：
 * - MinIO 驱动：无挂载。MinIO 是唯一数据源，/data 为沙箱内临时工作区，
 *   runCommand 前后经 mc 与 MinIO 同步（输入拉取 / 产出回传）
 * - 本地驱动 + SANDBOX_VOLUME（compose 部署场景）：与 app 容器共享 named volume，
 *   工作目录 /data/<userId>/<projectId>（与文件接口目录约定对齐）
 * - 本地驱动（本地 pnpm dev）：bind DATA_DIR/u{uid}/p{pid}
 *   （Windows/WSL 场景自动转换为 /mnt/<drive> 形式），工作目录 /data
 */
function dataBinds(ctx: SandboxCtx): string[] {
  if (process.env.STORAGE_DRIVER === 'minio') return [];
  const vol = process.env.SANDBOX_VOLUME;
  if (vol) return [`${vol}:/data:rw`];
  return [`${dataDir(ctx)}:/data:rw`];
}

/** 沙箱内项目数据目录（runCommand 工作目录与同步钩子的目标） */
function projectMountDir(ctx: SandboxCtx): string {
  if (process.env.STORAGE_DRIVER === 'minio') return '/data';
  return process.env.SANDBOX_VOLUME ? `/data/${ctx.userId}/${ctx.projectId}` : '/data';
}

async function execIn(container: Docker.Container, cmd: string, timeoutSeconds?: number): Promise<void> {
  await execInWithOutput(container, cmd, timeoutSeconds);
}

/** 执行命令并返回 exitCode 与输出（用于同步钩子的失败诊断） */
async function execInWithOutput(container: Docker.Container, cmd: string, timeoutSeconds?: number): Promise<CommandResult> {
  const exec = await container.exec({ Cmd: ['sh', '-c', cmd], AttachStdout: true, AttachStderr: true });
  const stream = await exec.start({ hijack: true, stdin: false });
  const capture = createOutputCapture(2000);
  const timer = timeoutSeconds ? setTimeout(() => stream.destroy(), timeoutSeconds * 1000) : null;
  try {
    await new Promise<void>((resolve, reject) => {
      const sink = () => new Writable({
        write(chunk: Buffer, _encoding, callback) { capture.write(chunk); callback(); },
      });
      docker.modem.demuxStream(stream, sink(), sink());
      stream.on('end', resolve);
      stream.on('close', resolve);
      stream.on('error', reject);
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
  const inspect = await exec.inspect();
  return { output: capture.text().trimEnd(), exitCode: inspect.ExitCode ?? 0, timedOut: false };
}

/**
 * MinIO 同步配置（SANDBOX_MINIO_* 供多机部署时覆盖，默认与 app 同源）：
 * 返回 null 表示未启用（STORAGE_DRIVER 非 minio 或配置缺失），跳过同步钩子。
 * 注意 endpoint 是给沙箱容器用的：localhost/127.0.0.1 在容器内指向容器自身，
 * 统一改写为 host.docker.internal（配合 ExtraHosts host-gateway 指向宿主机）。
 */
function sandboxSyncConf(): { mcHost: string; bucket: string } | null {
  if (process.env.STORAGE_DRIVER !== 'minio' || !process.env.MINIO_ENDPOINT) return null;
  const rawEp = process.env.SANDBOX_MINIO_ENDPOINT
    ?? `${process.env.MINIO_ENDPOINT}:${process.env.MINIO_PORT || 9000}`;
  // 沙箱容器内 localhost 指向容器自身，统一改写为 host.docker.internal
  const ep = rawEp.replace(/\b(localhost|127\.0\.0\.1)\b/g, 'host.docker.internal');
  // mc 的 MC_HOST_* 不做百分号解码，密钥必须以原始字符写入（S3 密钥不含 '/'，Go 按最后一个 @ 分隔 userinfo）
  const user = process.env.MINIO_ROOT_USER ?? '';
  const pass = process.env.MINIO_ROOT_PASSWORD ?? '';
  if (!user || !pass) return null;
  const scheme = process.env.MINIO_USE_SSL === '1' ? 'https' : 'http';
  return { mcHost: `${scheme}://${user}:${pass}@${ep}`, bucket: process.env.MINIO_BUCKET || 'simple-agent' };
}

/**
 * 沙箱容器创建时的 host 映射（容器可能跑在与 MinIO 不同网络的宿主机上）。
 * 注意：MC_HOST_sa 不放在容器 Env 里（容器复用时 Env 不会更新），
 * 而是由同步命令内联传入，配置改动即时生效。
 */
function sandboxMinioHosts(): string[] {
  return sandboxSyncConf() ? ['host.docker.internal:host-gateway'] : [];
}

/** 内联环境变量前缀：mc 通过 MC_HOST_<别名> 免配置访问远端 */
function mcEnvPrefix(conf: { mcHost: string }): string {
  const v = conf.mcHost.replace(/'/g, `'\\''`);
  return `MC_HOST_sa='${v}'`;
}

async function ensureContainer(ctx: SandboxCtx) {
  const name = containerName(ctx);
  // 本地 bind 模式：预先创建宿主机侧目录。WSL dockerd 对 /mnt/c 上不存在的 bind 源
  // 自动 mkdir 时会报 "file exists" 的假错误导致挂载损坏，必须提前建好
  if (process.env.STORAGE_DRIVER !== 'minio' && !process.env.SANDBOX_VOLUME) {
    await mkdir(dataDir(ctx), { recursive: true });
  }
  const containers = await docker.listContainers({ all: true });
  const found = containers.find((x) => x.Names.includes(`/${name}`));
  let container: Docker.Container;
  if (found) {
    container = docker.getContainer(found.Id);
  } else {
    try {
      container = await docker.createContainer({
        Image: IMAGE,
        name,
        // 镜像默认 CMD 是 ["sh"]，无 TTY 会立即退出；用 sleep 常驻以便 exec
        Cmd: ['sleep', 'infinity'],
        Labels: { 'simple-agent': 'sandbox' },
        HostConfig: {
          Memory: 2 * 1024 * 1024 * 1024,
          NanoCpus: 1e9,
          Binds: dataBinds(ctx),
          ExtraHosts: sandboxMinioHosts(),
        },
        WorkingDir: '/data',
      });
    } catch (e) {
      // 可能与并发创建冲突：按名再查一次
      const retry = (await docker.listContainers({ all: true })).find((x) => x.Names.includes(`/${name}`));
      if (!retry) throw e;
      container = docker.getContainer(retry.Id);
    }
  }
  const info = await container.inspect();
  if (!info.State.Running) await container.start();
  // 共享卷模式：确保项目目录存在（工作目录与文件接口对齐）
  if (process.env.STORAGE_DRIVER !== 'minio' && process.env.SANDBOX_VOLUME) {
    await execIn(container, `mkdir -p '${projectMountDir(ctx)}'`);
  }
  return container;
}

/** 删除项目时调用：停止并移除该项目的沙箱容器 */
export async function removeSandbox(ctx: SandboxCtx) {
  const key = ctxKey(ctx);
  const prev = queues.get(key) ?? Promise.resolve();
  queues.set(key, prev.then(async () => {
    try { await docker.getContainer(containerName(ctx)).stop(); } catch { /* 已停止 */ }
    try { await docker.getContainer(containerName(ctx)).remove(); } catch { /* 已消失 */ }
    lastUsed.delete(key);
  }));
  return queues.get(key);
}

export interface CommandResult { output: string; exitCode: number; timedOut: boolean; }

export async function runCommand(ctx: SandboxCtx, command: string, timeoutSeconds?: number): Promise<CommandResult> {
  const key = ctxKey(ctx);
  return enqueue(key, async () => {
    const timeout = (timeoutSeconds ?? Number(await getSetting('commandTimeoutSeconds'))) * 1000;
    const container = await ensureContainer(ctx);
    lastUsed.set(key, Date.now());
    const sync = sandboxSyncConf();
    const syncKey = `u${ctx.userId}/p${ctx.projectId}`;
    // 前置同步：拉取 MinIO 上的项目文件到沙箱（多机部署时输入文件不在本机；
    // bind 模式下 ./data 也可能为空，同样从 MinIO 拉取）
    const mountDir = projectMountDir(ctx);
    let syncWarn = '';
    if (sync) {
      const envPrefix = mcEnvPrefix(sync);
      try {
        const r = await execInWithOutput(container, `${envPrefix} mc mirror --overwrite --exclude '.skills/**' sa/${sync.bucket}/${syncKey} '${mountDir}'`, 60);
        if (r.exitCode !== 0) syncWarn = `[sync-in 失败 exit=${r.exitCode}] ${r.output}\n`;
      } catch (e) {
        syncWarn = `[sync-in 异常] ${e instanceof Error ? e.message : e}\n`;
        console.error('[sandbox-sync-in]', e);
      }
    }
    const exec = await container.exec({
      Cmd: ['sh', '-c', command],
      AttachStdout: true, AttachStderr: true,
      // 工作目录为项目数据目录（与文件接口 /api/files/<projectId>/ 的目录约定对齐）
      WorkingDir: mountDir,
    });
    const stream = await exec.start({ hijack: true, stdin: false });
    const capture = createOutputCapture();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; stream.destroy(); }, timeout);
    try {
      await new Promise<void>((resolve, reject) => {
        const sink = () => new Writable({
          write(chunk: Buffer, _encoding, callback) {
            capture.write(chunk);
            callback();
          },
        });
        docker.modem.demuxStream(stream, sink(), sink());
        stream.on('end', resolve);
        // 超时 destroy() 只触发 close 不触发 end，需同时监听，否则队列会挂死
        stream.on('close', resolve);
        stream.on('error', reject);
      });
    } finally {
      clearTimeout(timer);
    }
    const inspect = await exec.inspect();
    const result: CommandResult = {
      output: syncWarn + capture.text().trimEnd(),
      exitCode: inspect.ExitCode ?? 0,
      timedOut,
    };
    // 后置同步：命令成功完成后把产出（图表/CSV 等）回传 MinIO
    if (sync && result.exitCode === 0 && !result.timedOut) {
      try {
        await execIn(container, `${mcEnvPrefix(sync)} mc mirror --overwrite --exclude '.skills/**' '${mountDir}' sa/${sync.bucket}/${syncKey}`, 120);
      } catch (e) {
        console.error('[sandbox-sync-out]', e);
      }
    }
    return result;
  });
}

/** 将 skill 脚本写入用户沙箱容器 /data/.skills/<name>/（base64 传输避免转义问题），返回容器内目录路径 */
export async function writeSkillFiles(ctx: SandboxCtx, skillName: string, scripts: Record<string, string>): Promise<string> {
  const dir = `/data/.skills/${skillName}`;
  const files = Object.entries(scripts ?? {});
  if (files.length === 0) return dir;
  const cmds = [`mkdir -p '${dir}'`];
  for (const [file, content] of files) {
    // 文件名只允许字母数字/连字符/下划线/点，防止路径穿越
    if (!/^[\w.-]+$/.test(file) || file.includes('..')) throw new Error(`非法的脚本文件名：${file}`);
    const b64 = Buffer.from(content, 'utf8').toString('base64');
    cmds.push(`echo '${b64}' | base64 -d > '${dir}/${file}'`);
  }
  const r = await runCommand(ctx, cmds.join(' && '), 30);
  if (r.exitCode !== 0) throw new Error(`skill 脚本写入失败：${r.output}`);
  return dir;
}

export interface SandboxInfo {
  exists: boolean;
  running: boolean;
  id?: string;
  name?: string;
  image?: string;
  status?: string;
  createdAt?: string;
  startedAt?: string;
  memoryLimitBytes?: number;
  cpuLimit?: number;
  dataBind?: string;
  error?: string;
}

/** 查询项目沙箱容器的基本信息（不存在时 exists=false，不自动创建容器） */
export async function getSandboxInfo(ctx: SandboxCtx): Promise<SandboxInfo> {
  try {
    const name = containerName(ctx);
    const containers = await docker.listContainers({ all: true });
    const found = containers.find((x) => x.Names.includes(`/${name}`));
    if (!found) return { exists: false, running: false };
    const info = await docker.getContainer(found.Id).inspect();
    return {
      exists: true,
      running: Boolean(info.State.Running),
      id: info.Id.slice(0, 12),
      name,
      image: info.Config.Image,
      status: info.State.Status,
      createdAt: info.Created,
      startedAt: info.State.StartedAt,
      memoryLimitBytes: info.HostConfig.Memory,
      cpuLimit: info.HostConfig.NanoCpus,
      dataBind: info.HostConfig.Binds?.[0],
    };
  } catch (e) {
    return { exists: false, running: false, error: e instanceof Error ? e.message : String(e) };
  }
}

let reaperStarted = false;
export function startIdleReaper() {
  if (reaperStarted) return;
  reaperStarted = true;
  setInterval(async () => {
    try {
      const minutes = Number(await getSetting('containerIdleStopMinutes'));
      const cutoff = Date.now() - minutes * 60_000;
      // 遍历所有带 simple-agent 标签的沙箱容器（而非仅内存中记录的），
      // 内存 lastUsed 在应用重启后会丢失，未被记录的容器以容器创建时间兜底判断空闲
      const containers = await docker.listContainers({
        all: true,
        filters: { label: ['simple-agent=sandbox'] },
      });
      for (const c of containers) {
        const name = c.Names[0]?.slice(1) ?? '';
        const m = name.match(/^agent-sandbox-u(\d+)-p(\d+)$/);
        if (!m) continue;
        const key = `u${m[1]}-p${m[2]}`;
        const ts = lastUsed.get(key);
        // 有使用记录按最后使用时间判断；无记录（应用重启后）按容器创建时间兜底
        const idleSince = ts ?? new Date(c.Created * 1000).getTime();
        if (idleSince < cutoff) {
          lastUsed.delete(key);
          try { await docker.getContainer(c.Id).stop(); } catch { /* 已停止或消失 */ }
        }
      }
    } catch (e) {
      console.error('[sandbox-reaper]', e);
    }
  }, 60_000).unref();
}
