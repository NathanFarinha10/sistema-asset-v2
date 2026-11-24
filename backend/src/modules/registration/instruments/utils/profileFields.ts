import { isValidCnpj } from '@shared/domain/cnpj';

/**
 * A ficha por tipo do instrumento (pedido do usuário de 16/11/2026): os campos próprios de cada
 * categoria, definidos aqui e não no banco (a tabela guarda `{ campo: valor }`). Começa pela
 * família de crédito: uma base comum (emissão, remuneração, partes, garantias e rating) e os
 * campos de cada tipo (a securitizadora e o regime fiduciário do CRI e do CRA, a espécie da
 * debênture…). Ponto de partida: a ficha de crédito do sistema anterior (pacote cadastro-mestre,
 * `credito-monitor-types`), ampliada com a proposta aprovada pelo usuário.
 */

export type ProfileFieldType =
  | 'text'
  | 'longtext'
  | 'cnpj'
  | 'date'
  | 'integer'
  | 'decimal'
  | 'money'
  | 'percent'
  | 'enum'
  | 'boolean';

export interface ProfileField {
  key: string;
  label: string;
  type: ProfileFieldType;
  options?: { id: string; label: string }[];
  hint?: string;
}

export interface ProfileGroup {
  id: string;
  label: string;
  fields: ProfileField[];
}

const opts = (pairs: [string, string][]) => pairs.map(([id, label]) => ({ id, label }));

const PERIODS = opts([
  ['mensal', 'Mensal'],
  ['trimestral', 'Trimestral'],
  ['semestral', 'Semestral'],
  ['anual', 'Anual'],
  ['no_vencimento', 'No vencimento'],
]);

const BASE: ProfileGroup[] = [
  {
    id: 'emissao',
    label: 'Emissão',
    fields: [
      { key: 'emissao_numero', label: 'Emissão', type: 'text', hint: 'Ex.: 4ª emissão' },
      { key: 'serie', label: 'Série', type: 'text' },
      { key: 'data_emissao', label: 'Data de emissão', type: 'date' },
      { key: 'data_vencimento', label: 'Data de vencimento', type: 'date' },
      { key: 'quantidade_emitida', label: 'Quantidade emitida', type: 'integer' },
      { key: 'valor_unitario_emissao', label: 'Valor nominal unitário na emissão', type: 'money' },
      { key: 'montante_emitido', label: 'Montante emitido', type: 'money' },
      {
        key: 'regime_oferta',
        label: 'Regime de oferta',
        type: 'enum',
        options: opts([
          ['cvm_160', 'CVM 160'],
          ['cvm_476', 'CVM 476'],
          ['cvm_400', 'CVM 400'],
          ['privada', 'Colocação privada'],
        ]),
      },
    ],
  },
  {
    id: 'remuneracao',
    label: 'Remuneração',
    fields: [
      {
        key: 'indexador',
        label: 'Indexador',
        type: 'enum',
        options: opts([
          ['ipca', 'IPCA'],
          ['igpm', 'IGP-M'],
          ['incc', 'INCC'],
          ['cdi', 'CDI'],
          ['pre', 'Prefixado'],
          ['outro', 'Outro'],
        ]),
      },
      { key: 'taxa', label: 'Taxa ou spread (% a.a.)', type: 'percent' },
      { key: 'percentual_indice', label: '% do índice', type: 'percent', hint: 'Ex.: 110% do CDI' },
      { key: 'periodicidade_juros', label: 'Pagamento de juros', type: 'enum', options: PERIODS },
      {
        key: 'amortizacao',
        label: 'Amortização',
        type: 'enum',
        options: opts([
          ['bullet', 'No vencimento (bullet)'],
          ['mensal', 'Mensal'],
          ['trimestral', 'Trimestral'],
          ['semestral', 'Semestral'],
          ['anual', 'Anual'],
          ['price', 'Tabela Price'],
          ['sac', 'SAC'],
          ['outra', 'Outra'],
        ]),
      },
      { key: 'carencia_meses', label: 'Carência (meses)', type: 'integer' },
    ],
  },
  {
    id: 'partes',
    label: 'Partes',
    fields: [
      { key: 'devedor', label: 'Devedor ou cedente', type: 'text' },
      { key: 'devedor_cnpj', label: 'CNPJ do devedor ou cedente', type: 'cnpj' },
      { key: 'agente_fiduciario', label: 'Agente fiduciário', type: 'text' },
      { key: 'servicer', label: 'Servicer', type: 'text' },
      { key: 'custodiante', label: 'Custodiante', type: 'text' },
    ],
  },
  {
    id: 'garantias',
    label: 'Garantias',
    fields: [
      { key: 'alienacao_fiduciaria', label: 'Alienação fiduciária de imóvel', type: 'boolean' },
      { key: 'cessao_fiduciaria', label: 'Cessão fiduciária de recebíveis', type: 'boolean' },
      { key: 'fundo_reserva', label: 'Fundo de reserva', type: 'boolean' },
      { key: 'fundo_obras', label: 'Fundo de obras', type: 'boolean' },
      { key: 'coobrigacao', label: 'Coobrigação', type: 'boolean' },
      { key: 'aval_fianca', label: 'Aval ou fiança', type: 'boolean' },
      { key: 'razao_minima_garantia', label: 'Razão mínima de garantia (%)', type: 'percent' },
      { key: 'garantias_descricao', label: 'Descrição das garantias', type: 'longtext' },
    ],
  },
  {
    id: 'rating',
    label: 'Rating',
    fields: [
      { key: 'rating_agencia', label: 'Agência', type: 'text' },
      { key: 'rating_nota', label: 'Nota', type: 'text', hint: 'Ex.: brAA-' },
      { key: 'rating_data', label: 'Data do rating', type: 'date' },
    ],
  },
];

const SECURITIZATION: ProfileField[] = [
  { key: 'securitizadora', label: 'Securitizadora', type: 'text' },
  { key: 'securitizadora_cnpj', label: 'CNPJ da securitizadora', type: 'cnpj' },
  {
    key: 'classe',
    label: 'Classe',
    type: 'enum',
    options: opts([
      ['unica', 'Única'],
      ['senior', 'Sênior'],
      ['mezanino', 'Mezanino'],
      ['subordinada', 'Subordinada'],
    ]),
  },
  { key: 'regime_fiduciario', label: 'Regime fiduciário', type: 'boolean' },
];

/** Os campos próprios de cada tipo, por grupo da base. */
const EXTRAS: Record<string, Partial<Record<string, ProfileField[]>>> = {
  cri: {
    emissao: SECURITIZATION,
    partes: [{ key: 'lastro', label: 'Lastro', type: 'text', hint: 'Ex.: CCI de contratos' }],
  },
  cra: {
    emissao: SECURITIZATION,
    partes: [{ key: 'lastro', label: 'Lastro', type: 'text', hint: 'Ex.: CDCA, CPR' }],
  },
  debenture: {
    emissao: [
      {
        key: 'especie',
        label: 'Espécie',
        type: 'enum',
        options: opts([
          ['quirografaria', 'Quirografária'],
          ['garantia_real', 'Com garantia real'],
          ['flutuante', 'Com garantia flutuante'],
          ['subordinada', 'Subordinada'],
        ]),
      },
      { key: 'incentivada', label: 'Incentivada (Lei 12.431)', type: 'boolean' },
      { key: 'conversivel', label: 'Conversível em ações', type: 'boolean' },
    ],
  },
  ccb: {
    partes: [{ key: 'credor_original', label: 'Instituição credora original', type: 'text' }],
  },
  cci: {
    emissao: [
      {
        key: 'tipo_cci',
        label: 'Tipo de CCI',
        type: 'enum',
        options: opts([
          ['integral', 'Integral'],
          ['fracionaria', 'Fracionária'],
        ]),
      },
    ],
    garantias: [
      { key: 'imovel_matricula', label: 'Matrícula do imóvel', type: 'text' },
      { key: 'cartorio', label: 'Cartório de registro', type: 'text' },
    ],
  },
  nota_comercial: {},
};

/**
 * A ficha do imóvel (pacote real-estate-assets): a unidade autônoma, com a matrícula, o
 * cartório e o que o sistema anterior guardava no cadastro dela. Tem grupos próprios, porque a
 * base de crédito não serve. Valores, status, propostas e fluxos não estão aqui: valor vem da
 * carteira, e o estado do imóvel deriva de eventos, não de um campo digitado.
 */
const REAL_ESTATE_GROUPS: ProfileGroup[] = [
  {
    id: 'identificacao',
    label: 'Identificação',
    fields: [
      { key: 'empreendimento', label: 'Empreendimento', type: 'text', hint: 'Ex.: Bella' },
      { key: 'torre', label: 'Torre ou bloco', type: 'text', hint: 'Ex.: Aurora' },
      { key: 'unidade', label: 'Unidade', type: 'text', hint: 'Ex.: 101' },
      { key: 'tipo_unidade', label: 'Tipo da unidade', type: 'text', hint: 'Ex.: Apartamento' },
      { key: 'area_total', label: 'Área total (m²)', type: 'decimal' },
    ],
  },
  {
    id: 'localizacao',
    label: 'Localização',
    fields: [
      { key: 'endereco', label: 'Endereço', type: 'text' },
      { key: 'cidade', label: 'Cidade', type: 'text' },
      { key: 'uf', label: 'UF', type: 'text' },
      { key: 'cep', label: 'CEP', type: 'text' },
    ],
  },
  {
    id: 'registro',
    label: 'Registro e documentação',
    fields: [
      {
        key: 'cartorio',
        label: 'Cartório de registro',
        type: 'text',
        hint: 'A matrícula só vale dentro do cartório',
      },
      { key: 'matricula_data', label: 'Matrícula atualizada em', type: 'date' },
      { key: 'certidao_onus_data', label: 'Certidão de ônus de', type: 'date' },
      { key: 'indisponivel', label: 'Indisponível', type: 'boolean' },
      {
        key: 'indisponibilidade_descricao',
        label: 'Motivo da indisponibilidade',
        type: 'longtext',
      },
    ],
  },
  {
    id: 'vagas',
    label: 'Vagas e escaninhos',
    fields: [
      { key: 'garagens', label: 'Garagens', type: 'text', hint: 'Ex.: 52/52A' },
      { key: 'escaninhos', label: 'Escaninhos', type: 'text', hint: 'Ex.: 50' },
    ],
  },
];

/**
 * A ficha da participação societária (pacote real-estate-equity): o empreendimento de private
 * equity imobiliário, a holding e a SPE. Só o cadastral: quem detém quanto é o quadro societário
 * (`ownership.ts`), e VGV, custo, fluxo, obra e valor são do motor de projeção e da carteira,
 * nunca campo digitado.
 */
const PARTICIPATION_GROUPS: ProfileGroup[] = [
  {
    id: 'identificacao',
    label: 'Identificação',
    fields: [
      {
        key: 'natureza',
        label: 'Natureza',
        type: 'enum',
        options: opts([
          ['empreendimento', 'Empreendimento'],
          ['holding', 'Holding'],
          ['spe', 'SPE'],
          ['incorporadora', 'Incorporadora'],
          ['outra', 'Outra'],
        ]),
      },
      {
        key: 'spe_nome',
        label: 'SPE do empreendimento',
        type: 'text',
        hint: 'Ex.: RP013 Cons. Inc. Ltda',
      },
      { key: 'spe_cnpj', label: 'CNPJ da SPE', type: 'cnpj' },
    ],
  },
  {
    id: 'localizacao',
    label: 'Localização',
    fields: [
      { key: 'cidade', label: 'Cidade', type: 'text' },
      { key: 'uf', label: 'UF', type: 'text' },
    ],
  },
  {
    id: 'participacao_informada',
    label: 'Participação informada pela fonte',
    fields: [
      {
        key: 'participacao_efetiva_informada',
        label: 'Participação efetiva da HDI (%)',
        type: 'percent',
        hint: 'Look-through que a planilha traz, não calculado; o quadro societário traz os percentuais diretos',
      },
    ],
  },
];

/** As categorias com grupos próprios, fora da base de crédito. */
const CUSTOM_GROUPS: Record<string, ProfileGroup[]> = {
  imovel: REAL_ESTATE_GROUPS,
  participacao: PARTICIPATION_GROUPS,
};

/** As categorias que já têm ficha própria (a família de crédito, o imóvel e a participação). */
export const PROFILE_CATEGORIES = [...Object.keys(EXTRAS), ...Object.keys(CUSTOM_GROUPS)];

export function hasProfile(category: string): boolean {
  return category in EXTRAS || category in CUSTOM_GROUPS;
}

/** Os grupos e campos da ficha de uma categoria; vazio se ela ainda não tem ficha. */
export function profileGroups(category: string): ProfileGroup[] {
  const custom = CUSTOM_GROUPS[category];
  if (custom) return custom;
  const extras = EXTRAS[category];
  if (!extras) return [];
  return BASE.map((group) => ({
    ...group,
    fields: [...(extras[group.id] ?? []), ...group.fields],
  }));
}

export type ProfileValue = string | number | boolean;

export type ProfileCheck =
  | { ok: true; values: Record<string, ProfileValue | null> }
  | { ok: false; field: string; message: string };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function checkValue(
  field: ProfileField,
  raw: unknown,
): { ok: true; value: ProfileValue | null } | { ok: false; message: string } {
  if (raw === null || raw === '') return { ok: true, value: null };
  switch (field.type) {
    case 'text':
    case 'longtext': {
      if (typeof raw !== 'string') return { ok: false, message: 'deve ser texto' };
      const text = raw.trim();
      const max = field.type === 'text' ? 300 : 4000;
      if (text.length > max) return { ok: false, message: `tem no máximo ${max} caracteres` };
      return { ok: true, value: text || null };
    }
    case 'cnpj': {
      const digits = typeof raw === 'string' ? raw.replace(/\D/g, '') : '';
      if (!isValidCnpj(digits)) return { ok: false, message: 'não é um CNPJ válido' };
      return { ok: true, value: digits };
    }
    case 'date': {
      if (typeof raw !== 'string' || !ISO_DAY.test(raw)) {
        return { ok: false, message: 'deve ser uma data (AAAA-MM-DD)' };
      }
      return { ok: true, value: raw };
    }
    case 'integer': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isInteger(n) || n < 0) return { ok: false, message: 'deve ser um inteiro ≥ 0' };
      return { ok: true, value: n };
    }
    case 'decimal':
    case 'money':
    case 'percent': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) return { ok: false, message: 'deve ser um número' };
      if (field.type === 'money' && n < 0) return { ok: false, message: 'não pode ser negativo' };
      return { ok: true, value: n };
    }
    case 'enum': {
      if (typeof raw !== 'string' || !field.options?.some((o) => o.id === raw)) {
        return { ok: false, message: 'tem um valor fora da lista' };
      }
      return { ok: true, value: raw };
    }
    case 'boolean':
      if (typeof raw !== 'boolean') return { ok: false, message: 'deve ser sim ou não' };
      return { ok: true, value: raw };
  }
}

/**
 * Confere uma mudança na ficha contra o catálogo da categoria (função pura). `null` ou texto
 * vazio limpa o campo; campo fora do catálogo é recusado, nunca gravado em silêncio.
 */
export function checkProfilePatch(category: string, patch: Record<string, unknown>): ProfileCheck {
  const fields = new Map(profileGroups(category).flatMap((g) => g.fields.map((f) => [f.key, f])));
  const values: Record<string, ProfileValue | null> = {};
  for (const [key, raw] of Object.entries(patch)) {
    const field = fields.get(key);
    if (!field) return { ok: false, field: key, message: 'não existe na ficha deste tipo' };
    const checked = checkValue(field, raw);
    if (!checked.ok) return { ok: false, field: field.label, message: checked.message };
    values[key] = checked.value;
  }
  return { ok: true, values };
}

/**
 * Aplica a mudança sobre a ficha que valia: só o campo alterado muda de fonte (regra de dado
 * 3); `null` remove o campo. Devolve os campos que de fato mudaram.
 */
export function applyProfilePatch<S>(
  current: Record<string, ProfileValue>,
  sources: Record<string, S>,
  values: Record<string, ProfileValue | null>,
  source: S,
): { fields: Record<string, ProfileValue>; fieldSources: Record<string, S>; changed: string[] } {
  const fields = { ...current };
  const fieldSources = { ...sources };
  const changed: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    if (value === null) {
      if (key in fields) {
        delete fields[key];
        fieldSources[key] = source;
        changed.push(key);
      }
    } else if (fields[key] !== value) {
      fields[key] = value;
      fieldSources[key] = source;
      changed.push(key);
    }
  }
  return { fields, fieldSources, changed };
}
