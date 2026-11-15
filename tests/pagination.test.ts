// 分页工具单元测试：参数解析收敛、边界与响应结构组装
import { describe, it, expect } from 'vitest';
import { getPagination, pageResult } from '@/lib/pagination';

const url = (qs = '') => new URL(`https://app/api/list${qs}`);

describe('getPagination', () => {
  it('缺省时使用默认页码与页大小', () => {
    expect(getPagination(url())).toEqual({ page: 1, pageSize: 10, offset: 0 });
  });

  it('解析合法 page/pageSize 并计算 offset', () => {
    expect(getPagination(url('?page=3&pageSize=20'))).toEqual({ page: 3, pageSize: 20, offset: 40 });
  });

  it('非法或非正数页码收敛为 1', () => {
    expect(getPagination(url('?page=0')).page).toBe(1);
    expect(getPagination(url('?page=-5')).page).toBe(1);
    expect(getPagination(url('?page=abc')).page).toBe(1);
  });

  it('页大小超过上限时收敛到 maxSize', () => {
    expect(getPagination(url('?pageSize=9999')).pageSize).toBe(100);
    expect(getPagination(url('?pageSize=9999'), 20, 50).pageSize).toBe(50);
  });

  it('非法页大小回退到默认值', () => {
    expect(getPagination(url('?pageSize=0')).pageSize).toBe(10);
    expect(getPagination(url('?pageSize=x'), 15).pageSize).toBe(15);
  });

  it('支持自定义默认页大小', () => {
    expect(getPagination(url(), 25).pageSize).toBe(25);
  });
});

describe('pageResult', () => {
  it('组装 items/total/page/pageSize/totalPages', () => {
    expect(pageResult(['a', 'b'], 12, 2, 5)).toEqual({
      items: ['a', 'b'], total: 12, page: 2, pageSize: 5, totalPages: 3,
    });
  });

  it('total 为 0 时 totalPages 至少为 1', () => {
    expect(pageResult([], 0, 1, 10).totalPages).toBe(1);
  });

  it('整除时 totalPages 精确匹配', () => {
    expect(pageResult([1, 2, 3], 20, 1, 10).totalPages).toBe(2);
  });
});
