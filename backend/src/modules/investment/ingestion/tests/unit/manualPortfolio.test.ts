import { describe, expect, it } from 'vitest';

import { dailySubmissionSchema } from '../../schemas/dailyPortfolioSchemas';
import { parseAnbimaFile } from '../../utils/anbima/parser';
import { consolidateDailyPortfolio } from '../../utils/dailyConsolidation';
import {
  asManualDraft,
  BLOCK_OF_CATEGORY,
  newLineFor,
  sideFromDraft,
  sideFromPosition,
  statementKey,
} from '../../utils/manualPortfolio';
import { buildPositionDraft } from '../../utils/positionDraft';

import { fileXml, fundXml } from './anbimaXml';

function draft(dtposicao = '20261001') {
  const parsed = parseAnbimaFile(
    fileXml(
      fundXml({
        dtposicao,
        patliq: 100,
        valorativos: 100,
        quantidade: 100,
        lines: [{ valor: 100, op: 'C' }],
      }),
    ),
  );
  if (parsed.status === 'recusado') throw new Error('XML da amostra recusado.');
  const [fund] = parsed.funds;
  if (!fund.block) throw new Error('Carteira da amostra ausente.');
  return buildPositionDraft(
    { ...fund, block: fund.block },
    {
      fundsByCnpj: new Map(),
      correspondence: { owners: new Map(), isinsOf: new Map() },
      houseClassIsins: new Set(),
    },
  );
}

const info = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'CRI TESTE',
  category: 'cri',
  issuerCnpj: '12345678000190',
  isin: 'BRTESTE00001',
  code: '22A0001',
};

describe('carteira manual', () => {
  it('aplica o XML de outra data à data escolhida e deixa o rastro', () => {
    const source = draft('20261001');
    const manual = asManualDraft(source, '2026-11-10', 'modelo.xml');
    expect(source.positionDate).toBe('2026-10-01');
    expect(manual.positionDate).toBe('2026-11-10');
    expect(manual.block.header.dtposicao).toBe('2026-11-10');
    expect(manual.manual).toEqual({ sourceDate: '2026-10-01', fileName: 'modelo.xml' });
    const note = manual.findings.find((finding) => finding.code === 'carteira_manual');
    expect(note?.severity).toBe('aviso');
    expect(note?.message).toContain('01/10/2026');
    expect(note?.message).toContain('10/11/2026');
    // O que o administrador mandou não muda: só a data de aplicação.
    expect(manual.lines).toEqual(source.lines);
    expect(manual.block.headerFields).toEqual(source.block.headerFields);
  });

  it('o XML da mesma data vira carteira manual sem a frase da data diferente', () => {
    const manual = asManualDraft(draft('20261001'), '2026-10-01', 'modelo.xml');
    const note = manual.findings.find((finding) => finding.code === 'carteira_manual');
    expect(note?.message).not.toContain('data do arquivo');
  });

  it('mapeia cada categoria para o bloco do XML e deixa de fora as sem bloco', () => {
    expect(BLOCK_OF_CATEGORY.titulo_publico).toBe('titpublico');
    expect(BLOCK_OF_CATEGORY.cota_fii).toBe('cotas');
    expect(BLOCK_OF_CATEGORY.acao).toBe('acoes');
    expect(BLOCK_OF_CATEGORY.derivativo).toBeNull();
  });

  it('monta a linha do ativo incluído à mão, no bloco da categoria', () => {
    const line = newLineFor(info, { quantity: 50, price: 10, value: 500 });
    expect(line).toMatchObject({
      block: 'titprivado',
      description: 'CRI TESTE',
      instrumentId: info.id,
      isin: 'BRTESTE00001',
      code: '22A0001',
      quantity: 50,
      unitPrice: 10,
      marketValue: 500,
      operation: 'C',
      notional: 500,
    });
    expect(
      newLineFor({ ...info, category: 'derivativo' }, { quantity: 1, price: 1, value: 1 }),
    ).toBeNull();
  });

  it('a quantidade negativa vira posição vendida', () => {
    const line = newLineFor(info, { quantity: -50, price: 10, value: -500 });
    expect(line).toMatchObject({ operation: 'V', quantity: 50, marketValue: -500 });
  });
});

describe('ajuste "novo" (ativo do cadastro incluído à mão)', () => {
  const adjustment = {
    tipo: 'novo' as const,
    instrumento: info.id,
    quantidade: 50,
    preco: 2,
    valor: 100,
    motivo: 'Ativo que faltava no arquivo',
  };

  it('entra na carteira e recalcula o PL e a cota', () => {
    const source = draft();
    const extra = newLineFor(info, { quantity: 50, price: 2, value: 100 })!;
    const result = consolidateDailyPortfolio(
      source,
      [adjustment],
      new Map(),
      new Map([[info.id, extra]]),
    );
    expect(result.lines).toHaveLength(source.lines.length + 1);
    expect(result.lines.at(-1)).toMatchObject({
      instrumentId: info.id,
      marketValue: 100,
      order: 2,
    });
    expect(result.block.header).toMatchObject({ valorativos: 200, patliq: 200, valorcota: 2 });
    expect(result.reconciled).toBe(true);
  });

  it('recusa o ativo que já está na carteira', () => {
    const source = draft();
    source.lines[0] = { ...source.lines[0], instrumentId: info.id };
    const extra = newLineFor(info, { quantity: 50, price: 2, value: 100 })!;
    expect(() =>
      consolidateDailyPortfolio(source, [adjustment], new Map(), new Map([[info.id, extra]])),
    ).toThrow(/já está na carteira/);
  });

  it('recusa o ativo que o cadastro não devolveu', () => {
    expect(() => consolidateDailyPortfolio(draft(), [adjustment], new Map(), new Map())).toThrow(
      /não encontrado/,
    );
  });

  it('a publicação aceita o ajuste novo e não exige motivo geral', () => {
    const parsed = dailySubmissionSchema.safeParse({
      versao: 'a'.repeat(64),
      ajustes: [adjustment],
    });
    expect(parsed.success).toBe(true);
  });
});

describe('pontes para o demonstrativo', () => {
  it('a chave casa a mesma posição entre dois dias pelo instrumento ou pelo identificador', () => {
    expect(
      statementKey({
        instrumentId: 'abc',
        block: 'cotas',
        isin: null,
        code: null,
        description: 'X',
      }),
    ).toBe('abc');
    expect(
      statementKey({
        instrumentId: null,
        block: 'cotas',
        isin: 'BR1',
        code: 'A',
        description: 'X',
      }),
    ).toBe('cotas|BR1');
    expect(
      statementKey({
        instrumentId: null,
        block: 'caixa',
        isin: null,
        code: null,
        description: ' Conta ',
      }),
    ).toBe('caixa|CONTA');
  });

  it('o lado do dia vem do cabeçalho e das linhas, com o sinal da operação', () => {
    const side = sideFromDraft(draft());
    expect(side.date).toBe('2026-10-01');
    expect(side.header).toMatchObject({ netAssets: 100, quotas: 100, assets: 100 });
    expect(side.lines).toHaveLength(1);
    expect(side.lines[0].quantity).toBe(100);
  });

  it('a carteira publicada anterior vira lado com números e datas', () => {
    const side = sideFromPosition({
      positionDate: new Date('2026-11-11T00:00:00.000Z'),
      netAssets: '1000.5',
      quotaValue: '2',
      quotaCount: '500',
      totalAssets: '1000.5',
      receivables: null,
      payables: '10',
      quotasToIssue: null,
      quotasToRedeem: null,
      lines: [
        {
          block: 'acoes',
          description: 'PETR4',
          isin: null,
          code: 'PETR4',
          instrumentId: 'i1',
          quantity: '100',
          unitPrice: '10',
          marketValue: '1000',
          operation: 'V',
        },
        {
          block: 'acoes',
          description: 'ALUGADA',
          isin: null,
          code: null,
          instrumentId: null,
          quantity: '5',
          unitPrice: null,
          marketValue: '0',
          operation: 'T',
        },
      ],
    });
    expect(side.date).toBe('2026-11-11');
    expect(side.header).toMatchObject({ netAssets: 1000.5, receivables: 0, payables: 10 });
    expect(side.lines).toHaveLength(1);
    expect(side.lines[0]).toMatchObject({ key: 'i1', quantity: -100, price: 10, value: 1000 });
  });
});
