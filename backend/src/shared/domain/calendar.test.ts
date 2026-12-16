import { describe, expect, it } from 'vitest';

import {
  addBusinessDays,
  businessDaysBetween,
  dayInSaoPaulo,
  easterSunday,
  isBusinessDay,
  isOverdue,
  monthEndDates,
  nationalHolidays,
  subtractBusinessDays,
} from './calendar';

describe('calendário de dias úteis (ANBIMA, fuso de Brasília)', () => {
  it('Páscoa e feriados móveis de 2026', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    const holidays = nationalHolidays(2026);
    for (const day of ['2026-02-16', '2026-02-17', '2026-04-03', '2026-06-04']) {
      expect(holidays.has(day)).toBe(true);
    }
  });

  it('feriados fixos, e o 20/11 só a partir de 2024', () => {
    expect(nationalHolidays(2026).has('2026-11-20')).toBe(true);
    expect(nationalHolidays(2023).has('2023-11-20')).toBe(false);
    expect(nationalHolidays(2026).has('2026-11-02')).toBe(true);
    expect(nationalHolidays(2026).size).toBe(13);
  });

  it('fim de semana e feriado não são dia útil', () => {
    expect(isBusinessDay('2026-11-07')).toBe(false);
    expect(isBusinessDay('2026-11-15')).toBe(false);
    expect(isBusinessDay('2026-11-20')).toBe(false);
    expect(isBusinessDay('2026-11-04')).toBe(true);
  });

  it('a conferência que caía no sábado (02/11 + 5 corridos) cai em 10/11 em dias úteis', () => {
    // 02/11 é feriado: conta do próximo útil (03/11) e pula o fim de semana.
    expect(addBusinessDays('2026-11-02', 5)).toBe('2026-11-10');
  });

  it('o prazo atravessa o feriado do meio da semana', () => {
    expect(addBusinessDays('2026-11-18', 2)).toBe('2026-11-23');
    expect(addBusinessDays('2026-11-04', 0)).toBe('2026-11-04');
    expect(addBusinessDays('2026-11-07', 0)).toBe('2026-11-09');
  });

  it('recua dias úteis pulando fim de semana e feriado', () => {
    // 23/11 (segunda): a sexta 20/11 é feriado, então um útil antes é 19/11 e dois é 18/11.
    expect(subtractBusinessDays('2026-11-23', 1)).toBe('2026-11-19');
    expect(subtractBusinessDays('2026-11-23', 2)).toBe('2026-11-18');
    expect(subtractBusinessDays('2026-11-04', 0)).toBe('2026-11-04');
    // Sábado: zero dias recua para a sexta.
    expect(subtractBusinessDays('2026-11-07', 0)).toBe('2026-11-06');
  });

  it('atrasada vira à meia-noite de Brasília, não às 21h', () => {
    // 22h de 04/11 em Brasília já é 05/11 em UTC.
    const lateEvening = new Date('2026-11-05T01:00:00Z');
    expect(dayInSaoPaulo(lateEvening)).toBe('2026-11-04');
    expect(isOverdue('2026-11-04', lateEvening)).toBe(false);
    expect(isOverdue('2026-11-03', lateEvening)).toBe(true);
    expect(isOverdue(null, lateEvening)).toBe(false);
  });
});

describe('dias úteis entre duas datas', () => {
  it('conta os úteis depois de from, até to, sem fim de semana nem feriado', () => {
    // 30/10/2026 (sexta) a 04/11/2026: 02/11 é Finados.
    expect(businessDaysBetween('2026-10-30', '2026-11-04')).toBe(2);
    expect(businessDaysBetween('2026-11-04', '2026-11-04')).toBe(0);
    expect(businessDaysBetween('2026-11-05', '2026-11-04')).toBe(0);
  });
});

describe('datas de uma série mensal', () => {
  it('traz o fim de cada mês e termina na data pedida', () => {
    expect(monthEndDates('2026-09-25', '2026-12-09')).toEqual([
      '2026-09-30',
      '2026-10-31',
      '2026-11-30',
      '2026-12-09',
    ]);
  });

  it('no mesmo mês, só a data pedida; fim de mês exato não repete', () => {
    expect(monthEndDates('2026-12-01', '2026-12-09')).toEqual(['2026-12-09']);
    expect(monthEndDates('2026-11-10', '2026-11-30')).toEqual(['2026-11-30']);
  });

  it('respeita o fevereiro bissexto e a virada de ano', () => {
    expect(monthEndDates('2027-12-15', '2028-03-10')).toEqual([
      '2027-12-31',
      '2028-01-31',
      '2028-02-29',
      '2028-03-10',
    ]);
  });

  it('com mais datas do que o limite, ficam as mais recentes; sem intervalo, nada', () => {
    expect(monthEndDates('2025-01-10', '2026-12-09', 3)).toEqual([
      '2026-10-31',
      '2026-11-30',
      '2026-12-09',
    ]);
    expect(monthEndDates('2026-12-10', '2026-12-09')).toEqual([]);
  });
});
