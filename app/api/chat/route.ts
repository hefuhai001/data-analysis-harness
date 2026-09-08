/**
 * 作用：核心对话端点，保存用户消息后流式调用 AI 模型执行工具，并按步结算用量费用。
 * 位置：components/ChatClient.tsx 发起对话请求。
 * 输入：POST JSON { messages: UIMessage[], conversationId: number }。
 * 输出：UIMessage 流式响应；余额不足/参数错误/无可用模型时返回 402/400/503。
 */
import { convertToModelMessages, streamText, stepCountIs, type UIMessage } from 'ai';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { conversations, messages as messagesTable } from '@/lib/db/schema';
import { getUser, unauthorized } from '@/lib/auth';
import { buildModel, getEnabledModel, mainSystemWithSkills } from '@/lib/agent';
import { mainTools, type ToolContext } from '@/lib/tools';
import { InsufficientBalanceError, settleUsage } from '@/lib/billing';

export const maxDuration = 300;

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return unauthorized();
  const { messages, conversationId } = (await req.json().catch(() => ({}))) as {
    messages?: UIMessage[];
    conversationId?: number;
  };
  if (!Array.isArray(messages) || typeof conversationId !== 'number' || !Number.isInteger(conversationId)) {
    return Response.json({ error: '参数错误' }, { status: 400 });
  }
  if (Number(user.balance) <= 0) {
    return Response.json({ error: '余额不足，请先充值' }, { status: 402 });
  }
  const model = await getEnabledModel(user.id);
  if (!model) return Response.json({ error: '管理员尚未配置可用模型' }, { status: 503 });

  const [conv] = await db.select().from(conversations).where(eq(conversations.id, conversationId));
  if (!conv || conv.userId !== user.id) return Response.json({ error: '会话不存在' }, { status: 404 });

  const lastUser = messages[messages.length - 1];
  await db.insert(messagesTable).values({ conversationId, role: 'user', parts: lastUser?.parts ?? [] });
  if (conv.title === '新对话' && lastUser) {
    const textPart = lastUser.parts.find((p) => p.type === 'text');
    if (textPart && textPart.type === 'text' && textPart.text) {
      await db.update(conversations)
        .set({ title: textPart.text.slice(0, 50) })
        .where(eq(conversations.id, conversationId));
    }
  }

  const ctx: ToolContext = {
    userId: user.id, projectId: conv.projectId ?? 0, conversationId, model,
    insufficient: { value: false }, subagentCount: { value: 0 },
  };
  const controller = new AbortController();
  // 客户端点「停止」/断开时真正中断服务端 agent 循环（含计费）
  req.signal.addEventListener('abort', () => controller.abort());

  try {
    const result = streamText({
      model: buildModel(model),
      system: await mainSystemWithSkills(conv.projectId ?? 0),
      messages: await convertToModelMessages(messages),
      tools: mainTools(ctx),
      stopWhen: stepCountIs(25),
      abortSignal: controller.signal,
      onStepFinish: async (step) => {
        const { usage } = step;
        if (!usage) return;
        try {
          await settleUsage({
            userId: user.id, conversationId, modelId: model.id,
            inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0,
            inputPrice: model.inputPrice, outputPrice: model.outputPrice,
          });
        } catch (e) {
          if (e instanceof InsufficientBalanceError) controller.abort();
          else throw e;
        }
      },
    });

    return result.toUIMessageStreamResponse({
      onFinish: async ({ responseMessage }) => {
        if (ctx.insufficient.value) {
          responseMessage.parts.push({ type: 'text', text: '\n\n⚠️ 余额不足，已中断，请充值后继续。' });
        }
        await db.insert(messagesTable).values({
          conversationId, role: 'assistant', parts: responseMessage.parts,
        });
      },
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : '服务错误' }, { status: 500 });
  }
}
