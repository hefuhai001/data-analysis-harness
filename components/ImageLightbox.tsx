/**
 * 作用：图片大图预览弹窗（Portal 挂到 body，支持 Esc 关闭与下载）。
 * 位置：ProjectFiles.tsx、ResourceCenter.tsx、AdminResources.tsx 点击图片时渲染。
 * 输入：props { src, name, onClose }。
 * 输出：全屏遮罩预览 JSX。
 */
'use client';

import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';

export default function ImageLightbox({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 挂载后置标记，让 portal 只在客户端渲染，避免 SSR 下 document 未定义
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    // 打开时锁定背景滚动，关闭恢复
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  if (!mounted) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-8 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-4">
          <span className="truncate font-mono text-xs text-white/80">{name}</span>
          <div className="flex shrink-0 gap-2">
            <a
              href={src}
              download
              className="rounded-md border border-white/30 px-2.5 py-1 text-xs text-white transition-colors duration-150 hover:bg-white/10"
            >
              ⬇ 下载
            </a>
            <button
              onClick={onClose}
              className="rounded-md border border-white/30 px-2.5 py-1 text-xs text-white transition-colors duration-150 hover:bg-white/10"
            >
              关闭 (Esc)
            </button>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={name} className="max-h-[80vh] max-w-full rounded-lg border border-white/20 object-contain" />
      </div>
    </div>,
    document.body,
  );
}
