import { AppError } from '@shared/errors';

import * as repository from '../repositories/accountRepository';
import {
  applyAccountPatch,
  checkAccount,
  primaryDemotions,
  type AccountFields,
  type AccountPatch,
} from '../utils/fundAccount';
import type { FieldSource } from '../utils/fundEdit';

/**
 * As contas do fundo em Cadastro › Fundos e subclasses (pacote pagina-fundo, decisão 4). A rota
 * leva o fundo e a conta: a conta só se edita pelo fundo dono (armadilha 9).
 */

const accountNotFound = () =>
  new AppError('Conta não encontrada neste fundo.', 404, { code: 'CONTA_NAO_ENCONTRADA' });

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

const manualSources = (changed: string[], by: string | null, now: Date) => {
  const source: FieldSource = { fonte: 'manual', autor: by, em: now.toISOString() };
  return Object.fromEntries(changed.map((key) => [key, source]));
};

async function checked(fundId: string, fields: AccountFields) {
  const check = checkAccount(fields, await repository.fundClassIds(fundId));
  if (!check.ok) throw new AppError(check.message, 400, { code: check.code });
}

async function ownedAccount(fundId: string, accountId: string) {
  const account = await repository.findAccount(accountId);
  if (!account || account.fundId !== fundId) throw accountNotFound();
}

export const accountService = {
  async create(fundId: string, fields: AccountFields, by: string | null, now = new Date()) {
    if (!(await repository.fundExists(fundId))) {
      throw new AppError('Fundo não encontrado.', 404, { code: 'FUND_NOT_FOUND' });
    }
    await checked(fundId, fields);
    const open = await repository.openAccounts(fundId, now);
    const demoteIds = primaryDemotions(
      open.map((r) => ({ id: r.entityId, primary: r.data.primary })),
      { id: null, primary: fields.primary },
    );
    return repository.saveAccount({
      fundId,
      accountId: null,
      fields,
      fieldSources: manualSources(Object.keys(fields), by, now),
      demote: open.filter((r) => demoteIds.includes(r.entityId)),
      by,
      now,
    });
  },

  async update(
    fundId: string,
    accountId: string,
    patch: AccountPatch,
    by: string | null,
    now = new Date(),
  ) {
    await ownedAccount(fundId, accountId);
    const open = await repository.openAccounts(fundId, now);
    const current = open.find((r) => r.entityId === accountId);
    if (!current) {
      throw new AppError('A conta está encerrada: não se edita mais.', 409, {
        code: 'CONTA_ENCERRADA',
      });
    }
    const { fields, changed } = applyAccountPatch(current.data, patch);
    if (changed.length === 0) {
      throw new AppError('Nada mudou: os campos já têm esses valores.', 400, {
        code: 'SEM_MUDANCA',
      });
    }
    await checked(fundId, fields);
    const demoteIds = primaryDemotions(
      open.map((r) => ({ id: r.entityId, primary: r.data.primary })),
      { id: accountId, primary: fields.primary },
    );
    await repository.saveAccount({
      fundId,
      accountId,
      fields,
      fieldSources: { ...current.data.fieldSources, ...manualSources(changed, by, now) },
      demote: open.filter((r) => demoteIds.includes(r.entityId)),
      by,
      now,
    });
    return { changed };
  },

  async end(fundId: string, accountId: string, endedOn: string, now = new Date()) {
    await ownedAccount(fundId, accountId);
    const end = day(endedOn);
    if (end.getTime() > now.getTime()) {
      throw new AppError('O encerramento não pode ser no futuro.', 400, {
        code: 'VIGENCIA_FUTURA',
      });
    }
    await repository.endAccount(accountId, end, now);
  },
};
