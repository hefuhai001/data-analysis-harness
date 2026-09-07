/**
 * 作用：易支付 MD5 签名、生成支付跳转链接、回调验签。
 * 位置：app/api/billing/orders/route.ts、app/api/pay/notify/route.ts。
 * 输入：待签名参数 + 商户 key；订单信息（outTradeNo/name/money/notifyUrl/returnUrl）。
 * 输出：signParams→签名串；buildPayUrl→支付 URL；verifyNotify→boolean。
 */
import { createHash } from 'node:crypto';

export interface EpayConfig { gateway: string; pid: string; key: string; }

export function signParams(params: Record<string, string>, key: string): string {
  const qs = Object.keys(params)
    .filter((k) => k !== 'sign' && k !== 'sign_type' && params[k] !== '' && params[k] !== undefined)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return createHash('md5').update(qs + key).digest('hex');
}

export function buildPayUrl(
  cfg: EpayConfig,
  input: { outTradeNo: string; name: string; money: string; notifyUrl: string; returnUrl: string },
): string {
  const params: Record<string, string> = {
    pid: cfg.pid,
    type: 'alipay',
    out_trade_no: input.outTradeNo,
    notify_url: input.notifyUrl,
    return_url: input.returnUrl,
    name: input.name,
    money: input.money,
  };
  const sign = signParams(params, cfg.key);
  const query = new URLSearchParams({ ...params, sign, sign_type: 'MD5' });
  return `${cfg.gateway.replace(/\/$/, '')}/submit.php?${query.toString()}`;
}

/** notify 回调既可能是 GET query 也可能是 POST form，都转成 Record 再验签 */
export function verifyNotify(params: Record<string, string>, key: string): boolean {
  const sign = params.sign;
  if (!sign) return false;
  return signParams(params, key) === sign.toLowerCase();
}
