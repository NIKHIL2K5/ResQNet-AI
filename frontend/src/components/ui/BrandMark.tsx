import React from 'react';

/** ResQNet AI logo mark: the "Q" network ring with an emergency pulse tail (public/brand/resqnet-mark.svg). */
export function BrandMark({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src="/brand/resqnet-mark.svg"
      width={size}
      height={size}
      alt="ResQNet AI"
      draggable={false}
      className={`shrink-0 select-none ${className}`}
    />
  );
}

/** "ResQNet AI" wordmark with the brand-gradient Q, matching the logo files. */
export function BrandName({ className = '', onDark = false }: { className?: string; onDark?: boolean }) {
  const accent = onDark
    ? 'bg-gradient-to-br from-[#93C5FD] to-[#5EEAD4]'
    : 'bg-gradient-to-br from-[#2563EB] to-[#0D9488]';
  return (
    <span className={className}>
      Res<span className={`${accent} bg-clip-text text-transparent`}>Q</span>Net AI
    </span>
  );
}
