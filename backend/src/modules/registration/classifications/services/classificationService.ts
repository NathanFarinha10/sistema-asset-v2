import { type TaxonomyAxis } from '@shared/domain/classification';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { pathToRoot, resolveAssetClass } from '@shared/domain/deskResolution';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/classificationRepository';
import { codeFrom, nodeParentProblem } from '../utils/taxonomyRules';

const badRequest = (message: string, code: string) => new AppError(message, 400, { code });
const conflict = (message: string, code: string) => new AppError(message, 409, { code });
const notFound = (message: string, code: string) => new AppError(message, 404, { code });
const today = () => dayInSaoPaulo(new Date());

async function liveNodes() {
  const nodes = await repository.currentNodes();
  return new Map(nodes.filter((n) => n.version).map((n) => [n.id, n]));
}

/** O nó vivo do eixo, ou erro. */
async function nodeOf(nodeId: string, axis: TaxonomyAxis | null) {
  const node = (await liveNodes()).get(nodeId);
  if (!node)
    throw badRequest('O valor da classificação não existe ou foi encerrado.', 'VALOR_INEXISTENTE');
  if (axis && node.axis !== axis) {
    throw badRequest('O valor escolhido é de outro eixo.', 'EIXO_DIFERENTE');
  }
  return node;
}

export const classificationService = {
  /**
   * A classificação de hoje: os nós, os padrões por categoria, as regras de mesa, as exceções e
   * os mandatos, e cada instrumento com a classe de ativo que resulta e de onde ela veio.
   */
  async snapshot() {
    const [nodes, defaults, exceptions, fundClasses, rules, overrides, desks, instruments, funds] =
      await Promise.all([
        repository.currentNodes(),
        repository.openCategoryDefaults(),
        repository.openInstrumentClassifications(),
        repository.openFundClassifications(),
        repository.openDeskRules(),
        repository.openDeskOverrides(),
        repository.liveDesks(),
        repository.currentInstruments(),
        repository.currentFunds(),
      ]);
    const live = nodes.filter((n) => n.version);
    const defaultOf = new Map(defaults.map((d) => [d.category, d.nodeId]));
    const assetClassException = new Map(
      exceptions.filter((e) => e.axis === 'classe_de_ativo').map((e) => [e.instrumentId, e.nodeId]),
    );
    const resolved = instruments.map((instrument) => ({
      ...instrument,
      ...resolveAssetClass({
        instrumentException: assetClassException.get(instrument.instrumentId) ?? null,
        categoryDefault: defaultOf.get(instrument.category) ?? null,
      }),
    }));
    // Quantos ativos caem em cada nó (a subclasse e a classe de ativo acima dela).
    const parentOf = new Map(live.map((n) => [n.id, n.version?.parentId ?? null]));
    const counts = new Map<string, number>();
    for (const item of resolved) {
      if (!item.nodeId) continue;
      for (const id of pathToRoot(item.nodeId, parentOf)) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return {
      live,
      defaults,
      exceptions,
      fundClasses,
      rules,
      overrides,
      desks,
      resolved,
      funds,
      counts,
    };
  },

  async createNode(
    input: {
      axis: TaxonomyAxis;
      name: string;
      parentId: string | null;
      description: string | null;
    },
    userId: string | null,
  ) {
    const name = input.name.trim();
    if (!name) throw badRequest('Dê um nome ao valor.', 'NOME_OBRIGATORIO');
    const live = await liveNodes();
    const parent = input.parentId ? live.get(input.parentId) : null;
    if (input.parentId && !parent) {
      throw badRequest('A classe de ativo escolhida não existe.', 'MAE_INEXISTENTE');
    }
    const problem = nodeParentProblem(
      input.axis,
      parent ? { axis: parent.axis, hasParent: !!parent.version?.parentId } : null,
    );
    if (problem) throw badRequest(problem, 'LUGAR_INVALIDO');
    const siblings = [...live.values()].filter(
      (n) => n.axis === input.axis && (n.version?.parentId ?? null) === input.parentId,
    );
    const sortOrder = (Math.max(0, ...siblings.map((n) => n.version?.sortOrder ?? 0)) || 0) + 10;
    return repository.createNode({
      axis: input.axis,
      code: codeFrom(name, await repository.codes()),
      fields: { name, parentId: input.parentId, description: input.description, sortOrder },
      userId,
    });
  },

  /** Renomeia ou muda a descrição a partir de agora; o que era fica no histórico. */
  async updateNode(
    nodeId: string,
    change: { name?: string; description?: string | null },
    userId: string | null,
  ) {
    const node = (await liveNodes()).get(nodeId);
    if (!node?.version) throw notFound('Valor não encontrado ou encerrado.', 'VALOR_INEXISTENTE');
    const name = change.name !== undefined ? change.name.trim() : node.version.name;
    if (!name) throw badRequest('Dê um nome ao valor.', 'NOME_OBRIGATORIO');
    await repository.changeNode({
      nodeId,
      fields: {
        name,
        parentId: node.version.parentId,
        description:
          change.description !== undefined ? change.description : node.version.description,
        sortOrder: node.version.sortOrder,
      },
      userId,
    });
  },

  /** Encerra o nó: só sem subclasses vivas e sem nenhuma ligação aberta. */
  async closeNode(nodeId: string, userId: string | null) {
    const live = await liveNodes();
    if (!live.has(nodeId))
      throw notFound('Valor não encontrado ou já encerrado.', 'VALOR_INEXISTENTE');
    const children = [...live.values()].filter((n) => n.version?.parentId === nodeId).length;
    const usage = await repository.openUsage(nodeId);
    const pending = [
      children ? `${children} subclasse(s)` : null,
      usage.defaults ? `${usage.defaults} categoria(s) com este padrão` : null,
      usage.instruments ? `${usage.instruments} ativo(s) com exceção` : null,
      usage.funds ? `${usage.funds} fundo(s) com este mandato` : null,
      usage.rules ? 'uma regra de mesa' : null,
    ].filter(Boolean);
    if (pending.length > 0) {
      throw conflict(
        `O valor ainda tem ${pending.join(', ')}. Mude ou encerre antes.`,
        'VALOR_EM_USO',
      );
    }
    await repository.changeNode({ nodeId, fields: null, userId });
  },

  async setCategoryDefault(category: string, nodeId: string | null, userId: string | null) {
    if (nodeId) await nodeOf(nodeId, 'classe_de_ativo');
    await repository.setCategoryDefault(category, nodeId, today(), userId);
  },

  async setInstrumentClassification(
    input: { instrumentId: string; axis: TaxonomyAxis; nodeId: string; note: string | null },
    userId: string | null,
  ) {
    if (!(await repository.instrumentExists(input.instrumentId))) {
      throw badRequest('O ativo não está no cadastro.', 'ATIVO_INEXISTENTE');
    }
    await nodeOf(input.nodeId, input.axis);
    return repository.setInstrumentClassification({ ...input, today: today(), userId });
  },

  async endInstrumentClassification(id: string, userId: string | null) {
    const row = await repository.findInstrumentClassification(id);
    if (!row || row.endedOn) {
      throw notFound('Classificação não encontrada ou já encerrada.', 'LIGACAO_INEXISTENTE');
    }
    return repository.endInstrumentClassification(id, today(), userId);
  },

  async setFundClassification(
    input: { fundId: string; classId: string | null; axis: TaxonomyAxis; nodeId: string },
    userId: string | null,
  ) {
    if (!(await repository.fundExists(input.fundId))) {
      throw badRequest('O fundo não está no cadastro.', 'FUNDO_INEXISTENTE');
    }
    if (input.classId && !(await repository.classOfFund(input.classId, input.fundId))) {
      throw badRequest('A classe não é deste fundo.', 'CLASSE_DE_OUTRO_FUNDO');
    }
    await nodeOf(input.nodeId, input.axis);
    return repository.setFundClassification({ ...input, today: today(), userId });
  },

  async endFundClassification(id: string, userId: string | null) {
    const row = await repository.findFundClassification(id);
    if (!row || row.endedOn) {
      throw notFound('Classificação não encontrada ou já encerrada.', 'LIGACAO_INEXISTENTE');
    }
    return repository.endFundClassification(id, today(), userId);
  },

  async setDeskRule(nodeId: string, deskId: string | null, userId: string | null) {
    await nodeOf(nodeId, 'classe_de_ativo');
    if (deskId && !(await repository.liveDesks()).some((d) => d.id === deskId)) {
      throw badRequest('Escolha uma mesa viva.', 'MESA_INEXISTENTE');
    }
    await repository.setDeskRule(nodeId, deskId, today(), userId);
  },

  async setDeskOverride(
    input: { fundId: string; instrumentId: string; deskId: string; note: string | null },
    userId: string | null,
  ) {
    if (!(await repository.fundExists(input.fundId))) {
      throw badRequest('O fundo não está no cadastro.', 'FUNDO_INEXISTENTE');
    }
    if (!(await repository.instrumentExists(input.instrumentId))) {
      throw badRequest('O ativo não está no cadastro.', 'ATIVO_INEXISTENTE');
    }
    if (!(await repository.liveDesks()).some((d) => d.id === input.deskId)) {
      throw badRequest('Escolha uma mesa viva.', 'MESA_INEXISTENTE');
    }
    return repository.setDeskOverride({ ...input, today: today(), userId });
  },

  async endDeskOverride(id: string, userId: string | null) {
    const row = await repository.findDeskOverride(id);
    if (!row || row.endedOn) {
      throw notFound('Exceção não encontrada ou já encerrada.', 'LIGACAO_INEXISTENTE');
    }
    return repository.endDeskOverride(id, today(), userId);
  },
};
