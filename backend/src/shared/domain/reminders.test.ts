import { describe, expect, it } from 'vitest';

import {
  reminderIsVisible,
  reminderProblem,
  reminderSummary,
  reminderTriggerDay,
} from './reminders';

describe('a regra em uma frase', () => {
  it('descreve a regra relativa e a de data fixa', () => {
    expect(reminderSummary({ kind: 'antes_do_prazo', businessDaysBefore: 0, fixedOn: null })).toBe(
      'No dia do prazo',
    );
    expect(reminderSummary({ kind: 'antes_do_prazo', businessDaysBefore: 1, fixedOn: null })).toBe(
      '1 dia útil antes do prazo',
    );
    expect(reminderSummary({ kind: 'antes_do_prazo', businessDaysBefore: 3, fixedOn: null })).toBe(
      '3 dias úteis antes do prazo',
    );
    expect(
      reminderSummary({ kind: 'data_fixa', businessDaysBefore: null, fixedOn: '2026-12-20' }),
    ).toBe('Em 20/12/2026');
  });
});

describe('dia em que o lembrete passa a valer', () => {
  it('antes do prazo conta dias úteis, pulando feriado e fim de semana', () => {
    // Prazo na segunda 23/11/2026; sexta 20/11 é feriado.
    const rule = { kind: 'antes_do_prazo', businessDaysBefore: 1, fixedOn: null } as const;
    expect(reminderTriggerDay(rule, '2026-11-23')).toBe('2026-11-19');
    expect(reminderTriggerDay({ ...rule, businessDaysBefore: 0 }, '2026-11-23')).toBe('2026-11-23');
  });

  it('sem prazo na tarefa, a regra relativa não tem dia; a data fixa tem', () => {
    const relative = { kind: 'antes_do_prazo', businessDaysBefore: 2, fixedOn: null } as const;
    const fixed = { kind: 'data_fixa', businessDaysBefore: null, fixedOn: '2026-12-20' } as const;
    expect(reminderTriggerDay(relative, null)).toBeNull();
    expect(reminderTriggerDay(fixed, null)).toBe('2026-12-20');
  });
});

describe('o lembrete aparece para a pessoa', () => {
  const today = '2026-12-16';

  it('só depois do dia de disparo', () => {
    expect(reminderIsVisible('2026-12-17', null, today)).toBe(false);
    expect(reminderIsVisible('2026-12-16', null, today)).toBe(true);
    expect(reminderIsVisible('2026-12-10', null, today)).toBe(true);
    expect(reminderIsVisible(null, null, today)).toBe(false);
  });

  it('dispensado não volta', () => {
    const state = { dismissedAt: new Date('2026-12-16T12:00:00Z'), snoozedUntil: null };
    expect(reminderIsVisible('2026-12-10', state, today)).toBe(false);
  });

  it('adiado some até o dia combinado e volta nele', () => {
    const state = { dismissedAt: null, snoozedUntil: '2026-12-17' };
    expect(reminderIsVisible('2026-12-10', state, today)).toBe(false);
    expect(reminderIsVisible('2026-12-10', state, '2026-12-17')).toBe(true);
  });
});

describe('o que impede de criar a regra', () => {
  const context = { dueDate: '2026-12-30', today: '2026-12-16' };

  it('antes do prazo pede o número de dias e o prazo da tarefa', () => {
    const base = { kind: 'antes_do_prazo', businessDaysBefore: 2, fixedOn: null } as const;
    expect(reminderProblem(base, context)).toBeNull();
    expect(reminderProblem({ ...base, businessDaysBefore: null }, context)).toMatch(/dias úteis/);
    expect(reminderProblem(base, { ...context, dueDate: null })).toMatch(/não tem prazo/);
  });

  it('data fixa pede um dia que não passou', () => {
    const base = { kind: 'data_fixa', businessDaysBefore: null, fixedOn: '2026-12-16' } as const;
    expect(reminderProblem(base, context)).toBeNull();
    expect(reminderProblem({ ...base, fixedOn: '2026-12-15' }, context)).toMatch(/já passou/);
    expect(reminderProblem({ ...base, fixedOn: null }, context)).toMatch(/Informe o dia/);
  });
});
