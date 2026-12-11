import { describe, expect, it } from 'vitest';

import type { Entry, StatementLine } from '../../schemas/statements.schemas';
import {
  blankTemplateLine,
  collectChanges,
  monthLabel,
  moveLine,
  parseAmount,
  toInputText,
  yearsOf,
} from '../../utils/statements';

const line = (over: Partial<StatementLine>): StatementLine => ({
  id: 'l1',
  secao: 'Receitas',
  codigo: null,
  rotulo: 'Juros',
  tipo: 'line',
  sinal: 1,
  valor: 100,
  valor_digitado: 100,
  valor_sugerido: null,
  fonte_automatica: null,
  editado: false,
  nota: null,
  selo: 'manual',
  ...over,
});

const entryWith = (lines: StatementLine[]): Pick<Entry, 'demonstracoes'> => ({
  demonstracoes: [{ demonstracao: 'dre', rotulo: 'DRE — Resultado', total: 0, linhas: lines }],
});

describe('parseAmount', () => {
  it('lê milhar com ponto e decimal com vírgula', () => {
    expect(parseAmount('1.234,56')).toBe(1234.56);
    expect(parseAmount('41.277.977,36')).toBe(41277977.36);
    expect(parseAmount('-50')).toBe(-50);
    expect(parseAmount('50,5')).toBe(50.5);
    expect(parseAmount('0')).toBe(0);
  });

  it('recusa o que não é número', () => {
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
    expect(parseAmount('1,2,3')).toBeNull();
    expect(parseAmount('12.34.5')).toBeNull();
  });
});

describe('toInputText e monthLabel', () => {
  it('formata o valor para a caixa de edição', () => {
    expect(toInputText(49117.8)).toBe('49117,80');
    expect(toInputText(-5)).toBe('-5,00');
  });

  it('escreve o mês por extenso', () => {
    expect(monthLabel('2026-05')).toBe('maio de 2026');
    expect(monthLabel('2026-03')).toBe('março de 2026');
    expect(monthLabel('lixo')).toBe('lixo');
  });
});

describe('yearsOf', () => {
  it('lista os anos sem repetir, do mais novo para o mais antigo', () => {
    expect(
      yearsOf([{ competencia: '2026-05' }, { competencia: '2025-12' }, { competencia: '2026-01' }])
    ).toEqual([2026, 2025]);
  });
});

describe('collectChanges', () => {
  it('leva só a linha que mudou', () => {
    const entry = entryWith([
      line({ id: 'a' }),
      line({ id: 'b', rotulo: 'Correção', valor_digitado: 5 }),
    ]);
    const result = collectChanges(entry, { a: { value: '120,50' }, b: { value: '5,00' } });
    expect(result).toEqual({ ok: true, lines: [{ id: 'a', valor: 120.5, nota: null }] });
  });

  it('leva a nota mesmo sem mudar o valor, e limpa a nota vazia', () => {
    const entry = entryWith([line({ id: 'a', nota: 'antiga' })]);
    expect(collectChanges(entry, { a: { note: 'nova' } })).toEqual({
      ok: true,
      lines: [{ id: 'a', valor: 100, nota: 'nova' }],
    });
    expect(collectChanges(entry, { a: { note: '  ' } })).toEqual({
      ok: true,
      lines: [{ id: 'a', valor: 100, nota: null }],
    });
  });

  it('aponta a linha com valor inválido', () => {
    const entry = entryWith([line({ id: 'a', rotulo: 'Juros de crédito' })]);
    const result = collectChanges(entry, { a: { value: 'x' } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain('Juros de crédito');
  });

  it('ignora a linha calculada', () => {
    const entry = entryWith([line({ id: 'a', tipo: 'subtotal' })]);
    expect(collectChanges(entry, { a: { value: '1' } })).toEqual({ ok: true, lines: [] });
  });
});

describe('editor de modelo', () => {
  it('a linha em branco é de valor, com sinal positivo e sem fonte automática', () => {
    expect(blankTemplateLine('bp', 'Ativo')).toEqual({
      demonstracao: 'bp',
      secao: 'Ativo',
      codigo: null,
      rotulo: '',
      tipo: 'line',
      sinal: 1,
      fonte_automatica: null,
    });
  });

  it('move a linha de lugar e ignora o que está fora dos limites', () => {
    expect(moveLine(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveLine(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'c', 'b']);
    expect(moveLine(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
    expect(moveLine(['a', 'b'], -1, 0)).toEqual(['a', 'b']);
  });
});
