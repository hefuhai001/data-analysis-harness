/**
 * 作用：通用分页控件（上一页/下一页 + 页码信息），仅一页时不渲染。
 * 位置：BillingClient、AdminUsers、AdminOrders、ResourceCenter 等列表组件。
 * 输入：props { page, totalPages, total, onPageChange }。
 * 输出：分页条 JSX。
 */
'use client';

interface Props {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (page: number) => void;
}

export default function Pagination({ page, totalPages, total, onPageChange }: Props) {
  if (totalPages <= 1) return null;
  const btn = 'rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <span className="text-xs text-muted">共 {total} 条</span>
      <div className="flex items-center gap-2">
        <button className={btn} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>上一页</button>
        <span className="text-xs text-muted">{page} / {totalPages}</span>
        <button className={btn} disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>下一页</button>
      </div>
    </div>
  );
}
