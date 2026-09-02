// 计费页：前台布局（(site)/layout）负责登录校验与头部导航，这里直接渲染账单客户端
import BillingClient from '@/components/BillingClient';

export default function BillingPage() {
  return <BillingClient />;
}
