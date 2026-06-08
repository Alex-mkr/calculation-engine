"use client";

// FormulaRefEditor — text input for a formulaRef leaf node.
// Accepts a free-form UUID string; resolution against existing rules is deferred
// to the backend (stub limitation noted to user via hint).

interface Props {
  refId: string;
  onChange: (refId: string) => void;
}

export function FormulaRefEditor({ refId, onChange }: Props) {
  return (
    <div data-testid="formula-ref-editor">
      <input
        data-testid="formula-ref-input"
        type="text"
        value={refId}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Paste another rule's UUID"
        className="w-full rounded border border-zinc-300 bg-white px-3 py-2 font-mono text-sm focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-blue-400"
        aria-label="Referenced rule ID"
      />
      <p className="mt-1 text-xs text-zinc-500">
        Stub: referenced rule is not validated against existing rules. Full resolution lands with the backend.
      </p>
    </div>
  );
}
