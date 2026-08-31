// Docker 沙箱模块：为每个用户管理常驻容器，执行 shell 命令（含超时与输出截断），并定时回收空闲容器
import Docker from 'dockerode';
import path from 'node:path';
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
const containerName = (userId: number) => `agent-sandbox-${userId}`;

function dataDir(userId: number): string {
  const p = path.resolve(process.env.DATA_DIR ?? './data', String(userId));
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

const lastUsed = new Map<number, number>();
/** 每用户命令串行队列 */
const queues = new Map<number, Promise<unknown>>();
function enqueue<T>(userId: number, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(userId) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(userId, next.catch(() => {}));
  return next;
}

async function ensureContainer(userId: number) {
  const name = containerName(userId);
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
          Binds: [`${dataDir(userId)}:/data:rw`],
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
  return container;
}

export interface CommandResult { output: string; exitCode: number; timedOut: boolean; }

export async function runCommand(userId: number, command: string, timeoutSeconds?: number): Promise<CommandResult> {
  return enqueue(userId, async () => {
    const timeout = (timeoutSeconds ?? Number(await getSetting('commandTimeoutSeconds'))) * 1000;
    const container = await ensureContainer(userId);
    lastUsed.set(userId, Date.now());
    const exec = await container.exec({
      Cmd: ['sh', '-c', command],
      AttachStdout: true, AttachStderr: true, WorkingDir: '/data',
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
    return { output: capture.text().trimEnd(), exitCode: inspect.ExitCode ?? 0, timedOut };
  });
}

let reaperStarted = false;
export function startIdleReaper() {
  if (reaperStarted) return;
  reaperStarted = true;
  setInterval(async () => {
    try {
      const minutes = Number(await getSetting('containerIdleStopMinutes'));
      const cutoff = Date.now() - minutes * 60_000;
      for (const [userId, ts] of lastUsed) {
        if (ts < cutoff) {
          try { await docker.getContainer(containerName(userId)).stop(); lastUsed.delete(userId); } catch { /* 已停止或消失 */ }
        }
      }
    } catch (e) {
      console.error('[sandbox-reaper]', e);
    }
  }, 60_000).unref();
}
