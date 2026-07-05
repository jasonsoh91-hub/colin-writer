import ModuleStub from '@/components/ModuleStub';

export default function CalendarPage() {
  return (
    <ModuleStub
      id="calendar"
      planned={[
        'Group-wide editorial calendar across all four publications',
        'See what Palate, Nomad, Kulture and Politik Today are publishing',
        'Story status lanes: radar → research → draft → editor → approved → published',
        'Identify cross-publication opportunities on one topic',
        'Schedule and assign stories to voices',
      ]}
    />
  );
}
