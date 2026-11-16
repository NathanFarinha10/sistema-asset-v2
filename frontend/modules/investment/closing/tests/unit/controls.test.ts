import { describe, expect, it } from 'vitest';

import { dayResponseSchema, type DayView } from '../../schemas/closing.schemas';
import { complianceLabel, complianceOf } from '../../utils/compliance';

const controls = (
  situacao: 'em_dia' | 'defasado' | 'nunca',
  open: number,
  blocking: number
): DayView['controles'] => ({
  resumo: {
    fundos: 1,
    em_dia: 1,
    defasados: 0,
    nunca_avaliados: 0,
    rompimentos_abertos: open,
    sob_pressao: 0,
  },
  fundos: [
    {
      fundo_id: 'f1',
      fundo_nome: 'FII X',
      ultima_carteira: '2026-09-24',
      controles: [
        {
          controle: 'enquadramento',
          controle_nome: 'Enquadramento',
          situacao,
          situacao_nome: '',
          carteira_lida: '2026-09-24',
          avaliado_em: null,
          disparo: null,
        },
      ],
      rompimentos_abertos: open,
      rompimentos_bloqueantes: blocking,
      sob_pressao: false,
    },
  ],
});

describe('enquadramento nas carteiras do dia', () => {
  it('lê a última avaliação do fundo, com a carteira lida', () => {
    expect(complianceOf(controls('em_dia', 0, 0), 'f1')).toEqual({
      kind: 'enquadrado',
      baseDate: '2026-09-24',
    });
    const broken = complianceOf(controls('defasado', 2, 1), 'f1');
    expect(complianceLabel(broken)).toBe('Desenquadrado · 2 rompimentos');
    expect(complianceLabel(complianceOf(controls('em_dia', 1, 0), 'f1'))).toBe(
      'Com alerta · 1 rompimento'
    );
  });

  it('sem avaliação ou sem o fundo: não avaliado', () => {
    expect(complianceOf(controls('nunca', 0, 0), 'f1')).toEqual({ kind: 'nao_avaliado' });
    expect(complianceOf(controls('em_dia', 0, 0), 'outro')).toEqual({ kind: 'nao_avaliado' });
    expect(complianceOf(null, 'f1')).toEqual({ kind: 'nao_avaliado' });
  });

  it('a resposta sem controles (API antiga) continua válida', () => {
    const parsed = dayResponseSchema.parse({
      dia: {
        data: '2026-09-24',
        ultima_data_sistema: null,
        versao: '1.0.0',
        total: 0,
        pendentes: 0,
        por_situacao: { ausente: 0, divergente: 0, a_validar: 0, validada: 0 },
        pl_recebido: 0,
        classes: [],
        livros: [],
        liquidacoes: [],
        metricas: [],
      },
    });
    expect(parsed.dia.controles).toBeNull();
  });
});
