// 沙箱容器层单测（mock dockerode）：容器复用/创建、命令执行与超时、脚本下发、信息查询、销毁
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Readable } from 'node:stream';

const dockerState = {
  containers: [] as Array<{ Id: string; Names: string[] }>,
  running: false,
  execExitCode: 0,
  createCalls: [] as Array<Record<string, unknown>>,
  execCmds: [] as string[],
  started: 0,
  stopped: 0,
  removed: 0,
  listError: null as Error | null,
};

function makeExec() {
  return {
    start: async () => {
      const stream = Readable.from([Buffer.from('ok')]) as Readable & { destroy: () => void };
      return stream;
    },
    inspect: async () => ({ ExitCode: dockerState.execExitCode }),
  };
}

const fakeContainer = () => ({
  inspect: async () => ({
    Id: 'abcdef1234567890',
    State: { Running: dockerState.running, Status: 'running', StartedAt: 'now' },
    Config: { Image: 'agent-sandbox:latest' },
    Created: 'created',
    HostConfig: { Memory: 2048, NanoCpus: 1e9, Binds: ['/data:/data:rw'] },
  }),
  start: async () => { dockerState.started += 1; dockerState.running = true; },
  stop: async () => { dockerState.stopped += 1; },
  remove: async () => { dockerState.removed += 1; },
  exec: async (opts: { Cmd: string[] }) => {
    dockerState.execCmds.push(opts.Cmd.join(' '));
    return makeExec();
  },
});

vi.mock('dockerode', () => {
  return {
    default: class Docker {
      modem = {
        demuxStream: (stream: Readable, stdout: NodeJS.WritableStream) => {
          stream.on('data', (chunk: Buffer) => stdout.write(chunk));
          stream.on('end', () => stdout.end());
        },
      };
      listContainers = async () => {
        if (dockerState.listError) throw dockerState.listError;
        return dockerState.containers;
      };
      createContainer = async (opts: Record<string, unknown>) => {
        dockerState.createCalls.push(opts);
        dockerState.containers.push({ Id: 'new1', Names: ['/agent-sandbox-u1-p1'] });
        return fakeContainer();
      };
      getContainer = () => fakeContainer();
    },
  };
});

vi.mock('@/lib/settings', () => ({ getSetting: async () => '60' }));

import {
  runCommand, writeSkillFiles, getSandboxInfo, removeSandbox,
} from '@/lib/sandbox';

const ctx = { userId: 1, projectId: 1 };

describe('沙箱容器', () => {
  beforeEach(() => {
    dockerState.containers.length = 0;
    dockerState.running = false;
    dockerState.execExitCode = 0;
    dockerState.createCalls.length = 0;
    dockerState.execCmds.length = 0;
    dockerState.started = 0;
    dockerState.stopped = 0;
    dockerState.removed = 0;
    dockerState.listError = null;
    process.env.STORAGE_DRIVER = 'local';
    process.env.DATA_DIR = './data';
    delete process.env.SANDBOX_VOLUME;
    delete process.env.MINIO_ENDPOINT;
  });

  it('无容器时创建并返回命令结果', async () => {
    const res = await runCommand(ctx, 'echo hi');
    expect(dockerState.createCalls).toHaveLength(1);
    expect(dockerState.createCalls[0]).toMatchObject({
      Image: 'agent-sandbox:latest',
      name: 'agent-sandbox-u1-p1',
      Cmd: ['sleep', 'infinity'],
      WorkingDir: '/data',
    });
    expect(res.exitCode).toBe(0);
    expect(res.output).toContain('ok');
    expect(res.timedOut).toBe(false);
  });

  it('容器已存在时复用而不重建', async () => {
    dockerState.containers.push({ Id: 'existed', Names: ['/agent-sandbox-u1-p1'] });
    dockerState.running = true;
    await runCommand(ctx, 'ls');
    expect(dockerState.createCalls).toHaveLength(0);
    expect(dockerState.started).toBe(0);
  });

  it('容器存在但未运行时启动', async () => {
    dockerState.containers.push({ Id: 'existed', Names: ['/agent-sandbox-u1-p1'] });
    dockerState.running = false;
    await runCommand(ctx, 'ls');
    expect(dockerState.started).toBe(1);
  });

  it('非零退出码原样返回', async () => {
    dockerState.execExitCode = 2;
    const res = await runCommand(ctx, 'exit 2');
    expect(res.exitCode).toBe(2);
  });

  it('命令按项目串行执行', async () => {
    const order: string[] = [];
    const p1 = runCommand(ctx, 'first').then(() => order.push('first'));
    const p2 = runCommand(ctx, 'second').then(() => order.push('second'));
    await Promise.all([p1, p2]);
    expect(order).toEqual(['first', 'second']);
  });

  it('DOCKER_HOST 与 MinIO 配置下生成 ExtraHosts', async () => {
    process.env.STORAGE_DRIVER = 'minio';
    process.env.MINIO_ENDPOINT = 'localhost';
    process.env.MINIO_ROOT_USER = 'root';
    process.env.MINIO_ROOT_PASSWORD = 'pw';
    await runCommand({ userId: 3, projectId: 4 }, 'ls');
    const created = dockerState.createCalls[0] as { HostConfig: { ExtraHosts: string[]; Binds: string[] } };
    expect(created.HostConfig.ExtraHosts).toEqual(['host.docker.internal:host-gateway']);
    expect(created.HostConfig.Binds).toEqual([]);
  });
});

describe('writeSkillFiles', () => {
  beforeEach(() => {
    dockerState.containers.length = 0;
    dockerState.execCmds.length = 0;
    dockerState.execExitCode = 0;
    process.env.STORAGE_DRIVER = 'local';
    delete process.env.SANDBOX_VOLUME;
    delete process.env.MINIO_ENDPOINT;
  });

  it('无脚本时直接返回目录而不执行命令', async () => {
    const dir = await writeSkillFiles(ctx, 'plain', {});
    expect(dir).toBe('/data/.skills/plain');
    expect(dockerState.execCmds).toHaveLength(0);
  });

  it('写入脚本使用 base64 编码', async () => {
    const dir = await writeSkillFiles(ctx, 'demo', { 'a.py': 'print(1)' });
    expect(dir).toBe('/data/.skills/demo');
    const joined = dockerState.execCmds.join('\n');
    expect(joined).toContain("mkdir -p '/data/.skills/demo'");
    expect(joined).toContain(Buffer.from('print(1)').toString('base64'));
  });

  it('非法脚本文件名抛错', async () => {
    await expect(writeSkillFiles(ctx, 'demo', { '../evil.sh': 'x' })).rejects.toThrow('非法的脚本文件名');
  });

  it('执行失败时抛出包含输出的错误', async () => {
    dockerState.execExitCode = 1;
    await expect(writeSkillFiles(ctx, 'demo', { 'a.py': 'x' })).rejects.toThrow('skill 脚本写入失败');
  });
});

describe('getSandboxInfo', () => {
  beforeEach(() => {
    dockerState.containers.length = 0;
    dockerState.listError = null;
  });

  it('容器不存在返回 exists=false', async () => {
    expect(await getSandboxInfo(ctx)).toEqual({ exists: false, running: false });
  });

  it('容器存在返回配置摘要（id 截断 12 位）', async () => {
    dockerState.containers.push({ Id: 'abcdef1234567890', Names: ['/agent-sandbox-u1-p1'] });
    dockerState.running = true;
    const info = await getSandboxInfo(ctx);
    expect(info).toMatchObject({
      exists: true, running: true, id: 'abcdef123456', name: 'agent-sandbox-u1-p1',
      image: 'agent-sandbox:latest', dataBind: '/data:/data:rw',
    });
  });

  it('docker 异常时返回 error 信息', async () => {
    dockerState.listError = new Error('socket 未连接');
    const info = await getSandboxInfo(ctx);
    expect(info).toMatchObject({ exists: false, running: false, error: 'socket 未连接' });
  });
});

describe('removeSandbox', () => {
  beforeEach(() => { dockerState.stopped = 0; dockerState.removed = 0; });

  it('停止并移除容器', async () => {
    await removeSandbox(ctx);
    expect(dockerState.stopped).toBe(1);
    expect(dockerState.removed).toBe(1);
  });
});
