import { describe, expect, it } from 'vitest';

import type { CapitalFlow, FundFlows } from '../../schemas/capitalFlows.schemas';
import {
  activeClasses,
  buildFlowBody,
  emptyFlowForm,
  flowTotals,
  parseAmount,
  rulesText,
} from '../../utils/capitalFlows';

const TODAY = '2026-11-26';
const closedRules = { aporte: true, resgate: false, oferta_obrigatoria: true };
const openRules = { aporte: true, resgate: true, oferta_obrigatoria: false };

const filled = (over: Partial<ReturnType<typeof emptyFlowForm>> = {}) => ({
  ...emptyFlowForm('c1', TODAY),
  amount: '1.500.000,50',
  ...over,
});

describe('valor digitado', () => {
  it('lê pt-BR e en; vazio e lixo viram nulo, nunca zero', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('1234.5')).toBe(1234.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});

describe('corpo do lançamento', () => {
  it('fundo aberto: aporte sem oferta, com valor e data', () => {
    const result = buildFlowBody('aporte', filled({ offering: 'ignorada' }), openRules, TODAY);
    expect(result).toEqual({
      ok: true,
      body: {
        classe_id: 'c1',
        tipo: 'aporte',
        data: TODAY,
        valor: 1500000.5,
        cotas: null,
        oferta: null,
        nota: null,
      },
    });
  });

  it('fundo fechado: a oferta é obrigatória e vai no corpo', () => {
    expect(buildFlowBody('aporte', filled(), closedRules, TODAY)).toMatchObject({
      ok: false,
      message: expect.stringContaining('oferta'),
    });
    const ok = buildFlowBody('aporte', filled({ offering: ' 5ª emissão ' }), closedRules, TODAY);
    expect(ok.ok && ok.body.oferta).toBe('5ª emissão');
  });

  it('recusa data futura, valor zero ou ilegível, classe vazia e cotas inválidas', () => {
    const fails = (form: ReturnType<typeof filled>) =>
      buildFlowBody('aporte', form, openRules, TODAY).ok;
    expect(fails(filled({ date: '2026-12-01' }))).toBe(false);
    expect(fails(filled({ amount: '0' }))).toBe(false);
    expect(fails(filled({ amount: 'x' }))).toBe(false);
    expect(fails(filled({ classId: '' }))).toBe(false);
    expect(fails(filled({ quotas: '-3' }))).toBe(false);
    expect(fails(filled({ quotas: '1.000,5' }))).toBe(true);
  });
});

describe('totais dos lançamentos', () => {
  const flow = (over: Partial<CapitalFlow>): CapitalFlow => ({
    id: 'x',
    classe_id: 'c1',
    classe_nome: 'Classe única',
    tipo: 'aporte',
    tipo_rotulo: 'Aporte',
    canal: 'movimentacao',
    oferta: null,
    data: '2026-11-01',
    valor: 100,
    cotas: null,
    fonte: 'manual',
    nota: null,
    lancado_por: null,
    lancado_em: '2026-11-01T00:00:00Z',
    anulado_em: null,
    motivo_da_anulacao: null,
    ...over,
  });

  it('soma aportes e resgates vigentes; o anulado não conta', () => {
    const totals = flowTotals([
      flow({ valor: 1000 }),
      flow({ tipo: 'resgate', valor: 250.25 }),
      flow({ valor: 999, anulado_em: '2026-11-02T00:00:00Z' }),
    ]);
    expect(totals).toEqual({ inflows: 1000, outflows: 250.25, net: 749.75, count: 2 });
  });

  it('sem lançamento, tudo zero e contagem zero (a tela diz "sem registro")', () => {
    expect(flowTotals([])).toEqual({ inflows: 0, outflows: 0, net: 0, count: 0 });
  });
});

describe('classes e regras', () => {
  it('só as classes não encerradas aceitam lançamento', () => {
    const fund = {
      classes: [
        { id: 'a', nome: 'Sênior', encerrada_em: null },
        { id: 'b', nome: 'Antiga', encerrada_em: '2025-02-08' },
      ],
    } as FundFlows;
    expect(activeClasses(fund).map((c) => c.id)).toEqual(['a']);
  });

  it('o texto diz o que cada condomínio capta', () => {
    expect(rulesText('fechado')).toContain('nova oferta');
    expect(rulesText('aberto')).toContain('resgate');
    expect(rulesText(null)).toContain('não está classificado');
  });
});
