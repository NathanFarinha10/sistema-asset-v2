/**
 * As pendências de um registro, em terracota (`overdue`): o que não fecha e tem dono para
 * resolver. Não é erro, por isso não é vermelho (DESIGN.md).
 */
export function PendencyTags({ labels }: { labels: string[] }) {
  if (labels.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1" aria-label="Pendências">
      {labels.map((label) => (
        <span
          key={label}
          className="rounded-full bg-overdue-subdued px-2 py-0.5 text-caption whitespace-nowrap text-overdue"
        >
          {label}
        </span>
      ))}
    </span>
  );
}
