import { PENDENCY_KINDS, type PendencyKind, type SubjectType } from '../types/dataPendency.types';

/**
 * O que as cargas do cadastro relatam, no formato em que cada uma relata. Este módulo não
 * importa os módulos de cadastro: recebe os relatórios como dado (contrato da fila).
 */
export type LoadFinding =
  | { kind: 'cota_sem_cnpj'; legacyId: string; name: string }
  | { kind: 'isin_suspeito_descartado'; legacyId: string; isin: string }
  | { kind: 'conflito_de_identificador'; identifier: string; legacyIds: string[] }
  | { kind: 'conflito_de_emissor'; legacyId: string; cnpjs: string[] }
  | { kind: 'uniao_a_decidir'; proposalId: string; reason: string; memberCount: number }
  | { kind: 'emissor_sem_nome'; cnpj: string; instrumentCount: number }
  | { kind: 'gestora_pelo_nome'; fundCnpj: string; managerCnpj: string }
  | { kind: 'fundo_sem_gestora'; fundCnpj: string }
  | { kind: 'taxas_a_confirmar'; fundCnpj: string; fees: Record<string, number> }
  | {
      kind: 'classe_com_isin_de_preenchimento';
      fundCnpj: string;
      from: string;
      to: string;
      suggestedClassKey: string | null;
    }
  | { kind: 'tipo_de_classe_sugerido'; fundCnpj: string; classKey: string; classKind: string };

/** Como achar a entidade de cada achado no cadastro já gravado. */
export interface SubjectResolver {
  /** `identified`: a cota já tem CNPJ do emissor ou ISIN no cadastro (resolvida na tela). */
  instrumentByLegacyId: ReadonlyMap<string, { id: string; name: string; identified?: boolean }>;
  /** O que o cadastro já resolveu no fundo: gestora preenchida, gestora conferida e taxas. */
  fundByCnpj: ReadonlyMap<
    string,
    {
      id: string;
      name: string;
      hasManager?: boolean;
      managerConfirmed?: boolean;
      hasFees?: boolean;
    }
  >;
  /** `kindConfirmed`: o tipo da subclasse já é decisão, não palpite pelo nome. */
  classByFundAndKey: ReadonlyMap<string, { id: string; name: string; kindConfirmed?: boolean }>;
  issuerByCnpj: ReadonlyMap<string, { id: string; name: string | null }>;
}

/** Um item de fila pronto para gravar (sem id, sem dono pessoal: a área decide quem pega). */
export interface PendencyDraft {
  kind: PendencyKind;
  subjectType: SubjectType;
  /** Id da entidade no cadastro; nulo quando a entidade não existe mais (ou nunca existiu). */
  subjectId: string | null;
  /** Como a pessoa reconhece o assunto: nome, CNPJ ou código. */
  subjectLabel: string;
  /** Fundo a que a pendência pertence, para agrupar a fila por fundo. */
  fundId: string | null;
  /** O que exatamente não fechou, para a pessoa decidir sem abrir outro sistema. */
  details: Record<string, unknown>;
  /** Área da fila (catálogo `shared/domain/areas.ts`). */
  area: string;
  /**
   * Chave de idempotência: o mesmo achado, de novo, não abre outra pendência enquanto a
   * primeira estiver aberta.
   */
  dedupeKey: string;
  origin: string;
}

const formatCnpj = (cnpj: string): string =>
  cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');

/**
 * Converte os achados das cargas em itens da fila (função pura). A área de cada família vem
 * de fora (`areaOf`): quem é dono do cadastro mestre ainda é decisão em aberto
 * (arquitetura-alvo, "Decisões em aberto").
 *
 * Achado cuja entidade não está no cadastro continua virando pendência, com `subjectId`
 * nulo: perder o achado seria esconder o problema.
 */
export function pendenciesFromLoadReports(
  findings: LoadFinding[],
  resolver: SubjectResolver,
  options: {
    areaOf: (family: 'cadastro' | 'ingestao' | 'reconciliacao') => string;
    origin: string;
  },
): PendencyDraft[] {
  const drafts = new Map<string, PendencyDraft>();

  const add = (
    kind: PendencyKind,
    subject: { id: string | null; label: string },
    fundId: string | null,
    details: Record<string, unknown>,
    discriminator: string,
  ) => {
    const spec = PENDENCY_KINDS[kind];
    const dedupeKey = `${kind}|${discriminator}`;
    if (drafts.has(dedupeKey)) return;
    drafts.set(dedupeKey, {
      kind,
      subjectType: spec.subjectType,
      subjectId: subject.id,
      subjectLabel: subject.label,
      fundId,
      details,
      area: options.areaOf(spec.family),
      dedupeKey,
      origin: options.origin,
    });
  };

  const instrument = (legacyId: string, fallback: string) => {
    const found = resolver.instrumentByLegacyId.get(legacyId);
    return { id: found?.id ?? null, label: found?.name ?? fallback };
  };
  const fund = (cnpj: string) => {
    const found = resolver.fundByCnpj.get(cnpj);
    return { id: found?.id ?? null, label: found?.name ?? formatCnpj(cnpj) };
  };

  for (const finding of findings) {
    switch (finding.kind) {
      case 'cota_sem_cnpj':
        // O cadastro vale sobre o relatório da carga: o que já foi resolvido não reabre.
        if (resolver.instrumentByLegacyId.get(finding.legacyId)?.identified) break;
        add(
          finding.kind,
          instrument(finding.legacyId, finding.name),
          null,
          { nome: finding.name },
          finding.legacyId,
        );
        break;
      case 'isin_suspeito_descartado':
        add(
          finding.kind,
          instrument(finding.legacyId, finding.isin),
          null,
          { isin: finding.isin },
          `${finding.legacyId}|${finding.isin}`,
        );
        break;
      case 'conflito_de_identificador': {
        const [first] = finding.legacyIds;
        add(
          finding.kind,
          instrument(first, finding.identifier),
          null,
          {
            identificador: finding.identifier,
            instrumentos: finding.legacyIds.map((id) => instrument(id, id)),
          },
          finding.identifier,
        );
        break;
      }
      case 'conflito_de_emissor':
        add(
          finding.kind,
          instrument(finding.legacyId, finding.legacyId),
          null,
          { cnpjs: finding.cnpjs.map(formatCnpj) },
          finding.legacyId,
        );
        break;
      case 'uniao_a_decidir':
        add(
          finding.kind,
          {
            id: finding.proposalId,
            label: `Proposta de união (${finding.memberCount} ${finding.memberCount === 1 ? 'cadastro' : 'cadastros'})`,
          },
          null,
          { motivo: finding.reason },
          finding.proposalId,
        );
        break;
      case 'emissor_sem_nome': {
        const found = resolver.issuerByCnpj.get(finding.cnpj);
        if (found?.name) break;
        add(
          finding.kind,
          { id: found?.id ?? null, label: formatCnpj(finding.cnpj) },
          null,
          { cnpj: finding.cnpj, papeis: finding.instrumentCount },
          finding.cnpj,
        );
        break;
      }
      case 'gestora_pelo_nome': {
        if (resolver.fundByCnpj.get(finding.fundCnpj)?.managerConfirmed) break;
        const subject = fund(finding.fundCnpj);
        add(
          finding.kind,
          subject,
          subject.id,
          { gestora_cnpj: formatCnpj(finding.managerCnpj) },
          finding.fundCnpj,
        );
        break;
      }
      case 'fundo_sem_gestora':
      case 'taxas_a_confirmar': {
        const state = resolver.fundByCnpj.get(finding.fundCnpj);
        if (finding.kind === 'fundo_sem_gestora' ? state?.hasManager : state?.hasFees) break;
        const subject = fund(finding.fundCnpj);
        const details = finding.kind === 'taxas_a_confirmar' ? { taxas: finding.fees } : {};
        add(finding.kind, subject, subject.id, details, finding.fundCnpj);
        break;
      }
      case 'classe_com_isin_de_preenchimento': {
        const subject = fund(finding.fundCnpj);
        add(
          finding.kind,
          subject,
          subject.id,
          { de: finding.from, ate: finding.to, classe_sugerida: finding.suggestedClassKey },
          `${finding.fundCnpj}|${finding.from}`,
        );
        break;
      }
      case 'tipo_de_classe_sugerido': {
        const owner = fund(finding.fundCnpj);
        const found = resolver.classByFundAndKey.get(`${finding.fundCnpj}|${finding.classKey}`);
        if (found?.kindConfirmed) break;
        add(
          finding.kind,
          { id: found?.id ?? null, label: `${owner.label} › ${found?.name ?? finding.classKey}` },
          owner.id,
          { tipo_sugerido: finding.classKind },
          `${finding.fundCnpj}|${finding.classKey}`,
        );
        break;
      }
    }
  }
  return [...drafts.values()];
}
