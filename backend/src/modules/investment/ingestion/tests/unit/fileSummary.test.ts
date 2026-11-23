import { describe, expect, it } from 'vitest';

import { matchesSearch, summarizeFile, type FileForSummary } from '../../utils/fileSummary';

const position = (overrides: Partial<FileForSummary['runs'][number]['positions'][number]>) => ({
  fundCnpj: '41778415000178',
  fileFundName: 'FII HIGH SUB',
  positionDate: new Date('2026-05-04T00:00:00Z'),
  status: 'publicada',
  reconciled: true,
  findings: [],
  ...overrides,
});

describe('resumo de um arquivo recebido', () => {
  it('conta carteiras, pendentes, não conciliadas e achados da última execução', () => {
    const file: FileForSummary = {
      originalName: 'FD41778415000178_20260504_PosicaoFundo_5520.xml',
      runs: [
        {
          status: 'DONE',
          findings: [{ code: 'sem_header' }],
          positions: [
            position({ reconciled: false, findings: [{ code: 'linha_sem_par' }] }),
            position({
              status: 'pendente',
              positionDate: new Date('2026-05-05T00:00:00Z'),
              fundCnpj: '66940344000199',
              fileFundName: 'FIDC HIGH',
            }),
          ],
        },
      ],
    };
    expect(summarizeFile(file)).toEqual({
      positions: 2,
      pending: 1,
      unreconciled: 1,
      findings: 2,
      hasReadErrors: false,
      hasCheckWarnings: false,
      funds: [
        { cnpj: '41778415000178', name: 'FII HIGH SUB' },
        { cnpj: '66940344000199', name: 'FIDC HIGH' },
      ],
      firstDate: '2026-05-04',
      lastDate: '2026-05-05',
      refused: false,
      filters: ['com_pendente', 'com_achado', 'nao_concilia'],
    });
  });

  it('execução recusada ou com falha entra no filtro de recusados', () => {
    const summary = summarizeFile({
      originalName: 'x.xml',
      runs: [{ status: 'REFUSED', findings: [{ code: 'leiaute_desconhecido' }], positions: [] }],
    });
    expect(summary.filters).toEqual(['com_achado', 'recusado']);
  });

  it('distingue erro de leitura e aviso de valores no histórico de arquivos', () => {
    const summary = summarizeFile({
      originalName: 'x.xml',
      runs: [
        {
          status: 'DONE',
          findings: [{ code: 'sem_header', severity: 'erro' }],
          positions: [position({ checks: [{ severity: 'aviso', ok: false }] })],
        },
      ],
    });
    expect(summary).toMatchObject({ hasReadErrors: true, hasCheckWarnings: true });
  });

  it('busca pelo nome do arquivo, pelo CNPJ (com ou sem pontuação) e pelo nome do fundo sem acento', () => {
    const file: FileForSummary = {
      originalName: 'DAMA FII - 24 08 2026.xml',
      runs: [
        {
          status: 'DONE',
          findings: [],
          positions: [position({ fileFundName: 'FUNDO IMOBILIÁRIO' })],
        },
      ],
    };
    expect(matchesSearch(file, 'dama')).toBe(true);
    expect(matchesSearch(file, '41.778.415')).toBe(true);
    expect(matchesSearch(file, 'imobiliario')).toBe(true);
    expect(matchesSearch(file, 'xeque')).toBe(false);
    expect(matchesSearch(file, undefined)).toBe(true);
  });
});
