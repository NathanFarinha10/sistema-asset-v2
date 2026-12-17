import { fundIdsInScope, managerCnpjOfFund } from '@shared/database/managerScope';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { documentStandings } from '@shared/domain/fundDocuments';
import {
  managerInScope,
  OUT_OF_SCOPE_MESSAGE,
  type ManagerScope,
} from '@shared/domain/managerScope';
import { occurrencesBetween, type RecurrenceRule } from '@shared/domain/recurrence';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/agendaRepository';
import { buildHistory } from '../utils/fundHistory';
import {
  ALLOWED_FILE_TYPES,
  groupOfType,
  isContract,
  needsQueueItem,
  OBLIGATION_CATEGORY_LABELS,
  profileOfType,
  suggestedTemplates,
  validityStatus,
  type DocumentType,
  type ObligationCategory,
} from '../utils/governance';
import { documentTypeLabel } from '../utils/subjectDocuments';
import { subjectOfSeries, type Subject } from '../utils/subject';

/**
 * Atividades › Agenda (pacote atividades). A obrigação é o calendário do fundo, da gestora ou do
 * ativo; a ocorrência nasce da regra (não do clique em concluir); na janela de antecedência, ela
 * abre o item na fila da área dona. Cumprir e cancelar fecham o item junto.
 */

/** Até onde as ocorrências ficam criadas à frente. */
const HORIZON_DAYS = 400;

const shift = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const iso = (date: Date) => date.toISOString().slice(0, 10);

const notFound = (what: string) =>
  new AppError(`${what} não encontrada.`, 404, { code: 'NAO_ENCONTRADO' });

const outOfScope = () => new AppError(OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });

/** O fundo é de uma gestora da pessoa? Sem fundo, não há gestora a conferir. */
async function assertFundInScope(scope: ManagerScope, fundId: string | null) {
  if (scope.all || fundId === null) return;
  if (!managerInScope(scope, await managerCnpjOfFund(fundId))) throw outOfScope();
}

/**
 * O sujeito é visível a quem tem este escopo? O fundo e a gestora valem pela gestora; o ativo não
 * tem dono (o módulo de ativos não tem escopo), então todos o veem.
 */
async function assertSubjectInScope(scope: ManagerScope, subject: Subject | null) {
  if (scope.all || subject === null || subject.kind === 'ativo') return;
  if (subject.kind === 'fundo') return assertFundInScope(scope, subject.id);
  const cnpj = (await repository.managerUnits([subject.id])).get(subject.id)?.cnpj ?? null;
  if (!managerInScope(scope, cnpj)) throw outOfScope();
}

async function assertSubjectExists(subject: Subject) {
  const exists =
    subject.kind === 'fundo'
      ? await repository.fundExists(subject.id)
      : subject.kind === 'gestora'
        ? await repository.managerExists(subject.id)
        : await repository.instrumentExists(subject.id);
  if (!exists) {
    throw notFound(
      subject.kind === 'fundo' ? 'Fundo' : subject.kind === 'gestora' ? 'Gestora' : 'Ativo',
    );
  }
}

async function fundNames() {
  const rows = await repository.funds();
  return new Map(rows.map((r) => [r.fundId, r]));
}

/** Os nomes de quem pode ser sujeito de uma obrigação: fundos, gestoras e os ativos pedidos. */
export interface SubjectNames {
  funds: Map<string, { name: string }>;
  managers: Map<string, { name: string; cnpj: string | null }>;
  instruments: Map<string, string>;
}

interface SeriesSubjectColumns {
  fundId: string | null;
  managerUnitId: string | null;
  instrumentId: string | null;
}

async function namesFor(rows: readonly SeriesSubjectColumns[]): Promise<SubjectNames> {
  const instrumentIds = [...new Set(rows.flatMap((r) => (r.instrumentId ? [r.instrumentId] : [])))];
  const [funds, managers, instruments] = await Promise.all([
    fundNames(),
    repository.managerUnits(),
    repository.instrumentNames(instrumentIds),
  ]);
  return { funds, managers, instruments };
}

/** O nome do sujeito da obrigação; nulo quando não se achou. */
export function subjectName(names: SubjectNames, row: SeriesSubjectColumns): string | null {
  const subject = subjectOfSeries(row);
  if (subject.kind === 'fundo') return names.funds.get(subject.id)?.name ?? null;
  if (subject.kind === 'gestora') return names.managers.get(subject.id)?.name ?? null;
  return names.instruments.get(subject.id) ?? null;
}

/** O sujeito da obrigação aparece a quem tem este escopo? */
function visibleTo(
  row: SeriesSubjectColumns,
  allowedFunds: Set<string> | null,
  scope: ManagerScope,
  names: SubjectNames,
): boolean {
  const subject = subjectOfSeries(row);
  if (subject.kind === 'ativo') return true;
  if (subject.kind === 'fundo') return allowedFunds === null || allowedFunds.has(subject.id);
  return scope.all || managerInScope(scope, names.managers.get(subject.id)?.cnpj ?? null);
}

export const agendaService = {
  /**
   * Cria as ocorrências da regra até o horizonte e abre na fila as que entraram na janela.
   * Idempotente: roda depois de cada escrita, sozinha de hora em hora (`scheduler.ts`) e, para uso
   * manual, pela rota `/sync` e pelo script `agenda:sync`.
   */
  async sync(now = new Date()) {
    const today = dayInSaoPaulo(now);
    const horizon = shift(today, HORIZON_DAYS);
    let created = 0;
    for (const s of await repository.activeSeries()) {
      const dates = occurrencesBetween(
        s.rule as unknown as RecurrenceRule,
        iso(s.startsOn),
        s.endsOn ? iso(s.endsOn) : null,
        iso(s.startsOn),
        horizon,
      );
      created += await repository.insertOccurrences(s.id, dates);
    }
    const pending = await repository.pendingWithoutItem();
    const names = await namesFor(pending.map((o) => o.series));
    let opened = 0;
    for (const o of pending) {
      const due = iso(o.dueDate);
      if (
        !needsQueueItem(
          { dueDate: due, status: o.status, queueItemId: o.queueItemId },
          o.series.leadDays,
          today,
        )
      ) {
        continue;
      }
      const subject = subjectName(names, o.series) ?? subjectOfSeries(o.series).id;
      await repository.openItemFor(
        o.id,
        {
          origin: repository.QUEUE_ORIGIN,
          kind: 'obrigacao',
          title: `Agenda · ${o.series.title} — ${subject}`,
          description: `${OBLIGATION_CATEGORY_LABELS[o.series.category as ObligationCategory] ?? o.series.category}: vence em ${due.split('-').reverse().join('/')}. Cumpra ou cancele na Atividades › Agenda, com a evidência.`,
          areaSlug: o.series.areaSlug,
          priority:
            o.series.category === 'regulatorio' || o.series.category === 'auditoria'
              ? 'HIGH'
              : 'MEDIUM',
          dueDate: due,
          subjectType: 'obrigacao',
          subjectId: o.id,
          subjectLabel: `${o.series.title} — ${subject}`,
          fundId: o.series.fundId,
          details: { vencimento: due, categoria: o.series.category },
          sourceRef: { serie_id: o.series.id, ocorrencia_id: o.id },
          dedupeKey: `agenda:${o.id}`,
        },
        now,
      );
      opened += 1;
    }
    return { created, opened };
  },

  /** O que vence ou acontece entre duas datas: obrigações, contratos e liquidações. */
  async overview(params: {
    from: string;
    to: string;
    subject?: Subject | null;
    now: Date;
    scope: ManagerScope;
  }) {
    const today = dayInSaoPaulo(params.now);
    const allowed = await fundIdsInScope(params.scope);
    const subject = params.subject ?? null;
    // Contratos e liquidações são do fundo: pedindo a gestora ou o ativo, não há nenhum.
    const fundFilter = subject === null ? null : subject.kind === 'fundo' ? subject.id : undefined;
    const [inRange, overdue, contracts, settlements] = await Promise.all([
      repository.occurrencesBetween(params.from, params.to, subject),
      repository.overdueBefore(params.from, subject),
      repository.contractsUntil(shift(today, 60)),
      repository.settlementsBetween(params.from, params.to),
    ]);
    const rows = [...overdue, ...inRange];
    const names = await namesFor(rows.map((o) => o.series));
    const visibleFund = (fundId: string | null) =>
      allowed === null || fundId === null || allowed.has(fundId);
    const wantedFund = (fundId: string | null) =>
      fundFilter === undefined ? false : fundFilter === null || fundId === fundFilter;
    return {
      today,
      occurrences: rows.filter((o) => visibleTo(o.series, allowed, params.scope, names)),
      contracts: contracts
        .filter((c) => visibleFund(c.fundId) && wantedFund(c.fundId))
        .map((c) => ({ ...c, validity: validityStatus(c.validTo ? iso(c.validTo) : null, today) })),
      settlements: settlements.filter((s) => visibleFund(s.fundId) && wantedFund(s.fundId)),
      names,
    };
  },

  async series(subject: Subject | null, scope: ManagerScope) {
    const [rows, allowed] = await Promise.all([
      repository.listSeries(subject),
      fundIdsInScope(scope),
    ]);
    const names = await namesFor(rows);
    return { rows: rows.filter((r) => visibleTo(r, allowed, scope, names)), names };
  },

  userNames: repository.userNames,
  async funds(scope: ManagerScope) {
    const [rows, allowed] = await Promise.all([repository.funds(), fundIdsInScope(scope)]);
    return rows.filter((r) => allowed === null || allowed.has(r.fundId));
  },

  /**
   * Os sujeitos que a Agenda da casa deixa escolher no filtro além dos fundos: as gestoras do
   * escopo da pessoa e os ativos que já têm evento (o ativo não tem lista própria aqui: são
   * milhares, e só interessam os que têm agenda).
   */
  async filterSubjects(scope: ManagerScope) {
    const [units, rows] = await Promise.all([
      repository.managerUnits(),
      repository.listSeries(null),
    ]);
    const byName = (a: { name: string }, b: { name: string }) =>
      a.name.localeCompare(b.name, 'pt-BR');
    const managers = [...units]
      .filter(([, unit]) => managerInScope(scope, unit.cnpj))
      .map(([id, unit]) => ({ id, name: unit.name }))
      .sort(byName);
    const assetIds = [...new Set(rows.flatMap((r) => (r.instrumentId ? [r.instrumentId] : [])))];
    const names = await repository.instrumentNames(assetIds);
    const assets = assetIds.map((id) => ({ id, name: names.get(id) ?? id })).sort(byName);
    return { managers, assets };
  },

  async createSeries(
    input: {
      subject: Subject;
      classId: string | null;
      title: string;
      category: ObligationCategory;
      areaSlug: string;
      rule: RecurrenceRule;
      startsOn: string;
      endsOn: string | null;
      leadDays: number;
      notes: string | null;
      templateKey: string | null;
    },
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    await assertSubjectExists(input.subject);
    await assertSubjectInScope(scope, input.subject);
    if (input.classId) {
      if (input.subject.kind !== 'fundo') {
        throw new AppError('Só o fundo tem subclasse.', 400, { code: 'CLASSE_SO_DO_FUNDO' });
      }
      if (!(await repository.classBelongsTo(input.classId, input.subject.id))) {
        throw new AppError('A subclasse não é deste fundo.', 400, {
          code: 'CLASSE_DE_OUTRO_FUNDO',
        });
      }
    }
    if (input.endsOn && input.endsOn < input.startsOn) {
      throw new AppError('O fim da série é anterior ao início.', 400, { code: 'SERIE_INVALIDA' });
    }
    const series = await repository.createSeries({
      fundId: input.subject.kind === 'fundo' ? input.subject.id : null,
      managerUnitId: input.subject.kind === 'gestora' ? input.subject.id : null,
      instrumentId: input.subject.kind === 'ativo' ? input.subject.id : null,
      classId: input.classId,
      title: input.title,
      category: input.category,
      areaSlug: input.areaSlug,
      rule: input.rule as unknown as object,
      startsOn: new Date(`${input.startsOn}T00:00:00Z`),
      endsOn: input.endsOn ? new Date(`${input.endsOn}T00:00:00Z`) : null,
      leadDays: input.leadDays,
      notes: input.notes,
      templateKey: input.templateKey,
      createdBy: by,
    });
    await this.sync(now);
    return series;
  },

  async stopSeries(
    id: string,
    reason: string,
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    const s = await repository.findSeries(id);
    if (!s) throw new AppError('Evento não encontrado.', 404, { code: 'NAO_ENCONTRADO' });
    await assertSubjectInScope(scope, subjectOfSeries(s));
    if (s.stoppedAt) {
      throw new AppError('A série já foi encerrada.', 409, { code: 'SERIE_ENCERRADA' });
    }
    return repository.stopSeries(id, by, reason, now);
  },

  async closeOccurrence(
    id: string,
    status: 'cumprida' | 'cancelada',
    note: string | null,
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    const o = await repository.findOccurrence(id);
    if (!o) throw notFound('Ocorrência');
    await assertSubjectInScope(scope, subjectOfSeries(o.series));
    if (status === 'cancelada' && !note) {
      throw new AppError('Diga o motivo do cancelamento.', 400, { code: 'MOTIVO_OBRIGATORIO' });
    }
    const r = await repository.closeOccurrence({ id, status, by, note, now });
    if (r.conflict) {
      throw new AppError('A ocorrência não está mais pendente.', 409, {
        code: 'OCORRENCIA_FECHADA',
      });
    }
    await this.sync(now);
  },

  /** Os modelos do perfil do fundo que ainda não estão na agenda (sugestão a confirmar). */
  async templates(fundId: string, scope: ManagerScope) {
    await assertFundInScope(scope, fundId);
    const names = await fundNames();
    const fund = names.get(fundId);
    if (!fund) throw notFound('Fundo');
    const existing = await repository.seriesOfFund(fundId);
    const profile = profileOfType(fund.anbimaTypeCode);
    return {
      profile,
      templates: suggestedTemplates(
        profile,
        existing.filter((s) => !s.stoppedAt),
      ),
    };
  },

  /**
   * O histórico do fundo, da gestora ou do ativo: documentos (todos, com a situação de cada um),
   * vencimentos que já aconteceram e a vida dos eventos, do mais recente para o mais antigo.
   */
  async history(subject: Subject, scope: ManagerScope, now = new Date()) {
    await assertSubjectExists(subject);
    await assertSubjectInScope(scope, subject);
    const today = dayInSaoPaulo(now);
    const [documents, occurrences, series] = await Promise.all([
      repository.documentsOfSubject(subject),
      repository.occurrencesHistoryOf(subject, today),
      repository.seriesLifecycleOf(subject),
    ]);
    const standings = documentStandings(
      documents.map((d) => ({
        id: d.id,
        group: d.group,
        type: d.type,
        title: d.title,
        counterparty: d.counterparty,
        refDate: iso(d.refDate),
        validTo: d.validTo ? iso(d.validTo) : null,
        createdAt: d.createdAt.toISOString(),
        withdrawn: d.withdrawnAt !== null,
      })),
      today,
    );
    const people = await repository.userNames([
      ...documents.map((d) => d.createdBy),
      ...occurrences.map((o) => o.closedBy),
      ...series.flatMap((s) => [s.createdBy, s.stoppedBy]),
    ]);
    return buildHistory({
      documents: documents.map((d) => ({
        ...d,
        refDate: iso(d.refDate),
        validTo: d.validTo ? iso(d.validTo) : null,
      })),
      standings,
      occurrences: occurrences.map((o) => ({
        id: o.id,
        dueDate: iso(o.dueDate),
        status: o.status,
        closedAt: o.closedAt,
        closedBy: o.closedBy,
        closeNote: o.closeNote,
        seriesTitle: o.series.title,
        seriesCategory: o.series.category,
      })),
      series,
      people,
      today,
      typeLabel: (type) => documentTypeLabel(subject.kind, type),
    });
  },

  /* ------------------------------------ documentos ------------------------------------ */

  async documents(fundId: string | undefined, scope: ManagerScope) {
    const [rows, names, allowed] = await Promise.all([
      repository.documents({ fundId }),
      fundNames(),
      fundIdsInScope(scope),
    ]);
    return { rows: rows.filter((r) => allowed === null || allowed.has(r.fundId)), names };
  },

  /**
   * Guarda um documento do fundo, da gestora ou do ativo. O do fundo pode ser só protocolo ou
   * resumo; o da gestora e o do ativo exigem o arquivo (como o Cadastro sempre exigiu). Ligado a
   * uma ocorrência, é a evidência do cumprimento, e o evento tem de ser do mesmo sujeito.
   */
  async createDocument(
    input: {
      subject: Subject;
      classId: string | null;
      type: string;
      title: string;
      refDate: string;
      summary: string | null;
      counterparty: string | null;
      validFrom: string | null;
      validTo: string | null;
      protocol: string | null;
      occurrenceId: string | null;
    },
    file: { bytes: Buffer; name: string; type: string } | null,
    by: string | null,
    scope: ManagerScope,
  ) {
    const { subject } = input;
    await assertSubjectExists(subject);
    await assertSubjectInScope(scope, subject);
    if (subject.kind === 'fundo') {
      // A borda já conferiu o tipo contra a lista do sujeito (`DOCUMENT_TYPES_BY_SUBJECT`).
      if (!isContract(input.type as DocumentType) && (input.validFrom || input.validTo)) {
        throw new AppError('Só contrato tem vigência.', 400, { code: 'VIGENCIA_SO_CONTRATO' });
      }
    } else if (input.classId || input.validFrom) {
      throw new AppError('Só o fundo tem subclasse e início de vigência.', 400, {
        code: 'CAMPO_SO_DO_FUNDO',
      });
    }
    if (input.occurrenceId) {
      const owner = await repository.occurrenceSubject(input.occurrenceId);
      if (!owner) throw notFound('Ocorrência');
      const same = subjectOfSeries(owner);
      if (same.kind !== subject.kind || same.id !== subject.id) {
        throw new AppError('A evidência tem de ser do mesmo sujeito do evento.', 400, {
          code: 'EVIDENCIA_DE_OUTRO_SUJEITO',
        });
      }
    }
    if (subject.kind !== 'fundo' && !file) {
      throw new AppError('Anexe o arquivo do documento.', 400, { code: 'DOCUMENTO_VAZIO' });
    }
    if (!file && !input.protocol && !input.summary) {
      throw new AppError('Anexe o arquivo ou informe o protocolo ou o resumo.', 400, {
        code: 'DOCUMENTO_VAZIO',
      });
    }
    if (input.validTo && input.validTo < input.refDate) {
      throw new AppError('A validade é anterior à data do documento.', 400, {
        code: 'VALIDADE_INVALIDA',
      });
    }
    let stored: { sha: string; name: string; size: number; type: string } | null = null;
    if (file) {
      if (!(ALLOWED_FILE_TYPES as readonly string[]).includes(file.type)) {
        throw new AppError('Formato não aceito: anexe PDF, imagem ou documento do Office.', 400, {
          code: 'FORMATO_NAO_ACEITO',
        });
      }
      const sha = sha256Hex(file.bytes);
      await rawFileStore.put({
        key: rawFileKey('documentos', sha),
        bytes: file.bytes,
        contentType: file.type,
      });
      stored = { sha, name: file.name, size: file.bytes.length, type: file.type };
    }
    const day = (value: string | null) => (value ? new Date(`${value}T00:00:00Z`) : null);
    if (subject.kind !== 'fundo') {
      if (!stored)
        throw new AppError('Anexe o arquivo do documento.', 400, { code: 'DOCUMENTO_VAZIO' });
      const data = {
        type: input.type,
        title: input.title,
        refDate: new Date(`${input.refDate}T00:00:00Z`),
        validTo: day(input.validTo),
        occurrenceId: input.occurrenceId,
        fileName: stored.name,
        fileSha256: stored.sha,
        fileSize: stored.size,
        fileType: stored.type,
        createdBy: by,
      };
      return subject.kind === 'gestora'
        ? repository.createManagerDocument(subject.id, data)
        : repository.createInstrumentDocument(subject.id, data);
    }
    return repository.createDocument({
      fundId: subject.id,
      classId: input.classId,
      group: groupOfType(input.type as DocumentType),
      type: input.type,
      title: input.title,
      refDate: new Date(`${input.refDate}T00:00:00Z`),
      summary: input.summary,
      counterparty: input.counterparty,
      validFrom: day(input.validFrom),
      validTo: day(input.validTo),
      protocol: input.protocol,
      occurrenceId: input.occurrenceId,
      fileName: stored?.name ?? null,
      fileSha256: stored?.sha ?? null,
      fileSize: stored?.size ?? null,
      fileType: stored?.type ?? null,
      createdBy: by,
    });
  },

  /** O arquivo de um documento do fundo, da gestora ou do ativo, pelo id do documento. */
  async documentFile(id: string, scope: ManagerScope) {
    const d = await repository.findAnyDocument(id);
    if (!d?.fileSha256) throw notFound('Arquivo');
    await assertSubjectInScope(scope, ownerOf(d));
    const bytes = await rawFileStore.get(rawFileKey('documentos', d.fileSha256));
    return {
      kind: d.kind,
      bytes,
      name: d.fileName ?? 'documento',
      type: d.fileType ?? 'application/octet-stream',
    };
  },

  async withdrawDocument(
    id: string,
    reason: string,
    by: string | null,
    scope: ManagerScope,
    now = new Date(),
  ) {
    const d = await repository.findAnyDocument(id);
    if (!d) throw notFound('Documento');
    await assertSubjectInScope(scope, ownerOf(d));
    if (d.withdrawnAt)
      throw new AppError('O documento já foi retirado.', 409, { code: 'DOCUMENTO_RETIRADO' });
    await repository.withdrawSubjectDocument(d.kind, id, by, reason, now);
  },
};

/** De quem é o documento achado pelo id. */
function ownerOf(d: repository.FoundDocument): Subject {
  if (d.kind === 'fundo') return { kind: 'fundo', id: d.fundId };
  if (d.kind === 'gestora') return { kind: 'gestora', id: d.unitId };
  return { kind: 'ativo', id: d.instrumentId };
}
