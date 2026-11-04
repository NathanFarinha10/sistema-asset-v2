import { describe, expect, it } from 'vitest';

import type { AnbimaFundBlock } from '../../types/anbima.types';
import { decodeAnbimaFile } from '../../utils/anbima/decode';
import { normalizeLines } from '../../utils/anbima/normalize';
import { parseAnbimaFile, type ParsedFund } from '../../utils/anbima/parser';

import { fileXml, fundXml, xml, type XmlOptions } from './anbimaXml';

function read(source: string): ParsedFund[] {
  const result = parseAnbimaFile(source);
  if (result.status !== 'lido')
    throw new Error(`esperava um arquivo lido: ${result.findings[0]?.message}`);
  return result.funds;
}

function block(opts: XmlOptions): AnbimaFundBlock {
  const [fund] = read(xml(opts));
  if (!fund.block) throw new Error('esperava o bloco do fundo');
  return fund.block;
}

const codes = (fund: ParsedFund) =>
  fund.findings.map((finding) => [finding.code, finding.severity]);

describe('sinal da operação (pacote, regra 3)', () => {
  it('comprada (C) entra positiva', () => {
    const [line] = normalizeLines(
      block({ patliq: 1000, valorativos: 1000, lines: [{ valor: 1000, op: 'C' }] }).lines,
    );
    expect(line).toMatchObject({ marketValue: 1000, operation: 'C', notional: 1000 });
  });

  it('vendida (V) entra negativa e reduz os ativos; a face segue positiva', () => {
    const lines = normalizeLines(
      block({
        patliq: 700,
        valorativos: 700,
        lines: [
          { cod: 'PETR4', valor: 1000, op: 'C' },
          { cod: 'VALE3', valor: 300, op: 'V' },
        ],
      }).lines,
    );
    expect(lines[1]).toMatchObject({ marketValue: -300, notional: 300 });
    expect(lines.reduce((total, line) => total + line.marketValue, 0)).toBe(700);
  });

  it('aluguel tomado (T) fica fora dos ativos, com a face em notional', () => {
    const lines = normalizeLines(
      block({
        patliq: 1000,
        valorativos: 1000,
        lines: [
          { cod: 'PETR4', valor: 1000, op: 'C' },
          { cod: 'ITUB4', valor: 500, op: 'T' },
        ],
      }).lines,
    );
    expect(lines[1]).toMatchObject({ marketValue: 0, notional: 500, operation: 'T' });
  });

  it('sem classeoperacao, conta como comprada', () => {
    const [line] = normalizeLines(
      block({ patliq: 800, valorativos: 800, lines: [{ valor: 800, op: null }] }).lines,
    );
    expect(line).toMatchObject({ operation: null, marketValue: 800 });
  });

  it('as três outras convenções não fecham: só V negativa e T fora dão os 700 do administrador', () => {
    const lines = normalizeLines(
      block({
        patliq: 700,
        valorativos: 700,
        lines: [
          { cod: 'PETR4', valor: 1000, op: 'C' },
          { cod: 'VALE3', valor: 300, op: 'V' },
          { cod: 'ITUB4', valor: 500, op: 'T' },
        ],
      }).lines,
    );
    const [bought, sold, rented] = lines.map((line) => line.notional);
    expect(lines.reduce((total, line) => total + line.marketValue, 0)).toBe(700);
    expect(bought + sold + rented).not.toBe(700);
    expect(bought + sold - rented).not.toBe(700);
    expect(bought - sold + rented).not.toBe(700);
  });

  it('natureza da operação fora de C, V e T é achado de erro, não compra em silêncio', () => {
    const [fund] = read(xml({ patliq: 1, valorativos: 1, lines: [{ valor: 1, op: 'X' }] }));
    expect(codes(fund)).toContainEqual(['operacao_invalida', 'erro']);
  });
});

describe('valor da linha por bloco (pacote, regras 4 e 5)', () => {
  it('título soma o valor em garantia e desconta tributos; a quantidade em garantia não soma', () => {
    const [line] = normalizeLines(
      block({
        patliq: 1,
        valorativos: 1,
        lines: [
          {
            block: 'titprivado',
            body: `<isin>BRIMWLCRICW3</isin><codativo>22G0893940</codativo><cnpjemissor>12130744000100</cnpjemissor>
              <dtvencimento>20320715</dtvencimento><qtdisponivel>10</qtdisponivel><qtgarantia>5</qtgarantia>
              <puposicao>1000</puposicao><valorfindisp>10000</valorfindisp><valorfinemgar>5000</valorfinemgar>
              <tributos>150</tributos><indexador>IAP</indexador><percprovcred>2.5</percprovcred>`,
          },
        ],
      }).lines,
    );
    expect(line).toMatchObject({
      quantity: 10,
      unitPrice: 1000,
      marketValue: 14850,
      issuerCnpj: '12130744000100',
      maturity: '2032-07-15',
      indexer: 'IAP',
      provisionPct: 2.5,
    });
  });

  it('cota vale quantidade × PU − tributos, porque o bloco não traz valor', () => {
    const [line] = normalizeLines(
      block({
        patliq: 1,
        valorativos: 1,
        lines: [
          {
            block: 'cotas',
            body: '<isin>BRHABTCTF001</isin><cnpjfundo>12345678000199</cnpjfundo><qtdisponivel>200</qtdisponivel><puposicao>12.5</puposicao><tributos>10</tributos>',
          },
        ],
      }).lines,
    );
    expect(line).toMatchObject({ marketValue: 2490, issuerCnpj: '12345678000199', operation: 'C' });
  });

  it('caixa negativo entra como saldo devedor, não como erro (FII HIGH SUB, 21/08/2026)', () => {
    const [fund] = read(
      xml({
        patliq: 1,
        valorativos: 1,
        lines: [
          {
            block: 'caixa',
            body: '<isininstituicao>BRISIN</isininstituicao><saldo>-688646.16</saldo>',
          },
        ],
      }),
    );
    const [line] = normalizeLines(fund.block?.lines ?? []);
    expect(line).toMatchObject({ block: 'caixa', marketValue: -688646.16 });
    expect(fund.findings).toEqual([]);
  });

  it('compra e venda do mesmo título no mesmo dia somam zero (LFT do Xeque-Mate, 28/09/2026)', () => {
    const bond = (op: string) => ({
      block: 'titpublico' as const,
      body: `<isin>BRSTNCLF1RH3</isin><codativo>210100</codativo><qtdisponivel>64</qtdisponivel>
        <puposicao>19963.0545</puposicao><valorfindisp>1277635.49</valorfindisp><valorfinemgar>0</valorfinemgar>
        <tributos>0</tributos><classeoperacao>${op}</classeoperacao>`,
    });
    const lines = normalizeLines(
      block({ patliq: 1, valorativos: 1, lines: [bond('C'), bond('V')] }).lines,
    );
    expect(lines.map((line) => line.marketValue)).toEqual([1277635.49, -1277635.49]);
    expect(lines[0].marketValue + lines[1].marketValue).toBe(0);
  });
});

describe('nada é descartado nem somado (pacote, regra 15)', () => {
  it('linhas idênticas ficam as duas, na ordem do arquivo (aluguéis do Xeque-Mate)', () => {
    const rental = {
      body: '<isin>BRBOVACTF003</isin><codativo>BOVA11</codativo><qtdisponivel>1500</qtdisponivel><valorfindisp>225225</valorfindisp><classeoperacao>T</classeoperacao><dtvencalug>20261019</dtvencalug>',
    };
    const lines = normalizeLines(
      block({ patliq: 1, valorativos: 1, lines: [rental, rental] }).lines,
    );
    expect(lines.map((line) => [line.order, line.code, line.marketValue, line.notional])).toEqual([
      [1, 'BOVA11', 0, 225225],
      [2, 'BOVA11', 0, 225225],
    ]);
  });

  it('cotas em trânsito, outras despesas e corretagem são guardadas (Armadilha 7)', () => {
    const fund = block({
      patliq: 1050,
      valorativos: 1000,
      emitir: 80,
      resgatar: 30,
      extra:
        '<outrasdespesas><coddesp>12</coddesp><valor>15.5</valor></outrasdespesas><corretagem><cnpjcorretora>59281253000123</cnpjcorretora><vlbov>42.1</vlbov></corretagem>',
    });
    expect(fund.header).toMatchObject({ vlcotasemitir: 80, vlcotasresgatar: 30 });
    expect(fund.otherExpenses).toEqual([{ coddesp: '12', valor: 15.5 }]);
    expect(fund.brokerage).toEqual([{ cnpjcorretora: '59281253000123', vlbov: '42.1' }]);
  });
});

describe('leiaute: o que o leitor não conhece vira achado (Armadilhas 4 e 5)', () => {
  it('raiz de outra versão é recusada, não lida como 4.01', () => {
    const result = parseAnbimaFile(
      xml({ patliq: 1, valorativos: 1 }).replace(/arquivoposicao_4_01/g, 'arquivoposicao_5_00'),
    );
    expect(result.status).toBe('recusado');
    expect(result.status === 'recusado' && result.findings[0]).toMatchObject({
      code: 'leiaute_desconhecido',
      value: 'arquivoposicao_5_00',
    });
  });

  it('tag que fecha fora de ordem é XML malformado', () => {
    const result = parseAnbimaFile(
      '<arquivoposicao_4_01><fundo><header></fundo></header></arquivoposicao_4_01>',
    );
    expect(result.status === 'recusado' && result.findings[0].code).toBe('xml_malformado');
  });

  it('arquivo sem <fundo> é recusado', () => {
    expect(parseAnbimaFile('<arquivoposicao_4_01></arquivoposicao_4_01>')).toMatchObject({
      status: 'recusado',
      findings: [{ code: 'sem_fundo' }],
    });
  });

  it('swap, termo e futuro são do leiaute mas não têm leitor: erro, não silêncio', () => {
    const [fund] = read(
      xml({ patliq: 1, valorativos: 1, extra: '<swap><valor>10</valor></swap>' }),
    );
    expect(fund.findings).toMatchObject([
      { code: 'bloco_sem_leitor', severity: 'erro', path: 'fundo[1]/swap[1]' },
    ]);
  });

  it('bloco desconhecido é erro; campo desconhecido é aviso', () => {
    const [fund] = read(
      xml({
        patliq: 1,
        valorativos: 1,
        lines: [
          {
            body: '<codativo>PETR4</codativo><valorfindisp>1</valorfindisp><novocampo>x</novocampo>',
          },
        ],
        extra: '<partplanprev><valor>1</valor></partplanprev>',
      }),
    );
    expect(codes(fund)).toEqual([
      ['campo_desconhecido', 'aviso'],
      ['bloco_desconhecido', 'erro'],
    ]);
    expect(fund.findings[0].path).toBe('fundo[1]/acoes[1]/novocampo');
  });

  it('número e data inválidos são erro, não zero nem texto solto', () => {
    const [fund] = read(
      xml({
        patliq: 1,
        valorativos: 1,
        lines: [
          {
            block: 'titprivado',
            body: '<codativo>22G0893940</codativo><valorfindisp>1.234,56</valorfindisp><dtvencimento>2032-07-15</dtvencimento>',
          },
        ],
      }),
    );
    expect(fund.findings.map((finding) => [finding.code, finding.value])).toEqual([
      ['numero_invalido', '1.234,56'],
      ['data_invalida', '2032-07-15'],
    ]);
  });

  it('vírgula decimal é número; data zerada é ausência', () => {
    const fund = block({
      patliq: 1,
      valorativos: 1,
      lines: [
        {
          block: 'titprivado',
          body: '<codativo>X</codativo><valorfindisp>10,5</valorfindisp><dtvencimento>00000000</dtvencimento>',
        },
      ],
    });
    expect(normalizeLines(fund.lines)[0]).toMatchObject({ marketValue: 10.5, maturity: null });
  });

  it('header sem campo obrigatório não vira carteira; o achado diz qual falta', () => {
    const [fund] = read(xml({ patliq: 1, valorativos: 1 }).replace(/<patliq>1<\/patliq>/, ''));
    expect(fund.block).toBeNull();
    expect(fund.findings).toMatchObject([
      { code: 'campo_obrigatorio_ausente', path: 'fundo[1]/header/patliq' },
    ]);
  });

  it('campos do header que o leiaute tem e não usamos (cnpb, nivelrsc) não geram aviso', () => {
    const [fund] = read(xml({ patliq: 1, valorativos: 1 }));
    expect(fund.findings).toEqual([]);
  });
});

describe('arquivo e classes (pacote, regras 1, 2 e 17)', () => {
  it('cada <fundo> é uma classe: dois blocos, duas carteiras', () => {
    const funds = read(
      fileXml(
        fundXml({ patliq: 100, valorativos: 100, isin: 'BR0E33CTF018' }),
        fundXml({ patliq: 200, valorativos: 200, isin: 'BR0E33CTF067' }),
      ),
    );
    expect(
      funds.map((fund) => [fund.index, fund.block?.header.isin, fund.block?.header.patliq]),
    ).toEqual([
      [1, 'BR0E33CTF018', 100],
      [2, 'BR0E33CTF067', 200],
    ]);
  });

  it('guarda quem gerou o arquivo', () => {
    expect(parseAnbimaFile(xml({ patliq: 1, valorativos: 1 })).generator).toBe(
      'Gerado pelo Sinqia - Versao 10.6.3-hotfix.7 - Base Diaria',
    );
  });

  it('o arquivo é lido como ISO-8859-1', () => {
    const bytes = Uint8Array.from([
      0x3c, 0x61, 0x3e, 0x50, 0x52, 0xc7, 0x41, 0x3c, 0x2f, 0x61, 0x3e,
    ]);
    expect(decodeAnbimaFile(bytes)).toBe('<a>PRÇA</a>');
  });
});
