import type { Prisma } from '@prisma/client';

import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/committeeRepository';
import * as trading from '../repositories/tradingRepository';
import type { Segment, Side } from '../types/trading.types';
import { CATEGORY_SEGMENTS, toPretradePositions } from '../utils/basePortfolio';
import {
  GUEST,
  normalizeEsg,
  quorumProblems,
  VOTING_ROLES,
  type CastVote,
  type Decision,
  type EsgReview,
  type VotingRole,
} from '../utils/committee';
import { freezeSimulation, SIMULATOR_ENGINE_VERSION, type SimTrade } from '../utils/simulator';

import { runOn } from './simulatorService';

/**
 * A ata do comitê: rascunho, fechamento com quórum e impacto congelado no servidor, e a
 * correção como versão nova. O sistema anterior gravava o impacto que o navegador mandava e
 * deixava editar e apagar a ata (pacote esteira-e-comite, armadilhas 4 e 5).
 */

const iso = (date: Date): string => date.toISOString().slice(0, 10);

const notFound = () => new AppError('Ata não encontrada.', 404, { code: 'ATA_NAO_ENCONTRADA' });

const draftOnly = (status: string) => {
  if (status !== 'rascunho') {
    throw new AppError('A ata fechada não muda: abra uma correção (versão nova).', 409, {
      code: 'ATA_FECHADA',
    });
  }
};

export interface ItemInput {
  side: Side;
  instrumentId: string | null;
  assetLabel: string;
  maxAmount: number;
  notes: string | null;
}

export interface VoteInput {
  userId: string;
  role: VotingRole;
  vote: 'favoravel' | 'contrario' | 'abstencao';
  note: string | null;
}

export const committeeService = {
  async list(filter: { fundId?: string; status?: string }, scope?: ManagerScope) {
    if (scope && filter.fundId) await assertFundsInScope(scope, [filter.fundId]);
    const allowed = scope && !filter.fundId ? await fundIdsInScope(scope) : null;
    const rows = await repository.listMinutes({
      ...filter,
      fundIds: allowed ? [...allowed] : undefined,
    });
    const names = await trading.fundNames([...new Set(rows.map((r) => r.fundId))]);
    return { rows, names };
  },

  async detail(id: string, scope?: ManagerScope) {
    const row = await repository.findMinute(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    const names = await trading.fundNames([row.fundId]);
    const instruments = await trading.instrumentNames(
      row.items.map((i) => i.instrumentId ?? '').filter(Boolean),
    );
    const users = await trading.userNames([row.createdBy ?? '', row.closedBy ?? '']);
    return { row, fundName: names.get(row.fundId) ?? row.fundId, instruments, users };
  },

  async voters() {
    const rows = await repository.voters(VOTING_ROLES.filter((r) => r !== GUEST));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      roles: r.permissions
        .map((p) => p.permission.name)
        .filter((name) => (VOTING_ROLES as readonly string[]).includes(name)),
    }));
  },

  async create(
    input: { fundId: string; meetingDate: string; title: string; agenda: string | null },
    actorId: string | null,
    scope?: ManagerScope,
  ) {
    if (scope) await assertFundsInScope(scope, [input.fundId]);
    if (!(await trading.fundExists(input.fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUNDO_NAO_ENCONTRADO' });
    }
    return repository.createMinute({
      ...input,
      esg: normalizeEsg([]) as unknown as Prisma.InputJsonValue,
      createdBy: actorId,
    });
  },

  async update(
    id: string,
    patch: {
      title?: string;
      meetingDate?: string;
      agenda?: string | null;
      conditions?: string | null;
      notes?: string | null;
      esg?: EsgReview[];
      items?: ItemInput[];
      votes?: VoteInput[];
    },
    scope?: ManagerScope,
  ) {
    const row = await repository.findMinute(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    draftOnly(row.status);
    for (const item of patch.items ?? []) {
      if (item.instrumentId && !(await trading.instrumentInfo(item.instrumentId))) {
        throw new AppError('Um ativo da ata não está no cadastro.', 400, {
          code: 'ATIVO_INEXISTENTE',
        });
      }
    }
    if (patch.votes) {
      const ids = patch.votes.map((v) => v.userId);
      if (new Set(ids).size !== ids.length) {
        throw new AppError('Cada pessoa vota uma vez.', 400, { code: 'VOTO_REPETIDO' });
      }
      const roles = await repository.userRoles(ids);
      for (const vote of patch.votes) {
        const has = roles.get(vote.userId);
        if (!has)
          throw new AppError('Participante não encontrado.', 400, {
            code: 'PARTICIPANTE_INEXISTENTE',
          });
        if (vote.role !== GUEST && !has.includes(vote.role)) {
          throw new AppError(
            `O participante não tem o papel "${vote.role}". Registre-o como convidado ou corrija o papel em Admin › Usuários e acessos.`,
            400,
            { code: 'PAPEL_DO_VOTO' },
          );
        }
      }
    }
    const saved = await repository.updateDraft(id, {
      ...patch,
      esg: patch.esg ? (normalizeEsg(patch.esg) as unknown as Prisma.InputJsonValue) : undefined,
    });
    if (saved.conflict) draftOnly('fechada');
  },

  /**
   * Fecha a ata com a decisão. Confere o quórum, congela no servidor o impacto das operações
   * aprovadas sobre a carteira do fundo na data da reunião (a soma das subclasses), e deixa a
   * versão anterior como substituída.
   */
  async close(
    id: string,
    decision: Decision,
    actorId: string | null,
    now: Date,
    scope?: ManagerScope,
  ) {
    const row = await repository.findMinute(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    draftOnly(row.status);
    if (decision !== 'reprovado' && row.items.length === 0) {
      throw new AppError(
        'A ata que aprova precisa nomear as operações (ativo, sentido, valor).',
        400,
        {
          code: 'ATA_SEM_ITENS',
        },
      );
    }
    const votes: CastVote[] = row.votes.map((v) => ({
      userId: v.userId,
      role: v.role as VotingRole,
      vote: v.vote as CastVote['vote'],
    }));
    const problems = quorumProblems(decision, votes);
    if (problems.length > 0) {
      throw new AppError(problems.join(' '), 409, { code: 'SEM_QUORUM' });
    }

    let impact: Prisma.InputJsonValue | null = null;
    const meetingDate = iso(row.meetingDate);
    const bases = (await trading.fundBasePositions(row.fundId, meetingDate)).filter(
      (b) => b.classId !== null,
    );
    if (bases.length > 0 && row.items.length > 0) {
      const lines = bases.flatMap((b) => b.lines);
      const { unknownBlocks } = toPretradePositions(lines);
      if (unknownBlocks.length === 0) {
        // A ata é do fundo: as operações entram na subclasse de maior PL (motor 1.1.0).
        const base = [...bases].sort((a, b) => b.netAssets - a.netAssets)[0];
        const trades: SimTrade[] = [];
        for (const item of row.items) {
          const info = item.instrumentId ? await trading.instrumentInfo(item.instrumentId) : null;
          trades.push({
            side: item.side as Side,
            instrumentId: item.instrumentId,
            segment: item.instrumentId
              ? null
              : ((info ? (CATEGORY_SEGMENTS[info.category] ?? 'fundos') : 'fundos') as Segment),
            description: item.assetLabel,
            issuerCnpj: null,
            indexer: null,
            amount: Number(item.maxAmount.toString()),
          });
        }
        const run = await runOn({
          fundId: row.fundId,
          classId: base.classId as string,
          base,
          trades,
          flows: [],
          today: meetingDate,
          now,
        });
        const baseDate = bases.map((b) => b.date).sort()[0];
        impact = freezeSimulation(
          run.simulation,
          baseDate,
          now,
        ) as unknown as Prisma.InputJsonValue;
      }
    }

    const saved = await repository.closeMinute({
      id,
      decision,
      impact,
      engineVersion: impact ? SIMULATOR_ENGINE_VERSION : null,
      closedBy: actorId,
      now,
    });
    if (saved.conflict) draftOnly('fechada');
  },

  /** Abre a correção: um rascunho novo com o conteúdo da ata fechada. */
  async correct(id: string, actorId: string | null, scope?: ManagerScope) {
    const row = await repository.findMinute(id);
    if (!row) throw notFound();
    if (scope) await assertFundsInScope(scope, [row.fundId]);
    if (row.status !== 'fechada') {
      throw new AppError('Só a ata fechada (e vigente) se corrige.', 409, {
        code: 'ATA_NAO_CORRIGIVEL',
      });
    }
    if (row.legacy) {
      throw new AppError('A ata do sistema anterior é histórico e não se corrige aqui.', 409, {
        code: 'ATA_HISTORICA',
      });
    }
    // A correção traz itens novos e livres: com um item já usado, a mesma decisão aprovaria
    // duas operações.
    if (row.items.some((item) => item.operation)) {
      throw new AppError(
        'Um item desta ata já aprovou uma operação: a correção aprovaria a mesma operação duas vezes.',
        409,
        { code: 'ITEM_JA_USADO' },
      );
    }
    if (row.supersededBy) {
      throw new AppError('Já existe uma correção desta ata em andamento.', 409, {
        code: 'CORRECAO_EXISTENTE',
      });
    }
    return repository.createCorrection(row, actorId);
  },
};
