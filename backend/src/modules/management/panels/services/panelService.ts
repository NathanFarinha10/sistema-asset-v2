import { AppError } from '@shared/errors';

import * as repository from '../repositories/panelRepository';
import { canEdit, canView, validateCards, type CardInput } from '../utils/cards';

/**
 * Painéis salvos (Dashboard Geral; pacote dashboard-geral, fase C): da pessoa, montados com
 * métricas do catálogo e compartilháveis por link com quem está logado (só leitura).
 */

const notFound = () =>
  new AppError('Painel não encontrado.', 404, { code: 'PAINEL_NAO_ENCONTRADO' });

const requireUser = (userId: string | null): string => {
  if (!userId) throw new AppError('Entre para usar os painéis.', 401, { code: 'UNAUTHENTICATED' });
  return userId;
};

async function load(id: string, userId: string) {
  const panel = await repository.find(id);
  if (!panel || !canView(panel, userId)) throw notFound();
  return panel;
}

const cleanCards = (cards: CardInput[]) => {
  const checked = validateCards(cards);
  if (!checked.ok) {
    throw new AppError(checked.problems.join(' '), 400, { code: 'CARTAO_INVALIDO' });
  }
  return checked.cards;
};

export const panelService = {
  list: (userId: string | null) => repository.listFor(requireUser(userId)),

  async detail(id: string, userId: string | null) {
    const me = requireUser(userId);
    const panel = await load(id, me);
    return { panel, editable: canEdit(panel, me) };
  },

  async create(input: { name: string; description: string | null }, userId: string | null) {
    return repository.create({ ...input, ownerId: requireUser(userId) });
  },

  async update(
    id: string,
    patch: {
      name?: string;
      description?: string | null;
      visibility?: 'privado' | 'compartilhado';
      cards?: CardInput[];
    },
    userId: string | null,
  ) {
    const me = requireUser(userId);
    const panel = await load(id, me);
    if (!canEdit(panel, me)) {
      throw new AppError('Só quem criou o painel o edita. Duplique para ter o seu.', 403, {
        code: 'PAINEL_DE_OUTRA_PESSOA',
      });
    }
    if (panel.archivedAt) {
      throw new AppError('O painel está arquivado.', 409, { code: 'PAINEL_ARQUIVADO' });
    }
    await repository.update(id, {
      ...patch,
      cards: patch.cards ? cleanCards(patch.cards) : undefined,
    });
  },

  async archive(id: string, userId: string | null, now: Date) {
    const me = requireUser(userId);
    const panel = await load(id, me);
    if (!canEdit(panel, me)) {
      throw new AppError('Só quem criou o painel o arquiva.', 403, {
        code: 'PAINEL_DE_OUTRA_PESSOA',
      });
    }
    await repository.archive(id, now);
  },

  /** Duplica para a pessoa: um painel privado dela, com os mesmos cartões. */
  async duplicate(id: string, userId: string | null) {
    const me = requireUser(userId);
    const panel = await load(id, me);
    return repository.create({
      name: `${panel.name} (cópia)`,
      description: panel.description,
      ownerId: me,
      copiedFromId: panel.id,
      cards: panel.cards.map((c) => ({
        metricId: c.metricId,
        params: (c.params ?? {}) as Record<string, unknown>,
      })),
    });
  },
};
