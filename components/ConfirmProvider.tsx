/**
 * 作用：全局确认/输入弹窗。Provider 挂载于根布局，业务组件通过
 *       useConfirm() / usePrompt() 获取 Promise 化函数，替代原生 window.confirm / prompt。
 * 输入：
 *   confirm({ title, description?, confirmText?, cancelText?, danger? }) → Promise<boolean>
 *   prompt({ title, description?, placeholder?, initialValue?, confirmText? }) → Promise<string | null>
 * 输出：居中模态弹窗 JSX；确认/取消后 resolve。
 */
'use client';

import { createContext, useCallback, useContext, useRef, useState } from 'react';

/* ------------------------------------------------------------
   确认弹窗
   ------------------------------------------------------------ */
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
  if (!fn) throw new Error('useConfirm 必须在 <DialogProvider> 内使用');
  return fn;
}

/* ------------------------------------------------------------
   输入弹窗（替代原生 prompt）
   ------------------------------------------------------------ */
export interface PromptOptions {
  title: string;
  description?: string;
  placeholder?: string;
  initialValue?: string;
  confirmText?: string;
  /** 最大输入长度（默认 128） */
  maxLength?: number;
}

type PromptFn = (opts: PromptOptions) => Promise<string | null>;

const PromptContext = createContext<PromptFn | null>(null);

/** 获取全局输入弹窗函数：const name = await promptDialog({ title: '…' })；取消返回 null */
export function usePrompt(): PromptFn {
  const fn = useContext(PromptContext);
  if (!fn) throw new Error('usePrompt 必须在 <DialogProvider> 内使用');
  return fn;
}

/* ------------------------------------------------------------
   Provider：两个弹窗共用遮罩与样式
   ------------------------------------------------------------ */
export default function DialogProvider({ children }: { children: React.ReactNode }) {
  // 确认弹窗状态
  const [confirmState, setConfirmState] = useState<{
    opts: ConfirmOptions;
    resolve: (v: boolean) => void;
  } | null>(null);
  const confirmSettled = useRef(false);

  // 输入弹窗状态
  const [promptState, setPromptState] = useState<{
    opts: PromptOptions;
    resolve: (v: string | null) => void;
  } | null>(null);
  const promptSettled = useRef(false);
  const [inputValue, setInputValue] = useState('');

  const confirm = useCallback<ConfirmFn>((opts) => {
    return new Promise<boolean>((resolve) => {
      confirmSettled.current = false;
      setConfirmState({ opts, resolve });
    });
  }, []);

  const prompt = useCallback<PromptFn>((opts) => {
    return new Promise<string | null>((resolve) => {
      promptSettled.current = false;
      setInputValue(opts.initialValue ?? '');
      setPromptState({ opts, resolve });
    });
  }, []);

  const closeConfirm = (result: boolean) => {
    if (!confirmState || confirmSettled.current) return;
    confirmSettled.current = true;
    confirmState.resolve(result);
    setConfirmState(null);
  };

  const closePrompt = (result: string | null) => {
    if (!promptState || promptSettled.current) return;
    promptSettled.current = true;
    promptState.resolve(result);
    setPromptState(null);
  };

  return (
    <ConfirmContext.Provider value={confirm}>
      <PromptContext.Provider value={prompt}>
        {children}

        {/* 确认弹窗 */}
        {confirmState && (
          <DialogShell onClose={() => closeConfirm(false)}>
            <h2 className="text-base font-semibold">{confirmState.opts.title}</h2>
            {confirmState.opts.description && (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">
                {confirmState.opts.description}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => closeConfirm(false)} className="btn btn-secondary btn-sm px-4 py-2">
                {confirmState.opts.cancelText ?? '取消'}
              </button>
              <button
                autoFocus
                onClick={() => closeConfirm(true)}
                className={`btn btn-sm px-4 py-2 ${confirmState.opts.danger !== false ? 'btn-danger' : 'btn-primary'}`}>
                {confirmState.opts.confirmText ?? '确认'}
              </button>
            </div>
          </DialogShell>
        )}

        {/* 输入弹窗 */}
        {promptState && (
          <DialogShell onClose={() => closePrompt(null)}>
            <h2 className="text-base font-semibold">{promptState.opts.title}</h2>
            {promptState.opts.description && (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">
                {promptState.opts.description}
              </p>
            )}
            <input
              autoFocus
              value={inputValue}
              maxLength={promptState.opts.maxLength ?? 128}
              placeholder={promptState.opts.placeholder}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && inputValue.trim()) closePrompt(inputValue.trim());
                if (e.key === 'Escape') closePrompt(null);
              }}
              className="input mt-4"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => closePrompt(null)} className="btn btn-secondary btn-sm px-4 py-2">
                取消
              </button>
              <button
                disabled={!inputValue.trim()}
                onClick={() => closePrompt(inputValue.trim())}
                className="btn btn-primary btn-sm px-4 py-2">
                {promptState.opts.confirmText ?? '确定'}
              </button>
            </div>
          </DialogShell>
        )}
      </PromptContext.Provider>
    </ConfirmContext.Provider>
  );
}

/** 弹窗外壳：遮罩 + 居中卡片 */
function DialogShell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="alertdialog" aria-modal="true" className="reveal card card-elevated w-full max-w-sm rounded-xl p-6">
        {children}
      </div>
    </div>
  );
}
