import ModuleStub from '@/components/ModuleStub';

export default function EditorPage() {
  return (
    <ModuleStub
      id="editor"
      planned={[
        'Standalone editing pass (today the checks live inside Story Studio)',
        'Structure + consistency improvement suggestions',
        'Flag unsupported claims and weak sourcing',
        'Verify names, numbers, dates against the source pack',
        'Humanize + live AI-detection score (GPTZero) — already wired in Studio',
        'Approval gate: mark a draft as the approved master story',
      ]}
    />
  );
}
