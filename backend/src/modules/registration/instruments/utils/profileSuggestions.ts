import type { FieldSource } from './loadRows';
import {
  applyProfilePatch,
  appliesTo,
  checkProfileConsistency,
  checkValue,
  profileGroups,
  type ProfileValue,
} from './profileFields';

/**
 * O que a ficha já traz na primeira carga (pedido do usuário de 4/12/2026): o XML do administrador
 * e, no crédito, o que a servicer informa. O service grava isso como a primeira versão da ficha,
 * com a fonte por campo, e só nessa vez: depois a ficha é do analista (o XML pode vir errado e a
 * correção dele prevalece). Funções puras: a leitura do banco é do repository.
 *
 * Regra de dado 2: só entra o que identifica. `BR0000000000` e o zero de um campo numérico são
 * ausência, não valor. Regra de dado 3: a precedência é declarada, por fonte, na ordem em que o
 * service as passa (servicer antes do XML); a primeira que traz um campo válido vence.
 */

export interface ProfileSuggestion {
  value: ProfileValue;
  /** `xml_anbima`, `servicer` ou `sistema_anterior`. */
  source: string;
  /** O dia a que o dado se refere (a posição do XML, a data-base da servicer). */
  refDate: string;
}
export type ProfileSuggestions = Record<string, ProfileSuggestion>;

export interface SuggestionSource {
  source: string;
  refDate: string;
  values: Record<string, ProfileValue | undefined>;
}

/** Os códigos de indexador do leiaute ANBIMA (e os nomes por extenso) para os ids do catálogo. */
const INDEXER_CODES: Record<string, string> = {
  IAP: 'ipca',
  IPCA: 'ipca',
  IGM: 'igpm',
  IGPM: 'igpm',
  'IGP-M': 'igpm',
  INCC: 'incc',
  DI1: 'cdi',
  DI: 'cdi',
  CDI: 'cdi',
  SEL: 'selic',
  SELIC: 'selic',
  TR: 'tr',
  PRE: 'pre',
  PRÉ: 'pre',
  PREFIXADO: 'pre',
};

/** Indexador desconhecido não vira sugestão: melhor em branco do que "outro" inventado. */
export function indexerId(code: string | null | undefined): string | undefined {
  return code ? INDEXER_CODES[code.trim().toUpperCase()] : undefined;
}

/** O `codativo` do título público é o código SELIC do tipo, e não o de um papel (regra de dado 2). */
const GOVERNMENT_BOND_TYPES: Record<string, string> = {
  '100000': 'ltn',
  '210100': 'lft',
  '760199': 'ntn_b',
  '760100': 'ntn_b_principal',
  '770100': 'ntn_c',
  '950199': 'ntn_f',
};
const BONDS_WITH_COUPON = new Set(['ntn_b', 'ntn_f', 'ntn_c']);

/** Final do código de negociação da ação na B3: 3 ON, 4 PN, 5 PNA, 6 PNB, 11 unit, 3x BDR. */
const STOCK_KINDS: Record<string, string> = {
  '3': 'on',
  '4': 'pn',
  '5': 'pna',
  '6': 'pnb',
  '11': 'unit',
};

function dayOf(raw: string | undefined): string | undefined {
  const match = raw ? /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw.trim()) : null;
  if (!match) return undefined;
  const iso = `${match[1]}-${match[2]}-${match[3]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : undefined;
}

function numberOf(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const text = raw.trim().replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : undefined;
}

/** O campo numérico do XML vem `0` quando não se aplica: zero não é sugestão. */
const positive = (n: number | undefined): number | undefined =>
  n !== undefined && n > 0 ? n : undefined;

const text = (raw: string | undefined): string | undefined => raw?.trim() || undefined;

export interface PositionLineInput {
  block: string;
  /** Os campos do bloco do XML, em texto, como vieram. */
  fields: Record<string, string>;
}

/** Do bloco do XML para os campos da ficha. Só o que o bloco traz com segurança. */
export function fromPositionLine({
  block,
  fields: f,
}: PositionLineInput): Record<string, ProfileValue | undefined> {
  switch (block) {
    case 'titprivado': {
      const indexador = indexerId(f.indexador);
      return {
        data_emissao: dayOf(f.dtemissao),
        data_vencimento: dayOf(f.dtvencimento),
        indexador,
        taxa: positive(numberOf(f.coupom)),
        percentual_indice: indexador === 'pre' ? undefined : positive(numberOf(f.percindex)),
        valor_unitario_emissao: positive(numberOf(f.puemissao)),
      };
    }
    case 'titpublico': {
      const type = GOVERNMENT_BOND_TYPES[f.codativo ?? ''];
      return {
        tipo_titulo: type,
        data_emissao: dayOf(f.dtemissao),
        data_vencimento: dayOf(f.dtvencimento),
        indexador: indexerId(f.indexador),
        // O `coupom` do LFT e do LTN não é cupom: só o papel que paga cupom o traz.
        cupom: type && BONDS_WITH_COUPON.has(type) ? positive(numberOf(f.coupom)) : undefined,
      };
    }
    case 'acoes': {
      const code = text(f.codativo)?.toUpperCase();
      const match = code ? /^[A-Z]{4}(\d{1,2})$/.exec(code) : null;
      const suffix = match?.[1];
      return {
        especie: suffix
          ? (STOCK_KINDS[suffix] ?? (/^3\d$/.test(suffix) ? 'bdr' : undefined))
          : undefined,
        bolsa: match ? 'b3' : undefined,
        moeda: match ? 'BRL' : undefined,
      };
    }
    case 'opcoesacoes': {
      const code = text(f.codativo)?.toUpperCase();
      // Série de opção na B3: a letra depois do código do ativo dá o mês e o tipo (A–L compra, M–X venda).
      const series = code ? /^[A-Z]{4}([A-X])\d/.exec(code)?.[1] : undefined;
      return {
        ativo_objeto: text(f.ativobase)?.toUpperCase(),
        preco_exercicio: positive(numberOf(f.precoexercicio)),
        data_vencimento: dayOf(f.dtvencimento),
        tipo_opcao: series ? (series <= 'L' ? 'call' : 'put') : undefined,
      };
    }
    case 'cotas':
      return { cnpj_fundo: text(f.cnpjfundo) };
    case 'imoveis': {
      const address = [text(f.logradouro), text(f.numero), text(f.complemento)].filter(Boolean);
      return {
        endereco: address.length > 0 ? address.join(', ') : undefined,
        cidade: text(f.cidade),
        uf: text(f.estado)?.toUpperCase(),
        cep: text(f.cep)?.replace(/\D/g, '') || undefined,
        empreendimento: text(f.nomecomercial),
      };
    }
    default:
      return {};
  }
}

export interface FundHeaderInput {
  managerName: string | null;
  administratorName: string | null;
  custodianName: string | null;
}

/** O header do XML do fundo investido, quando ele é um fundo da casa: gestor, administrador, custodiante. */
export function fromFundHeader(header: FundHeaderInput): Record<string, ProfileValue | undefined> {
  return {
    gestor: text(header.managerName ?? undefined),
    administrador: text(header.administratorName ?? undefined),
    custodiante: text(header.custodianName ?? undefined),
  };
}

export interface CreditFactInput {
  debtorName: string | null;
  rate: number | null;
  indexer: string | null;
  maturity: string | null;
  issuedAmount: number | null;
  amortization: string | null;
}

const AMORTIZATIONS: Record<string, string> = { PRICE: 'price', SAC: 'sac' };

/** O que a servicer diz da CCI: a fonte do contrato, com precedência sobre o XML. */
export function fromCreditFact(fact: CreditFactInput): Record<string, ProfileValue | undefined> {
  return {
    devedor: text(fact.debtorName ?? undefined),
    taxa: fact.rate ?? undefined,
    indexador: indexerId(fact.indexer),
    data_vencimento: dayOf(fact.maturity ?? undefined),
    montante_emitido: positive(fact.issuedAmount ?? undefined),
    amortizacao: fact.amortization
      ? AMORTIZATIONS[fact.amortization.trim().toUpperCase()]
      : undefined,
  };
}

/**
 * Junta as fontes, na ordem de precedência, e deixa só o que o catálogo da categoria aceita: campo
 * que não existe no tipo, valor fora da lista ou da faixa e campo que não se aplica (o `% do
 * indexador` de um prefixado) saem. `saved` é a ficha que já vale, para a aplicabilidade.
 */
export function buildSuggestions(
  category: string,
  sources: SuggestionSource[],
  saved: Record<string, ProfileValue>,
): ProfileSuggestions {
  const catalog = new Map(
    profileGroups(category).flatMap((group) => group.fields.map((field) => [field.key, field])),
  );
  const picked: ProfileSuggestions = {};
  for (const source of sources) {
    for (const [key, raw] of Object.entries(source.values)) {
      const field = catalog.get(key);
      if (!field || raw === undefined || key in picked) continue;
      const checked = checkValue(field, raw);
      if (!checked.ok || checked.value === null) continue;
      picked[key] = { value: checked.value, source: source.source, refDate: source.refDate };
    }
  }
  const effective: Record<string, ProfileValue> = {
    ...Object.fromEntries(Object.entries(picked).map(([key, s]) => [key, s.value])),
    ...saved,
  };
  for (const key of Object.keys(picked)) {
    const field = catalog.get(key);
    if (field && !appliesTo(field, effective)) delete picked[key];
  }
  return picked;
}

/**
 * A primeira versão da ficha, montada só com o que as fontes trazem: cada campo com a fonte que o
 * trouxe, sem autor (foi o sistema) e na hora da carga. Nulo quando nada entra ou quando o
 * conjunto deixa a ficha inconsistente: melhor ficha vazia do que uma que o catálogo recusaria.
 */
export function firstVersion(
  category: string,
  sources: SuggestionSource[],
  now: Date,
): { fields: Record<string, ProfileValue>; fieldSources: Record<string, FieldSource> } | null {
  const picked = buildSuggestions(category, sources, {});
  let fields: Record<string, ProfileValue> = {};
  let fieldSources: Record<string, FieldSource> = {};
  for (const source of new Set(Object.values(picked).map((s) => s.source))) {
    const values = Object.fromEntries(
      Object.entries(picked)
        .filter(([, s]) => s.source === source)
        .map(([key, s]) => [key, s.value]),
    );
    ({ fields, fieldSources } = applyProfilePatch(fields, fieldSources, values, {
      fonte: source,
      autor: null,
      em: now.toISOString(),
    }));
  }
  if (Object.keys(fields).length === 0) return null;
  return checkProfileConsistency(category, fields).ok ? { fields, fieldSources } : null;
}
