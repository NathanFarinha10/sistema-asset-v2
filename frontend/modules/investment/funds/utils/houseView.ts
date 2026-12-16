import type { HouseOverview } from '../schemas/house.schemas';

/** O arquivo exportado da Visão da gestora; os números vêm prontos da API. */

export const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  memoria_de_calculo: 'Memória de cálculo',
};

const csvCell = (value: string | number | null) => {
  if (value === null) return '';
  const text = typeof value === 'number' ? String(value).replace('.', ',') : value;
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * As carteiras que compõem o AUM, em CSV (ponto e vírgula, decimal com vírgula), para abrir no
 * Excel. O arquivo diz a data, a versão do motor e como sabíamos.
 */
export function houseCsv(h: HouseOverview): string {
  const header = [
    'Fundo',
    'Subclasse',
    'Gestora',
    'Data da carteira',
    'Fonte',
    'PL',
    'Dias úteis sem carteira nova',
  ];
  const rows = h.carteiras.map((c) =>
    [
      c.fundo_nome,
      c.classe_nome,
      c.gestora,
      c.data,
      SOURCE_LABELS[c.fonte] ?? c.fonte,
      c.pl,
      c.dias_uteis,
    ]
      .map(csvCell)
      .join(';')
  );
  return [
    `AUM bruto em ${h.data} (motor ${h.versao}, como sabíamos em ${h.conhecido_em})`,
    header.join(';'),
    ...rows,
  ].join('\n');
}

/** Um percentual que já vem em pontos (−0,69 = −0,69%), com o sinal. */
export function signedPct(pct: number | null): string {
  if (pct === null) return '—';
  const text = `${Math.abs(pct).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  return pct > 0 ? `+${text}` : pct < 0 ? `−${text}` : text;
}

export const businessDays = (n: number): string => (n === 1 ? '1 dia útil' : `${n} dias úteis`);

const brDate = (iso: string) => iso.split('-').reverse().join('/');
const millions = (value: number) =>
  value >= 1e9
    ? `R$ ${(value / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi`
    : `R$ ${(value / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;

/**
 * O resumo do topo do Dashboard numa linha: o AUM bruto sob gestão na data escolhida (pedido de
 * 23/11/2026). A tela só formata o número que o motor já devolveu.
 */
export function houseSummary(h: HouseOverview): string {
  return `${millions(h.aum_bruto)} sob gestão em ${brDate(h.data)}.`;
}
