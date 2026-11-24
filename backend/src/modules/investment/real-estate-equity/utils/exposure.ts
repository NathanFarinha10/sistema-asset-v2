import { annualIrr } from './irr';
import { monthsBetween } from './months';
import { outstandingCapital, type ProjectionView } from './projection';

/**
 * A exposição de caixa realizada e as métricas de um empreendimento (pacote real-estate-equity,
 * regras 1.2, 1.5 e 1.7). Funções puras: a data de referência é parâmetro, nunca o relógio.
 *
 * ATENÇÃO ao que os aportes são: no sistema anterior os "aportes" e "distribuições" são as colunas
 * "Necessidade de Investimento" e "Retorno" da planilha, cortadas na data-base de cada projeto, na
 * base de 100% do projeto. É capital MODELADO, não movimentação de caixa (armadilha 4). Estas
 * funções servem a qualquer movimento, e a origem do dado é quem decide se é caixa real.
 */

export const EXPOSURE_METHOD_VERSION = '1.0.0';

export type MovementKind = 'contribution' | 'distribution';

/** Um aporte (saída do investidor) ou uma distribuição (entrada), na data em que ocorreu. */
export interface CapitalMovement {
  /** `AAAA-MM-DD`. */
  date: string;
  kind: MovementKind;
  /** Sempre positivo: o sentido vem do `kind`. */
  value: number;
}

export interface ExposurePoint {
  date: string;
  /** A saída de caixa do investidor (negativa). */
  contribution: number;
  /** A entrada (positiva). */
  distribution: number;
  /** O caixa acumulado: negativo enquanto há capital exposto. */
  cumulative: number;
}

/**
 * A curva de exposição de caixa realizada, na convenção de caixa: aporte é saída (negativo),
 * distribuição é entrada (positiva), e o acumulado segue o mesmo sinal. **Exposição é negativa**:
 * o capital saiu, e sobe em direção ao zero conforme volta. O sistema anterior mostrava o acumulado
 * positivo enquanto o ponto era negativo, e o mesmo fato aparecia com dois sinais.
 */
export function cashExposure(movements: readonly CapitalMovement[]): ExposurePoint[] {
  const sorted = [...movements].sort((a, b) => a.date.localeCompare(b.date));
  let cumulative = 0;
  return sorted.map((m) => {
    const contribution = m.kind === 'contribution' ? -m.value : 0;
    const distribution = m.kind === 'distribution' ? m.value : 0;
    cumulative += contribution + distribution;
    return { date: m.date, contribution, distribution, cumulative };
  });
}

/** O fluxo datado dos movimentos: aporte negativo, distribuição positiva. */
const signed = (m: CapitalMovement) => ({
  month: m.date,
  value: m.kind === 'contribution' ? -m.value : m.value,
});

/**
 * A TIR realizada: aportes (−), distribuições (+) e o NAV atual (+) como valor terminal, no mês de
 * `asOf`. Nula sem movimentos ou sem TIR utilizável.
 */
export function realizedIrr(
  movements: readonly CapitalMovement[],
  terminalNav: number,
  asOf: string,
): number | null {
  if (movements.length === 0) return null;
  return annualIrr([...movements.map(signed), { month: asOf, value: terminalNav }]);
}

export interface ProjectMetrics {
  totalContributed: number;
  totalDistributed: number;
  /** Aportado menos distribuído. */
  netInvested: number;
  /** O resultado projetado, depois do custo do financiamento; nulo sem projeção. */
  projectedProfit: number | null;
  projectedIrr: number | null;
  realizedIrr: number | null;
  /** O pior ponto da curva projetada: o capital que o projeto chega a exigir. */
  peakExposure: number | null;
  /** O que ainda pode ser exigido de `asOf` em diante. */
  outstandingCapital: number | null;
  breakevenMonth: string | null;
  /** Meses entre o início da projeção e o payback. */
  breakevenMonths: number | null;
  /** O NAV da posição: a marcação formal quando há; senão aportado líquido + resultado projetado. */
  navEstimate: number | null;
  /** De onde vêm os números projetados: a planilha, ou nenhuma projeção. */
  source: 'spreadsheet' | 'none';
}

/**
 * Os números do projeto. A projeção importada da planilha manda quando existe. **Sem projeção não
 * se inventa número:** o motor de premissas do sistema anterior rodava sobre um molde único (um
 * palpite com cara de dado: Santuá dava R$ 15,3 mi pelo motor contra R$ 10,7 mi pela planilha), e
 * não veio. Sem planilha, os campos projetados ficam nulos e `source` diz `none`.
 *
 * O NAV marcado vence a estimativa. NOTA: a marcação é a 100% do projeto e a estimativa é
 * aportado líquido + resultado, também a 100%: nenhum dos dois é a fatia do fundo (armadilha 5).
 */
export function projectMetrics(input: {
  movements: readonly CapitalMovement[];
  projection: ProjectionView | null;
  navOverride: number | null;
  asOf: string;
}): ProjectMetrics {
  const { movements, projection, navOverride, asOf } = input;
  const hasProjection = projection !== null && projection.points.length > 0;

  const totalContributed = movements
    .filter((m) => m.kind === 'contribution')
    .reduce((acc, m) => acc + m.value, 0);
  const totalDistributed = movements
    .filter((m) => m.kind === 'distribution')
    .reduce((acc, m) => acc + m.value, 0);
  const netInvested = totalContributed - totalDistributed;

  const summary = hasProjection ? projection.summary : null;
  const projectedProfit = summary ? summary.totalAfter : null;
  const navEstimate =
    navOverride !== null
      ? navOverride
      : projectedProfit !== null
        ? netInvested + projectedProfit
        : null;

  return {
    totalContributed,
    totalDistributed,
    netInvested,
    projectedProfit,
    projectedIrr: summary ? summary.irrAfter : null,
    realizedIrr: navEstimate === null ? null : realizedIrr(movements, navEstimate, asOf),
    peakExposure: summary ? summary.peakExposureAfter : null,
    outstandingCapital: hasProjection ? outstandingCapital(projection.points, asOf) : null,
    breakevenMonth: summary?.breakevenMonthAfter ?? null,
    breakevenMonths: summary ? monthsBetween(summary.start, summary.breakevenMonthAfter) : null,
    navEstimate,
    source: hasProjection ? 'spreadsheet' : 'none',
  };
}
