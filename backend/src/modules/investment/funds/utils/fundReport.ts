import { ReportDocument } from '@shared/pdf/reportDocument';
import {
  fileSafe,
  formatBRL,
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatSignedPercent,
  toneOfSign,
} from '@shared/pdf/format';
import type { Seal } from '@shared/pdf/theme';
import type { Composition, Insights, Maturities } from './fundAnalysis';

/** A versão do documento: muda quando o conteúdo ou o desenho do relatório muda. */
export const FUND_REPORT_VERSION = '1.0.0';

/** Quantas posições o relatório lista. */
const TOP_POSITIONS = 10;

export interface ReportLine {
  description: string;
  marketValue: number;
  /** % do PL da subclasse. */
  pctPl: number | null;
  averageCost: number | null;
  accumulatedResult: number | null;
  /** Em %. */
  accumulatedReturnPct: number | null;
  /** O ativo tem instrumento no cadastro. */
  hasInstrument: boolean;
}

/**
 * Tudo que o relatório gerencial lê, já calculado pelos motores. O documento não soma nem refaz
 * conta (ADR 0008): cada número daqui é o mesmo que a tela da subclasse mostra.
 */
export interface FundReportData {
  generatedAt: Date;
  /** As versões dos motores que produziram os números, para reabrir igual. */
  engines: string;
  fund: {
    name: string;
    cnpj: string;
    administrator: string | null;
    manager: string | null;
  };
  className: string;
  position: {
    date: string;
    /** A carteira vem da memória de cálculo, e não do administrador. */
    reconstruction: boolean;
    netAssets: number;
    quotaValue: number;
    quotaCount: number;
    previousDate: string | null;
    plVariationPct: number | null;
    lineCount: number;
    identityCloses: boolean;
    identityDifference: number;
  };
  /** O retorno da série inteira, sobre a cota ajustada, como fração (0,05 = 5%). */
  accumulatedReturn: number | null;
  lines: ReportLine[];
  cost: { total: number; withCost: number; applicable: number; complete: boolean };
  composition: Composition;
  insights: Insights;
  maturities: Maturities;
  fees: {
    administrationPct: number | null;
    managementPct: number | null;
    custodyPct: number | null;
  };
}

const DISCLAIMER =
  'Documento informativo, gerado a partir das carteiras registradas na plataforma. Não constitui ' +
  'recomendação de investimento. Em caso de divergência, prevalece a posição do administrador fiduciário.';

const feeText = (pct: number | null) => (pct === null ? '—' : `${formatNumber(pct, 2)}% a.a.`);

/** O nome do arquivo: fundo, subclasse e data-base, sem acento nem espaço. */
export function fundReportFileName(data: FundReportData): string {
  return `Relatorio_Gerencial_${fileSafe(data.fund.name)}_${fileSafe(data.className)}_${data.position.date}`;
}

/** Monta o relatório gerencial da subclasse e devolve o PDF. */
export async function renderFundReport(data: FundReportData): Promise<Buffer> {
  const { position: p, composition, insights, maturities } = data;
  const reference = formatDate(p.date);
  const dataSeal: Seal = p.reconstruction ? 'manual' : 'oficial';

  const doc = new ReportDocument({
    title: 'Relatório Gerencial',
    subject: `${data.fund.name} · ${data.className}`,
    referenceDate: reference,
    generatedAt: data.generatedAt,
    version: `relatorio-gerencial ${FUND_REPORT_VERSION} · ${data.engines}`,
  });

  doc.cover({
    label: 'Gestão de fundos',
    title: 'Relatório Gerencial',
    subtitle: data.fund.name,
    reference: `Posição de ${reference}`,
    details: [
      { label: 'CNPJ', value: data.fund.cnpj },
      { label: 'Subclasse', value: data.className },
      { label: 'Administrador', value: data.fund.administrator ?? '—' },
      { label: 'Gestor', value: data.fund.manager ?? '—' },
      { label: 'Data-base', value: reference },
      {
        label: 'Origem da carteira',
        value: p.reconstruction ? 'Memória de cálculo' : 'Carteira do administrador',
      },
    ],
  });

  /* --------------------------------------- resumo --------------------------------------- */
  doc.section('Resumo da subclasse', {
    seal: dataSeal,
    note: p.previousDate
      ? `Posição de ${reference}, comparada com a carteira de ${formatDate(p.previousDate)}.`
      : `Posição de ${reference}.`,
  });
  doc.kpis([
    { label: 'Patrimônio líquido', value: formatBRL(p.netAssets) },
    { label: 'Valor da cota', value: formatNumber(p.quotaValue, 6) },
    {
      label: 'Retorno acumulado',
      value:
        data.accumulatedReturn === null
          ? '—'
          : formatSignedPercent(data.accumulatedReturn * 100, 2),
      hint: 'cota ajustada por eventos',
      tone: toneOfSign(data.accumulatedReturn),
    },
    { label: 'Ativos na carteira', value: String(p.lineCount) },
  ]);
  doc.kpis([
    {
      label: 'Variação do PL',
      value: formatSignedPercent(p.plVariationPct, 2),
      hint: p.previousDate ? `contra ${formatDate(p.previousDate)}` : 'sem carteira anterior',
      tone: toneOfSign(p.plVariationPct),
    },
    {
      label: 'Liquidez imediata',
      value: formatPercent(insights.liquidity.immediatePctPl, 1),
      hint: 'caixa, títulos e bolsa',
    },
    {
      label: 'Cinco maiores ativos',
      value: formatPercent(insights.concentration.top5PctPl, 1),
      hint: 'do PL da subclasse',
    },
    {
      label: 'Prazo médio',
      value:
        maturities.weightedAvgTermDays === null
          ? '—'
          : `${formatNumber(maturities.weightedAvgTermDays / 365, 1)} anos`,
      hint:
        maturities.weightedAvgTermDays === null
          ? 'sem vencimento no arquivo'
          : 'ponderado pelo valor',
    },
  ]);
  if (!p.identityCloses) {
    doc.highlight(
      `A composição do PL não fecha: a diferença entre ativos, a receber, a pagar e o PL é de ${formatBRL(p.identityDifference)}.`,
      { tone: 'warning', title: 'Atenção ao PL da carteira' },
    );
  }
  const withoutInstrument = data.lines.filter((l) => !l.hasInstrument).length;
  if (withoutInstrument > 0) {
    doc.note(
      `${withoutInstrument} ${withoutInstrument === 1 ? 'ativo está' : 'ativos estão'} sem instrumento no cadastro e ${withoutInstrument === 1 ? 'fica' : 'ficam'} fora das análises que dependem dele.`,
    );
  }

  /* ------------------------------------- composição ------------------------------------- */
  doc.section('Composição da carteira', {
    seal: dataSeal,
    note: 'Percentuais sobre o patrimônio líquido da subclasse.',
  });
  doc.table({
    columns: [
      { title: 'Segmento', value: (b) => b.label },
      { title: 'Ativos', value: (b) => String(b.count), width: 56, align: 'right' },
      { title: 'Valor', value: (b) => formatBRL(b.value), width: 110, align: 'right' },
      {
        title: '% do PL',
        value: (b) => formatPercent(b.pctPl),
        width: 70,
        align: 'right',
        bold: true,
      },
    ],
    rows: composition.bySegment,
    emptyText: 'A carteira não tem ativos classificados por segmento.',
  });
  if (composition.byIndexer.length > 0) {
    doc.table({
      columns: [
        { title: 'Indexador', value: (b) => b.label },
        { title: 'Ativos', value: (b) => String(b.count), width: 56, align: 'right' },
        { title: 'Valor', value: (b) => formatBRL(b.value), width: 110, align: 'right' },
        {
          title: '% do PL',
          value: (b) => formatPercent(b.pctPl),
          width: 70,
          align: 'right',
          bold: true,
        },
      ],
      rows: composition.byIndexer,
    });
  }

  /* ---------------------------------- principais posições ---------------------------------- */
  const top = [...data.lines].sort((a, b) => b.marketValue - a.marketValue).slice(0, TOP_POSITIONS);
  doc.section('Principais posições', {
    seal: 'gerencial',
    note:
      data.cost.withCost > 0
        ? `Resultado acumulado não realizado sobre o custo médio histórico (o preço médio informado pelo analista, quando há). Custo apurado em ${data.cost.withCost} de ${data.cost.applicable} ativos${data.cost.complete ? '' : '; os demais ficam sem custo, e o total abaixo cobre só os apurados'}.`
        : 'Sem custo apurado nesta carteira: o resultado acumulado não é calculado.',
  });
  doc.table({
    columns: [
      { title: 'Ativo', value: (l) => l.description },
      { title: 'Valor', value: (l) => formatBRL(l.marketValue), width: 88, align: 'right' },
      {
        title: '% PL',
        value: (l) => formatPercent(l.pctPl),
        width: 50,
        align: 'right',
        bold: true,
      },
      {
        title: 'Custo médio',
        value: (l) => formatNumber(l.averageCost, 4),
        width: 80,
        align: 'right',
      },
      {
        title: 'Resultado acum.',
        value: (l) => formatBRL(l.accumulatedResult),
        width: 88,
        align: 'right',
        tone: (l) => toneOfSign(l.accumulatedResult),
      },
      {
        title: 'Rent. acum.',
        value: (l) => formatSignedPercent(l.accumulatedReturnPct, 2),
        width: 54,
        align: 'right',
        tone: (l) => toneOfSign(l.accumulatedReturnPct),
      },
    ],
    rows: top,
    totals:
      data.cost.withCost > 0
        ? ['Total com custo apurado', null, null, null, formatBRL(data.cost.total), null]
        : undefined,
  });

  /* --------------------------------- concentração e liquidez --------------------------------- */
  doc.section('Concentração e liquidez', { seal: dataSeal });
  doc.fields(
    [
      { label: 'Maior ativo', value: formatPercent(insights.concentration.top1PctPl) },
      { label: 'Cinco maiores', value: formatPercent(insights.concentration.top5PctPl) },
      { label: 'Dez maiores', value: formatPercent(insights.concentration.top10PctPl) },
      {
        label: 'Ativos efetivos (1 ÷ HHI)',
        value: formatNumber(insights.concentration.effectiveCount, 1),
      },
      { label: 'Liquidez imediata', value: formatBRL(insights.liquidity.immediate) },
      {
        label: 'Cobertura do a pagar',
        value:
          insights.liquidity.coverage === null
            ? '—'
            : `${formatNumber(insights.liquidity.coverage, 1)}x`,
      },
      { label: 'A receber', value: formatBRL(insights.liquidity.receivable) },
      { label: 'A pagar', value: formatBRL(insights.liquidity.payable) },
    ],
    2,
  );

  /* ------------------------------------- crédito e PDD ------------------------------------- */
  if (composition.credit.exposure > 0) {
    doc.section('Crédito e provisão (PDD)', {
      seal: 'estimado',
      note: 'PDD estimada: valor de cada ativo vezes o percentual de provisão que o arquivo do administrador traz.',
    });
    doc.kpis([
      {
        label: 'Exposição a crédito',
        value: formatBRL(composition.credit.exposure),
        hint: `${formatPercent(composition.credit.pctPl, 1)} do PL`,
      },
      {
        label: 'PDD estimada',
        value: formatBRL(composition.credit.pddEstimated),
        hint: `${formatPercent(composition.credit.pddPctCredit)} do crédito`,
      },
      {
        label: 'Provisionado',
        value: formatBRL(composition.credit.provisionedValue),
        hint: `${formatPercent(composition.credit.provisionedPctCredit)} do crédito`,
      },
    ]);
    if (composition.credit.topProvisioned.length > 0) {
      doc.table({
        columns: [
          { title: 'Ativo', value: (r) => r.description },
          { title: 'Emissor', value: (r) => r.issuer ?? '—', width: 110 },
          { title: 'Valor', value: (r) => formatBRL(r.marketValue), width: 84, align: 'right' },
          {
            title: '% prov.',
            value: (r) => formatPercent(r.provisionPct),
            width: 46,
            align: 'right',
          },
          {
            title: 'Provisão',
            value: (r) => formatBRL(r.provisionValue),
            width: 76,
            align: 'right',
            bold: true,
          },
        ],
        rows: composition.credit.topProvisioned,
      });
    }
    const debtors = insights.credit?.debtors;
    if (debtors && debtors.top.length > 0) {
      doc.section('Maiores devedores', {
        note:
          debtors.withoutDebtor.count > 0
            ? `${debtors.withoutDebtor.count} ativos (${formatBRL(debtors.withoutDebtor.value)}) estão sem devedor na ficha do cadastro e ficam fora desta lista.`
            : undefined,
      });
      doc.table({
        columns: [
          { title: 'Devedor', value: (d) => d.name },
          { title: 'Ativos', value: (d) => String(d.assets), width: 48, align: 'right' },
          { title: 'Valor', value: (d) => formatBRL(d.value), width: 110, align: 'right' },
          {
            title: '% do PL',
            value: (d) => formatPercent(d.pctPl),
            width: 66,
            align: 'right',
            bold: true,
          },
        ],
        rows: debtors.top.slice(0, 8),
      });
    }
  }

  /* -------------------------------------- vencimentos -------------------------------------- */
  const hasMaturities = maturities.buckets.some((b) => b.value > 0);
  if (hasMaturities) {
    doc.section('Vencimentos', {
      seal: dataSeal,
      note:
        maturities.rates.headline !== null
          ? `Taxa média da carteira: ${maturities.rates.headline}.`
          : undefined,
    });
    doc.table({
      columns: [
        { title: 'Faixa', value: (b) => b.label },
        { title: 'Ativos', value: (b) => String(b.count), width: 56, align: 'right' },
        { title: 'Valor', value: (b) => formatBRL(b.value), width: 110, align: 'right' },
        { title: '% do total', value: (b) => formatPercent(b.pct, 1), width: 70, align: 'right' },
      ],
      rows: maturities.buckets.filter((b) => b.value > 0),
    });
    if (maturities.upcoming.length > 0) {
      doc.table({
        columns: [
          { title: 'Próximos vencimentos', value: (m) => m.description },
          { title: 'Vence em', value: (m) => formatDate(m.maturity), width: 66, align: 'right' },
          { title: 'Dias', value: (m) => String(m.days), width: 36, align: 'right' },
          { title: 'Valor', value: (m) => formatBRL(m.marketValue), width: 96, align: 'right' },
        ],
        rows: maturities.upcoming.slice(0, 8),
      });
    }
  }

  /* ----------------------------------------- taxas ----------------------------------------- */
  doc.section('Taxas cadastradas', {
    note: 'As taxas do cadastro da subclasse; não são o valor cobrado nem o pago.',
  });
  doc.fields(
    [
      { label: 'Administração', value: feeText(data.fees.administrationPct) },
      { label: 'Gestão', value: feeText(data.fees.managementPct) },
      { label: 'Custódia', value: feeText(data.fees.custodyPct) },
    ],
    3,
  );

  doc.space(8);
  doc.note(DISCLAIMER);
  doc.note(
    `Gerado em ${formatDateTime(data.generatedAt)} · relatório ${FUND_REPORT_VERSION} · ${data.engines}. Reabrir o relatório com a mesma data-base e o mesmo conhecimento devolve os mesmos números.`,
  );
  return doc.finish();
}
