import React, { useEffect, useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

const LIGHT_LOGO = '/assets/aistudio/photo_2026-12-15_19-05-59_ae67e24f.jpg';
const DARK_LOGO = '/darkmode.jpg';

/**
 * Follows the app's existing theme logic: the `.dark` class ( the <html>
 * element (toggled by App.tsx). Reacts instantly to theme changes with a
 * MutationObserver, so the logo swaps without a page reload.
 */
function useDarkTheme(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    if (typeof MutationObserver === 'undefined') return;
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', onClick }) => {
  const isDark = useDarkTheme();
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const heightClass = size === 'sm' ? 'h-7' : size === 'lg' ? 'h-11' : 'h-8';
  const src = isDark ? DARK_LOGO : LIGHT_LOGO;

  const content = failedSrc === src ? (
    <span className="inline-flex items-center gap-2 font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
      <svg className="w-7 h-7 shrink-0" viewBox="0 0 512 512" aria-hidden="true">
        <circle cx="192" cy="248" r="56" fill="#FFFFFF" stroke="#0B0B0D" strokeWidth="26" />
        <circle cx="182" cy="252" r="22" fill="#0B0B0D" />
        <circle cx="320" cy="248" r="56" fill="#FFFFFF" stroke="#0B0B0D" strokeWidth="26" />
        <circle cx="310" cy="252" r="22" fill="#0B0B0D" />
        <path d="M126 324 C185 404 327 404 386 324" fill="none" stroke="#F5820D" strokeWidth="28" strokeLinecap="round" />
      </svg>
      <span>Yadakimoon</span>
    </span>
  ) : (
    <span className="inline-flex items-center rounded-lg bg-white px-2 py-1 shadow-xs border border-slate-200/80 dark:border-slate-700 shrink-0">
      <img
        src={src}
        alt="Yadakimoon | یدکیمون"
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className={`${heightClass} w-auto object-contain select-none`}
      />
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="صفحه اصلی یدکیمون"
        className="inline-flex items-center shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-lg cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return <div className="inline-flex items-center shrink-0">{content}</div>;
};
