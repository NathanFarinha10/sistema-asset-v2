import { describe, expect, it } from 'vitest';

import type { PaymentsSeries, UploadAnalysis } from '../../schemas/upload.schemas';
import {
  blockerOf,
  coverageText,
  hasChanges,
  receiptGroups,
  reportOf,
  shortMonth,
  vintageGroups,
} from '../../utils/uploadView';

const series: PaymentsSeries = {
  versao: '1.0.0',
  veiculo: null,
  veiculos: ['FIDC X'],
  recebimentos: {
    pontos: [
      { mes: '2026-04', valor: 100, conhecido: true },
      { mes: '2026-05', valor: 0, conhecido: false },
    ],
    media: 100,
    media_sobre_meses: 1,
    total: 100,
  },
  rastro: {
    pontos: [{ mes: '2026-04', pago: 80, em_aberto: 20, pct_pago: 80, pct_em_aberto: 20 }],
  },
  cobertura: [],
};

const analysis = (over: Partial<UploadAnalysis> = {}): UploadAnalysis => ({
  arquivo: { nome: 'a.csv', sha256: 'x', tamanho_bytes: 1 },
  colunas: ['a'],
  campos: [],
  mapeamento: {},
  origem_do_mapeamento: 'sugerido',
  problema_no_mapeamento: null,
  plano: null,
  leitura: {
    recusa: null,
    data_base: '2026-05-31',
    totais: { linhas: 10, linhas_recusadas: 0, com_fato_novo: 4, sem_mudanca: null },
    achados: [{ codigo: 'x', linha: 3, mensagem: 'm' }],
  },
  ...over,
});

describe('Painel de CCIs › séries de pagamento', () => {
  it('rotula o mês curto e marca com asterisco o mês sem dado: lacuna não é zero', () => {
    expect(shortMonth('2026-05')).toBe('05/26');
    expect(receiptGroups(series).map((g) => g.label)).toEqual(['04/26', '05/26*']);
  });

  it('monta o rastro com o pago e o que segue em aberto', () => {
    expect(vintageGroups(series)[0].values).toEqual({ pago: 80, em_aberto: 20 });
  });

  it('descreve a cobertura com as lacunas', () => {
    const base = {
      veiculo: 'V',
      primeiro_mes: '2026-01',
      ultimo_mes: '2026-04',
      meses_com_dado: 3,
    };
    expect(coverageText({ ...base, meses_sem_dado: [] })).toBe('01/2026 a 04/2026, sem lacunas');
    expect(coverageText({ ...base, meses_sem_dado: ['2026-03'] })).toBe(
      '01/2026 a 04/2026, faltam 1 mês: 03/2026'
    );
  });
});

describe('Painel de CCIs › leitura do arquivo', () => {
  it('lê o bloco `leitura` ou `plano`, sem os totais zerados ou nulos', () => {
    const report = reportOf(analysis());
    expect(report?.totals.map((t) => t.key)).toEqual(['linhas', 'com_fato_novo']);
    expect(report?.findings[0]).toEqual({ code: 'x', line: 3, message: 'm' });
    expect(reportOf(analysis({ leitura: null, plano: null }))).toBeNull();
  });

  it('bloqueia a gravação por formato, mapeamento ou recusa', () => {
    expect(blockerOf(analysis())).toBeNull();
    expect(blockerOf(analysis({ problema_no_formato: 'sem formato' }))).toBe('sem formato');
    expect(blockerOf(analysis({ problema_no_mapeamento: 'falta coluna' }))).toBe('falta coluna');
    expect(
      blockerOf(
        analysis({
          leitura: {
            recusa: { codigo: 'r', mensagem: 'recusado' },
            data_base: null,
            totais: {},
            achados: [],
          },
        })
      )
    ).toBe('recusado');
  });

  it('só há o que gravar quando algum fato muda e nada bloqueia', () => {
    expect(hasChanges(analysis())).toBe(true);
    expect(hasChanges(analysis({ problema_no_mapeamento: 'x' }))).toBe(false);
    expect(
      hasChanges(
        analysis({
          leitura: { recusa: null, data_base: null, totais: { com_fato_novo: 0 }, achados: [] },
        })
      )
    ).toBe(false);
  });
});
