import ModuleStub from '@/components/ModuleStub';

export default function LibraryPage() {
  return (
    <ModuleStub
      id="library"
      planned={[
        'Institutional memory: every published article across the group',
        'Interview transcripts and previous source packs',
        'Press releases, media kits and brand guidelines',
        'Contacts directory (people, venues, PR)',
        'Searchable — feeds Research Desk with previous coverage',
      ]}
    />
  );
}
