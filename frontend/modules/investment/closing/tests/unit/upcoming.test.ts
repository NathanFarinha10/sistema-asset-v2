import { describe, expect, it } from 'vitest';

import { upcomingResponseSchema } from '../../schemas/upcoming.schemas';
import { daysLabel, daysUntil, groupByDate } from '../../utils/upcomingView';

const payload = {
  eventos: {
    de: '2026-11-16',
    ate: '2026-12-16',
    fundos: [
      {
        id: 'a',
        data: '2026-11-30',
        titulo: 'Assembleia geral ordinária',
        categoria: 'assembleia',
        categoria_nome: 'Assembleia',
        fundo_id: 'f',
        fundo: 'FII HIGH',
        classe: null,
        atrasado: false,
      },
    ],
    ativos: [
      {
        chave: 'pagamento:1',
        data: '2026-11-25',
        tipo: 'rendimento',
        tipo_nome: 'Pagamento de rendimento',
        instrumento_id: null,
        ativo: 'TGAR11',
        fundos: [],
        valor_na_carteira: null,
        valor_por_unidade: 0.11,
      },
    ],
  },
};

describe('upcomingResponseSchema', () => {
  it('aceita o contrato com nulos', () => {
    expect(upcomingResponseSchema.parse(payload).eventos.ativos[0].valor_por_unidade).toBe(0.11);
  });

  it('rejeita data fora do formato', () => {
    const bad = structuredClone(payload);
    bad.eventos.fundos[0].data = '30/11/2026';
    expect(upcomingResponseSchema.safeParse(bad).success).toBe(false);
  });

  it('rejeita evento de fundo sem o indicador de atraso', () => {
    const rest = Object.fromEntries(
      Object.entries(payload.eventos.fundos[0]).filter(([key]) => key !== 'atrasado')
    );
    expect(
      upcomingResponseSchema.safeParse({ eventos: { ...payload.eventos, fundos: [rest] } }).success
    ).toBe(false);
  });

  it('rejeita resposta sem a lista de ativos', () => {
    const { fundos } = payload.eventos;
    expect(
      upcomingResponseSchema.safeParse({ eventos: { de: '2026-11-16', ate: '2026-12-16', fundos } })
        .success
    ).toBe(false);
  });
});

describe('daysUntil e daysLabel', () => {
  it('conta dias corridos, inclusive na virada de mês e ano', () => {
    expect(daysUntil('2026-11-16', '2026-11-16')).toBe(0);
    expect(daysUntil('2026-11-30', '2026-12-01')).toBe(1);
    expect(daysUntil('2026-12-30', '2027-01-04')).toBe(5);
    expect(daysUntil('2026-11-16', '2026-11-14')).toBe(-2);
  });

  it('escreve o rótulo', () => {
    expect(daysLabel(0)).toBe('hoje');
    expect(daysLabel(1)).toBe('amanhã');
    expect(daysLabel(5)).toBe('em 5 dias');
    expect(daysLabel(-2)).toBe('há 2 dias');
  });
});

describe('groupByDate', () => {
  it('agrupa por data em ordem crescente', () => {
    const groups = groupByDate([
      { data: '2026-11-25', n: 1 },
      { data: '2026-11-20', n: 2 },
      { data: '2026-11-25', n: 3 },
    ]);
    expect(groups.map((g) => g.date)).toEqual(['2026-11-20', '2026-11-25']);
    expect(groups[1].items.map((i) => i.n)).toEqual([1, 3]);
  });
});
