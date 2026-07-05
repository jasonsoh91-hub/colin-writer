import Link from 'next/link';
import { MODULES, type ModuleStatus } from '@/lib/modules';

const DOT: Record<ModuleStatus, string> = {
  live: 'bg-[#4ade80]',
  partial: 'bg-[#fbbf24]',
  planned: 'bg-[#555]',
};

// Slim module rail shown at the top of every page. Highlights the current
// module and lets editors jump across the eight-module pipeline.
export default function PlatformNav({ current }: { current?: string }) {
  return (
    <div className="w-full border-b border-[#1a1a1a] bg-[#0a0a0a]">
      <div className="max-w-7xl mx-auto px-6">
        <nav className="flex items-center gap-1 overflow-x-auto py-2 no-scrollbar">
          <Link href="/" className="flex items-center gap-2 pr-3 mr-1 border-r border-[#1a1a1a] flex-shrink-0">
            <img src="/top30-logo-white.png" alt="Top 30 Media" className="h-5 w-auto" />
          </Link>
          {MODULES.map(m => {
            const active = m.id === current;
            return (
              <Link
                key={m.id}
                href={m.href}
                title={m.description}
                className={`group flex items-center gap-2 px-3 py-1.5 rounded-md text-xs whitespace-nowrap transition-colors flex-shrink-0 ${
                  active
                    ? 'bg-[#d4af37]/10 text-[#d4af37] border border-[#d4af37]/40'
                    : 'text-[#777] border border-transparent hover:text-white hover:bg-[#141414]'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${DOT[m.status]}`} />
                <span className="text-[9px] text-[#444] group-hover:text-[#666]">{m.n}</span>
                <span className="font-medium">{m.name}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
