// 易支付模块单元测试：验证参数签名规则、支付链接构建与回调验签（含篡改拒绝）
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { signParams, buildPayUrl, verifyNotify } from '@/lib/epay';

const cfg = { gateway: 'https://pay.example.com', pid: '1001', key: 'testkey' };

describe('epay', () => {
  it('signs sorted params and excludes sign/sign_type/empty', () => {
    const sign = signParams({ b: '2', a: '1', sign: 'x', sign_type: 'MD5', empty: '' }, 'testkey');
    expect(sign).toBe(createHash('md5').update('a=1&b=2testkey').digest('hex'));
  });
  it('builds pay url containing submit.php and sign', () => {
    const url = buildPayUrl(cfg, {
      outTradeNo: 'NO1', name: '充值', money: '10.00',
      notifyUrl: 'https://app/api/pay/notify', returnUrl: 'https://app/billing',
    });
    expect(url).toContain('https://pay.example.com/submit.php?');
    expect(url).toContain('out_trade_no=NO1');
    const parsed = new URL(url);
    expect(parsed.searchParams.get('sign')).toBe(signParams({
      pid: '1001', type: 'alipay', out_trade_no: 'NO1',
      notify_url: 'https://app/api/pay/notify', return_url: 'https://app/billing',
      name: '充值', money: '10.00',
    }, 'testkey'));
  });
  it('rejects notify without sign', () => {
    expect(verifyNotify({}, 'testkey')).toBe(false);
  });
  it('verifies a valid notify and rejects tampered', () => {
    const params = { pid: '1001', out_trade_no: 'NO1', trade_no: 'T9', trade_status: 'TRADE_SUCCESS', money: '10.00' };
    const signed = { ...params, sign: signParams(params, 'testkey'), sign_type: 'MD5' };
    expect(verifyNotify(signed, 'testkey')).toBe(true);
    expect(verifyNotify({ ...signed, money: '999.00' }, 'testkey')).toBe(false);
  });
});
