import {
  matchLine,
  type AnbimaAssetClass,
  type CorrespondenceIndex,
  type SourceLine,
} from '@shared/domain/identity';
import { realIsin } from '@shared/domain/isin';

import type {
  AnbimaFundBlock,
  AnbimaLineBlock,
  AnbimaProvision,
  NormalizedLine,
  RawBlock,
} from '../types/anbima.types';
import type { IngestionFinding } from '../types/finding.types';

import { reconcilePosition, type PositionCheck } from './anbima/checks';
import {
  HEADER_CLASS_DECISIONS,
  lineExposure,
  resolveHeaderClass,
  type FundClassRef,
  type HeaderClassDecision,
  type LineExposure,
} from './anbima/classes';
import { normalizeLines } from './anbima/normalize';
import type { ParsedFund } from './anbima/parser';

/** O cadastro mestre como a ingestão o consulta: fundos, subclasses e correspondência. */
export interface RegistrySnapshot {
  fundsByCnpj: ReadonlyMap<string, { fundId: string; classes: FundClassRef[] }>;
  correspondence: CorrespondenceIndex;
  /** ISINs das subclasses de todos os fundos da casa (ISIN suspeito em título privado). */
  houseClassIsins: ReadonlySet<string>;
}

/** O que não fechou num `<fundo>` e vira pendência (ADR 0007), além dos achados do leitor. */
export type MatchIssue =
  | { kind: 'fundo_sem_cadastro'; fundCnpj: string }
  | { kind: 'classe_nao_casada'; reason: string; headerIsin: string | null }
  | {
      kind: 'linha_sem_par';
      lineOrder: number;
      description: string;
      identifiers: string[];
    }
  | { kind: 'linha_em_conflito'; lineOrder: number; description: string; instrumentIds: string[] };

export interface LineDraft extends NormalizedLine {
  exposure: LineExposure;
  instrumentId: string | null;
  fields: RawBlock;
  repo: RawBlock | null;
}

export interface PositionDraft {
  fundIndex: number;
  fundCnpj: string;
  headerIsin: string | null;
  positionDate: string;
  fundId: string | null;
  classId: string | null;
  /** `isin`, `decisao` ou o motivo da pendência. */
  classMatch: string;
  classDecision: HeaderClassDecision | null;
  status: 'publicada' | 'pendente';
  block: AnbimaFundBlock;
  lines: LineDraft[];
  provisions: AnbimaProvision[];
  reconciled: boolean;
  checks: PositionCheck[];
  findings: IngestionFinding[];
  issues: MatchIssue[];
  /**
   * De que fonte é a carteira e se é reconstrução do sistema anterior. Cada fonte é uma série:
   * a versão nova fecha só a anterior da mesma fonte, subclasse e dia. Ausente = XML lido agora.
   */
  provenance?: PositionProvenance;
  /**
   * Carteira montada à mão a partir de um XML qualquer, aplicada a outra data: o XML de origem e
   * a data que ele trazia. Ausente = carteira do dia, lida do XML da própria data.
   */
  manual?: ManualOrigin;
}

export interface ManualOrigin {
  /** A data da carteira que o XML trazia; a carteira vale para `positionDate`. */
  sourceDate: string;
  fileName: string;
}

export interface PositionProvenance {
  /** `xml_anbima` ou `memoria_de_calculo`. */
  source: string;
  reconstruction: boolean;
  legacyId: string | null;
  /** O que o sistema anterior sabia da carteira (quem importou, validação, arquivo). */
  legacyMeta: Record<string, unknown> | null;
  /** Desde quando se sabia: na reconstrução, quando o sistema anterior importou. */
  knownFrom: Date | null;
}

export const ASSET_CLASS_OF: Record<AnbimaLineBlock, AnbimaAssetClass> = {
  titpublico: 'titpublico',
  titprivado: 'titprivado',
  acoes: 'acoes',
  opcoesacoes: 'opcoes',
  cotas: 'cotas',
  caixa: 'caixa',
  imoveis: 'imoveis',
};

/**
 * Monta a carteira de um `<fundo>` lido (função pura): normaliza, confere, casa a subclasse e
 * cada linha com o cadastro e decide se ela pode ser publicada.
 *
 * - **Pendente** quando o leitor achou erro ou a subclasse não casou: o dia fica guardado, mas
 *   não é publicado como ABOR daquela subclasse.
 * - **Linha sem par ou em conflito não impede a publicação.** Ela fica sem instrumento e vira
 *   pendência; nada vira instrumento automático (ADR 0005), e a ingestão não grava na
 *   tabela de correspondência (é do cadastro).
 * - O caixa não se identifica por nada e nunca vira pendência de "sem par".
 */
export function buildPositionDraft(
  fund: ParsedFund & { block: AnbimaFundBlock },
  registry: RegistrySnapshot,
  decisions: HeaderClassDecision[] = HEADER_CLASS_DECISIONS,
): PositionDraft {
  const { header } = fund.block;
  const issues: MatchIssue[] = [];
  const registered = registry.fundsByCnpj.get(header.cnpj);

  let classId: string | null = null;
  let classMatch: string;
  let classDecision: HeaderClassDecision | null = null;
  if (!registered) {
    classMatch = 'fundo_sem_cadastro';
    issues.push({ kind: 'fundo_sem_cadastro', fundCnpj: header.cnpj });
  } else {
    const resolved = resolveHeaderClass(
      { fundCnpj: header.cnpj, positionDate: header.dtposicao, headerIsin: header.isin },
      registered.classes,
      decisions,
    );
    if (resolved.status === 'casada') {
      classId = resolved.classId;
      classMatch = resolved.via;
      classDecision = resolved.decision ?? null;
    } else {
      classMatch = resolved.reason;
      issues.push({
        kind: 'classe_nao_casada',
        reason: resolved.reason,
        headerIsin: resolved.headerIsin,
      });
    }
  }

  const fundClassIsins = registered?.classes.flatMap((c) => c.isins) ?? [];
  const ownClassIsins =
    registered?.classes.find((c) => c.classId === classId)?.isins ??
    [realIsin(header.isin)].filter((isin): isin is string => isin !== null);

  const normalized = normalizeLines(fund.block.lines);
  const lines: LineDraft[] = normalized.map((line, i) => {
    const source = fund.block.lines[i];
    const exposure = lineExposure(line, ownClassIsins, fundClassIsins);
    let instrumentId: string | null = null;
    if (line.block !== 'caixa') {
      const sourceLine: SourceLine = {
        source: 'xml_anbima',
        assetClass: ASSET_CLASS_OF[line.block],
        description: line.description,
        isin: line.isin,
        code: line.code,
        issuerCnpj: line.issuerCnpj,
      };
      const match = matchLine(sourceLine, registry.correspondence, registry.houseClassIsins);
      if (match.status === 'matched') {
        instrumentId = match.instrumentId;
      } else if (match.status === 'conflict') {
        issues.push({
          kind: 'linha_em_conflito',
          lineOrder: line.order,
          description: line.description,
          instrumentIds: match.instrumentIds,
        });
      } else {
        issues.push({
          kind: 'linha_sem_par',
          lineOrder: line.order,
          description: line.description,
          identifiers: match.identifiers.map(
            (identifier) => `${identifier.kind}:${identifier.value}`,
          ),
        });
      }
    }
    return { ...line, exposure, instrumentId, fields: source.fields, repo: source.repo };
  });

  const reconciliation = reconcilePosition(header, normalized, fund.block.provisions);
  const hasReadError = fund.findings.some((finding) => finding.severity === 'erro');

  return {
    fundIndex: fund.index,
    fundCnpj: header.cnpj,
    headerIsin: header.isin,
    positionDate: header.dtposicao,
    fundId: registered?.fundId ?? null,
    classId,
    classMatch,
    classDecision,
    status: hasReadError || classId === null ? 'pendente' : 'publicada',
    block: fund.block,
    lines,
    provisions: fund.block.provisions,
    reconciled: reconciliation.reconciled,
    checks: reconciliation.checks,
    findings: [...fund.findings, ...issues.map((issue) => issueToFinding(issue, fund.index))],
    issues,
  };
}

/** O problema de casamento no mesmo formato dos achados do leitor, para uma fila só. */
export function issueToFinding(issue: MatchIssue, fundIndex: number): IngestionFinding {
  const fundPath = `fundo[${fundIndex}]`;
  switch (issue.kind) {
    case 'fundo_sem_cadastro':
      return {
        code: issue.kind,
        severity: 'erro',
        path: `${fundPath}/header/cnpj`,
        message: 'O CNPJ do header não está no cadastro de fundos.',
        value: issue.fundCnpj,
      };
    case 'classe_nao_casada': {
      const why: Record<string, string> = {
        isin_de_preenchimento:
          'O header traz um ISIN de preenchimento; a subclasse precisa ser indicada no cadastro.',
        isin_sem_classe: 'O ISIN do header não é de nenhuma subclasse cadastrada do fundo.',
        sem_isin: 'O header não traz o ISIN da subclasse.',
      };
      return {
        code: issue.kind,
        severity: 'erro',
        path: `${fundPath}/header/isin`,
        message: why[issue.reason] ?? 'A subclasse do header não casou com o cadastro.',
        ...(issue.headerIsin ? { value: issue.headerIsin } : {}),
        details: { motivo: issue.reason },
      };
    }
    case 'linha_sem_par':
      return {
        code: issue.kind,
        severity: 'aviso',
        path: `${fundPath}/linha[${issue.lineOrder}]`,
        message: `"${issue.description}" não casou com nenhum instrumento do cadastro.`,
        details: { identificadores: issue.identifiers },
      };
    case 'linha_em_conflito':
      return {
        code: issue.kind,
        severity: 'aviso',
        path: `${fundPath}/linha[${issue.lineOrder}]`,
        message: `"${issue.description}" é reivindicada por mais de um instrumento.`,
        details: { instrumentos: issue.instrumentIds },
      };
  }
}
