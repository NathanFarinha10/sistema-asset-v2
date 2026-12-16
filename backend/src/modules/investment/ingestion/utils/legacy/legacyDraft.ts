import {
  isGenericRepoLabel,
  matchLine,
  type DataSource,
  type SourceLine,
} from '@shared/domain/identity';
import { realIsin } from '@shared/domain/isin';

import {
  ANBIMA_LINE_BLOCKS,
  type AnbimaExpenses,
  type AnbimaFundBlock,
  type AnbimaHeader,
  type AnbimaLineBlock,
  type AnbimaOperation,
  type AnbimaProvision,
  type NormalizedLine,
  type RawBlock,
} from '../../types/anbima.types';
import { reconcilePosition } from '../anbima/checks';
import {
  HEADER_CLASS_DECISIONS,
  lineExposure,
  resolveHeaderClass,
  type FundClassRef,
  type HeaderClassDecision,
} from '../anbima/classes';
import {
  ASSET_CLASS_OF,
  issueToFinding,
  type LineDraft,
  type MatchIssue,
  type PositionDraft,
  type RegistrySnapshot,
} from '../positionDraft';

import type { LegacyLine, LegacyPortfolio } from './legacyExport';

/**
 * Uma carteira da exportação do sistema anterior vira uma carteira de fonte, marcada como
 * reconstrução (pacote carteiras-reconstrucao). Função pura.
 *
 * - **Fonte:** a origem XML entra na série `xml_anbima`; a memória, na `memoria_de_calculo`.
 *   Cada fonte é uma série: a memória não sobrescreve o XML nem o contrário.
 * - **Valores:** os do sistema anterior, como estavam (a exportação é a única cópia do que foi
 *   lido). As conferências são recalculadas; `reconciled` é o que o sistema anterior marcou.
 * - **Identidade da linha de memória:** o `nome_memoria` (Armadilha 1); ISIN, código e
 *   emissor são o mapeamento que alguém fez, e entram como sugestão no casamento.
 */

const num = (value: string | null): number | null => (value === null ? null : Number(value));

const BLOCK_OF: Record<string, AnbimaLineBlock> = {
  ...Object.fromEntries(ANBIMA_LINE_BLOCKS.map((block) => [block, block])),
  opcoes: 'opcoesacoes',
};

/** O `raw` do bloco em texto, como a carteira de XML guarda; objeto aninhado sai à parte. */
function flattenRaw(raw: Record<string, unknown> | null): {
  fields: RawBlock;
  nested: RawBlock | null;
} {
  const fields: RawBlock = {};
  let nested: RawBlock | null = null;
  for (const [key, value] of Object.entries(raw ?? {})) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'object') {
      if (key === 'compromisso') nested = flattenRaw(value as Record<string, unknown>).fields;
      continue;
    }
    fields[key] = String(value);
  }
  return { fields, nested };
}

const memoryName = (line: LegacyLine): string | null => {
  const name = line.raw?.nome_memoria;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
};

/** A subclasse da carteira: ISIN, chave provisória, decisão registrada ou a classe única do fundo. */
export function resolveLegacyClass(
  portfolio: Pick<
    LegacyPortfolio,
    'fundo_cnpj' | 'data' | 'classe_chave' | 'classe_chave_provisoria'
  >,
  classes: FundClassRef[],
  decisions: HeaderClassDecision[] = HEADER_CLASS_DECISIONS,
): { classId: string | null; match: string; decision: HeaderClassDecision | null } {
  if (portfolio.classe_chave_provisoria) {
    const found = classes.find((c) => c.provisionalKeys?.includes(portfolio.classe_chave));
    return found
      ? { classId: found.classId, match: 'chave_provisoria', decision: null }
      : { classId: null, match: 'chave_provisoria_sem_classe', decision: null };
  }
  if (portfolio.classe_chave === '') {
    // Fundo sem subclasse no sistema anterior (HIGH Multi): vale a classe única do cadastro.
    return classes.length === 1
      ? { classId: classes[0].classId, match: 'classe_unica', decision: null }
      : { classId: null, match: 'sem_isin', decision: null };
  }
  const resolved = resolveHeaderClass(
    {
      fundCnpj: portfolio.fundo_cnpj,
      positionDate: portfolio.data,
      headerIsin: portfolio.classe_chave,
    },
    classes,
    decisions,
  );
  return resolved.status === 'casada'
    ? { classId: resolved.classId, match: resolved.via, decision: resolved.decision ?? null }
    : { classId: null, match: resolved.reason, decision: null };
}

const party = (value: { nome: string | null; cnpj: string | null } | null) => ({
  name: value?.nome ?? null,
  cnpj: value?.cnpj ?? null,
});

const numberOr = (record: Record<string, unknown> | null, key: string): number | null =>
  typeof record?.[key] === 'number' ? (record[key] as number) : null;
const textOr = (record: Record<string, unknown> | null, key: string): string | null =>
  typeof record?.[key] === 'string' ? (record[key] as string) : null;

export function buildLegacyDraft(
  portfolio: LegacyPortfolio,
  registry: RegistrySnapshot,
  index: number,
): PositionDraft {
  const issues: MatchIssue[] = [];
  const registered = registry.fundsByCnpj.get(portfolio.fundo_cnpj);
  const resolved = registered
    ? resolveLegacyClass(portfolio, registered.classes)
    : { classId: null, match: 'fundo_sem_cadastro', decision: null };
  if (!registered) issues.push({ kind: 'fundo_sem_cadastro', fundCnpj: portfolio.fundo_cnpj });
  else if (!resolved.classId) {
    issues.push({
      kind: 'classe_nao_casada',
      reason: resolved.match,
      headerIsin: portfolio.classe_chave || null,
    });
  }

  const source: DataSource = portfolio.origem === 'memoria' ? 'memoria_de_calculo' : 'xml_anbima';
  const fundClassIsins = registered?.classes.flatMap((c) => c.isins) ?? [];
  const ownClassIsins =
    registered?.classes.find((c) => c.classId === resolved.classId)?.isins ??
    [realIsin(portfolio.classe_chave)].filter((isin): isin is string => isin !== null);

  const lines: LineDraft[] = portfolio.linhas.map((line) => {
    const block = BLOCK_OF[line.bloco] ?? 'caixa';
    const { fields, nested } = flattenRaw(line.raw);
    const normalized: NormalizedLine = {
      block,
      order: line.ordem + 1,
      code: line.codigo,
      isin: line.isin,
      description: line.descricao,
      issuerCnpj: line.emissor,
      indexer: line.indexador,
      maturity: line.vencimento,
      quantity: num(line.quantidade),
      unitPrice: num(line.pu),
      marketValue: Number(line.valor),
      operation: line.operacao as AnbimaOperation | null,
      notional: num(line.nocional) ?? Number(line.valor),
      provisionPct: num(line.pdd_pct),
      riskLevel: line.nivel_risco,
    };
    let instrumentId: string | null = null;
    // A compromissada genérica da memória ("Operação compromissada") é operação de caixa, não
    // papel: o cadastro decidiu assim (pacote cadastro-mestre); não casa nem vira pendência.
    const cashLike = block === 'caixa' || isGenericRepoLabel(memoryName(line) ?? line.descricao);
    if (!cashLike) {
      const sourceLine: SourceLine = {
        source,
        assetClass: ASSET_CLASS_OF[block],
        description: memoryName(line) ?? line.descricao,
        isin: line.isin,
        code: line.codigo,
      };
      const match = matchLine(sourceLine, registry.correspondence, registry.houseClassIsins);
      if (match.status === 'matched') instrumentId = match.instrumentId;
      else if (match.status === 'conflict') {
        issues.push({
          kind: 'linha_em_conflito',
          lineOrder: normalized.order,
          description: sourceLine.description,
          instrumentIds: match.instrumentIds,
        });
      } else {
        issues.push({
          kind: 'linha_sem_par',
          lineOrder: normalized.order,
          description: sourceLine.description,
          identifiers: match.identifiers.map((i) => `${i.kind}:${i.value}`),
        });
      }
    }
    return {
      ...normalized,
      exposure: lineExposure(normalized, ownClassIsins, fundClassIsins),
      instrumentId,
      fields,
      repo: nested,
    };
  });

  const h = portfolio.header;
  const header: AnbimaHeader = {
    isin: portfolio.isin_header,
    cnpj: portfolio.fundo_cnpj,
    nome: h.nome_no_arquivo,
    dtposicao: portfolio.data,
    nomeadm: party(h.administrador).name,
    cnpjadm: party(h.administrador).cnpj,
    nomegestor: party(h.gestor).name,
    cnpjgestor: party(h.gestor).cnpj,
    nomecustodiante: party(h.custodiante).name,
    cnpjcustodiante: party(h.custodiante).cnpj,
    valorcota: Number(h.cota),
    quantidade: Number(h.quantidade_cotas),
    patliq: Number(h.pl),
    valorativos: Number(h.ativos),
    valorreceber: num(h.a_receber),
    valorpagar: num(h.a_pagar),
    vlcotasemitir: null,
    vlcotasresgatar: null,
    codanbid: null,
    tipofundo: h.tipo_fundo,
  };
  const expenses: AnbimaExpenses | null = h.despesas
    ? {
        txadm: numberOr(h.despesas, 'txadm'),
        tributos: numberOr(h.despesas, 'tributos'),
        perctaxaadm: numberOr(h.despesas, 'perctaxaadm'),
        txperf: textOr(h.despesas, 'txperf'),
        vltxperf: numberOr(h.despesas, 'vltxperf'),
        perctxperf: numberOr(h.despesas, 'perctxperf'),
        percindex: numberOr(h.despesas, 'percindex'),
        outtax: numberOr(h.despesas, 'outtax'),
        indexador: textOr(h.despesas, 'indexador'),
      }
    : null;
  const provisions: AnbimaProvision[] = portfolio.provisoes.map((p) => ({
    codprov: p.codigo,
    credeb: p.credeb,
    dt: p.data,
    valor: num(p.valor),
  }));
  const block: AnbimaFundBlock = {
    header,
    // O header como o sistema anterior o guardou, em texto.
    headerFields: Object.fromEntries(
      Object.entries(h).flatMap(([key, value]) =>
        typeof value === 'string' ? [[key, value]] : [],
      ),
    ),
    lines: [],
    provisions,
    expenses,
    otherExpenses: [],
    brokerage: [],
  };

  // Na memória, a conferência que decide cruza abas da planilha (regra 7) e não se recalcula
  // sem relê-la: fica só cota × quantidade, como alerta. No XML, as cinco.
  const allChecks = reconcilePosition(header, lines, provisions).checks;
  const checks =
    portfolio.origem === 'memoria'
      ? allChecks
          .filter((check) => check.id === 'pl_cota')
          .map((check) => ({ ...check, severity: 'aviso' as const }))
      : allChecks;
  return {
    fundIndex: index,
    fundCnpj: portfolio.fundo_cnpj,
    headerIsin: portfolio.isin_header,
    positionDate: portfolio.data,
    fundId: registered?.fundId ?? null,
    classId: resolved.classId,
    classMatch: resolved.match,
    classDecision: resolved.decision,
    status: resolved.classId ? 'publicada' : 'pendente',
    block,
    lines,
    provisions,
    // O que o sistema anterior marcou (na memória, a conferência entre abas da planilha, que
    // não se recalcula sem relê-la).
    reconciled: portfolio.conciliada,
    checks,
    findings: issues.map((issue) => issueToFinding(issue, index)),
    issues,
    provenance: {
      source,
      reconstruction: true,
      legacyId: portfolio.id_sistema_anterior,
      legacyMeta: {
        origem: portfolio.origem,
        arquivo_fonte: portfolio.arquivo_fonte,
        gerador: portfolio.gerador,
        classe_chave: portfolio.classe_chave,
        importada_em: portfolio.importada_em,
        alterada_em: portfolio.alterada_em,
        importada_por: portfolio.importada_por,
        validada: portfolio.validada,
        substituida_inferido: portfolio.substituida_inferido,
        na_borda_entre_origens: portfolio.na_borda_entre_origens,
        conciliada: portfolio.conciliada,
      },
      knownFrom: new Date(portfolio.importada_em),
    },
  };
}
