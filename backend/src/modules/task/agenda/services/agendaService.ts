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
import { buildFundHistory } from '../utils/fundHistory';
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

/**
 * Atividades › Agenda (pacote atividades). A obrigação é o calendário do fundo; a ocorrência
 * nasce da regra (não do clique em concluir); na janela de antecedência, ela abre o item na
 * fila da área dona. Cumprir e cancelar fecham o item junto.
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

/** O fundo é de uma gestora da pessoa? Sem fundo, não há gestora a conferir. */
async function assertFundInScope(scope: ManagerScope, fundId: string | null) {
  if (scope.all || fundId === null) return;
  if (!managerInScope(scope, await managerCnpjOfFund(fundId))) {
    throw new AppError(OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });
  }
}

async function fundNames() {
  const rows = await repository.funds();
  return new Map(rows.map((r) => [r.fundId, r]));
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
    const names = await fundNames();
    let opened = 0;
    for (const o of await repository.pendingWithoutItem()) {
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
      const fund = names.get(o.series.fundId)?.name ?? o.series.fundId;
      await repository.openItemFor(
        o.id,
        {
          origin: repository.QUEUE_ORIGIN,
          kind: 'obrigacao',
          title: `Agenda · ${o.series.title} — ${fund}`,
          description: `${OBLIGATION_CATEGORY_LABELS[o.series.category as ObligationCategory] ?? o.series.category}: vence em ${due.split('-').reverse().join('/')}. Cumpra ou cancele na Atividades › Agenda, com a evidência.`,
          areaSlug: o.series.areaSlug,
          priority:
            o.series.category === 'regulatorio' || o.series.category === 'auditoria'
              ? 'HIGH'
              : 'MEDIUM',
          dueDate: due,
          subjectType: 'obrigacao',
          subjectId: o.id,
          subjectLabel: `${o.series.title} — ${fund}`,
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
    fundId?: string;
    now: Date;
    scope: ManagerScope;
  }) {
    const today = dayInSaoPaulo(params.now);
    const allowed = await fundIdsInScope(params.scope);
    const visible = (fundId: string | null) =>
      allowed === null || fundId === null || allowed.has(fundId);
    const [inRange, overdue, contracts, settlements, names] = await Promise.all([
      repository.occurrencesBetween(params.from, params.to, params.fundId),
      repository.overdueBefore(params.from, params.fundId),
      repository.contractsUntil(shift(today, 60)),
      repository.settlementsBetween(params.from, params.to),
      fundNames(),
    ]);
    return {
      today,
      occurrences: [...overdue, ...inRange].filter((o) => visible(o.series.fundId)),
      contracts: contracts
        .filter((c) => visible(c.fundId))
        .filter((c) => !params.fundId || c.fundId === params.fundId)
        .map((c) => ({ ...c, validity: validityStatus(c.validTo ? iso(c.validTo) : null, today) })),
      settlements: settlements
        .filter((s) => visible(s.fundId))
        .filter((s) => !params.fundId || s.fundId === params.fundId),
      names,
    };
  },

  async series(fundId: string | undefined, scope: ManagerScope) {
    const [rows, names, allowed] = await Promise.all([
      repository.listSeries(fundId),
      fundNames(),
      fundIdsInScope(scope),
    ]);
    return { rows: rows.filter((r) => allowed === null || allowed.has(r.fundId)), names };
  },

  userNames: repository.userNames,
  async funds(scope: ManagerScope) {
    const [rows, allowed] = await Promise.all([repository.funds(), fundIdsInScope(scope)]);
    return rows.filter((r) => allowed === null || allowed.has(r.fundId));
  },

  async createSeries(
    input: {
      fundId: string;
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
    if (!(await repository.fundExists(input.fundId))) throw notFound('Fundo');
    await assertFundInScope(scope, input.fundId);
    if (input.classId && !(await repository.classBelongsTo(input.classId, input.fundId))) {
      throw new AppError('A subclasse não é deste fundo.', 400, { code: 'CLASSE_DE_OUTRO_FUNDO' });
    }
    if (input.endsOn && input.endsOn < input.startsOn) {
      throw new AppError('O fim da série é anterior ao início.', 400, { code: 'SERIE_INVALIDA' });
    }
    const series = await repository.createSeries({
      fundId: input.fundId,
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
    await assertFundInScope(scope, s.fundId);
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
    await assertFundInScope(scope, o.series.fundId);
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
   * O histórico do fundo: documentos (todos, com a situação de cada um), vencimentos que já
   * aconteceram e a vida dos eventos, do mais recente para o mais antigo.
   */
  async fundHistory(fundId: string, scope: ManagerScope, now = new Date()) {
    if (!(await repository.fundExists(fundId))) throw notFound('Fundo');
    await assertFundInScope(scope, fundId);
    const today = dayInSaoPaulo(now);
    const [documents, occurrences, series] = await Promise.all([
      repository.documents({ fundId, includeWithdrawn: true }),
      repository.occurrencesHistoryOfFund(fundId, today),
      repository.seriesLifecycleOfFund(fundId),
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
    return buildFundHistory({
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

  async createDocument(
    input: {
      fundId: string;
      classId: string | null;
      type: DocumentType;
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
    if (!(await repository.fundExists(input.fundId))) throw notFound('Fundo');
    await assertFundInScope(scope, input.fundId);
    if (!isContract(input.type) && (input.validFrom || input.validTo)) {
      throw new AppError('Só contrato tem vigência.', 400, { code: 'VIGENCIA_SO_CONTRATO' });
    }
    if (input.occurrenceId) {
      const o = await repository.findOccurrence(input.occurrenceId);
      if (!o) throw notFound('Ocorrência');
      if (o.series.fundId !== input.fundId) {
        throw new AppError('A evidência tem de ser do mesmo fundo do evento.', 400, {
          code: 'EVIDENCIA_DE_OUTRO_FUNDO',
        });
      }
    }
    if (!file && !input.protocol && !input.summary) {
      throw new AppError('Anexe o arquivo ou informe o protocolo ou o resumo.', 400, {
        code: 'DOCUMENTO_VAZIO',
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
    return repository.createDocument({
      fundId: input.fundId,
      classId: input.classId,
      group: groupOfType(input.type),
      type: input.type,
      title: input.title,
      refDate: new Date(`${input.refDate}T00:00:00Z`),
      summary: input.summary,
      counterparty: input.counterparty,
      validFrom: input.validFrom ? new Date(`${input.validFrom}T00:00:00Z`) : null,
      validTo: input.validTo ? new Date(`${input.validTo}T00:00:00Z`) : null,
      protocol: input.protocol,
      occurrenceId: input.occurrenceId,
      fileName: stored?.name ?? null,
      fileSha256: stored?.sha ?? null,
      fileSize: stored?.size ?? null,
      fileType: stored?.type ?? null,
      createdBy: by,
    });
  },

  async documentFile(id: string, scope: ManagerScope) {
    const d = await repository.findDocument(id);
    if (!d?.fileSha256) throw notFound('Arquivo');
    await assertFundInScope(scope, d.fundId);
    const bytes = await rawFileStore.get(rawFileKey('documentos', d.fileSha256));
    return {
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
    const d = await repository.findDocument(id);
    if (!d) throw notFound('Documento');
    await assertFundInScope(scope, d.fundId);
    if (d.withdrawnAt)
      throw new AppError('O documento já foi retirado.', 409, { code: 'DOCUMENTO_RETIRADO' });
    await repository.withdrawDocument(id, by, reason, now);
  },
};
