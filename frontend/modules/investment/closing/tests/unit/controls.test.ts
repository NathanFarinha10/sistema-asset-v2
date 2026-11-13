import { describe, expect, it } from 'vitest';

import { dayResponseSchema } from '../../schemas/closing.schemas';
import { CONTROL_FUND_SUB_TABS, triggerLabel } from '../../utils/controls';

describe('controles no fechamento do dia', () => {
  it('diz como a avaliação foi disparada', () => {
    expect(triggerLabel('carteira_publicada')).toBe('automática, ao chegar a carteira');
    expect(triggerLabel('manual')).toBe('pelo botão Avaliar agora');
    expect(triggerLabel(null)).toBe('—');
  });

  it('cada controle abre a sub-aba certa da página do fundo', () => {
    expect(CONTROL_FUND_SUB_TABS).toEqual({
      enquadramento: 'enquadramento',
      liquidez: 'liquidez',
      risco: 'indicadores',
    });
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
