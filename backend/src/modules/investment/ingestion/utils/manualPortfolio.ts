import type { AnbimaLineBlock } from '../types/anbima.types';

import type { StatementLine, StatementSide } from './consolidationStatement';
import type { LineDraft, PositionDraft } from './positionDraft';

/**
 * A carteira manual e as pontes entre a carteira em revisão e o demonstrativo (funções puras).
 *
 * A carteira manual nasce de um XML qualquer: as posições dele são carregadas, o analista ajusta
 * o que precisar e escolhe a data a que a carteira se aplica. A data de aplicação vira a data da
 * carteira; o arquivo e a data de origem ficam registrados como aviso, para quem lê depois.
 */

/** O bloco do XML onde cada categoria do cadastro cai; `null` = sem bloco (não entra à mão). */
export const BLOCK_OF_CATEGORY: Record<string, AnbimaLineBlock | null> = {
  titulo_publico: 'titpublico',
  cri: 'titprivado',
  cra: 'titprivado',
  debenture: 'titprivado',
  ccb: 'titprivado',
  cci: 'titprivado',
  nota_comercial: 'titprivado',
  titulo_bancario: 'titprivado',
  credito_outro: 'titprivado',
  cota_fidc: 'cotas',
  cota_fii: 'cotas',
  cota_fundo: 'cotas',
  acao: 'acoes',
  opcao: 'opcoesacoes',
  imovel: 'imoveis',
  caixa: 'caixa',
  participacao: null,
  derivativo: null,
};

export const MANUAL_FINDING_CODE = 'carteira_manual' as const;

const br = (iso: string) => iso.split('-').reverse().join('/');

/** O mesmo XML lido, agora como carteira da data escolhida pelo analista. */
export function asManualDraft(
  draft: PositionDraft,
  targetDate: string,
  fileName: string,
): PositionDraft {
  const sourceDate = draft.positionDate;
  const note =
    sourceDate === targetDate
      ? `Carteira montada à mão a partir do XML "${fileName}".`
      : `Carteira montada à mão a partir do XML "${fileName}" (data do arquivo: ${br(sourceDate)}), aplicada a ${br(targetDate)}.`;
  return {
    ...draft,
    positionDate: targetDate,
    block: { ...draft.block, header: { ...draft.block.header, dtposicao: targetDate } },
    findings: [
      ...draft.findings,
      { code: MANUAL_FINDING_CODE, severity: 'aviso', path: '/', message: note },
    ],
    manual: { sourceDate, fileName },
  };
}

export interface InstrumentInfo {
  id: string;
  name: string;
  category: string;
  issuerCnpj: string | null;
  isin: string | null;
  code: string | null;
}

/** A linha de um ativo do cadastro que o analista incluiu à mão, na quantidade e no preço dele. */
export function newLineFor(
  info: InstrumentInfo,
  input: { quantity: number; price: number; value: number },
): LineDraft | null {
  const block = BLOCK_OF_CATEGORY[info.category];
  if (!block) return null;
  return {
    order: 0,
    block,
    description: info.name,
    instrumentId: info.id,
    code: info.code,
    isin: info.isin,
    issuerCnpj: info.issuerCnpj,
    indexer: null,
    maturity: null,
    quantity: Math.abs(input.quantity),
    unitPrice: input.price,
    marketValue: input.value,
    operation: input.quantity < 0 ? 'V' : 'C',
    notional: Math.abs(input.value),
    provisionPct: null,
    riskLevel: null,
    exposure: 'propria',
    fields: {},
    repo: null,
  };
}

/** A chave que casa a mesma posição em dois dias: o instrumento, ou o melhor identificador. */
export function statementKey(line: {
  instrumentId: string | null;
  block: string;
  isin: string | null;
  code: string | null;
  description: string;
}): string {
  if (line.instrumentId) return line.instrumentId;
  const handle = line.isin ?? line.code ?? line.description.trim().toUpperCase();
  return `${line.block}|${handle}`;
}

const signed = (quantity: number | null, operation: string | null): number | null =>
  quantity === null ? null : Math.abs(quantity) * (operation === 'V' ? -1 : 1);

type Decimalish = { toString(): string };
const num = (value: Decimalish | null | undefined): number => Number(value?.toString() ?? 0);
const numOrNull = (value: Decimalish | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value.toString());

/** A carteira em revisão (XML, consolidada ou manual) como lado do demonstrativo. */
export function sideFromDraft(draft: PositionDraft): StatementSide {
  const { header } = draft.block;
  return {
    date: draft.positionDate,
    header: {
      netAssets: header.patliq,
      quotaValue: header.valorcota,
      quotas: header.quantidade,
      assets: header.valorativos,
      receivables: header.valorreceber ?? 0,
      payables: header.valorpagar ?? 0,
      toIssue: header.vlcotasemitir ?? 0,
      toRedeem: header.vlcotasresgatar ?? 0,
    },
    lines: draft.lines
      .filter((line) => line.operation !== 'T')
      .map((line): StatementLine => ({
        key: statementKey(line),
        name: line.description,
        block: line.block,
        instrumentId: line.instrumentId,
        quantity: signed(line.quantity, line.operation),
        price: line.unitPrice,
        value: line.marketValue,
      })),
  };
}

/** A carteira publicada anterior (linhas do banco) como lado do demonstrativo. */
export function sideFromPosition(position: {
  positionDate: Date;
  netAssets: Decimalish;
  quotaValue: Decimalish | null;
  quotaCount: Decimalish;
  totalAssets: Decimalish;
  receivables: Decimalish | null;
  payables: Decimalish | null;
  quotasToIssue: Decimalish | null;
  quotasToRedeem: Decimalish | null;
  lines: {
    block: string;
    description: string;
    isin: string | null;
    code: string | null;
    instrumentId: string | null;
    quantity: Decimalish | null;
    unitPrice: Decimalish | null;
    marketValue: Decimalish;
    operation: string | null;
  }[];
}): StatementSide {
  return {
    date: position.positionDate.toISOString().slice(0, 10),
    header: {
      netAssets: num(position.netAssets),
      quotaValue: numOrNull(position.quotaValue),
      quotas: num(position.quotaCount),
      assets: num(position.totalAssets),
      receivables: num(position.receivables),
      payables: num(position.payables),
      toIssue: num(position.quotasToIssue),
      toRedeem: num(position.quotasToRedeem),
    },
    lines: position.lines
      .filter((line) => line.operation !== 'T')
      .map((line): StatementLine => ({
        key: statementKey(line),
        name: line.description,
        block: line.block,
        instrumentId: line.instrumentId,
        quantity: signed(numOrNull(line.quantity), line.operation),
        price: numOrNull(line.unitPrice),
        value: num(line.marketValue),
      })),
  };
}
