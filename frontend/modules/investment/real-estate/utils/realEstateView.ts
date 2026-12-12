import type {
  CommercialState,
  DebtSituation,
  LawsuitKind,
  LawsuitRole,
  LawsuitStatus,
  LedgerKind,
  NoteKind,
  Periodicity,
  ProposalStatus,
  RealEstateProperty,
} from '../schemas/realEstate.schemas';

export type StockFilter = 'todos' | CommercialState;

export const STATE_LABELS: Record<CommercialState, string> = {
  vendido: 'Vendido',
  alugado: 'Alugado',
  bloqueado: 'Bloqueado',
  em_negociacao: 'Em negociação',
  disponivel: 'Disponível',
  sem_carteira: 'Sem carteira',
};

export const PERIODICITY_LABELS: Record<Periodicity, string> = {
  mensal: 'Mensal',
  bimestral: 'Bimestral',
  trimestral: 'Trimestral',
  semestral: 'Semestral',
  anual: 'Anual',
};

export const DEBT_SITUATION_LABELS: Record<DebtSituation, string> = {
  em_aberto: 'Em aberto',
  parcelado: 'Parcelado',
  em_negociacao: 'Em negociação',
  judicial: 'Judicial',
  quitado: 'Quitado',
};

export const LAWSUIT_KIND_LABELS: Record<LawsuitKind, string> = {
  execucao: 'Execução',
  cobranca: 'Ação de cobrança',
  despejo: 'Despejo',
  reintegracao_de_posse: 'Reintegração de posse',
  adjudicacao: 'Adjudicação',
  embargos: 'Embargos',
  recurso: 'Recurso',
  processo: 'Processo',
  outro: 'Outra demanda',
};

export const LAWSUIT_ROLE_LABELS: Record<LawsuitRole, string> = {
  autor: 'Autor',
  reu: 'Réu',
  terceiro: 'Terceiro interessado',
};

export const LAWSUIT_STATUS_LABELS: Record<LawsuitStatus, string> = {
  em_andamento: 'Em andamento',
  suspensa: 'Suspensa',
  sentenciada: 'Sentenciada',
  em_recurso: 'Em recurso',
  arquivada: 'Arquivada',
  encerrada: 'Encerrada',
};

export const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  juridico: 'Jurídico',
  obra: 'Obra e reforma',
  comercial: 'Comercial',
  financeiro: 'Financeiro',
  documental: 'Documental',
  vistoria: 'Vistoria',
  outro: 'Outro',
};

/** Sugestões de despesa recorrente (a pessoa pode digitar qualquer outra). */
export const RECURRING_SUGGESTIONS = [
  'Condomínio',
  'IPTU',
  'Água',
  'Energia elétrica',
  'Gás',
  'Seguro',
  'Internet',
  'Segurança',
] as const;

export const STAGE_LABELS: Record<ProposalStatus, string> = {
  recebida: 'Proposta recebida',
  em_analise: 'Em análise',
  aprovada: 'Aprovada',
  contrato_assinado: 'Contrato assinado',
  vendida: 'Vendida',
  recusada: 'Recusada',
};

/** A etapa seguinte que se avança na tela (a venda se registra à parte). */
export function advanceTarget(
  stage: ProposalStatus
): 'em_analise' | 'aprovada' | 'contrato_assinado' | null {
  if (stage === 'recebida') return 'em_analise';
  if (stage === 'em_analise') return 'aprovada';
  if (stage === 'aprovada') return 'contrato_assinado';
  return null;
}

/** Proposta em curso: ainda pode avançar, ser recusada ou virar venda. */
export const isOpenProposal = (stage: ProposalStatus, expired: boolean) =>
  !expired && ['recebida', 'em_analise', 'aprovada', 'contrato_assinado'].includes(stage);

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Os imóveis do estado escolhido e da busca (a ordem vem pronta da API). */
export function filterProperties(
  properties: RealEstateProperty[],
  filter: StockFilter,
  search: string
): RealEstateProperty[] {
  const term = fold(search);
  return properties.filter((property) => {
    if (filter !== 'todos' && property.estado !== filter) return false;
    if (!term) return true;
    const haystack = fold(
      [property.nome, property.empreendimento, property.matricula, property.fundo_nome]
        .filter(Boolean)
        .join(' ')
    );
    return haystack.includes(term);
  });
}

/** A matrícula como se lê: com o ponto de milhar (29520 vira 29.520). Sem ela, traço. */
export function registrationLabel(value: string | null): string {
  if (!value) return '—';
  return /^\d+$/.test(value) ? value.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : value;
}

/**
 * Número digitado em português ("1.234,56", "450000") para número. Vazio vira nulo; texto que não
 * é número vira `NaN`, para a tela recusar.
 */
export function parseMoney(text: string): number | null {
  const value = text.trim();
  if (value === '') return null;
  const normalized = value.includes(',') ? value.replace(/\./g, '').replace(',', '.') : value;
  return Number(normalized);
}
const asText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;

const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** O resumo de uma linha da linha do tempo, na forma que a pessoa lê. */
export function eventSummary(
  kind: string,
  details: Record<string, unknown>,
  money: (value: number) => string
): string {
  const parts: (string | null)[] = [];
  switch (kind) {
    case 'proposta_criada': {
      const value = asNumber(details.valor);
      parts.push(asText(details.cliente), value === null ? null : money(value));
      break;
    }
    case 'proposta_etapa': {
      const stage = asText(details.etapa) as ProposalStatus | null;
      parts.push(stage ? STAGE_LABELS[stage] : null, asText(details.nota));
      break;
    }
    case 'proposta_recusada':
      parts.push(asText(details.motivo));
      break;
    case 'venda': {
      const price = asNumber(details.preco);
      parts.push(
        price === null ? 'preço não informado' : money(price),
        asText(details.comprador),
        asText(details.nota)
      );
      break;
    }
    case 'bloqueio':
      parts.push(asText(details.justificativa));
      break;
    case 'desbloqueio':
      parts.push(asText(details.nota));
      break;
    case 'anotacao':
      {
        const noteKind = asText(details.tipo) as NoteKind | null;
        parts.push(noteKind ? NOTE_KIND_LABELS[noteKind] : null, asText(details.texto));
        break;
      }
      break;
    case 'estado_manual': {
      const state = asText(details.estado) as CommercialState | null;
      parts.push(state ? STATE_LABELS[state] : null, asText(details.justificativa));
      break;
    }
    case 'locacao': {
      const rent = asNumber(details.aluguel);
      parts.push(
        asText(details.inquilino),
        rent === null ? null : `${money(rent)} por mês`,
        asText(details.nota)
      );
      break;
    }
    case 'fim_locacao':
      parts.push(asText(details.nota));
      break;
    case 'premissas':
      parts.push(
        PREMISE_LABELS.filter(([key]) => details[key] !== undefined && details[key] !== null)
          .map(([, label]) => label)
          .join(', ') || null,
        asText(details.nota)
      );
      break;
    case 'despesa_recorrente': {
      const value = asNumber(details.valor);
      const periodicity = asText(details.periodicidade) as Periodicity | null;
      parts.push(
        asText(details.descricao),
        value === null ? null : money(value),
        periodicity ? PERIODICITY_LABELS[periodicity].toLowerCase() : null
      );
      break;
    }
    case 'debito': {
      const value = asNumber(details.valor);
      const situation = asText(details.situacao) as DebtSituation | null;
      parts.push(
        asText(details.descricao),
        value === null ? null : money(value),
        situation ? DEBT_SITUATION_LABELS[situation] : null
      );
      break;
    }
    case 'debito_situacao': {
      const situation = asText(details.situacao) as DebtSituation | null;
      parts.push(situation ? DEBT_SITUATION_LABELS[situation] : null);
      break;
    }
    case 'parcela': {
      const value = asNumber(details.valor);
      const count = asNumber(details.quantidade) ?? 1;
      const periodicity = asText(details.periodicidade) as Periodicity | null;
      parts.push(
        asText(details.descricao),
        value === null ? null : count > 1 ? `${count} × ${money(value)}` : money(value),
        count > 1 && periodicity ? PERIODICITY_LABELS[periodicity].toLowerCase() : null
      );
      break;
    }
    case 'demanda_judicial': {
      const lawsuitKind = asText(details.tipo) as LawsuitKind | null;
      const role = asText(details.papel) as LawsuitRole | null;
      const claim = asNumber(details.valor_da_causa);
      parts.push(
        lawsuitKind ? LAWSUIT_KIND_LABELS[lawsuitKind] : null,
        asText(details.descricao),
        role ? LAWSUIT_ROLE_LABELS[role] : null,
        asText(details.numero),
        claim === null ? null : `causa de ${money(claim)}`
      );
      break;
    }
    case 'demanda_situacao': {
      const status = asText(details.situacao) as LawsuitStatus | null;
      parts.push(status ? LAWSUIT_STATUS_LABELS[status] : null);
      break;
    }
    case 'carteira_primeira':
    case 'carteira_ultima': {
      const value = asNumber(details.valor);
      parts.push(value === null ? null : money(value));
      break;
    }
    case 'lancamento': {
      const kind = asText(details.tipo) as LedgerKind | null;
      const value = asNumber(details.valor);
      parts.push(
        kind ? LEDGER_KIND_LABELS[kind] : null,
        asText(details.descricao),
        value === null ? null : money(value)
      );
      break;
    }
    default:
      break;
  }
  return parts.filter(Boolean).join(' · ');
}

/** O fato se pode estornar na tela (a proposta se corrige recusando). */
export const isReversible = (kind: string) =>
  [
    'venda',
    'bloqueio',
    'desbloqueio',
    'anotacao',
    'lancamento',
    'locacao',
    'fim_locacao',
    'premissas',
    'despesa_recorrente',
    'debito',
    'debito_situacao',
    'parcela',
    'demanda_judicial',
    'demanda_situacao',
    'estado_manual',
  ].includes(kind);

/** Os campos das premissas, na ordem em que a ficha os mostra. */
export const PREMISE_LABELS: [string, string][] = [
  ['data_aquisicao', 'data de aquisição'],
  ['valor_aquisicao', 'valor de aquisição'],
  ['valor_contabil', 'valor contábil'],
  ['valor_mercado', 'valor de mercado'],
  ['preco_pedido', 'preço pedido'],
  ['comissao_pct', 'comissão'],
  ['valor_liquido_fundo', 'líquido do fundo'],
  ['data_estoque', 'entrada em estoque'],
  ['data_desligamento', 'desligamento'],
  ['retomado', 'retomado'],
];

/**
 * O formulário das premissas vira o corpo da API: só os campos preenchidos vão (campo vazio nunca
 * apaga o que já estava). Texto que não é número ou data inválida volta como erro.
 */
export function parsePremisesForm(
  form: Record<string, string>,
  today: string
): { ok: true; value: Record<string, string | number | boolean> } | { ok: false; message: string } {
  const value: Record<string, string | number | boolean> = {};
  for (const key of ['valor_aquisicao', 'valor_contabil', 'valor_mercado', 'preco_pedido']) {
    const parsed = parseMoney(form[key] ?? '');
    if (parsed === null) continue;
    if (Number.isNaN(parsed) || parsed < 0) {
      return { ok: false, message: 'Os valores têm de ser números, sem negativos.' };
    }
    value[key] = parsed;
  }
  const net = parseMoney(form.valor_liquido_fundo ?? '');
  if (net !== null) {
    if (Number.isNaN(net) || net < 0) {
      return { ok: false, message: 'O líquido do fundo tem de ser um número, sem negativo.' };
    }
    value.valor_liquido_fundo = net;
  }
  const commission = parseMoney(form.comissao_pct ?? '');
  if (commission !== null) {
    if (Number.isNaN(commission) || commission < 0 || commission > 100) {
      return { ok: false, message: 'A comissão vai de 0 a 100%.' };
    }
    value.comissao_pct = commission;
  }
  for (const key of ['data_aquisicao', 'data_estoque', 'data_desligamento']) {
    const date = form[key] ?? '';
    if (date === '') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) {
      return { ok: false, message: 'As datas não podem ser futuras.' };
    }
    value[key] = date;
  }
  if (form.retomado === 'sim') value.retomado = true;
  if (Object.keys(value).length === 0) {
    return { ok: false, message: 'Informe ao menos uma premissa.' };
  }
  return { ok: true, value };
}

export const LEDGER_KIND_LABELS: Record<LedgerKind, string> = {
  despesa: 'Despesa',
  custo: 'Custo',
  receita: 'Receita',
};

/** Sugestões de categoria (a pessoa pode digitar qualquer outra). */
export const LEDGER_CATEGORIES = [
  'Condomínio',
  'IPTU',
  'Água',
  'Energia elétrica',
  'Seguro',
  'Manutenção',
  'Reforma',
  'ITBI',
  'Corretagem',
  'Regularização',
  'Aluguel',
] as const;

export interface LedgerForm {
  tipo: LedgerKind;
  categoria: string;
  descricao: string;
  valor: string;
  data: string;
  nota: string;
}

/**
 * O formulário do lançamento vira o corpo da API, ou diz o que está errado. A conferência de
 * verdade é a do servidor (a data não pode ser futura, o valor é positivo); aqui só se evita a ida
 * e volta com o erro mais comum.
 */
export function parseLedgerForm(
  form: LedgerForm,
  today: string
):
  | {
      ok: true;
      value: {
        tipo: LedgerKind;
        categoria: string | null;
        descricao: string;
        valor: number;
        data: string;
        nota: string | null;
      };
    }
  | { ok: false; message: string } {
  if (form.descricao.trim() === '') return { ok: false, message: 'Descreva o lançamento.' };
  const value = parseMoney(form.valor);
  if (value === null || Number.isNaN(value) || !(value > 0)) {
    return {
      ok: false,
      message: 'O valor tem de ser um número maior que zero; o tipo diz se entra ou sai.',
    };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.data)) {
    return { ok: false, message: 'Informe a data em que o valor foi pago ou recebido.' };
  }
  if (form.data > today) return { ok: false, message: 'A data não pode ser futura.' };
  return {
    ok: true,
    value: {
      tipo: form.tipo,
      categoria: form.categoria.trim() || null,
      descricao: form.descricao.trim(),
      valor: value,
      data: form.data,
      nota: form.nota.trim() || null,
    },
  };
}

/** AAAA-MM como se lê: mm/aaaa. */
export const monthLabel = (month: string): string => {
  const [year, number] = month.split('-');
  return `${number}/${year}`;
};
