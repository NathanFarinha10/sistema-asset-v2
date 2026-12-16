import { assertFundsInScope, fundIdsInScope } from '@shared/database/managerScope';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { filterByFund, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/liabilitiesRepository';
import {
  checkDraft,
  concentration,
  firstNegativeDate,
  positions,
  type MovementKind,
} from '../utils/liabilities';

/**
 * Gestão › Backoffice › Passivo (pacote cotistas; decisões do usuário de 13/11/2026). As
 * movimentações dos cotistas são lançadas à mão, com fonte e autor; a posição e a concentração
 * são derivadas delas e medidas contra as cotas da carteira do administrador. Nomes e
 * movimentações só para quem tem `ver_passivo`; sem ela, os totais e a concentração, sem nomes.
 */

const br = (iso: string) => iso.split('-').reverse().join('/');
const notFound = (what: string, code: string) =>
  new AppError(`${what} não encontrado.`, 404, { code });

/** `allowed` são os fundos do escopo por gestora; nulo é "todos" (nada a filtrar). */
async function classSummaries(date: string, now: Date, allowed: ReadonlySet<string> | null) {
  const [allClasses, portfolios, roles] = await Promise.all([
    repository.classes(now),
    repository.latestPortfolios(date),
    repository.shareholderRoles(),
  ]);
  const list = filterByFund(allClasses, allowed, (c) => c.fundId);
  const movements = await repository.movementsOf({ classIds: list.map((c) => c.classId) });
  const byClass = new Map<string, typeof movements>();
  for (const m of movements) byClass.set(m.classId, [...(byClass.get(m.classId) ?? []), m]);
  return list
    .filter((c) => portfolios.has(c.classId) || roles.some((r) => r.classId === c.classId))
    .map((c) => {
      const portfolio = portfolios.get(c.classId) ?? null;
      const classMovements = byClass.get(c.classId) ?? [];
      const pos = positions(classMovements, date);
      const conc = concentration(
        [...pos.values()].map((p) => ({ roleId: p.roleId, quotas: p.quotas })),
        portfolio && portfolio.quotaCount > 0 ? portfolio.quotaCount : null,
      );
      const openRoles = roles.filter(
        (r) => r.classId === c.classId && (r.validTo === null || r.validTo >= date),
      );
      return { cls: c, portfolio, conc, positions: pos, openRoles, movements: classMovements };
    });
}

export const liabilitiesService = {
  /**
   * As subclasses com carteira ou com cotista: cotas do fundo, cadastradas, cobertura e
   * concentração. Escopo por gestora: só as subclasses dos fundos da pessoa.
   */
  async overview(scope: ManagerScope, date: string | null, now = new Date()) {
    const reference = date ?? dayInSaoPaulo(now);
    const allowed = await fundIdsInScope(scope);
    return { date: reference, rows: await classSummaries(reference, now, allowed) };
  },

  /** Uma subclasse: os cotistas (com nome, para quem pode ver) e as movimentações. */
  async classDetail(
    scope: ManagerScope,
    classId: string,
    date: string | null,
    canSeeNames: boolean,
    now = new Date(),
  ) {
    const reference = date ?? dayInSaoPaulo(now);
    const all = await classSummaries(reference, now, null);
    const row = all.find((r) => r.cls.classId === classId);
    if (!row) throw notFound('Subclasse', 'CLASSE_NAO_ENCONTRADA');
    await assertFundsInScope(scope, [row.cls.fundId]);
    const roles = await repository.shareholderRoles([classId]);
    const people = canSeeNames
      ? await repository.people([
          ...roles.map((r) => r.personId),
          ...roles.map((r) => r.distributorId),
        ])
      : new Map<string, { name: string; kind: string; document: string | null }>();
    const users = canSeeNames
      ? await repository.userNames(row.movements.flatMap((m) => [m.createdBy, m.annulledBy]))
      : new Map<string, string>();
    return { ...row, date: reference, roles, people, users, canSeeNames };
  },

  async createMovement(
    scope: ManagerScope,
    input: {
      roleId: string;
      kind: MovementKind;
      quotationDate: string;
      settlementDate: string | null;
      quotas: number;
      amount: number;
      quotaValue: number | null;
      note: string | null;
    },
    by: string | null,
    now = new Date(),
  ) {
    const role = await repository.findRole(input.roleId);
    if (!role || role.role !== 'cotista' || !role.classId || !role.fundId) {
      throw new AppError(
        'Escolha um papel de cotista com subclasse. Cadastre o papel em Cadastro › Pessoas.',
        400,
        { code: 'PAPEL_DE_COTISTA_INVALIDO' },
      );
    }
    // O papel de cotista é de um fundo: fora da gestora da pessoa, 403 `FORA_DA_GESTORA`.
    await assertFundsInScope(scope, [role.fundId]);
    const quotation = input.quotationDate;
    const start = role.validFrom.toISOString().slice(0, 10);
    const end = role.validTo ? role.validTo.toISOString().slice(0, 10) : null;
    if (quotation < start || (end && quotation > end)) {
      throw new AppError(
        `O papel de cotista vale de ${br(start)}${end ? ` a ${br(end)}` : ' em diante'}: a cotização está fora dele.`,
        400,
        { code: 'FORA_DO_PAPEL' },
      );
    }
    const check = checkDraft(input, dayInSaoPaulo(now));
    if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
    const existing = await repository.movementsOf({ roleId: role.id });
    const negative = firstNegativeDate(
      [
        ...existing,
        {
          id: 'novo',
          roleId: role.id,
          kind: input.kind,
          quotationDate: quotation,
          quotas: input.quotas,
          amount: input.amount,
          annulled: false,
        },
      ],
      role.id,
    );
    if (negative) {
      throw new AppError(
        `O cotista ficaria com cotas negativas em ${br(negative)}: o resgate passa da posição.`,
        409,
        { code: 'POSICAO_NEGATIVA' },
      );
    }
    return repository.createMovement({
      fundId: role.fundId,
      classId: role.classId,
      roleId: role.id,
      kind: input.kind,
      quotationDate: quotation,
      settlementDate: input.settlementDate,
      quotas: input.quotas,
      amount: input.amount,
      quotaValue: check.quotaValue,
      note: input.note,
      by,
    });
  },

  /** Anula: a movimentação continua no histórico, fora da posição. */
  async annulMovement(
    scope: ManagerScope,
    id: string,
    reason: string,
    by: string | null,
    now = new Date(),
  ) {
    const row = await repository.findMovement(id);
    if (!row) throw notFound('Movimentação', 'MOVIMENTACAO_NAO_ENCONTRADA');
    // A movimentação é do fundo dela: fora da gestora da pessoa, 403 `FORA_DA_GESTORA`.
    await assertFundsInScope(scope, [row.fundId]);
    if (row.annulledAt) {
      throw new AppError('A movimentação já está anulada.', 409, { code: 'JA_ANULADA' });
    }
    const existing = await repository.movementsOf({ roleId: row.personRoleId });
    const negative = firstNegativeDate(
      existing.map((m) => (m.id === id ? { ...m, annulled: true } : m)),
      row.personRoleId,
    );
    if (negative) {
      throw new AppError(
        `Sem esta aplicação, o cotista ficaria com cotas negativas em ${br(negative)}. Anule antes o resgate que depende dela.`,
        409,
        { code: 'POSICAO_NEGATIVA' },
      );
    }
    await repository.annulMovement(id, reason, by, now);
  },
};
