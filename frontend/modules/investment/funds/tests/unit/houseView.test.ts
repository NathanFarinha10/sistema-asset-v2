import { describe, expect, it } from 'vitest';

import type { HouseOverview } from '../../schemas/house.schemas';
import { businessDays, houseCsv, houseSummary, signedPct } from '../../utils/houseView';

describe('Visão da gestora', () => {
  it('o CSV traz a data, o motor e cada carteira, com decimal em vírgula', () => {
    const csv = houseCsv({
      data: '2026-09-28',
      versao: '1.0.0',
      conhecido_em: '2026-11-09T12:00:00.000Z',
      carteiras: [
        {
          fundo_id: 'f',
          fundo_nome: 'FII HIGH; série',
          classe_id: 'c',
          classe_nome: 'Senior V',
          data: '2026-09-23',
          fonte: 'memoria_de_calculo',
          pl: 77186011.54,
          dias_uteis: 3,
          parada: false,
          gestora: 'HIGH ASSET',
        },
      ],
    } as HouseOverview);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('2026-09-28');
    expect(lines[2]).toBe(
      '"FII HIGH; série";Senior V;HIGH ASSET;2026-09-23;Memória de cálculo;77186011,54;3'
    );
  });

  it('percentual em pontos com sinal, e dia útil no singular', () => {
    expect(signedPct(-0.686)).toBe('−0,7%');
    expect(signedPct(7.1)).toBe('+7,1%');
    expect(signedPct(null)).toBe('—');
    expect(businessDays(1)).toBe('1 dia útil');
    expect(businessDays(3)).toBe('3 dias úteis');
  });

  it('o resumo do topo junta o AUM e o dia da operação numa frase', () => {
    const house = {
      data: '2026-11-16',
      janela: { de: '2026-07-03', ate: '2026-09-28' },
      aum_bruto: 1_234_000_000,
      fundos: 10,
      comparacao: { fim_do_ano: { variacao_pct: 5.24 } },
    } as HouseOverview;
    expect(houseSummary(house, null)).toBe(
      'AUM bruto de R$ 1,23 bi em 10 fundos (+5,2% no ano), com a última carteira de 28/09/2026.'
    );
    const text = houseSummary(house, {
      data: '2026-11-16',
      total: 16,
      por_situacao: { ausente: 10, divergente: 1, a_validar: 0, validada: 5 },
      controles: { resumo: { rompimentos_abertos: 1, sob_pressao: 2 } },
    });
    expect(text).toContain(
      'Em 16/11/2026, 5 carteiras validadas de 16; 11 pendentes (10 ausentes, 1 divergente).'
    );
    expect(text).toContain(
      '1 rompimento de enquadramento aberto e 2 fundos sob pressão de liquidez.'
    );
  });
});
