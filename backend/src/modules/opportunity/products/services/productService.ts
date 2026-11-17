import { dayInSaoPaulo } from '@shared/domain/calendar';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/productRepository';
import { premissasSchema, type Premissas } from '../schemas/productSchemas';
import {
  projectionToContract,
  summaryToContract,
  toAssumptions,
  toPremissas,
} from '../utils/assumptionsMapping';
import {
  CURRENT_VIABILITY_METHODOLOGY,
  defaultAssumptions,
  horizonTotals,
  runProjection,
  VIABILITY_METHODOLOGIES,
  type ProductFundType,
  type ViabilityMethodology,
} from '../utils/viabilityEngine';

/**
 * Oportunidades › Novos Produtos (pacote oportunidades). A simulação roda o motor de
 * viabilidade; salvar grava uma versão nova com as premissas, a metodologia e o resumo, e a
 * anterior fica (armadilha 8: o sistema anterior sobrescrevia).
 */

const notFound = () =>
  new AppError('Simulação não encontrada.', 404, { code: 'SIMULACAO_NAO_ENCONTRADA' });

const asMethodology = (value: string): ViabilityMethodology =>
  (VIABILITY_METHODOLOGIES as readonly string[]).includes(value)
    ? (value as ViabilityMethodology)
    : CURRENT_VIABILITY_METHODOLOGY;

/** Roda o motor e devolve o resultado no contrato (meses, DRE do horizonte e resumo). */
export function project(premissas: Premissas, methodology: ViabilityMethodology) {
  const result = runProjection(toAssumptions(premissas), methodology);
  return { result, contract: projectionToContract(result, horizonTotals(result)) };
}

export const productService = {
  defaults(fundType: ProductFundType, now = new Date()) {
    return toPremissas(defaultAssumptions(fundType, dayInSaoPaulo(now)));
  },

  run(premissas: Premissas, methodology?: ViabilityMethodology) {
    return project(premissas, methodology ?? CURRENT_VIABILITY_METHODOLOGY).contract;
  },

  async list(archived: boolean) {
    const rows = await repository.listSimulations(archived);
    const names = await repository.userNames(
      [...new Set(rows.flatMap((r) => [r.createdBy, r.versions[0]?.recordedBy ?? null]))].filter(
        (id): id is string => id !== null,
      ),
    );
    return { rows, names };
  },

  async create(
    input: {
      name: string;
      premissas: Premissas;
      methodology?: ViabilityMethodology;
      note?: string;
    },
    by: string | null,
  ) {
    const methodology = input.methodology ?? CURRENT_VIABILITY_METHODOLOGY;
    const { result } = project(input.premissas, methodology);
    return repository.createSimulation({
      name: input.name,
      fundType: input.premissas.tipo,
      createdBy: by,
      version: {
        methodology,
        assumptions: input.premissas,
        summary: summaryToContract(result.summary),
        note: input.note ?? null,
        recordedBy: by,
      },
    });
  },

  async saveVersion(
    id: string,
    input: { premissas: Premissas; methodology?: ViabilityMethodology; note?: string },
    by: string | null,
  ) {
    const simulation = await repository.findSimulation(id);
    if (!simulation) throw notFound();
    if (simulation.archivedAt) {
      throw new AppError('A simulação está arquivada: desarquive para salvar.', 409, {
        code: 'SIMULACAO_ARQUIVADA',
      });
    }
    if (input.premissas.tipo !== simulation.fundType) {
      throw new AppError('O tipo do fundo não muda numa versão: crie outra simulação.', 400, {
        code: 'TIPO_NAO_MUDA',
      });
    }
    const methodology = input.methodology ?? CURRENT_VIABILITY_METHODOLOGY;
    const { result } = project(input.premissas, methodology);
    return repository.addVersion(id, {
      methodology,
      assumptions: input.premissas,
      summary: summaryToContract(result.summary),
      note: input.note ?? null,
      recordedBy: by,
    });
  },

  /** A simulação com as versões e, para uma versão (padrão: a última), as premissas e o resultado. */
  async detail(id: string, versionNumber?: number) {
    const simulation = await repository.findSimulation(id);
    if (!simulation) throw notFound();
    const number = versionNumber ?? simulation.versions[0]?.number;
    const version = number ? await repository.findVersion(id, number) : null;
    if (!version) {
      throw new AppError('Versão não encontrada.', 404, { code: 'VERSAO_NAO_ENCONTRADA' });
    }
    const premissas = premissasSchema.parse(version.assumptions);
    const methodology = asMethodology(version.methodology);
    const names = await repository.userNames(
      [...new Set([simulation.createdBy, ...simulation.versions.map((v) => v.recordedBy)])].filter(
        (x): x is string => x !== null,
      ),
    );
    return {
      simulation,
      version,
      premissas,
      methodology,
      projection: project(premissas, methodology).contract,
      names,
    };
  },

  async setArchived(id: string, archived: boolean, by: string | null) {
    const simulation = await repository.findSimulation(id);
    if (!simulation) throw notFound();
    await repository.setArchived(id, archived, by, new Date());
  },
};
