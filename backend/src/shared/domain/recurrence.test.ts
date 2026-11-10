import { describe, expect, it } from 'vitest';

import {
  describeRule,
  nextOccurrence,
  occurrenceAt,
  occurrencesBetween,
  ONCE,
  type RecurrenceRule,
} from './recurrence';

// Os 7 testes de caracterização do pacote atividades viram o contrário: o que vale e deve ser
// mantido continua igual; os defeitos ficam corrigidos.

const rule = (over: Partial<RecurrenceRule>): RecurrenceRule => ({
  unit: 'mes',
  interval: 1,
  anchor: 'mesmo_dia',
  offset: 0,
  adjust: 'manter',
  ...over,
});

describe('recorrência — o que vale e se mantém', () => {
  it('evento único não gera próxima', () => {
    expect(nextOccurrence(ONCE, '2026-07-10', null, '2026-07-10')).toBeNull();
    expect(occurrencesBetween(ONCE, '2026-07-10', null, '2026-01-01', '2027-12-31')).toEqual([
      '2026-07-10',
    ]);
  });

  it('mensal, trimestral e anual somam no calendário', () => {
    expect(occurrenceAt(rule({}), '2026-01-15', 1)).toBe('2026-02-15');
    expect(occurrenceAt(rule({ interval: 3 }), '2026-03-31', 1)).toBe('2026-06-30');
    expect(occurrenceAt(rule({ unit: 'ano' }), '2026-04-30', 1)).toBe('2027-04-30');
  });

  it('intervalo menor que 1 vira 1', () => {
    expect(occurrenceAt(rule({ unit: 'semana', interval: 0 }), '2026-01-15', 1)).toBe('2026-01-22');
  });
});

describe('recorrência — os defeitos do sistema anterior, corrigidos', () => {
  it('o fim de mês não transborda, e a série não muda de dia depois de fevereiro', () => {
    const r = rule({});
    expect(occurrenceAt(r, '2026-01-31', 1)).toBe('2026-02-28');
    expect(occurrenceAt(r, '2026-01-31', 2)).toBe('2026-03-31');
  });

  it('29/02 mais um ano é 28/02', () => {
    expect(occurrenceAt(rule({ unit: 'ano' }), '2028-02-29', 1)).toBe('2029-02-28');
  });

  it('a próxima vem da regra, não do clique: concluir atrasado não muda a série', () => {
    expect(nextOccurrence(rule({}), '2026-06-30', null, '2026-06-30')).toBe('2026-07-30');
  });

  it('dia útil existe: o prazo que cai no sábado vai para o dia útil anterior', () => {
    // 15/08/2026 é sábado.
    expect(occurrenceAt(rule({ adjust: 'anterior' }), '2026-07-15', 1)).toBe('2026-08-14');
    expect(occurrenceAt(rule({ adjust: 'seguinte' }), '2026-07-15', 1)).toBe('2026-08-17');
  });
});

describe('recorrência — âncoras e fim de série', () => {
  it('último dia útil do mês', () => {
    // 31/10/2026 é sábado.
    expect(occurrenceAt(rule({ anchor: 'ultimo_dia_util' }), '2026-09-30', 1)).toBe('2026-10-30');
  });

  it('N dias úteis após o fim do período (informe trimestral)', () => {
    const r = rule({ interval: 3, anchor: 'dias_uteis_apos_periodo', offset: 30 });
    // Abril de 2026 tem a Sexta-feira Santa (03/04) e Tiradentes; 01/05 também é feriado.
    expect(occurrenceAt(r, '2026-03-31', 0)).toBe('2026-05-15');
    expect(occurrenceAt(r, '2026-03-31', 1)).toBe('2026-08-11');
  });

  it('a série acaba no fim declarado', () => {
    const r = rule({});
    expect(occurrencesBetween(r, '2026-01-10', '2026-03-10', '2026-01-01', '2026-12-31')).toEqual([
      '2026-01-10',
      '2026-02-10',
      '2026-03-10',
    ]);
    expect(nextOccurrence(r, '2026-01-10', '2026-03-10', '2026-03-10')).toBeNull();
  });

  it('descrição para a tela', () => {
    expect(describeRule(rule({ interval: 3, anchor: 'ultimo_dia_util' }))).toBe(
      'Trimestral, no último dia útil do mês',
    );
    expect(describeRule(ONCE)).toBe('Não se repete');
  });
});
