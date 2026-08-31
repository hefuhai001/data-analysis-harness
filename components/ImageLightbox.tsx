// 图片大图预览弹窗：点击遮罩或关闭按钮退出，支持下载
'use client';

import { useEffect } from 'react';

export default function ImageLightbox({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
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
    </div>
  );
}
