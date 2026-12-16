import type { AsOf } from '@shared/database/bitemporal';
import { isPlaceholderIsin } from '@shared/domain/isin';
import { AppError } from '@shared/errors';
import { formatCnpj } from '@shared/pdf/format';

import { FUND_ANALYSIS_VERSION } from '../utils/fundAnalysis';
import {
  fundReportFileName,
  renderFundReport,
  type FundReportData,
  type ReportLine,
} from '../utils/fundReport';
import { POSITION_COST_VERSION } from '../utils/positionCost';
import { fundOverviewService } from './fundOverviewService';

const noPosition = () =>
  new AppError('A subclasse não tem carteira até esta data: não há o que relatar.', 409, {
    code: 'CLASSE_SEM_CARTEIRA',
  });

export interface FundReportParams {
  fundId: string;
  /** Sem ela, a subclasse que carrega a carteira. */
  classId?: string;
  date: string;
  asOf: AsOf;
  today: string;
  generatedAt: Date;
}

/**
 * O relatório gerencial de uma subclasse em PDF. Só junta os resultados que os serviços do fundo já
 * calculam para a tela (posição, análise, custo, evolução da cota) e entrega ao documento: nenhum
 * número nasce aqui (ADR 0008).
 */
export const fundReportService = {
  /** Os dados do relatório: o mesmo conjunto que a tela da subclasse lê. */
  async data(params: FundReportParams): Promise<FundReportData> {
    const { fundId, date, asOf } = params;
    const detail = await fundOverviewService.detail({ fundId, date, asOf, history: 1 });
    const klass = params.classId
      ? detail.fund.classes.find((c) => c.id === params.classId)
      : (detail.fund.classes.find((c) => c.id === detail.carrierId) ??
        detail.fund.classes.find((c) => c.latest !== null) ??
        detail.fund.classes[0]);
    if (!klass) {
      throw new AppError('Subclasse não encontrada neste fundo nesta data.', 404, {
        code: 'CLASSE_NAO_ENCONTRADA',
      });
    }
    const latest = klass.latest;
    if (!latest) throw noPosition();

    const [analysis, day, evolution, fees] = await Promise.all([
      fundOverviewService.analysis({ fundId, classId: klass.id, date, asOf }),
      fundOverviewService.dayPortfolio({
        fundId,
        positionId: latest.positionId,
        knownAt: asOf.knownAt,
      }),
      fundOverviewService.evolution({ fundId, date, asOf }),
      fundOverviewService.classFees({
        fundId,
        classId: klass.id,
        month: latest.date.slice(0, 7),
        base: 252,
        knownAt: asOf.knownAt,
        today: params.today,
      }),
    ]);
    if (!analysis.analysis) throw noPosition();

    const netAssets = day.header.netAssets;
    const lines: ReportLine[] = day.lines.map((l) => {
      const cost = day.costs.get(l.order);
      return {
        // O identificador de preenchimento não identifica (regra de dado 2): sem ele, o CNPJ do emissor.
        description:
          isPlaceholderIsin(l.description) && l.issuerCnpj
            ? `Cotas de fundo · CNPJ ${formatCnpj(l.issuerCnpj)}`
            : l.description,
        marketValue: l.marketValue,
        pctPl: netAssets ? (l.marketValue / netAssets) * 100 : null,
        averageCost: cost?.averageCost ?? null,
        accumulatedResult: cost?.accumulatedResult ?? null,
        accumulatedReturnPct: cost?.accumulatedReturnPct ?? null,
        hasInstrument: l.instrumentId !== null,
      };
    });

    return {
      generatedAt: params.generatedAt,
      engines: `análise ${FUND_ANALYSIS_VERSION} · custo ${POSITION_COST_VERSION}`,
      fund: {
        name: detail.fund.name,
        cnpj: detail.fund.cnpj,
        administrator: detail.fund.administratorName,
        manager: detail.fund.managerName,
      },
      className: klass.name,
      position: {
        date: latest.date,
        reconstruction: latest.reconstruction,
        netAssets,
        quotaValue: latest.quotaValue,
        quotaCount: latest.quotaCount,
        previousDate: day.previous ? day.previous.date : null,
        plVariationPct: day.plVariation,
        lineCount: analysis.analysis.lineCount,
        identityCloses: day.identity.closes,
        identityDifference: day.identity.difference,
      },
      accumulatedReturn:
        evolution.classes.find((c) => c.id === klass.id)?.accumulatedReturn ?? null,
      lines,
      cost: {
        total: day.costSummary.total,
        withCost: day.costSummary.withCost,
        applicable: day.costSummary.applicable,
        complete: day.costSummary.complete,
      },
      composition: analysis.analysis.composition,
      insights: analysis.analysis.insights,
      maturities: analysis.analysis.maturities,
      fees: {
        administrationPct: fees.fees.administrationPct,
        managementPct: fees.fees.managementPct,
        custodyPct: fees.fees.custodyPct,
      },
    };
  },

  /** O PDF e o nome do arquivo. */
  async generate(params: FundReportParams): Promise<{ pdf: Buffer; fileName: string }> {
    const data = await this.data(params);
    return { pdf: await renderFundReport(data), fileName: fundReportFileName(data) };
  },
};
