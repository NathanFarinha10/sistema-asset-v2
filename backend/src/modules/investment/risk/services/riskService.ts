import { fundIdsInScope } from '@shared/database/managerScope';
import { businessDaysBetween, dayInSaoPaulo } from '@shared/domain/calendar';
import { describeAssetClass, type AssetClassInputs } from '@shared/domain/assetClassResolution';
import { filterByFund, restrictFundIds, type ManagerScope } from '@shared/domain/managerScope';
import { buildPositions } from '@shared/domain/portfolioPositions';
import { adjustQuota } from '@shared/domain/quotaEvents';
import { SEGMENT_LABELS, type Segment } from '@shared/domain/segments';
import { AppError } from '@shared/errors';

import * as repository from '../repositories/riskRepository';
import {
  BLOCK_CATEGORIES,
  MAX_GAP_BUSINESS_DAYS,
  MIN_OBSERVATIONS,
  NO_ASSET_CLASS,
  NO_ASSET_CLASS_LABEL,
  RISK_METHOD_VERSION,
  STRESS_CATEGORIES,
  STRESS_CATEGORY_LABELS,
  WINDOW_BUSINESS_DAYS,
  type StressCategory,
} from '../utils/policy';
import {
  applyStress,
  concentration,
  groupExposure,
  marketRisk,
  windowReturns,
  type StressPosition,
} from '../utils/risk';

/**
 * Gestão › Controle › Risco (pacote controle; decisões do usuário de 13/11/2026). Por fundo:
 * as estatísticas da cota de cada subclasse numa janela de 252 dias úteis, a concentração e a
 * exposição por segmento e por classe de ativo da carteira do fundo, o stress de cada cenário
 * cadastrado e o resumo da última Liquidez. A execução é gravada; a tela só lê.
 */

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
const pct = (value: number, digits = 4) => round(value * 100, digits);
const iso = (date: Date) => date.toISOString().slice(0, 10);
const br = (value: string) => value.split('-').reverse().join('/');
const notFound = (what: string, code: string) =>
  new AppError(`${what} não encontrado.`, 404, { code });

const isCategory = (value: string): value is StressCategory =>
  (STRESS_CATEGORIES as readonly string[]).includes(value);

type Scenario = Awaited<ReturnType<typeof repository.scenariosAt>>[number];

const shocksOf = (scenario: Scenario): Partial<Record<StressCategory, number>> => {
  const raw = (scenario.shocks ?? {}) as Record<string, unknown>;
  const out: Partial<Record<StressCategory, number>> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (isCategory(k) && typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
};

async function marketOf(classId: string, className: string, asOf: string, netAssets: number) {
  const [raw, events] = await Promise.all([
    repository.quotaSeries(classId),
    repository.quotaEvents(classId),
  ]);
  const adjusted = adjustQuota(raw, events).series;
  const window = windowReturns(
    adjusted.map((p) => ({ date: p.date, quotaValue: p.quotaValue })),
    asOf,
    businessDaysBetween,
  );
  const m = marketRisk(window, netAssets);
  return {
    classe_id: classId,
    classe: className,
    janela: { de: window.from, ate: window.to },
    observacoes: m.observations,
    lacunas_fora: window.skippedGaps,
    calculado: m.applicable,
    nota: m.applicable
      ? null
      : `Só ${m.observations} retorno(s) diário(s) na janela; são precisos ${MIN_OBSERVATIONS}.`,
    vol_diaria_pct: pct(m.dailyVol),
    vol_anual_pct: pct(m.annualVol),
    var_hist_95_pct: pct(m.varHist95),
    var_hist_99_pct: pct(m.varHist99),
    var_param_95_pct: pct(m.varParam95),
    var_param_99_pct: pct(m.varParam99),
    cvar_95_pct: pct(m.cvar95),
    var_hist_95_brl: round(m.varHist95Brl),
    pior_dia: m.worstDay ? { data: m.worstDay.date, retorno_pct: pct(m.worstDay.value) } : null,
    drawdown_max_pct: pct(m.maxDrawdown),
  };
}

async function evaluate(
  fund: repository.FundRow,
  date: string,
  scenarios: Scenario[],
  taxonomy: AssetClassInputs,
) {
  const loaded = await Promise.all(
    fund.classes.map((c) => repository.latestPortfolio(c.classId, date)),
  );
  const portfolios = loaded.filter((p): p is NonNullable<typeof p> => p !== null);
  if (portfolios.length === 0) return null;
  const baseDate = portfolios.map((p) => p.date).sort()[portfolios.length - 1];
  const netAssets = portfolios.reduce((s, p) => s + p.netAssets, 0);
  const all = portfolios.flatMap((p) => p.lines);
  const lines = all.filter((l) => l.exposure !== 'participacao_intra_fundo');
  const instruments = await repository.instrumentInfos(lines.map((l) => l.instrumentId));
  const issuers = await repository.issuerNames([
    ...lines.map((l) => l.issuerCnpj),
    ...[...instruments.values()].map((i) => i.issuerCnpj),
  ]);
  const built = buildPositions(lines, instruments, issuers, { skipIntraFund: true });
  const className = (classId: string) =>
    fund.classes.find((c) => c.classId === classId)?.className ?? 'Subclasse';

  // Exposição e stress: uma posição por linha, com a categoria e a classe de ativo do cadastro.
  const stressPositions: StressPosition[] = lines.map((line, index) => {
    const info = line.instrumentId ? instruments.get(line.instrumentId) : undefined;
    const category =
      info && isCategory(info.category) ? info.category : (BLOCK_CATEGORIES[line.block] ?? null);
    const described = line.instrumentId
      ? describeAssetClass(taxonomy, { id: line.instrumentId, category: info?.category ?? null })
      : null;
    return {
      key: line.instrumentId ?? `linha:${index}`,
      label: info?.name ?? line.description,
      category,
      assetClass: described?.top ?? null,
      marketValue: line.marketValue,
    };
  });

  const markets = await Promise.all(
    portfolios.map((p) => marketOf(p.classId, className(p.classId), p.date, p.netAssets)),
  );
  const conc = concentration(built.positions, netAssets);
  const bySegment = groupExposure(
    built.positions,
    (p) => p.segment,
    (p) => SEGMENT_LABELS[p.segment as Segment] ?? p.segment,
    netAssets,
  );
  const byAssetClass = groupExposure(
    stressPositions,
    (p) => p.assetClass?.id ?? NO_ASSET_CLASS,
    (p) => p.assetClass?.name ?? NO_ASSET_CLASS_LABEL,
    netAssets,
  );
  const gross = lines.reduce((s, l) => s + Math.abs(l.marketValue), 0);
  const stress = scenarios.map((scenario) => {
    const r = applyStress(stressPositions, shocksOf(scenario), netAssets);
    return {
      cenario_id: scenario.id,
      cenario: scenario.name,
      resultado: round(r.pnl),
      resultado_pct_pl: round(r.pctNetAssets, 4),
      por_categoria: r.byCategory.map((c) => ({
        categoria: c.category,
        categoria_nome: STRESS_CATEGORY_LABELS[c.category],
        choque_pct: c.shockPct,
        valor: round(c.value),
        resultado: round(c.pnl),
      })),
      por_classe_ativo: r.byAssetClass.map((d) => ({
        classe_ativo: d.assetClass,
        classe_ativo_nome: d.name,
        valor: round(d.value),
        resultado: round(d.pnl),
      })),
      maiores_perdas: r.contributors.map((c) => ({
        chave: c.key,
        nome: c.label,
        categoria: c.category,
        valor: round(c.value),
        resultado: round(c.pnl),
      })),
      sem_choque: {
        valor: round(r.unshocked.value),
        pct_pl: round(r.unshocked.pctNetAssets, 4),
      },
    };
  });

  const warnings: { tipo: string; texto: string }[] = [];
  const stale = portfolios.filter((p) => p.date < baseDate);
  if (stale.length > 0) {
    warnings.push({
      tipo: 'classe_defasada',
      texto: `Carteira mais antiga que a de ${br(baseDate)}: ${stale.map((p) => `${className(p.classId)} (${br(p.date)})`).join(', ')}.`,
    });
  }
  if (conc.withoutIssuer.count > 0) {
    warnings.push({
      tipo: 'sem_emissor',
      texto: `${conc.withoutIssuer.count} ativo(s) sem emissor no cadastro ficaram fora da concentração.`,
    });
  }
  const noCategory = stressPositions.filter((p) => p.category === null).length;
  if (noCategory > 0) {
    warnings.push({
      tipo: 'sem_categoria',
      texto: `${noCategory} linha(s) sem categoria não sofrem choque em nenhum cenário.`,
    });
  }
  if (netAssets > 0 && (gross / netAssets) * 100 > 105) {
    warnings.push({
      tipo: 'carteira_maior_que_o_pl',
      texto: `A exposição bruta é ${((gross / netAssets) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do PL: o arquivo pode trazer posições que não são do fundo, e os percentuais sobre o PL ficam inflados.`,
    });
  }
  if (scenarios.length === 0) {
    warnings.push({
      tipo: 'sem_cenario',
      texto: 'Nenhum cenário de stress cadastrado: o stress fica vazio até o risco cadastrar um.',
    });
  }

  return {
    baseDate,
    netAssets,
    inputs: {
      janela_dias_uteis: WINDOW_BUSINESS_DAYS,
      minimo_de_observacoes: MIN_OBSERVATIONS,
      lacuna_maxima_dias_uteis: MAX_GAP_BUSINESS_DAYS,
      cenarios: scenarios.map((s) => ({ id: s.id, nome: s.name, choques: shocksOf(s) })),
    },
    result: {
      carteiras: portfolios.map((p) => ({
        classe_id: p.classId,
        classe: className(p.classId),
        carteira_id: p.positionId,
        data: p.date,
        fonte: p.source,
        pl: p.netAssets,
        linhas: p.lines.length,
      })),
      mercado: markets,
      concentracao: {
        hhi_emissor: round(conc.hhiIssuer, 6),
        emissores_efetivos: round(conc.effectiveIssuers, 2),
        maior_emissor_pct: round(conc.largestIssuerPct, 4),
        top5_pct: round(conc.top5Pct, 4),
        top10_pct: round(conc.top10Pct, 4),
        hhi_segmento: round(conc.hhiSegment, 6),
        hhi_indexador: round(conc.hhiIndexer, 6),
        maiores_emissores: conc.topIssuers.map((g) => ({
          nome: g.label,
          valor: round(g.value),
          pct_pl: round(g.pct, 4),
        })),
        sem_emissor: {
          quantidade: conc.withoutIssuer.count,
          valor: round(conc.withoutIssuer.value),
        },
      },
      exposicao: {
        bruta: round(gross),
        bruta_pct_pl: netAssets > 0 ? round((gross / netAssets) * 100, 4) : 0,
        por_segmento: bySegment.map((g) => ({
          segmento: g.key,
          nome: g.label,
          valor: round(g.value),
          pct_pl: round(g.pct, 4),
        })),
        por_classe_ativo: byAssetClass.map((g) => ({
          classe_ativo: g.key,
          nome: g.label,
          valor: round(g.value),
          pct_pl: round(g.pct, 4),
        })),
      },
      stress,
      avisos: warnings,
    },
  };
}

export const riskService = {
  /**
   * Os fundos do escopo da pessoa com a última execução, o resumo da Liquidez e o total por
   * cenário. O "total da casa" soma só esses fundos: quem não vê todas as gestoras vê o total da
   * gestora dela.
   */
  async overview(scope: ManagerScope, now = new Date()) {
    const [all, runs, liquidity, scenarios, allowed] = await Promise.all([
      repository.funds(now),
      repository.lastRuns(),
      repository.lastLiquidityRuns(),
      repository.scenariosAt(dayInSaoPaulo(now)),
      fundIdsInScope(scope),
    ]);
    const funds = filterByFund(all, allowed, (f) => f.fundId);
    const rows = funds.map((fund) => ({
      fund,
      run: runs.get(fund.fundId) ?? null,
      liquidity: liquidity.get(fund.fundId) ?? null,
    }));
    // O total da casa soma o resultado de cada fundo no cenário (a perda é em R$, soma-se).
    const house = scenarios.map((scenario) => {
      let pnl = 0;
      let netAssets = 0;
      let funds = 0;
      const byAssetClass = new Map<string, { name: string; value: number }>();
      for (const { run } of rows) {
        const result = run?.result as
          | {
              stress?: {
                cenario_id: string;
                resultado: number;
                // Execuções gravadas antes de 09/12/2026 trazem `por_mesa` e não esta lista.
                por_classe_ativo?: {
                  classe_ativo: string;
                  classe_ativo_nome: string;
                  resultado: number;
                }[];
              }[];
            }
          | undefined;
        const s = result?.stress?.find((x) => x.cenario_id === scenario.id);
        if (!s || !run) continue;
        funds += 1;
        pnl += s.resultado;
        netAssets += Number(run.netAssets);
        for (const d of s.por_classe_ativo ?? []) {
          const group = byAssetClass.get(d.classe_ativo) ?? { name: d.classe_ativo_nome, value: 0 };
          group.value += d.resultado;
          byAssetClass.set(d.classe_ativo, group);
        }
      }
      return {
        scenario,
        funds,
        pnl,
        netAssets,
        byAssetClass: [...byAssetClass.entries()]
          .map(([assetClass, group]) => ({ assetClass, name: group.name, value: group.value }))
          .sort((a, b) => a.value - b.value),
      };
    });
    return { rows, house };
  },

  /**
   * Avalia o risco de todos os fundos na data e grava. Com `scope` (a avaliação pedida por uma
   * pessoa), só dos fundos da gestora dela.
   */
  async runAll(
    date: string | null,
    by: string | null,
    options: { fundIds?: string[]; trigger?: string; scope?: ManagerScope } = {},
    now = new Date(),
  ) {
    const reference = date ?? dayInSaoPaulo(now);
    const fundIds = restrictFundIds(
      options.fundIds,
      options.scope ? await fundIdsInScope(options.scope) : null,
    );
    const [all, scenarios, taxonomy] = await Promise.all([
      repository.funds(now),
      repository.scenariosAt(reference),
      repository.assetClassInputs(),
    ]);
    // Disparada por uma carteira publicada, a avaliação é só dos fundos dela.
    const funds = fundIds ? all.filter((f) => fundIds.includes(f.fundId)) : all;
    const runs: repository.RunToSave[] = [];
    let withoutPortfolio = 0;
    for (const fund of funds) {
      const evaluated = await evaluate(fund, reference, scenarios, taxonomy);
      if (!evaluated) {
        withoutPortfolio += 1;
        continue;
      }
      runs.push({
        fundId: fund.fundId,
        date: reference,
        baseDate: evaluated.baseDate,
        netAssets: evaluated.netAssets,
        methodVersion: RISK_METHOD_VERSION,
        inputs: { ...evaluated.inputs, disparo: options.trigger ?? 'manual' },
        result: evaluated.result,
      });
    }
    await repository.saveRuns(runs, by);
    return {
      date: reference,
      evaluated: runs.length,
      withoutPortfolio,
      scenarios: scenarios.length,
    };
  },

  /** O fundo com a última execução ou, com `date`, a gravada para essa data (histórico). */
  async fund(fundId: string, date: string | null = null, now = new Date()) {
    const fund = (await repository.funds(now)).find((f) => f.fundId === fundId);
    if (!fund) throw notFound('Fundo', 'FUNDO_NAO_ENCONTRADO');
    const [run, liquidity] = await Promise.all([
      repository.lastRunOf(fundId, date),
      repository.lastLiquidityRuns(),
    ]);
    return { fund, run, liquidity: liquidity.get(fundId) ?? null };
  },

  async scenarios() {
    const rows = await repository.listScenarios();
    const people = await repository.userNames(rows.flatMap((r) => [r.createdBy, r.endedBy]));
    return { rows, people, shocksOf };
  },

  async createScenario(
    input: {
      name: string;
      description: string;
      shocks: Record<string, number>;
      owner: string;
      validFrom: string;
    },
    by: string | null,
  ) {
    const entries = Object.entries(input.shocks);
    if (entries.length === 0) {
      throw new AppError('Informe o choque de ao menos uma categoria.', 400, {
        code: 'CENARIO_SEM_CHOQUE',
      });
    }
    const unknown = entries.filter(([k]) => !isCategory(k)).map(([k]) => k);
    if (unknown.length > 0) {
      throw new AppError(`Categoria desconhecida: ${unknown.join(', ')}.`, 400, {
        code: 'CATEGORIA_DESCONHECIDA',
      });
    }
    return repository.createScenario({ ...input, by });
  },

  async endScenario(id: string, until: string, by: string | null, now = new Date()) {
    const row = await repository.findScenario(id);
    if (!row) throw notFound('Cenário', 'CENARIO_NAO_ENCONTRADO');
    if (row.validTo) {
      throw new AppError('O cenário já está encerrado.', 409, { code: 'CENARIO_ENCERRADO' });
    }
    if (until < iso(row.validFrom)) {
      throw new AppError('O fim da vigência não pode ser anterior ao início.', 400, {
        code: 'VIGENCIA_INVALIDA',
      });
    }
    await repository.endScenario(id, until, by, now);
  },
};
