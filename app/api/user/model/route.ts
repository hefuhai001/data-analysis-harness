/**
 * 作用：用户模型偏好接口。GET 返回启用模型清单与当前偏好；PUT 设置偏好模型。
 * 位置：components/ChatClient.tsx 的模型选择下拉。
 * 输入：GET 无参；PUT JSON { modelId }（须为启用模型）。
 * 输出：GET→{ models: [{id,displayName,inputPrice,outputPrice}], preferredModelId }；PUT→{ ok: true }。
 */
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { users } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';
import { listEnabledModels } from '@/lib/agent';

export async function GET() {
  const user = await getUser();
  if (!user) return unauthorized();
  const models = await listEnabledModels();
  return Response.json({ models, preferredModelId: user.preferredModelId ?? null });
}

export async function PUT(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const body = await req.json().catch(() => null);
  const modelId = Number(body?.modelId);
  if (!Number.isInteger(modelId) || modelId <= 0) {
    return Response.json({ error: '缺少或非法的 modelId' }, { status: 400 });
  }
  // 校验目标模型处于启用状态
  const enabled = await listEnabledModels();
  if (!enabled.some((m) => m.id === modelId)) {
    return Response.json({ error: '该模型不存在或未启用' }, { status: 400 });
  }
  await db.update(users).set({ preferredModelId: modelId }).where(eq(users.id, user.id));
  return Response.json({ ok: true });
}
