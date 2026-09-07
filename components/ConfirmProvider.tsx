/**
 * 作用：全局确认弹窗。Provider 挂载于根布局，业务组件通过 useConfirm() 获取
 *       Promise 化的 confirm 函数，替代原生 window.confirm（样式统一、居中弹出）。
 * 输入：confirm({ title, description?, confirmText?, cancelText?, danger? }) → Promise<boolean>。
 * 输出：居中模态确认框 JSX；resolve(true/false)。
 */
'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  /** 危险操作：确认按钮显示为红色（默认） */
  danger?: boolean;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

/** 获取全局确认函数：const confirm = useConfirm(); if (await confirm({...})) {...} */
export function useConfirm(): ConfirmFn {
  const fn = useContext(ConfirmContext);
  if (!fn) throw new Error('useConfirm 必须在 <ConfirmProvider> 内使用');
  return fn;
}

export default function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{
    opts: ConfirmOptions;
    resolve: (v: boolean) => void;
  } | null>(null);
  // 防止确认按钮连点导致 resolve 重复调用
  const settled = useRef(false);

  const confirm = useCallback<ConfirmFn>((opts) => {
    return new Promise<boolean>((resolve) => {
      settled.current = false;
      setState({ opts, resolve });
    });
  }, []);

  const close = (result: boolean) => {
    if (!state || settled.current) return;
    settled.current = true;
    state.resolve(result);
    setState(null);
  };

  const danger = state?.opts.danger !== false;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onMouseDown={(e) => { if (e.target === e.currentTarget) close(false); }}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label={state.opts.title}
            className="reveal card card-elevated w-full max-w-sm rounded-xl p-6">
            <h2 className="text-base font-semibold">{state.opts.title}</h2>
            {state.opts.description && (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">
                {state.opts.description}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => close(false)}
                className="btn btn-secondary btn-sm px-4 py-2">
                {state.opts.cancelText ?? '取消'}
              </button>
              <button
                autoFocus
                onClick={() => close(true)}
                className={`btn btn-sm px-4 py-2 ${danger ? 'btn-danger' : 'btn-primary'}`}>
                {state.opts.confirmText ?? '确认'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
