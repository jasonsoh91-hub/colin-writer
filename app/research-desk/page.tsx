import ModuleStub from '@/components/ModuleStub';

export default function ResearchDeskPage() {
  return (
    <ModuleStub
      id="research-desk"
      planned={[
        'Pull a picked Radar topic into a working source pack',
        'Auto-assemble background, previous coverage and key people (Tavily + Library)',
        'Build a timeline of events and surface hard data / statistics',
        'Draft candidate angles scored per publication (Palate / Nomad / Kulture / Politik)',
        'Hand the finished source pack to Story Studio as grounded Source Notes',
      ]}
    />
  );
}
