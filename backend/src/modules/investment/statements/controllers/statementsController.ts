import type { RequestHandler } from 'express';

import { getManagerScope } from '../../../../api/middlewares';

import type {
  AssignmentBody,
  ConsolidationQuery,
  CreateTemplateBody,
  ReopenBody,
  SaveLinesBody,
  StartEntryBody,
  TemplateBody,
  TemplateLineBody,
} from '../schemas/statementsSchemas';
import { statementsService } from '../services/statementsService';
import {
  AUTO_SOURCE_LABELS,
  GRANULARITY_LABELS,
  STATEMENT_LABELS,
  STATEMENTS_METHOD_VERSION,
  type BalanceCheck,
  type ComputedStatement,
} from '../utils/statements';

const actor = (req: Parameters<RequestHandler>[0]) => req.auth?.userId ?? null;
const instant = (date: Date | null) => (date ? date.toISOString() : null);
const toLineInput = (l: TemplateLineBody) => ({
  statement: l.demonstracao,
  section: l.secao,
  code: l.codigo ?? null,
  label: l.rotulo,
  kind: l.tipo,
  sign: l.sinal,
  autoSource: l.fonte_automatica ?? null,
});

const balanceOut = (balance: BalanceCheck | null) =>
  balance
    ? {
        ativo: balance.assets,
        passivo: balance.liabilities,
        patrimonio_liquido: balance.equity,
        diferenca: balance.difference,
        fecha: balance.closes,
      }
    : null;

/**
 * As demonstrações resolvidas no contrato. `ids` casa a linha calculada com a linha gravada
 * (demonstração e posição), para a tela poder devolver o valor digitado.
 */
const statementsOut = (
  statements: ComputedStatement[],
  options: { ids?: Map<string, string>; manual?: boolean } = {},
) =>
  statements.map((s) => ({
    demonstracao: s.statement,
    rotulo: STATEMENT_LABELS[s.statement],
    total: s.total,
    linhas: s.lines.map((l) => ({
      id: options.ids?.get(`${s.statement}|${l.position}`) ?? null,
      secao: l.section,
      codigo: l.code,
      rotulo: l.label,
      tipo: l.kind,
      sinal: l.sign,
      valor: l.value,
      valor_digitado: l.rawValue,
      valor_sugerido: l.autoValue,
      fonte_automatica: l.autoSource,
      editado: l.edited,
      nota: l.note,
      selo:
        l.kind !== 'line'
          ? null
          : options.manual || l.edited || l.autoSource === null
            ? 'manual'
            : 'estimado',
    })),
  }));

type EntryResult = NonNullable<Awaited<ReturnType<typeof statementsService.entry>>>;

const entryOut = ({ entry, statements, balance, people }: EntryResult) => {
  const name = (id: string | null) => (id ? (people.get(id) ?? null) : null);
  const ids = new Map(entry.lines.map((l) => [`${l.statement}|${l.position}`, l.id]));
  return {
    id: entry.id,
    competencia: entry.period,
    status: entry.status,
    origem: entry.source,
    modelo_id: entry.templateId,
    modelo: entry.templateName,
    atualizado_em: instant(entry.updatedAt),
    atualizado_por: name(entry.updatedBy),
    fechado_em: instant(entry.closedAt),
    fechado_por: name(entry.closedBy),
    demonstracoes: statementsOut(statements, { ids, manual: entry.source !== 'plataforma' }),
    balanco: balanceOut(balance),
    historico: entry.events.map((e) => ({
      acao: e.action,
      nota: e.note,
      por: name(e.by),
      em: e.at.toISOString(),
    })),
  };
};

const templateHead = (
  t: {
    id: string;
    key: string;
    version: number;
    name: string;
    description: string | null;
    isSystem: boolean;
    createdAt: Date;
  },
  createdBy: string | null,
) => ({
  id: t.id,
  chave: t.key,
  versao: t.version,
  nome: t.name,
  descricao: t.description,
  do_sistema: t.isSystem,
  criado_por: createdBy,
  criado_em: t.createdAt.toISOString(),
});

type TemplateResult = Awaited<ReturnType<typeof statementsService.template>>;

const templateOut = (t: TemplateResult) => ({
  ...templateHead(t, null),
  encerrado_em: instant(t.endedAt),
  linhas: t.lines.map((l) => ({
    demonstracao: l.statement,
    secao: l.section,
    codigo: l.code,
    rotulo: l.label,
    tipo: l.kind,
    sinal: l.sign,
    fonte_automatica: l.autoSource,
  })),
});

export const getTemplates: RequestHandler = async (_req, res, next) => {
  try {
    const { rows, people } = await statementsService.templates();
    res.json({
      versao: STATEMENTS_METHOD_VERSION,
      fontes_automaticas: Object.entries(AUTO_SOURCE_LABELS).map(([id, nome]) => ({ id, nome })),
      modelos: rows.map((r) => ({
        ...templateHead(r, r.createdBy ? (people.get(r.createdBy) ?? null) : null),
        linhas: r.lineCount,
        classes: r.classCount,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getTemplate: RequestHandler = async (req, res, next) => {
  try {
    res.json({ modelo: templateOut(await statementsService.template(String(req.params.id))) });
  } catch (error) {
    next(error);
  }
};

export const postTemplate: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as CreateTemplateBody;
    const created = await statementsService.createTemplate(
      {
        name: b.nome,
        description: b.descricao ?? null,
        copyFromId: b.copiar_de,
        lines: b.linhas?.map(toLineInput),
      },
      actor(req),
    );
    res.status(201).json({ modelo: templateOut(created) });
  } catch (error) {
    next(error);
  }
};

export const putTemplate: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as TemplateBody;
    const updated = await statementsService.updateTemplate(
      String(req.params.id),
      { name: b.nome, description: b.descricao ?? null, lines: b.linhas.map(toLineInput) },
      actor(req),
    );
    res.json({ modelo: templateOut(updated) });
  } catch (error) {
    next(error);
  }
};

export const postEndTemplate: RequestHandler = async (req, res, next) => {
  try {
    await statementsService.endTemplate(String(req.params.id), actor(req));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};

export const getAssignment: RequestHandler = async (req, res, next) => {
  try {
    const row = await statementsService.assignment(
      await getManagerScope(req),
      String(req.params.classId),
    );
    res.json({
      atribuicao: row
        ? {
            modelo_id: row.templateId,
            modelo: row.template.name,
            desde: row.createdAt.toISOString(),
          }
        : null,
    });
  } catch (error) {
    next(error);
  }
};

export const putAssignment: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as AssignmentBody;
    const row = await statementsService.assign(
      await getManagerScope(req),
      String(req.params.classId),
      b.modelo_id,
      actor(req),
    );
    res.json({
      atribuicao: row
        ? {
            modelo_id: row.templateId,
            modelo: row.template.name,
            desde: row.createdAt.toISOString(),
          }
        : null,
    });
  } catch (error) {
    next(error);
  }
};

export const getPeriods: RequestHandler = async (req, res, next) => {
  try {
    const { rows, people } = await statementsService.periods(
      await getManagerScope(req),
      String(req.params.classId),
    );
    res.json({
      competencias: rows.map(({ period, head, hasPortfolio }) => ({
        competencia: period,
        status: head?.status ?? 'sem_apuracao',
        origem: head?.source ?? null,
        tem_carteira: hasPortfolio,
        atualizado_em: instant(head?.updatedAt ?? null),
        atualizado_por: head?.updatedBy ? (people.get(head.updatedBy) ?? null) : null,
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const getEntry: RequestHandler = async (req, res, next) => {
  try {
    const result = await statementsService.entry(
      await getManagerScope(req),
      String(req.params.classId),
      String(req.params.competencia),
    );
    res.json({ apuracao: result ? entryOut(result) : null });
  } catch (error) {
    next(error);
  }
};

export const postEntry: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as StartEntryBody;
    const result = await statementsService.startEntry(
      await getManagerScope(req),
      String(req.params.classId),
      b.competencia,
      actor(req),
    );
    res.status(201).json({ apuracao: result ? entryOut(result) : null });
  } catch (error) {
    next(error);
  }
};

export const postRecalculate: RequestHandler = async (req, res, next) => {
  try {
    const result = await statementsService.recalculate(
      await getManagerScope(req),
      String(req.params.id),
      actor(req),
    );
    res.json({ apuracao: result ? entryOut(result) : null });
  } catch (error) {
    next(error);
  }
};

export const putEntryLines: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as SaveLinesBody;
    const result = await statementsService.saveLines(
      await getManagerScope(req),
      String(req.params.id),
      b.linhas.map((l) => ({ id: l.id, value: l.valor, note: l.nota ?? null })),
      actor(req),
    );
    res.json({ apuracao: result ? entryOut(result) : null });
  } catch (error) {
    next(error);
  }
};

export const postClose: RequestHandler = async (req, res, next) => {
  try {
    const result = await statementsService.close(
      await getManagerScope(req),
      String(req.params.id),
      actor(req),
    );
    res.json({ apuracao: result ? entryOut(result) : null });
  } catch (error) {
    next(error);
  }
};

export const postReopen: RequestHandler = async (req, res, next) => {
  try {
    const b = req.body as ReopenBody;
    const result = await statementsService.reopen(
      await getManagerScope(req),
      String(req.params.id),
      b.motivo,
      actor(req),
    );
    res.json({ apuracao: result ? entryOut(result) : null });
  } catch (error) {
    next(error);
  }
};

export const getConsolidation: RequestHandler = async (req, res, next) => {
  try {
    const q = req.query as unknown as ConsolidationQuery;
    const periods = await statementsService.consolidation(
      await getManagerScope(req),
      String(req.params.classId),
      q.granularidade,
      q.ano,
    );
    res.json({
      granularidade: q.granularidade,
      rotulo: GRANULARITY_LABELS[q.granularidade],
      ano: q.ano,
      periodos: periods.map((p) => ({
        periodo: p.key,
        rotulo: p.label,
        meses_fechados: p.months,
        meses_esperados: p.expectedMonths,
        completo: p.months.length >= p.expectedMonths,
        demonstracoes: statementsOut(p.statements),
        balanco: balanceOut(p.balance),
      })),
    });
  } catch (error) {
    next(error);
  }
};
