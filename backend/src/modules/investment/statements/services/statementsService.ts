import { randomUUID } from 'node:crypto';

import { assertFundsInScope } from '@shared/database/managerScope';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/statementsRepository';
import { suggestAutoValues } from '../utils/autoValues';
import {
  balanceCheck,
  computeStatements,
  consolidateLines,
  materializeLines,
  periodKey,
  periodLabel,
  refreshAuto,
  STATEMENT_KINDS,
  templateProblems,
  type Granularity,
  type LineDef,
} from '../utils/statements';

const notFound = (what: string, code: string) =>
  new AppError(`${what} não encontrado.`, 404, { code });

const MONTHS_PER_PERIOD: Record<Granularity, number> = {
  mensal: 1,
  trimestral: 3,
  semestral: 6,
  anual: 12,
};

const SAO_PAULO_MONTH = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  })
    .format(now)
    .slice(0, 7);

/** Uma linha de modelo no formato interno, a partir do contrato. */
export interface TemplateLineInput {
  statement: LineDef['statement'];
  section: string;
  code: string | null;
  label: string;
  kind: LineDef['kind'];
  sign: number;
  autoSource: LineDef['autoSource'];
}

function assertValidTemplate(lines: readonly LineDef[]) {
  const problems = templateProblems(lines);
  if (problems.length > 0) {
    throw new AppError(problems.join(' '), 400, { code: 'MODELO_INVALIDO' });
  }
}

/** A subclasse existe e é de um fundo do escopo por gestora (senão, 404 ou 403 `FORA_DA_GESTORA`). */
async function requireClass(scope: ManagerScope, classId: string) {
  const row = await repository.classOf(classId);
  if (!row) throw notFound('Subclasse', 'CLASSE_NAO_ENCONTRADA');
  await assertFundsInScope(scope, [row.fundId]);
  return row;
}

/** A apuração existe e é de um fundo do escopo por gestora (senão, 404 ou 403 `FORA_DA_GESTORA`). */
async function requireEntry(scope: ManagerScope, id: string) {
  const entry = await repository.findEntryById(id);
  if (!entry) throw notFound('Apuração', 'APURACAO_NAO_ENCONTRADA');
  await assertFundsInScope(scope, [entry.fundId]);
  return entry;
}

const closedError = () =>
  new AppError('A apuração está fechada. Reabra para alterar.', 409, { code: 'APURACAO_FECHADA' });

/** A apuração com as demonstrações resolvidas e o balanço conferido (a tela só lê). */
function resolved<T extends { lines: Parameters<typeof computeStatements>[0] }>(entry: T) {
  const statements = computeStatements(entry.lines);
  return { entry, statements, balance: balanceCheck(statements.find((s) => s.statement === 'bp')) };
}

async function autoValuesOf(classId: string, period: string) {
  const [portfolios, netCapital] = await Promise.all([
    repository.monthPortfolios(classId, period),
    repository.netCapitalOfMonth(classId, period),
  ]);
  return suggestAutoValues({ ...portfolios, netCapital });
}

export const statementsService = {
  /* ----------------------------------- modelos ----------------------------------- */

  async templates() {
    await repository.ensureStarterTemplates();
    const rows = await repository.activeTemplates();
    const people = await repository.userNames(rows.map((r) => r.createdBy));
    return { rows, people };
  },

  async template(id: string) {
    const row = await repository.findTemplate(id);
    if (!row) throw notFound('Modelo', 'MODELO_NAO_ENCONTRADO');
    return row;
  },

  async createTemplate(
    input: {
      name: string;
      description: string | null;
      copyFromId?: string;
      lines?: TemplateLineInput[];
    },
    by: string | null,
  ) {
    let lines: LineDef[] = input.lines ?? [];
    if (!input.lines && input.copyFromId) {
      const source = await this.template(input.copyFromId);
      lines = source.lines;
    }
    assertValidTemplate(lines);
    const id = await repository.createTemplate({
      key: randomUUID(),
      name: input.name,
      description: input.description,
      lines,
      by,
    });
    return this.template(id);
  },

  /** Edita um modelo: abre a versão seguinte; as apurações já feitas não mudam. */
  async updateTemplate(
    id: string,
    input: { name: string; description: string | null; lines: TemplateLineInput[] },
    by: string | null,
    now = new Date(),
  ) {
    const current = await this.template(id);
    if (current.isSystem) {
      throw new AppError('Modelo-base do sistema não se edita. Copie e edite a cópia.', 409, {
        code: 'MODELO_DO_SISTEMA',
      });
    }
    if (current.endedAt) {
      throw new AppError('O modelo está encerrado.', 409, { code: 'MODELO_ENCERRADO' });
    }
    assertValidTemplate(input.lines);
    const newId = await repository.replaceTemplate(id, { ...input, by }, now);
    return this.template(newId);
  },

  async endTemplate(id: string, by: string | null, now = new Date()) {
    const current = await this.template(id);
    if (current.isSystem) {
      throw new AppError('Modelo-base do sistema não se encerra.', 409, {
        code: 'MODELO_DO_SISTEMA',
      });
    }
    if (current.endedAt) {
      throw new AppError('O modelo já está encerrado.', 409, { code: 'MODELO_ENCERRADO' });
    }
    if ((await repository.openAssignmentCount(id)) > 0) {
      throw new AppError(
        'Há subclasses usando o modelo. Troque o modelo delas antes de encerrar.',
        409,
        {
          code: 'MODELO_EM_USO',
        },
      );
    }
    await repository.endTemplate(id, by, now);
  },

  /* --------------------------------- atribuição --------------------------------- */

  async assignment(scope: ManagerScope, classId: string) {
    await requireClass(scope, classId);
    return repository.currentAssignment(classId);
  },

  async assign(
    scope: ManagerScope,
    classId: string,
    templateId: string,
    by: string | null,
    now = new Date(),
  ) {
    await requireClass(scope, classId);
    const template = await this.template(templateId);
    if (template.endedAt) {
      throw new AppError('O modelo está encerrado.', 409, { code: 'MODELO_ENCERRADO' });
    }
    await repository.assignTemplate(classId, templateId, by, now);
    return repository.currentAssignment(classId);
  },

  /* ---------------------------------- apurações ---------------------------------- */

  /** As competências da subclasse: as com carteira, as já apuradas e o mês corrente. */
  async periods(scope: ManagerScope, classId: string, now = new Date()) {
    await requireClass(scope, classId);
    const [months, heads] = await Promise.all([
      repository.portfolioMonths(classId),
      repository.entryHeads(classId),
    ]);
    const byPeriod = new Map(heads.map((h) => [h.period, h]));
    const all = new Set([...months, ...heads.map((h) => h.period), SAO_PAULO_MONTH(now)]);
    const rows = [...all]
      .sort((a, b) => b.localeCompare(a))
      .map((period) => ({
        period,
        head: byPeriod.get(period) ?? null,
        hasPortfolio: months.includes(period),
      }));
    const people = await repository.userNames(heads.flatMap((h) => [h.updatedBy, h.closedBy]));
    return { rows, people };
  },

  async entry(scope: ManagerScope, classId: string, period: string) {
    await requireClass(scope, classId);
    const entry = await repository.findEntry(classId, period);
    if (!entry) return null;
    const people = await repository.userNames([
      entry.createdBy,
      entry.updatedBy,
      entry.closedBy,
      ...entry.events.map((e) => e.by),
    ]);
    return { ...resolved(entry), people };
  },

  /** Abre a apuração do mês: as linhas do modelo da subclasse, com a sugestão calculada na data. */
  async startEntry(scope: ManagerScope, classId: string, period: string, by: string | null) {
    const cls = await requireClass(scope, classId);
    if (await repository.findEntry(classId, period)) {
      throw new AppError('Este mês já tem apuração.', 409, { code: 'APURACAO_JA_EXISTE' });
    }
    const assignment = await repository.currentAssignment(classId);
    if (!assignment) {
      throw new AppError(
        'Atribua um modelo de demonstração a esta subclasse antes de apurar o mês.',
        409,
        {
          code: 'CLASSE_SEM_MODELO',
        },
      );
    }
    const template = await this.template(assignment.templateId);
    const auto = await autoValuesOf(classId, period);
    await repository.createEntry({
      fundId: cls.fundId,
      classId,
      period,
      templateId: template.id,
      templateName: template.name,
      lines: materializeLines(template.lines, auto),
      by,
    });
    return this.entry(scope, classId, period);
  },

  /** Recalcula a sugestão: a linha que ninguém editou acompanha; a editada só atualiza a sugestão. */
  async recalculate(scope: ManagerScope, entryId: string, by: string | null, now = new Date()) {
    const entry = await requireEntry(scope, entryId);
    if (entry.status === 'fechado') throw closedError();
    const auto = await autoValuesOf(entry.classId, entry.period);
    const next = refreshAuto(entry.lines, auto);
    const changed = entry.lines.flatMap((before, index) => {
      const after = next[index];
      if (after.autoValue === before.autoValue && after.value === before.value) return [];
      return [
        {
          id: before.id,
          value: after.value,
          note: after.note,
          edited: after.edited,
          autoValue: after.autoValue,
        },
      ];
    });
    await repository.saveLines(entryId, changed, { action: 'recalculada', by }, now);
    return this.entry(scope, entry.classId, entry.period);
  },

  /** Grava os valores e as notas das linhas digitadas (só em rascunho). */
  async saveLines(
    scope: ManagerScope,
    entryId: string,
    input: { id: string; value: number; note: string | null }[],
    by: string | null,
    now = new Date(),
  ) {
    const entry = await requireEntry(scope, entryId);
    if (entry.status === 'fechado') throw closedError();
    const own = new Map(entry.lines.map((l) => [l.id, l]));
    const rows = input.map((row) => {
      const line = own.get(row.id);
      if (!line) {
        throw new AppError('A linha não é desta apuração.', 400, {
          code: 'LINHA_DE_OUTRA_APURACAO',
        });
      }
      if (line.kind !== 'line') {
        throw new AppError(`A linha "${line.label}" é calculada e não se digita.`, 400, {
          code: 'LINHA_NAO_EDITAVEL',
        });
      }
      return {
        id: row.id,
        value: row.value,
        note: row.note,
        edited: line.autoValue === null || row.value !== line.autoValue,
      };
    });
    await repository.saveLines(entryId, rows, { action: 'editada', by }, now);
    return this.entry(scope, entry.classId, entry.period);
  },

  async close(scope: ManagerScope, entryId: string, by: string | null, now = new Date()) {
    const entry = await requireEntry(scope, entryId);
    if (entry.status === 'fechado') {
      throw new AppError('A apuração já está fechada.', 409, { code: 'APURACAO_FECHADA' });
    }
    await repository.setStatus(entryId, 'fechado', by, now, null);
    return this.entry(scope, entry.classId, entry.period);
  },

  async reopen(
    scope: ManagerScope,
    entryId: string,
    reason: string,
    by: string | null,
    now = new Date(),
  ) {
    const entry = await requireEntry(scope, entryId);
    if (entry.status === 'rascunho') {
      throw new AppError('A apuração já está em rascunho.', 409, { code: 'APURACAO_EM_RASCUNHO' });
    }
    await repository.setStatus(entryId, 'rascunho', by, now, reason);
    return this.entry(scope, entry.classId, entry.period);
  },

  /* --------------------------------- consolidação --------------------------------- */

  /**
   * Consolida as apurações **fechadas** do ano por mês, trimestre, semestre ou ano. DRE e fluxo
   * somam; o balanço é o do último mês. O período diz quantos meses fechados o compõem.
   */
  async consolidation(
    scope: ManagerScope,
    classId: string,
    granularity: Granularity,
    year: number,
  ) {
    await requireClass(scope, classId);
    const closed = await repository.closedEntries(classId, year);
    const groups = new Map<string, typeof closed>();
    for (const entry of closed) {
      const key = periodKey(entry.period, granularity);
      groups.set(key, [...(groups.get(key) ?? []), entry]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entries]) => {
        const lines = STATEMENT_KINDS.flatMap((statement) =>
          consolidateLines(
            entries.map((e) => e.lines),
            statement,
          ),
        );
        const statements = computeStatements(lines);
        return {
          key,
          label: periodLabel(key, granularity),
          months: entries.map((e) => e.period),
          expectedMonths: MONTHS_PER_PERIOD[granularity],
          statements,
          balance: balanceCheck(statements.find((s) => s.statement === 'bp')),
        };
      });
  },
};
