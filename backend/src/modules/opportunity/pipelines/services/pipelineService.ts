import { AppError } from '@shared/errors';

import * as repository from '../repositories/pipelineRepository';
import type {
  CreateOpportunityBody,
  CreateStructuringBody,
  CreateTargetBody,
  MarkOperationalBody,
  MoveStageBody,
  UpdateActivityBody,
  UpdateOpportunityBody,
  UpdateStructuringBody,
} from '../schemas/pipelineSchemas';
import {
  funnelSummary,
  PIPELINES,
  planStageChange,
  structuringActivities,
  structuringProgress,
  sumOperationalPl,
  targetCoverage,
  type Area,
} from '../utils/pipelineRules';

/**
 * Os funis de Oportunidades (pacote oportunidades): o de fundos, em Investment Solutions e Fundos
 * Discricionários, e o de investidores, em Relações com Investidores. Escrever pede
 * `gerir_oportunidades` (na rota); aqui se conferem as referências e as regras de etapa.
 */

const pipelineOf = (area: string) => PIPELINES[area as Area];

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const fail = (status: number, code: string, message: string) =>
  new AppError(message, status, { code });

async function checkRefs(body: { pessoa_id?: string | null; fundo_id?: string | null }) {
  if (body.pessoa_id && !(await repository.personExists(body.pessoa_id))) {
    throw fail(400, 'PESSOA_NAO_ENCONTRADA', 'A pessoa não existe no Cadastro.');
  }
  if (body.fundo_id && !(await repository.fundExists(body.fundo_id))) {
    throw fail(400, 'FUNDO_NAO_ENCONTRADO', 'O fundo não existe no Cadastro.');
  }
}

export const pipelineService = {
  options: () => repository.options(),
  searchPeople: (term: string) => repository.searchPeople(term),

  /* ----------------------------------- oportunidades ----------------------------------- */

  async opportunities(area: Area) {
    const rows = await repository.listOpportunities(area);
    const summary = funnelSummary(
      pipelineOf(area),
      rows.map((r) => ({
        stage: r.stage,
        expectedAmount: repository.toNumber(r.expectedAmount),
        probabilityPct: r.probabilityPct,
      })),
    );
    const names = await repository.names({
      people: rows.flatMap((r) => (r.personId ? [r.personId] : [])),
      funds: rows.flatMap((r) => (r.fundId ? [r.fundId] : [])),
      users: rows.flatMap((r) => (r.ownerId ? [r.ownerId] : [])),
    });
    return { rows, summary, names };
  },

  async opportunity(id: string) {
    const row = await repository.findOpportunity(id);
    if (!row) throw fail(404, 'OPORTUNIDADE_NAO_ENCONTRADA', 'Oportunidade não encontrada.');
    const names = await repository.names({
      people: row.personId ? [row.personId] : [],
      funds: row.fundId ? [row.fundId] : [],
      users: [
        ...(row.ownerId ? [row.ownerId] : []),
        ...row.stageEvents.flatMap((e) => (e.by ? [e.by] : [])),
      ],
    });
    return { row, names };
  },

  async createOpportunity(body: CreateOpportunityBody, by: string | null) {
    await checkRefs(body);
    return repository.createOpportunity(
      {
        area: body.area,
        title: body.titulo,
        personId: body.pessoa_id ?? null,
        fundId: body.fundo_id ?? null,
        product: body.produto ?? null,
        expectedAmount: body.valor_esperado ?? null,
        probabilityPct: body.probabilidade_pct ?? null,
        expectedCloseDate: body.previsao_fechamento ? day(body.previsao_fechamento) : null,
        ownerId: body.responsavel_id ?? by,
        notes: body.observacoes ?? null,
        createdBy: by,
      },
      pipelineOf(body.area).stages[0].id,
    );
  },

  async updateOpportunity(id: string, body: UpdateOpportunityBody) {
    if (!(await repository.findOpportunity(id))) {
      throw fail(404, 'OPORTUNIDADE_NAO_ENCONTRADA', 'Oportunidade não encontrada.');
    }
    await checkRefs(body);
    await repository.updateOpportunity(id, {
      ...(body.titulo !== undefined ? { title: body.titulo } : {}),
      ...(body.pessoa_id !== undefined ? { personId: body.pessoa_id } : {}),
      ...(body.fundo_id !== undefined ? { fundId: body.fundo_id } : {}),
      ...(body.produto !== undefined ? { product: body.produto } : {}),
      ...(body.valor_esperado !== undefined ? { expectedAmount: body.valor_esperado } : {}),
      ...(body.probabilidade_pct !== undefined ? { probabilityPct: body.probabilidade_pct } : {}),
      ...(body.previsao_fechamento !== undefined
        ? { expectedCloseDate: body.previsao_fechamento ? day(body.previsao_fechamento) : null }
        : {}),
      ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
      ...(body.observacoes !== undefined ? { notes: body.observacoes } : {}),
    });
  },

  async moveOpportunity(id: string, body: MoveStageBody, by: string | null, now = new Date()) {
    const row = await repository.findOpportunity(id);
    if (!row) throw fail(404, 'OPORTUNIDADE_NAO_ENCONTRADA', 'Oportunidade não encontrada.');
    const plan = planStageChange(pipelineOf(row.area), row.stage, body.etapa, body.motivo, now);
    if (!plan.ok) throw fail(plan.code === 'MESMA_ETAPA' ? 409 : 400, plan.code, plan.message);
    await repository.moveOpportunity({
      id,
      from: row.stage,
      to: body.etapa,
      closedAt: plan.closedAt,
      lostReason: plan.lostReason,
      note: body.nota ?? null,
      by,
      now,
    });
  },

  /* ----------------------------------- estruturação ----------------------------------- */

  async structuringList(area: Area) {
    const rows = await repository.listStructuring(area);
    const names = await repository.names({
      users: rows.flatMap((r) => (r.ownerId ? [r.ownerId] : [])),
      funds: rows.flatMap((r) => (r.fundId ? [r.fundId] : [])),
    });
    return {
      rows: rows.map((r) => ({ ...r, progress: structuringProgress(r.activities) })),
      names,
    };
  },

  async structuring(id: string) {
    const row = await repository.findStructuring(id);
    if (!row)
      throw fail(404, 'ESTRUTURACAO_NAO_ENCONTRADA', 'Fundo em estruturação não encontrado.');
    const names = await repository.names({
      users: [
        ...(row.ownerId ? [row.ownerId] : []),
        ...row.activities.flatMap((a) =>
          [a.ownerId, a.completedBy].filter((x): x is string => !!x),
        ),
      ],
      funds: row.fundId ? [row.fundId] : [],
    });
    return { row, progress: structuringProgress(row.activities), names };
  },

  async createStructuring(body: CreateStructuringBody, by: string | null) {
    if (body.oportunidade_id && !(await repository.findOpportunity(body.oportunidade_id))) {
      throw fail(400, 'OPORTUNIDADE_NAO_ENCONTRADA', 'A oportunidade não existe.');
    }
    return repository.createStructuring(
      {
        area: body.area,
        name: body.nome,
        fundType: body.tipo,
        targetAmount: body.montante_alvo ?? null,
        ownerId: body.responsavel_id ?? by,
        opportunityId: body.oportunidade_id ?? null,
        status: 'em_andamento',
        createdBy: by,
      },
      structuringActivities(),
    );
  },

  async updateStructuring(id: string, body: UpdateStructuringBody, now = new Date()) {
    const row = await repository.findStructuring(id);
    if (!row)
      throw fail(404, 'ESTRUTURACAO_NAO_ENCONTRADA', 'Fundo em estruturação não encontrado.');
    await checkRefs({ fundo_id: body.fundo_id });
    await repository.updateStructuring(id, {
      ...(body.situacao !== undefined
        ? { status: body.situacao, closedAt: body.situacao === 'em_andamento' ? null : now }
        : {}),
      ...(body.fundo_id !== undefined ? { fundId: body.fundo_id } : {}),
      ...(body.montante_alvo !== undefined ? { targetAmount: body.montante_alvo } : {}),
      ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
    });
  },

  async updateActivity(id: string, body: UpdateActivityBody, by: string | null, now = new Date()) {
    const activity = await repository.findActivity(id);
    if (!activity) throw fail(404, 'ATIVIDADE_NAO_ENCONTRADA', 'Atividade não encontrada.');
    if (activity.structuringFund.status !== 'em_andamento') {
      throw fail(409, 'ESTRUTURACAO_ENCERRADA', 'A estruturação está encerrada.');
    }
    await repository.updateActivity(id, {
      ...(body.situacao !== undefined
        ? {
            status: body.situacao,
            completedAt: body.situacao === 'concluida' ? now : null,
            completedBy: body.situacao === 'concluida' ? by : null,
          }
        : {}),
      ...(body.responsavel_id !== undefined ? { ownerId: body.responsavel_id } : {}),
      ...(body.prazo !== undefined ? { dueDate: body.prazo ? day(body.prazo) : null } : {}),
    });
  },

  /* --------------------------------- operacionalizados --------------------------------- */

  async operational(area: Area) {
    const rows = await repository.listOperational(area);
    const fundIds = rows.map((r) => r.fundId);
    const [names, pl, targets] = await Promise.all([
      repository.names({
        funds: fundIds,
        users: rows.flatMap((r) => (r.markedBy ? [r.markedBy] : [])),
      }),
      repository.latestNetAssets(fundIds),
      repository.listTargets(),
    ]);
    // A meta de captação do fundo inteiro (a de classe fica na API), contra o PL de hoje.
    const items = rows.map((r) => {
      const fundPl = pl.byFund.get(r.fundId) ?? null;
      const target = targets.find((t) => t.fundId === r.fundId && t.classId === null);
      const amount = target ? Number(target.targetAmount.toString()) : null;
      return {
        ...r,
        pl: fundPl,
        target: target
          ? {
              id: target.id,
              amount: amount as number,
              dueDate: target.dueDate,
              ...targetCoverage(amount as number, fundPl?.netAssets ?? null),
            }
          : null,
      };
    });
    return {
      items,
      names,
      totals: sumOperationalPl(items.map((i) => ({ netAssets: i.pl?.netAssets ?? null }))),
    };
  },

  async markOperational(body: MarkOperationalBody, by: string | null) {
    await checkRefs({ fundo_id: body.fundo_id });
    if (await repository.findOpenOperational(body.area, body.fundo_id)) {
      throw fail(409, 'JA_OPERACIONALIZADO', 'O fundo já está marcado nesta área.');
    }
    return repository.createOperational({
      area: body.area,
      fundId: body.fundo_id,
      notes: body.observacoes ?? null,
      markedBy: by,
    });
  },

  async unmarkOperational(id: string, by: string | null, now = new Date()) {
    const row = await repository.findOperational(id);
    if (!row || row.unmarkedAt) {
      throw fail(404, 'OPERACIONALIZADO_NAO_ENCONTRADO', 'Marcação não encontrada.');
    }
    await repository.unmarkOperational(id, by, now);
  },

  /* -------------------------------------- metas -------------------------------------- */

  async targets() {
    const rows = await repository.listTargets();
    const fundIds = [...new Set(rows.map((r) => r.fundId))];
    const [names, pl] = await Promise.all([
      repository.names({
        funds: fundIds,
        classes: rows.flatMap((r) => (r.classId ? [r.classId] : [])),
      }),
      repository.latestNetAssets(fundIds),
    ]);
    return {
      names,
      items: rows.map((r) => {
        const target = Number(r.targetAmount.toString());
        const fundPl = pl.byFund.get(r.fundId) ?? null;
        const netAssets = r.classId
          ? (pl.byClass.get(r.classId) ?? null)
          : (fundPl?.netAssets ?? null);
        return {
          ...r,
          target,
          netAssets,
          plDate: fundPl?.date ?? null,
          ...targetCoverage(target, netAssets),
        };
      }),
    };
  },

  async createTarget(body: CreateTargetBody, by: string | null) {
    await checkRefs({ fundo_id: body.fundo_id });
    if (body.classe_id && !(await repository.classOfFund(body.classe_id, body.fundo_id))) {
      throw fail(400, 'CLASSE_DE_OUTRO_FUNDO', 'A classe não é deste fundo.');
    }
    return repository.createTarget({
      fundId: body.fundo_id,
      classId: body.classe_id ?? null,
      targetAmount: body.meta,
      dueDate: body.prazo ? day(body.prazo) : null,
      notes: body.observacoes ?? null,
      createdBy: by,
    });
  },

  async endTarget(id: string, by: string | null, now = new Date()) {
    const row = await repository.findTarget(id);
    if (!row || row.endedAt) throw fail(404, 'META_NAO_ENCONTRADA', 'Meta não encontrada.');
    await repository.endTarget(id, by, now);
  },
};
