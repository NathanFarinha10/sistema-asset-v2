import { INSTRUMENT_CATEGORIES, type InstrumentCategory } from '../types/instrument.types';

/**
 * O rascunho do Novo instrumento a partir de um ativo em análise de Oportunidades › Novos Ativos
 * (pedido do usuário de 17/11/2026). Puro. Vai o que a análise já sabe: o nome, a categoria, a
 * mesa, o CNPJ do emissor (só no papel: nas cotas de fundos, o CNPJ digitado é o do gestor) e o
 * código do papel como identificador, se ele parece CETIP ou ISIN.
 */

export interface ProspectDraftSource {
  id: string;
  assetClass: string;
  title: string;
  category: string;
  desk: string | null;
  counterpartyCnpj: string | null;
  code: string | null;
  /** Já tem instrumento no Cadastro: não há o que criar. */
  instrumentId: string | null;
}

export interface InstrumentDraft {
  prospectId: string;
  name: string;
  category: InstrumentCategory | null;
  desk: string | null;
  issuerCnpj: string | null;
  identifiers: { kind: 'isin' | 'cetip'; value: string }[];
}

/** As classes em que o papel tem emissor e código CETIP ou ISIN (as cotas de fundos não têm). */
const ISSUER_CLASSES = ['credito_privado', 'renda_fixa', 'acoes', 'private_equity'];
const IDENTIFIER_CLASSES = ['credito_privado', 'renda_fixa'];

/** ISIN: país (2 letras), 9 alfanuméricos e o dígito; CETIP: 3 a 4 letras e dígitos (CRI23A0001). */
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const CETIP = /^[A-Z]{2,5}\d{2}[A-Z0-9]{2,8}$/;

export function draftFromProspect(source: ProspectDraftSource): InstrumentDraft {
  const category = (INSTRUMENT_CATEGORIES as readonly string[]).includes(source.category)
    ? (source.category as InstrumentCategory)
    : null;
  const code = source.code?.replace(/\s/g, '').toUpperCase() ?? '';
  const isQuota = source.category.startsWith('cota_');
  // O ISIN de preenchimento (BR0000000000) não identifica (regra de dado 2).
  const identifiers =
    isQuota || !IDENTIFIER_CLASSES.includes(source.assetClass) || !code || /^BR0+$/.test(code)
      ? []
      : ISIN.test(code)
        ? [{ kind: 'isin' as const, value: code }]
        : CETIP.test(code)
          ? [{ kind: 'cetip' as const, value: code }]
          : [];
  return {
    prospectId: source.id,
    name: source.title,
    category,
    desk: source.desk,
    issuerCnpj:
      !isQuota && ISSUER_CLASSES.includes(source.assetClass) ? source.counterpartyCnpj : null,
    identifiers,
  };
}
