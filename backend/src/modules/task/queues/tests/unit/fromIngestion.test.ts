import { describe, expect, it } from 'vitest';

import { pendenciesFromIngestion, type IngestionFindingInput } from '../../utils/fromIngestion';

const OPTIONS = { areaOf: () => 'backoffice', origin: 'ingestão do XML ANBIMA' };

const file = (n: number) => ({ id: `file-${n}`, sha256: `sha-${n}`, name: `XM ${n}.xml` });
const position = (n: number) => ({
  id: `pos-${n}`,
  fundId: 'f-xm',
  fundCnpj: '43049803000143',
  positionDate: `2026-09-0${n}`,
  fundLabel: 'XEQUE-MATE FIMM',
});

describe('pendências a partir da ingestão', () => {
  it('o mesmo papel sem cadastro em vários arquivos abre uma pendência só, com a lista de arquivos', () => {
    const inputs: IngestionFindingInput[] = [1, 2, 3].map((n) => ({
      file: file(n),
      position: position(n),
      finding: {
        code: 'linha_sem_par',
        severity: 'aviso',
        path: 'fundo[1]/linha[4]',
        message: '"VALE3" não casou com nenhum instrumento do cadastro.',
        details: { identificadores: ['ticker:VALE3'] },
      },
    }));
    const drafts = pendenciesFromIngestion(inputs, OPTIONS);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      kind: 'linha_sem_par',
      subjectType: 'carteira',
      area: 'backoffice',
      details: {
        identificadores: ['ticker:VALE3'],
        arquivos: ['XM 1.xml', 'XM 2.xml', 'XM 3.xml'],
      },
    });
  });

  it('campo fora do leiaute é uma pendência por caminho, não por linha nem por arquivo', () => {
    const inputs: IngestionFindingInput[] = [
      { path: 'fundo[1]/acoes[3]/novocampo', n: 1 },
      { path: 'fundo[1]/acoes[9]/novocampo', n: 2 },
      { path: 'fundo[1]/titprivado[1]/outrocampo', n: 2 },
    ].map(({ path, n }) => ({
      file: file(n),
      position: position(n),
      finding: { code: 'campo_desconhecido', severity: 'aviso', path, message: 'Campo novo.' },
    }));
    const drafts = pendenciesFromIngestion(inputs, OPTIONS);
    expect(drafts.map((d) => d.dedupeKey)).toEqual([
      'leiaute_a_atualizar|campo_desconhecido|acoes/novocampo',
      'leiaute_a_atualizar|campo_desconhecido|titprivado/outrocampo',
    ]);
  });

  it('arquivo recusado é pendência do arquivo; erro de leitura é da carteira daquele dia', () => {
    const drafts = pendenciesFromIngestion(
      [
        {
          file: file(1),
          refused: true,
          finding: {
            code: 'leiaute_desconhecido',
            severity: 'erro',
            path: '/',
            message: 'Raiz desconhecida.',
          },
        },
        {
          file: file(2),
          position: position(2),
          finding: {
            code: 'bloco_sem_leitor',
            severity: 'erro',
            path: 'fundo[1]/swap[1]',
            message: 'Swap.',
          },
        },
      ],
      OPTIONS,
    );
    expect(drafts.map((d) => [d.kind, d.subjectType, d.subjectLabel])).toEqual([
      ['arquivo_recusado', 'arquivo', 'XM 1.xml'],
      ['leitura_com_erro', 'carteira', 'XEQUE-MATE FIMM · 2026-09-02'],
    ]);
  });

  it('classe sem casamento agrupa por fundo e ISIN do header (BRAVE fora da decisão)', () => {
    const brave = {
      ...position(1),
      fundId: 'f-brave',
      fundCnpj: '66940344000199',
      fundLabel: 'FIDC HIGH BRAVE',
    };
    const finding = {
      code: 'classe_nao_casada',
      severity: 'erro' as const,
      path: 'fundo[1]/header/isin',
      message: 'ISIN de preenchimento.',
      value: 'BR0000000000',
    };
    const drafts = pendenciesFromIngestion(
      [
        { file: file(1), position: brave, finding },
        { file: file(2), position: { ...brave, positionDate: '2026-09-02' }, finding },
      ],
      OPTIONS,
    );
    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      kind: 'classe_nao_casada',
      subjectId: 'f-brave',
      dedupeKey: 'classe_nao_casada|66940344000199|BR0000000000',
    });
  });
});
