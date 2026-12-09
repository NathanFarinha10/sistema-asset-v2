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
 * Lista de participações com barra horizontal: a composição de um total (por gestora, por classe de ativo,
 * por tipo). A barra é decorativa; o número está no texto. A tela não calcula o %: ele vem da
 * API.
 */
export function BarList({ items, label }: BarListProps) {
  return (
    <ul className="flex flex-col gap-3" aria-label={label}>
      {items.map((item) => (
        <li key={item.key} className="flex flex-col gap-1">
          {/* O valor nunca quebra: com um nome longo, ele desce para a linha de baixo. */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-body-md">
            <span className="min-w-0">{item.label}</span>
            <span className="tnum ml-auto whitespace-nowrap text-ink-secondary">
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
