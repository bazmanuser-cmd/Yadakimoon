import React, { useState } from 'react';
import { Cog } from 'lucide-react';

interface PartImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export const PartImage: React.FC<PartImageProps> = ({ src, alt, className = 'w-full h-44 object-cover' }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500 p-4 text-center`}
        role="img"
        aria-label={alt}
      >
        <Cog className="w-8 h-8 mb-2 opacity-70" />
        <span className="text-xs font-medium line-clamp-2 max-w-[180px]">{alt}</span>
      </div>
    );
  }

  if (/\.(mp4|webm)(\?|$)/i.test(src)) {
    return (
      <video
        src={src}
        controls
        muted
        playsInline
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
