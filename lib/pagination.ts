/**
 * 作用：解析并收敛 ?page=&pageSize= 参数，组装统一分页响应结构。
 * 位置：projects、resources、billing/usage、admin/users、admin/resources 等列表接口。
 * 输入：getPagination(url, defaultSize?, maxSize?)；pageResult(items, total, page, pageSize)。
 * 输出：PageParams { page, pageSize, offset }；PageResult<T> { items, total, page, pageSize, totalPages }。
 */
export interface PageParams {
  page: number; // 从 1 开始
  pageSize: number;
  offset: number;
}

export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** 从 URL 解析分页参数，非法/越界值自动收敛到合法范围 */
export function getPagination(url: URL, defaultSize = 10, maxSize = 100): PageParams {
  const parsedPage = parseInt(url.searchParams.get('page') ?? '', 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const parsedSize = parseInt(url.searchParams.get('pageSize') ?? '', 10);
  const size = Number.isFinite(parsedSize) && parsedSize > 0
    ? Math.min(parsedSize, maxSize)
    : defaultSize;
  return { page, pageSize: size, offset: (page - 1) * size };
}

/** 组装统一分页响应对象 */
export function pageResult<T>(items: T[], total: number, page: number, pageSize: number): PageResult<T> {
  return { items, total, page, pageSize, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
