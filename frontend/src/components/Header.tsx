import React from 'react';

export const Header: React.FC = () => {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3.5 h-14 px-5 border-b border-cf-border bg-[rgba(255,251,245,.92)] backdrop-blur-md">
      <span className="font-semibold text-[17px] tracking-tight text-cf-text">Luuk's Kitchen</span>
      
      <div className="ml-auto relative font-mono outline-none group" tabIndex={0}>
        <div className="inline-flex items-center gap-2 cursor-default select-none px-3 py-1.5 rounded-full text-[11px] font-medium tracking-wide bg-cf-orange-light border border-cf-orange-border text-cf-orange transition-colors">
          <span className="w-1.5 h-1.5 rounded-full bg-cf-orange animate-pulse-ring"></span>
          <span>ARN</span>
          <svg className="w-2.5 h-2.5 opacity-55 transition-transform group-hover:rotate-180" viewBox="0 0 12 12" fill="none">
            <path d="M3 4.5 L6 7.5 L9 4.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        {/* Status Popover */}
        <div className="absolute top-[calc(100%+9px)] right-0 w-[264px] bg-cf-bg-200 border border-cf-border rounded-xl shadow-[0_14px_34px_rgba(82,16,0,.14)] p-4 text-left opacity-0 invisible -translate-y-1.5 transition-all group-hover:opacity-100 group-hover:visible group-hover:translate-y-0 z-40">
          <div className="flex flex-col gap-0.5">
            <span className="text-[8.5px] uppercase tracking-widest text-cf-text-faint">served from</span>
            <span className="text-[15px] font-semibold text-cf-orange tracking-tight">ARN</span>
            <span className="text-[11px] text-cf-text-muted mt-px">Stockholm, SE</span>
            <div className="mt-2 text-[11px] text-cf-text-faint"><b className="text-cf-text font-semibold">29</b> ms round trip</div>
          </div>
          <div className="h-px bg-cf-border my-3"></div>
          <div className="flex flex-col gap-0.5">
            <span className="text-[8.5px] uppercase tracking-widest text-cf-text-faint">who can see this</span>
            <span className="text-[15px] font-semibold text-cf-orange tracking-tight">davbjor@kth.se</span>
            <span className="text-[11px] text-cf-text-muted mt-px">private, members only</span>
          </div>
        </div>
      </div>
    </header>
  );
};