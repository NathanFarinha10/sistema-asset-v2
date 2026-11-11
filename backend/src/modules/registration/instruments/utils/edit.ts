import {
  isCetipCode,
  isTicker,
  realIsin,
  selicTypeName,
  SELIC_TYPE_CODES,
  type DataSource,
  type IdentifierKind,
} from '@shared/domain/identity';

import {
  DESK_OF_CATEGORY,
  MOLD_OF_CATEGORY,
  type Desk,
  type InstrumentCategory,
  type InstrumentMold,
} from '../types/instrument.types';

import type { FieldSource } from './loadRows';

/**
 * A escrita manual do cadastro de instrumentos (ADR 0005; pacote cadastro-mestre, regras 2, 5,
 * 6, 10 e 11). Funções puras: o que muda numa edição, de onde vem cada campo e o que vale como
 * identificador digitado por uma pessoa.
 */

/** Os campos de uma versão do instrumento. */
export interface InstrumentFields {
  name: string;
  category: InstrumentCategory;
  mold: InstrumentMold;
  desk: Desk;
  issuerCnpj: string | null;
  notes: string | null;
}

/** O que a pessoa manda mudar: ausente não muda; nulo limpa (só emissor e observações). */
export interface InstrumentPatch {
  name?: string;
  category?: InstrumentCategory;
  desk?: Desk;
  issuerCnpj?: string | null;
  notes?: string | null;
}

type Editable = 'name' | 'category' | 'desk' | 'issuerCnpj' | 'notes';

/**
 * O nome de cada campo no contrato da API. No registro de fontes (`field_sources`) a chave é o
 * nome do campo em inglês, como a carga inicial gravou.
 */
const CONTRACT_NAME: Record<Editable | 'mold', string> = {
  name: 'nome',
  category: 'categoria',
  mold: 'molde',
  desk: 'mesa',
  issuerCnpj: 'emissor_cnpj',
  notes: 'observacoes',
};

export interface EditResult {
  /** Os campos que mudaram, pelo nome do contrato (`nome`, `categoria`, …). */
  changed: string[];
  fields: InstrumentFields;
  fieldSources: Record<string, FieldSource>;
}

/**
 * Aplica a edição sobre a versão vigente. O molde acompanha a categoria (não se edita
 * sozinho); a mesa só muda quando a pessoa manda, porque a mesa de um instrumento pode ter
 * sido trocada à mão (regra 10). Cada campo alterado passa a ter fonte `manual`, com autor.
 */
export function applyEdit(
  current: InstrumentFields,
  currentSources: Record<string, FieldSource>,
  patch: InstrumentPatch,
  by: { author: string | null; at: Date },
): EditResult {
  const fields: InstrumentFields = { ...current };
  const changedKeys: (Editable | 'mold')[] = [];
  const set = <K extends Editable>(key: K, value: InstrumentFields[K] | undefined) => {
    if (value === undefined || value === current[key]) return;
    fields[key] = value;
    changedKeys.push(key);
  };
  set('name', patch.name);
  set('category', patch.category);
  set('desk', patch.desk);
  set('issuerCnpj', patch.issuerCnpj);
  set('notes', patch.notes);
  if (fields.category !== current.category) {
    const mold = MOLD_OF_CATEGORY[fields.category];
    if (mold !== current.mold) {
      fields.mold = mold;
      changedKeys.push('mold');
    }
  }
  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const fieldSources = { ...currentSources };
  for (const key of changedKeys) fieldSources[key] = manual;
  return { changed: changedKeys.map((key) => CONTRACT_NAME[key]), fields, fieldSources };
}

/** Os campos e as fontes de um instrumento criado à mão; a mesa parte da categoria. */
export function newInstrumentFields(
  input: {
    name: string;
    category: InstrumentCategory;
    desk?: Desk;
    issuerCnpj: string | null;
    notes: string | null;
  },
  by: { author: string | null; at: Date },
): { fields: InstrumentFields; fieldSources: Record<string, FieldSource> } {
  const fields: InstrumentFields = {
    name: input.name,
    category: input.category,
    mold: MOLD_OF_CATEGORY[input.category],
    desk: input.desk ?? DESK_OF_CATEGORY[input.category],
    issuerCnpj: input.issuerCnpj,
    notes: input.notes,
  };
  const manual: FieldSource = { fonte: 'manual', autor: by.author, em: by.at.toISOString() };
  const filled = (['name', 'category', 'mold', 'desk', 'issuerCnpj', 'notes'] as const).filter(
    (key) => fields[key] !== null,
  );
  return {
    fields,
    fieldSources: Object.fromEntries(filled.map((key) => [key, manual])),
  };
}

export type IdentifierCheck =
  { ok: true; value: string; source: DataSource } | { ok: false; code: string; message: string };

const refuse = (code: string, message: string): IdentifierCheck => ({ ok: false, code, message });

const SELIC_MATURITY = /^(\d{6})\|(\d{4}-\d{2}-\d{2})$/;

/**
 * O identificador digitado por uma pessoa vale? Devolve o valor normalizado e a fonte, ou a
 * recusa. As regras são as da identidade (regra de dado 2): preenchimento não identifica, o
 * código SELIC do tipo não identifica o título, e o caixa não casa por ISIN nem por código.
 */
export function checkIdentifier(
  kind: IdentifierKind,
  rawValue: string,
  category: InstrumentCategory,
  source: DataSource = 'manual',
): IdentifierCheck {
  const value = rawValue.trim();
  if (!value) return refuse('IDENTIFICADOR_VAZIO', 'Informe o identificador.');
  if (category === 'caixa' && kind !== 'rotulo_fonte') {
    return refuse('CAIXA_NAO_CASA', 'O caixa não se identifica por ISIN nem por código.');
  }
  const upper = value.toUpperCase();
  switch (kind) {
    case 'isin': {
      const isin = realIsin(upper);
      return isin
        ? { ok: true, value: isin, source }
        : refuse(
            'ISIN_NAO_IDENTIFICA',
            'Este ISIN não identifica um papel: é de preenchimento, de banco ou tem forma inválida.',
          );
    }
    case 'cetip':
      if (selicTypeName(upper)) {
        return refuse(
          'CODIGO_DE_TIPO',
          'Este é o código SELIC do tipo do título, igual para todos os vencimentos: não identifica.',
        );
      }
      return isCetipCode(upper)
        ? { ok: true, value: upper, source }
        : refuse('CETIP_INVALIDO', 'O código CETIP tem a forma 22G0893940.');
    case 'ticker':
      return isTicker(upper)
        ? { ok: true, value: upper, source }
        : refuse('TICKER_INVALIDO', 'O ticker tem quatro letras e um ou dois dígitos (HGAG11).');
    case 'matricula':
      return { ok: true, value, source };
    case 'selic_vencimento': {
      const match = SELIC_MATURITY.exec(value);
      if (category !== 'titulo_publico') {
        return refuse(
          'SO_TITULO_PUBLICO',
          'Tipo SELIC e vencimento só identificam título público.',
        );
      }
      if (!match || !(match[1] in SELIC_TYPE_CODES) || Number.isNaN(Date.parse(match[2]))) {
        return refuse(
          'SELIC_VENCIMENTO_INVALIDO',
          'Use o código SELIC do tipo e o vencimento: 210100|2026-09-01.',
        );
      }
      return { ok: true, value, source };
    }
    case 'rotulo_fonte':
      // O rótulo é o nome que uma fonte dá ao papel: sem a fonte, não diz nada.
      return source === 'manual'
        ? refuse('ROTULO_SEM_FONTE', 'Diga de qual fonte é o rótulo (memória de cálculo ou XML).')
        : { ok: true, value, source };
  }
}
