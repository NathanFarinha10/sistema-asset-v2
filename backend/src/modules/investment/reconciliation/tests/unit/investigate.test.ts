import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  bridge,
  compareDays,
  provisionBalances,
  suggest,
  type Portfolio,
  type PortfolioLine,
} from '../../utils/investigate';
import { RECONCILIATION_POLICY } from '../../utils/policy';

/**
 * O conjunto-ouro do pacote reconciliacao: os 39 pares de carteiras vizinhas do DAMA FII, de
 * 31/07 a 24/09/2026, como o sistema anterior os exportou do banco de produção.
 */
interface ExportedLine {
  ativo: string;
  chave: string;
  mudanca: string;
  qtd_d1: number | null;
  qtd_d0: number | null;
  valor_d1: number | null;
  valor_d0: number | null;
  efeito_quantidade: number;
  efeito_preco: number;
}
interface ExportedPair {
  data: string;
  anterior: string;
  origem: string;
  pl_d1: number;
  pl_d0: number;
  cotas_d1: number;
  cotas_d0: number;
  cota_d1: number;
  cota_d0: number;
  receber_d1: number;
  receber_d0: number;
  pagar_d1: number;
  pagar_d0: number;
  ponte_do_pl: {
    variacao_das_linhas: number;
    dos_quais_quantidade: number;
    dos_quais_preco: number;
    residuo: number;
  };
  linhas_que_mudaram: ExportedLine[];
}

const pairs = JSON.parse(
  readFileSync(
    join(
      __dirname,
      '../../../../../../../docs/migracao/pacotes/reconciliacao/exportacao/dias.json',
    ),
    'utf8',
  ),
) as ExportedPair[];

function portfolios(pair: ExportedPair): { previous: Portfolio; current: Portfolio } {
  const [previousSource, currentSource] = pair.origem.split(' -> ');
  const side = (which: 'd1' | 'd0'): PortfolioLine[] =>
    pair.linhas_que_mudaram
      .filter((l) => l[`valor_${which}`] !== null)
      .map((l) => ({
        instrumentId: l.chave,
        block: 'cotas',
        description: l.ativo,
        quantity: l[`qtd_${which}`],
        unitPrice: null,
        marketValue: l[`valor_${which}`] ?? 0,
      }));
  const base = { provisions: [] };
  return {
    previous: {
      ...base,
      date: pair.anterior,
      source: previousSource,
      lines: side('d1'),
      receivables: pair.receber_d1,
      payables: pair.pagar_d1,
      quotaCount: pair.cotas_d1,
      quotaValue: pair.cota_d1,
      netAssets: pair.pl_d1,
    },
    current: {
      ...base,
      date: pair.data,
      source: currentSource,
      lines: side('d0'),
      receivables: pair.receber_d0,
      payables: pair.pagar_d0,
      quotaCount: pair.cotas_d0,
      quotaValue: pair.cota_d0,
      netAssets: pair.pl_d0,
    },
  };
}

const pairOf = (date: string) => {
  const pair = pairs.find((p) => p.data === date);
  if (!pair) throw new Error(`par de ${date} não está na exportação`);
  return pair;
};

describe('ponte do PL nos 39 pares do DAMA (pacote, seção 6.2)', () => {
  it('a exportação tem os 39 pares', () => {
    expect(pairs).toHaveLength(39);
  });

  it('variação das linhas + Δ a receber − Δ a pagar = ΔPL, com resíduo de centavos', () => {
    for (const pair of pairs) {
      const { previous, current } = portfolios(pair);
      const totals = bridge(previous, current, compareDays(previous, current));
      expect(totals.linesChange, pair.data).toBeCloseTo(pair.ponte_do_pl.variacao_das_linhas, 1);
      expect(Math.abs(totals.residual ?? 1), pair.data).toBeLessThanOrEqual(0.05);
    }
  });

  it('o efeito de quantidade e o de preço batem com os do sistema anterior', () => {
    for (const pair of pairs) {
      const { previous, current } = portfolios(pair);
      const totals = bridge(previous, current, compareDays(previous, current));
      // A soma dos dois é a variação das linhas; a divisão é a mesma quando nada entra nem sai.
      expect(totals.quantityEffect + totals.priceEffect, pair.data).toBeCloseTo(
        pair.ponte_do_pl.variacao_das_linhas,
        1,
      );
      if (pair.linhas_que_mudaram.every((l) => l.mudanca === 'alterado')) {
        // O sistema anterior usa o PU do arquivo; aqui o preço é valor ÷ quantidade (os lotes
        // somam). A divisão entre quantidade e preço difere em menos de 1% do efeito.
        const slack = Math.max(1, Math.abs(pair.ponte_do_pl.dos_quais_quantidade) * 0.01);
        expect(
          Math.abs(totals.quantityEffect - pair.ponte_do_pl.dos_quais_quantidade),
          pair.data,
        ).toBeLessThanOrEqual(slack);
        expect(
          Math.abs(totals.priceEffect - pair.ponte_do_pl.dos_quais_preco),
          pair.data,
        ).toBeLessThanOrEqual(slack);
      }
    }
  });
});

describe('os casos do conjunto-ouro', () => {
  const run = (date: string) => {
    const { previous, current } = portfolios(pairOf(date));
    const rows = compareDays(previous, current);
    const totals = bridge(previous, current, rows);
    return {
      rows,
      totals,
      suggestions: suggest(previous, current, rows, totals, RECONCILIATION_POLICY, 1),
    };
  };

  it('caso 1, 06/08: só marcação; a Senior V cai de 120,57 para 100,94 e pede conferência', () => {
    const { totals, suggestions } = run('2026-08-06');
    expect(totals.netAssetsChange).toBeCloseTo(-467454.8, 2);
    expect(totals.quantityEffect).toBeCloseTo(0, 2);
    expect(suggestions.map((s) => s.kind)).toContain('marcacao_fora_do_padrao');
    expect(suggestions.some((s) => s.kind === 'parece_venda' || s.kind === 'parece_compra')).toBe(
      false,
    );
  });

  it('caso 3, 17/08: nove papéis vendidos aparecem como "parece venda", nunca como lançamento', () => {
    const { rows, suggestions, totals } = run('2026-08-17');
    const sold = suggestions.filter((s) => s.kind === 'parece_venda');
    expect(sold.length).toBeGreaterThanOrEqual(8);
    const snff = rows.find((r) => r.label === 'SNFF11');
    expect(snff?.quantityEffect).toBeCloseTo(-591430, 0);
    // Na exportação, o RECD11 troca de chave neste dia (sai `BR0000000000`, entra o ISIN): a
    // queda de preço vira quantidade (armadilha 3). Com o instrumento do cadastro, é uma linha só.
    expect(totals.residual).toBeCloseTo(0, 1);
  });

  it('caso 4, 19/08: o dinheiro que some do arquivo vira alerta', () => {
    const { totals, suggestions } = run('2026-08-19');
    expect(totals.netAssetsChange).toBeCloseTo(-621551.31, 2);
    expect(totals.residual).toBeCloseTo(0, 1);
    // O arquivo fecha consigo mesmo (resíduo zero), e mesmo assim o PL caiu sem ser preço.
    expect(totals.unexplained).toBeLessThan(-700000);
    expect(suggestions.map((s) => s.kind)).toContain('valor_fora_do_arquivo');
  });

  it('caso 4, 20/08: o dinheiro volta, e o alerta aparece com o sinal contrário', () => {
    const { totals } = run('2026-08-20');
    expect(totals.unexplained).toBeGreaterThan(400000);
  });
});

describe('compareDays', () => {
  const portfolio = (date: string, lines: PortfolioLine[], source = 'xml_anbima'): Portfolio => ({
    date,
    source,
    lines,
    provisions: [],
    receivables: 0,
    payables: 0,
    quotaCount: 100,
    quotaValue: 10,
    netAssets: lines.reduce((t, l) => t + l.marketValue, 0),
  });
  const line = (
    instrumentId: string | null,
    quantity: number | null,
    marketValue: number,
    extra: Partial<PortfolioLine> = {},
  ): PortfolioLine => ({
    instrumentId,
    block: 'cotas',
    description: instrumentId ?? 'sem cadastro',
    quantity,
    unitPrice: null,
    marketValue,
    ...extra,
  });

  it('soma os lotes do mesmo instrumento antes de comparar (armadilha 1)', () => {
    const rows = compareDays(
      portfolio('2026-08-03', [line('a', 10, 100), line('a', 5, 50)]),
      portfolio('2026-08-04', [line('a', 15, 150)]),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ change: 'igual', lots: 2, previousQuantity: 15 });
  });

  it('o que entrou e o que saiu vêm primeiro; o idêntico fica na lista', () => {
    const rows = compareDays(
      portfolio('2026-08-03', [line('a', 10, 100), line('b', 1, 5), line('c', 10, 1000)]),
      portfolio('2026-08-04', [line('a', 10, 100), line('c', 10, 1500), line('d', 2, 8)]),
    );
    expect(rows.map((r) => [r.key, r.change])).toEqual([
      ['d', 'entrou'],
      ['b', 'saiu'],
      ['c', 'alterado'],
      ['a', 'igual'],
    ]);
    expect(rows[2]).toMatchObject({ quantityEffect: 0, priceEffect: 500 });
  });

  it('a troca de código não vira quantidade quando o cadastro dá o mesmo instrumento (armadilha 3)', () => {
    // RECD11 em 07/08/2026: 280.470 cotas, de 6,688063 para 6,50, com o código trocado no arquivo.
    const rows = compareDays(
      portfolio('2026-08-06', [line('recd', 280470, 1875801.03)]),
      portfolio('2026-08-07', [line('recd', 280470, 1823055)]),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      change: 'alterado',
      quantityEffect: 0,
      priceEffect: -52746.03,
    });
  });
  it('duas cotas sem código de emissores diferentes não viram uma linha só (regra de dado 2)', () => {
    const filler = (issuerCnpj: string, quantity: number, marketValue: number) =>
      line(null, quantity, marketValue, { description: 'BR0000000000', issuerCnpj });
    const rows = compareDays(
      portfolio('2026-08-05', [filler('111', 280470, 1875801), filler('222', 19875.76, 2396507)]),
      portfolio('2026-08-06', [filler('111', 280470, 1875801), filler('222', 19875.76, 2006237)]),
    );
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.issuerCnpj === '222')).toMatchObject({
      change: 'alterado',
      quantityEffect: 0,
    });
  });

  it('a cota que troca de código é assunto de cadastro: sugere ligar, não comprar e vender', () => {
    // RECD11 no DAMA: sai a linha de preenchimento e entra a do ISIN, com uma venda no meio.
    const previous = portfolio('2026-08-14', [
      line(null, 280470, 1514538, { description: 'BR0000000000', issuerCnpj: '333' }),
    ]);
    const current = portfolio('2026-08-17', [
      line('recd', 275073, 1444133.25, { description: 'RECD11', issuerCnpj: '333' }),
    ]);
    const rows = compareDays(previous, current);
    const out = suggest(
      previous,
      current,
      rows,
      bridge(previous, current, rows),
      RECONCILIATION_POLICY,
      1,
    );
    expect(out.map((s) => s.kind)).toEqual(['troca_de_codigo']);
    expect(out[0].text).toContain('5.397');
  });
  it('troca de fonte: quem aparece de um lado só não é negócio (regra 11)', () => {
    const previous = portfolio('2026-07-31', [line('a', 10, 100)], 'memoria_de_calculo');
    const current = portfolio('2026-08-03', [line('b', 10, 100)], 'xml_anbima');
    const rows = compareDays(previous, current);
    const kinds = suggest(
      previous,
      current,
      rows,
      bridge(previous, current, rows),
      RECONCILIATION_POLICY,
      1,
    ).map((s) => s.kind);
    expect(kinds).toEqual(['troca_de_fonte', 'troca_de_fonte']);
  });

  it('fundo de caixa é giro, papel no vencimento é vencimento, e a lacuna é avisada', () => {
    const previous = portfolio('2026-08-03', [
      line('selic', 100, 500, { description: 'Tesouro Selic FI' }),
      line('cri', 10, 1000, { maturity: '2026-08-05' }),
    ]);
    const current = portfolio('2026-08-06', [
      line('selic', 80, 400, { description: 'Tesouro Selic FI' }),
    ]);
    const rows = compareDays(previous, current);
    const kinds = suggest(
      previous,
      current,
      rows,
      bridge(previous, current, rows),
      RECONCILIATION_POLICY,
      3,
    ).map((s) => s.kind);
    expect(kinds).toContain('lacuna');
    expect(kinds).toContain('giro_de_caixa');
    expect(kinds).toContain('vencimento');
    expect(kinds).not.toContain('parece_venda');
  });
});

describe('provisionBalances', () => {
  it('confere o saldo por código e sentido, não a baixa de uma linha (armadilhas 4 e 5)', () => {
    const base = {
      source: 'xml_anbima',
      lines: [],
      receivables: 0,
      payables: 0,
      quotaCount: 1,
      quotaValue: 1,
      netAssets: 0,
    };
    // 07/08/2026 no DAMA: as taxas (34, D) pagas e o rendimento (28, C) recebido.
    const balances = provisionBalances(
      {
        ...base,
        date: '2026-08-06',
        provisions: [
          { code: '34', direction: 'D', value: 21319.13 },
          { code: '34', direction: 'D', value: 20198.11 },
          { code: '34', direction: 'D', value: 5329.78 },
          { code: '34', direction: 'D', value: 3847.26 },
          { code: '28', direction: 'C', value: 186092.8 },
        ],
      },
      {
        ...base,
        date: '2026-08-07',
        provisions: [
          { code: '34', direction: 'D', value: 4809.07 },
          { code: '28', direction: 'C', value: 80756.2 },
        ],
      },
    );
    expect(balances.find((b) => b.code === '28')).toMatchObject({ change: -105336.6 });
    // Saldo das taxas: saem R$ 46.847,02 pagos e entram R$ 961,81 apropriados no dia.
    expect(balances.find((b) => b.code === '34')).toMatchObject({ change: -45885.21 });
  });
});
