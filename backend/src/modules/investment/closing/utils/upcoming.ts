/**
 * Os eventos próximos de Dashboard Geral › Operações (pedido do usuário de 16/11/2026). Puro:
 * junta o que vem das tabelas em linhas por data, sem calcular valor de evento.
 *
 * - Fundos: as ocorrências pendentes da agenda do fundo (Atividades › Agenda).
 * - Ativos: os vencimentos das carteiras mais recentes (um por ativo e data, com os fundos que o
 *   têm) e os pagamentos por vir dos eventos de ativos aprovados.
 */

export const UPCOMING_DEFAULT_DAYS = 30;

export const AGENDA_CATEGORY_LABELS: Record<string, string> = {
  auditoria: 'Auditoria',
  assembleia: 'Assembleia',
  regulatorio: 'Regulatório',
  analise: 'Análise',
  contratual: 'Contratual',
  operacional: 'Operacional',
  financeiro: 'Financeiro',
  outro: 'Outro',
};

export const ASSET_EVENT_LABELS: Record<string, string> = {
  rendimento: 'Pagamento de rendimento',
  juros: 'Pagamento de juros',
  amortizacao: 'Pagamento de amortização',
  vencimento: 'Pagamento de vencimento',
};

export interface MaturityLine {
  fundId: string;
  instrumentId: string | null;
  description: string;
  date: string;
  value: number;
}

export interface MaturityGroup {
  key: string;
  date: string;
  instrumentId: string | null;
  description: string;
  fundIds: string[];
  value: number;
}

/** Um vencimento por ativo e data: o mesmo papel em vários fundos (ou lotes) vira uma linha. */
export function groupMaturities(lines: MaturityLine[]): MaturityGroup[] {
  const groups = new Map<string, MaturityGroup>();
  for (const line of lines) {
    const key = `${line.instrumentId ?? `linha:${line.description}`}|${line.date}`;
    const group = groups.get(key) ?? {
      key,
      date: line.date,
      instrumentId: line.instrumentId,
      description: line.description,
      fundIds: [],
      value: 0,
    };
    group.value += line.value;
    if (!group.fundIds.includes(line.fundId)) group.fundIds.push(line.fundId);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description, 'pt-BR'),
  );
}
