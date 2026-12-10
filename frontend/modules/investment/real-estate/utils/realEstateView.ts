import type {
  CommercialState,
  LedgerKind,
  ProposalStatus,
  RealEstateProperty,
} from '../schemas/realEstate.schemas';

export type StockFilter = 'todos' | CommercialState;

export const STATE_LABELS: Record<CommercialState, string> = {
  vendido: 'Vendido',
  bloqueado: 'Bloqueado',
  em_negociacao: 'Em negociação',
  disponivel: 'Em carteira, à venda',
  fora_da_carteira: 'Fora da carteira',
  sem_carteira: 'Sem carteira',
};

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
      parts.push(asText(details.texto));
      break;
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
  ['venda', 'bloqueio', 'desbloqueio', 'anotacao', 'lancamento'].includes(kind);

export const LEDGER_KIND_LABELS: Record<LedgerKind, string> = {
  despesa: 'Despesa',
  custo: 'Custo',
  receita: 'Receita',
};

/** Quem lê o tipo: o que sai (despesa e custo) e o que entra (receita). */
export const LEDGER_KIND_HINTS: Record<LedgerKind, string> = {
  despesa: 'Repete-se enquanto o imóvel está na carteira: condomínio, IPTU, água, seguro.',
  custo: 'Gasto pontual: ITBI, reforma, corretagem, regularização.',
  receita: 'O que entra: aluguel, indenização.',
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
