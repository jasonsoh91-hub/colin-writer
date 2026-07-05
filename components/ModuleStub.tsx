import PlatformNav from './PlatformNav';
import { getModule } from '@/lib/modules';

// Placeholder page for modules that aren't built yet. Shows the module's
// remit and where it sits in the pipeline so the skeleton is navigable
// before the feature ships.
export default function ModuleStub({ id, planned }: { id: string; planned?: string[] }) {
  const m = getModule(id);
  if (!m) return null;
  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white font-sans">
      <PlatformNav current={id} />
      <div className="max-w-3xl mx-auto px-6 py-24">
        <p className="text-[10px] uppercase tracking-widest text-[#555] mb-2">
          Module {m.n} · {m.status === 'partial' ? 'In progress' : 'Planned'}
        </p>
        <h1 className="text-4xl font-semibold mb-3">{m.name}</h1>
        <p className="text-[#d4af37] text-sm mb-6">{m.tagline}</p>
        <p className="text-[#aaa] leading-relaxed mb-10 max-w-2xl">{m.description}</p>

        {planned && planned.length > 0 && (
          <div className="bg-[#111] border border-[#1a1a1a] rounded-xl p-8">
            <p className="text-[10px] uppercase tracking-widest text-[#555] mb-4">Planned in this module</p>
            <ul className="space-y-2.5">
              {planned.map((p, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-[#bbb]">
                  <span className="text-[#d4af37] mt-0.5">›</span>
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
