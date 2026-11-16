import { describe, expect, it } from 'vitest';

import { filesToRelink, identifierKey } from '../../utils/relink';

const unmatched = (identificadores: string[]) => ({
  code: 'linha_sem_par',
  severity: 'aviso',
  path: 'fundo[1]/linha[3]',
  message: 'sem par',
  details: { identificadores },
});

describe('arquivos a reler quando o cadastro ganha identificadores', () => {
  it('relê só os XML cuja última execução deixou aquele papel sem par', () => {
    const files = [
      { fileId: 'a', source: 'xml_anbima', findings: [unmatched(['cetip:22G0893940'])] },
      { fileId: 'b', source: 'xml_anbima', findings: [unmatched(['isin:BROUTRO00001'])] },
      { fileId: 'c', source: 'sistema_anterior', findings: [unmatched(['cetip:22G0893940'])] },
      {
        fileId: 'd',
        source: 'xml_anbima',
        findings: [
          { code: 'linha_em_conflito', details: { identificadores: ['cetip:22G0893940'] } },
        ],
      },
    ];
    expect(filesToRelink(files, ['cetip:22g0893940'])).toEqual(['a']);
  });

  it('o rótulo compara sem acento, caixa ou espaço sobrando', () => {
    expect(identifierKey('rotulo_fonte:Debênture  XPTO')).toBe(
      identifierKey('rotulo_fonte:DEBENTURE XPTO'),
    );
    expect(identifierKey('isin:brimwlcricw3')).toBe('isin:BRIMWLCRICW3');
  });

  it('sem identificador novo, nada a reler', () => {
    expect(filesToRelink([{ fileId: 'a', source: 'xml_anbima', findings: [] }], [])).toEqual([]);
  });
});
