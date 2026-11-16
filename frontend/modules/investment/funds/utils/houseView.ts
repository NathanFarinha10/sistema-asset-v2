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
    'Classe',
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

/** O que o resumo do topo lê do dia da operação (Dashboard › Dia da operação). */
export interface DaySnapshot {
  data: string;
  total: number;
  por_situacao: { ausente: number; divergente: number; a_validar: number; validada: number };
  controles: { resumo: { rompimentos_abertos: number; sob_pressao: number } } | null;
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;
const brDate = (iso: string) => iso.split('-').reverse().join('/');
const millions = (value: number) =>
  value >= 1e9
    ? `R$ ${(value / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi`
    : `R$ ${(value / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;

/**
 * O resumo do topo do Dashboard Geral, numa frase: o AUM e o Year to Date (da carteira mais
 * recente) e o dia da operação (as carteiras do dia, os rompimentos e a pressão de liquidez).
 * A tela só junta números prontos dos módulos; não calcula nada.
 */
export function houseSummary(h: HouseOverview, day: DaySnapshot | null): string {
  const ytd = h.comparacao.fim_do_ano.variacao_pct;
  const parts = [
    `AUM bruto de ${millions(h.aum_bruto)} em ${plural(h.fundos, 'fundo', 'fundos')}${ytd === null ? '' : ` (${signedPct(ytd)} no ano)`}${h.janela.ate ? `, com a última carteira de ${brDate(h.janela.ate)}` : ''}.`,
  ];
  if (day) {
    const s = day.por_situacao;
    const pending = s.ausente + s.divergente + s.a_validar;
    const detail = [
      s.ausente ? plural(s.ausente, 'ausente', 'ausentes') : null,
      s.divergente ? plural(s.divergente, 'divergente', 'divergentes') : null,
      s.a_validar ? `${s.a_validar.toLocaleString('pt-BR')} a validar` : null,
    ].filter(Boolean);
    parts.push(
      pending === 0
        ? `Em ${brDate(day.data)}, as ${plural(day.total, 'carteira', 'carteiras')} do dia estão validadas.`
        : `Em ${brDate(day.data)}, ${plural(s.validada, 'carteira validada', 'carteiras validadas')} de ${day.total.toLocaleString('pt-BR')}; ${pending.toLocaleString('pt-BR')} pendente${pending === 1 ? '' : 's'} (${detail.join(', ')}).`
    );
    const c = day.controles?.resumo;
    if (c) {
      parts.push(
        `${plural(c.rompimentos_abertos, 'rompimento de enquadramento aberto', 'rompimentos de enquadramento abertos')} e ${plural(c.sob_pressao, 'fundo sob pressão de liquidez', 'fundos sob pressão de liquidez')}.`
      );
    }
  }
  return parts.join(' ');
}
