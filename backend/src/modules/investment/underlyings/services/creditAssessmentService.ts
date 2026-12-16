import { createHash } from 'node:crypto';

import { fundIdsInScope } from '@shared/database/managerScope';
import { fundAllowed, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';

import * as assessments from '../repositories/creditAssessmentRepository';
import * as repository from '../repositories/creditRepository';
import { creditConfigurationSchema } from '../schemas/methodologySchemas';
import { CREDIT_ENGINE_VERSIONS, runCreditAssessment } from '../utils/creditAssessment';
import { DEFAULT_CONFIGURATION, type CreditConfiguration } from '../utils/creditMethodology';
import { simulateProvision } from '../utils/creditIndicators';
import { scaleOfVehicle } from '../utils/creditProvision';
import { exposureOf, fundIdOfCredit } from '../utils/creditView';
import { stableStringify } from '../utils/stableJson';

/**
 * A metodologia de crédito e a execução do motor (ADR 0008). A metodologia é uma versão gravada e
 * validada (nunca o padrão do código usado em silêncio); a execução guarda as entradas, a versão e
 * a saída, e rodar de novo sobre o mesmo dado devolve a que já existe. A tela lê a execução
 * gravada e não refaz a conta.
 */

const today = () => new Date().toISOString().slice(0, 10);

/** A configuração que o sistema anterior tinha em uso: o padrão de fábrica e HIGH REALTY sem PDD. */
const LEGACY_IN_USE: CreditConfiguration = {
  ...DEFAULT_CONFIGURATION,
  vehicleScales: { 'HIGH REALTY LTDA': { noProvision: true } },
};

export interface ActiveMethodology {
  id: string;
  label: string;
  description: string | null;
  source: string;
  validFrom: string;
  configuration: CreditConfiguration;
}

export const creditAssessmentService = {
  /** A versão vigente; sem nenhuma gravada, recusa em vez de usar o padrão em silêncio. */
  async methodology(knownAt: Date): Promise<ActiveMethodology> {
    const row = await assessments.activeMethodology(knownAt);
    if (!row) {
      throw new AppError(
        'Não há metodologia de crédito cadastrada. Grave a versão inicial antes de rodar o motor.',
        409,
        { code: 'METODOLOGIA_NAO_CADASTRADA' },
      );
    }
    const parsed = creditConfigurationSchema.safeParse(row.payload);
    if (!parsed.success) {
      throw new AppError('A metodologia gravada não passa nas invariantes do motor.', 500, {
        code: 'METODOLOGIA_INVALIDA',
      });
    }
    return {
      id: row.id,
      label: row.label,
      description: row.description,
      source: row.source,
      validFrom: row.validFrom,
      configuration: parsed.data as CreditConfiguration,
    };
  },

  /**
   * Grava a versão inicial (1.0): o padrão de fábrica extraído do painel de origem, com a régua de
   * HIGH REALTY sem PDD que estava em uso. Não faz nada se já há uma versão vigente.
   */
  async seedInitial(
    by: string | null,
    now = new Date(),
  ): Promise<{ id: string; created: boolean }> {
    const current = await assessments.activeMethodology(now);
    if (current) return { id: current.id, created: false };
    const parsed = creditConfigurationSchema.parse(LEGACY_IN_USE);
    const id = await assessments.createMethodologyVersion({
      label: parsed.methodology.version,
      description:
        'Padrão de fábrica do painel de origem (versão 1.0, 2026-07) com a régua de HIGH REALTY sem PDD, que estava em uso no sistema anterior. A provisão não olha a garantia; o rating é preliminar abaixo de 80% de cobertura.',
      payload: parsed,
      originId: null,
      source: 'sistema_anterior',
      recordedBy: by,
      now,
    });
    return { id, created: true };
  },

  /**
   * Roda o motor sobre as CCIs que o sistema conhece em `knownAt` e grava a execução. As mesmas
   * entradas, a mesma versão e os mesmos motores devolvem a execução mais recente, se ela já é essa;
   * se o dado voltou a um estado anterior (um estorno, uma decisão removida), grava uma execução
   * nova, porque a tela lê a última.
   */
  async run(
    by: string | null,
    options: { referenceDate?: string; knownAt?: Date } = {},
    now = new Date(),
    scope?: ManagerScope,
  ) {
    // A execução cobre as CCIs de todas as gestoras e fica gravada para a casa inteira.
    if (scope && !scope.all) {
      throw new AppError(
        'A execução do motor de crédito cobre todas as gestoras: só quem vê todas pode rodá-la.',
        403,
        { code: 'FORA_DA_GESTORA' },
      );
    }
    const knownAt = options.knownAt ?? now;
    const methodology = await this.methodology(knownAt);
    const [rows, vehicles] = await Promise.all([
      repository.listCredits(knownAt),
      repository.vehiclesAt(knownAt),
    ]);
    if (rows.length === 0) {
      throw new AppError('Não há CCIs com dado da servicer para avaliar.', 409, {
        code: 'SEM_LASTROS',
      });
    }

    const exposures = rows
      .map((row) => exposureOf(row, vehicles))
      .sort((a, b) => a.id.localeCompare(b.id));
    const hash = createHash('sha256')
      .update(
        stableStringify({
          exposures,
          methodology: methodology.id,
          configuration: methodology.configuration,
          engines: CREDIT_ENGINE_VERSIONS,
        }),
      )
      .digest('hex');

    // Só reaproveita a execução se ela é a mais recente: a tela lê a última, e voltar a um estado
    // anterior (um estorno, uma decisão removida) precisa de uma execução nova para valer.
    const latest = await assessments.latestRun();
    if (latest && latest.inputsHash === hash) return { run: latest, existed: true };

    const assessment = runCreditAssessment(exposures, methodology.configuration);
    const run = await assessments.createRun({
      methodologyVersionId: methodology.id,
      referenceDate: options.referenceDate ?? today(),
      knownAt,
      engineVersions: { ...CREDIT_ENGINE_VERSIONS },
      inputsHash: hash,
      inputs: exposures,
      assessment,
      createdBy: by,
      now,
    });
    return { run, existed: false };
  },

  /**
   * Simula a provisão movendo devedores de faixa da régua (scenarios: chave do grupo → id da faixa).
   * Não grava nada: o estado é de quem chama. Opera sobre as CCIs que o sistema conhece hoje e a
   * metodologia vigente, e devolve, por grupo, as faixas que a régua do veículo oferece.
   */
  async simulate(
    scenarios: Readonly<Record<string, string>>,
    knownAt = new Date(),
    scope?: ManagerScope,
  ) {
    const methodology = await this.methodology(knownAt);
    const [allRows, vehicles] = await Promise.all([
      repository.listCredits(knownAt),
      repository.vehiclesAt(knownAt),
    ]);
    const allowed = scope ? await fundIdsInScope(scope) : null;
    const rows = allRows.filter((row) => fundAllowed(allowed, fundIdOfCredit(row, vehicles)));
    const exposures = rows.map((row) => exposureOf(row, vehicles));
    const config = methodology.configuration;
    const simulation = simulateProvision(exposures, config, scenarios);
    return {
      methodologyLabel: methodology.label,
      simulation,
      scales: new Map(
        simulation.lines.map((line) => [
          line.group.key,
          scaleOfVehicle(line.group.vehicle || null, config),
        ]),
      ),
    };
  },

  latest: () => assessments.latestRun(),

  /**
   * A execução mais recente como a pessoa pode vê-la: quem não vê todas as gestoras recebe só o
   * resultado das CCIs dos fundos da sua gestora, e o resumo da carteira (que soma a casa inteira)
   * fica de fora.
   */
  async latestInScope(scope: ManagerScope) {
    const run = await assessments.latestRun();
    if (!run) return null;
    if (scope.all) return { run, results: run.results, summary: run.summary };
    const knownAt = new Date(run.knownAt);
    const [rows, vehicles, allowed] = await Promise.all([
      repository.listCredits(knownAt),
      repository.vehiclesAt(knownAt),
      fundIdsInScope(scope),
    ]);
    const visible = new Set(
      rows
        .filter((row) => fundAllowed(allowed, fundIdOfCredit(row, vehicles)))
        .map((row) => row.instrumentId),
    );
    return {
      run,
      results: run.results.filter((item) => visible.has(item.instrumentId)),
      summary: null,
    };
  },

  /** O histórico de execuções traz só o resumo da casa inteira: quem não vê todas não o recebe. */
  list: (limit = 30, scope?: ManagerScope) =>
    scope && !scope.all ? Promise.resolve([]) : assessments.listRuns(limit),
};
