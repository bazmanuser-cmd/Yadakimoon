import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', onClick }) => {
  const heightClass = size === 'sm' ? 'h-7' : size === 'lg' ? 'h-11' : 'h-8';

  const content = (
    <span className="inline-flex items-center gap-2 font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
      <svg
        className={`${heightClass} w-auto shrink-0 dark:drop-shadow-[0_0_8px_rgba(245,130,13,.55)]`}
        viewBox="0 0 512 512"
        aria-hidden="true"
      >
        <circle cx="256" cy="256" r="225" fill="#FFF7ED" className="dark:fill-slate-950" />
        <circle cx="256" cy="256" r="205" fill="none" stroke="#F5820D" strokeWidth="20" className="dark:stroke-amber-400" />
        <circle cx="192" cy="248" r="56" fill="#FFFFFF" stroke="#0B0B0D" strokeWidth="26" className="dark:fill-slate-900 dark:stroke-slate-100" />
        <circle cx="182" cy="252" r="22" fill="#0B0B0D" className="dark:fill-amber-400" />
        <circle cx="320" cy="248" r="56" fill="#FFFFFF" stroke="#0B0B0D" strokeWidth="26" className="dark:fill-slate-900 dark:stroke-slate-100" />
        <circle cx="310" cy="252" r="22" fill="#0B0B0D" className="dark:fill-amber-400" />
        <path d="M126 324 C185 404 327 404 386 324" fill="none" stroke="#F5820D" strokeWidth="28" strokeLinecap="round" className="dark:stroke-amber-300" />
      </svg>
      <span className="text-slate-900 dark:text-white">Yadakimoon</span>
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
