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

export function headTail(output: string, keep = 4000): string {
  if (output.length <= keep * 2 + 100) return output;
  const omitted = output.length - keep * 2;
  return `${output.slice(0, keep)}\n...[中间省略 ${omitted} 字符]...\n${output.slice(-keep)}`;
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
  let c = containers.find((x) => x.Names.includes(`/${name}`));
  if (!c) {
    await docker.createContainer({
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
    c = (await docker.listContainers({ all: true })).find((x) => x.Names.includes(`/${name}`))!;
  }
  const container = docker.getContainer(c.Id);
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
    let output = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; stream.destroy(); }, timeout);
    try {
      await new Promise<void>((resolve, reject) => {
        const sink = () => new Writable({
          write(chunk: Buffer, _encoding, callback) {
            output += chunk.toString('utf8');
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
    return { output: headTail(output.trimEnd()), exitCode: inspect.ExitCode ?? 0, timedOut };
  });
}

let reaperStarted = false;
export function startIdleReaper() {
  if (reaperStarted) return;
  reaperStarted = true;
  setInterval(async () => {
    const minutes = Number(await getSetting('containerIdleStopMinutes'));
    const cutoff = Date.now() - minutes * 60_000;
    for (const [userId, ts] of lastUsed) {
      if (ts < cutoff) {
        lastUsed.delete(userId);
        try { await docker.getContainer(containerName(userId)).stop(); } catch { /* 已停止 */ }
      }
    }
  }, 60_000).unref();
}
