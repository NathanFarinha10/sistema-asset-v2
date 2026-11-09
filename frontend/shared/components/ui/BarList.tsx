export interface BarItem {
  key: string;
  label: string;
  /** O valor já formatado (moeda, quantidade). */
  value: string;
  /** A participação no total, de 0 a 100, vinda pronta da API. */
  pct: number;
}

export interface BarListProps {
  items: BarItem[];
  /** Nome acessível da lista. */
  label: string;
}

/**
 * Lista de participações com barra horizontal: a composição de um total (por gestora, por mesa,
 * por tipo). A barra é decorativa; o número está no texto. A tela não calcula o %: ele vem da
 * API.
 */
export function BarList({ items, label }: BarListProps) {
  return (
    <ul className="flex flex-col gap-3" aria-label={label}>
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3 text-body-md">
            <span>{item.label}</span>
            <span className="tnum text-ink-secondary">
              {item.value} · {item.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-primary-subdued" aria-hidden="true">
            <div
              className="h-1.5 rounded-full bg-primary"
              style={{ width: `${Math.max(0, Math.min(100, item.pct))}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
