'use client';

/** Lista de opções marcáveis (papéis, áreas). Cada marcação avisa na hora. */
export function CheckList({
  legend,
  options,
  checked,
  disabled,
  onToggle,
}: {
  legend: string;
  options: { id: string; label: string; hint?: string }[];
  checked: ReadonlySet<string>;
  disabled?: boolean;
  onToggle: (id: string, on: boolean) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.id}
          className="flex cursor-pointer items-start gap-3 rounded-sm px-1 py-1 text-body-md text-ink hover:bg-canvas-soft"
        >
          <input
            type="checkbox"
            className="mt-1 size-4 accent-primary focus-visible:outline-2 focus-visible:outline-primary"
            checked={checked.has(option.id)}
            disabled={disabled}
            onChange={(event) => onToggle(option.id, event.target.checked)}
          />
          <span className="flex flex-col">
            <span>{option.label}</span>
            {option.hint ? <span className="text-caption text-ink-mute">{option.hint}</span> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
