import { describe, expect, it } from 'vitest';

import { isValidArea } from '@shared/domain/areas';

import { PENDENCY_KINDS } from '../../types/dataPendency.types';
import {
  pendenciesFromLoadReports,
  type LoadFinding,
  type SubjectResolver,
} from '../../utils/fromLoadReports';

const resolver: SubjectResolver = {
  instrumentByLegacyId: new Map([['cri', { id: 'i-cri', name: '09H00003977-' }]]),
  fundByCnpj: new Map([
    ['22922145000182', { id: 'f-multi', name: 'HIGH MULTIESTRATÉGIA FIF' }],
    ['66940344000199', { id: 'f-brave', name: 'FIDC HIGH BRAVE' }],
  ]),
  classByFundAndKey: new Map(),
  issuerByCnpj: new Map([['32402502000135', { id: 'e-1', name: null }]]),
};

const OPTIONS = { areaOf: () => 'backoffice', origin: 'carga inicial do cadastro (04/11/2026)' };

describe('pendências a partir dos relatórios das cargas', () => {
  it('cada achado vira um item com assunto, fundo, detalhe e área', () => {
    const findings: LoadFinding[] = [
      { kind: 'isin_suspeito_descartado', legacyId: 'cri', isin: 'BR0E33CTF018' },
      { kind: 'gestora_pelo_nome', fundCnpj: '22922145000182', managerCnpj: '45036300000169' },
      { kind: 'emissor_sem_nome', cnpj: '32402502000135', instrumentCount: 20 },
    ];
    const drafts = pendenciesFromLoadReports(findings, resolver, OPTIONS);
    expect(
      drafts.map((d) => [d.kind, d.subjectType, d.subjectId, d.subjectLabel, d.fundId]),
    ).toEqual([
      ['isin_suspeito_descartado', 'instrumento', 'i-cri', '09H00003977-', null],
      ['gestora_pelo_nome', 'fundo', 'f-multi', 'HIGH MULTIESTRATÉGIA FIF', 'f-multi'],
      ['emissor_sem_nome', 'emissor', 'e-1', '32.402.502/0001-35', null],
    ]);
    expect(drafts[1].details).toEqual({ gestora_cnpj: '45.036.300/0001-69' });
    expect(drafts.every((d) => d.area === 'backoffice' && d.origin === OPTIONS.origin)).toBe(true);
  });

  it('o mesmo achado duas vezes abre uma pendência só', () => {
    const finding: LoadFinding = { kind: 'fundo_sem_gestora', fundCnpj: '66940344000199' };
    expect(pendenciesFromLoadReports([finding, finding], resolver, OPTIONS)).toHaveLength(1);
  });

  it('achado sem a entidade no cadastro continua virando pendência, com o código como rótulo', () => {
    const [draft] = pendenciesFromLoadReports(
      [{ kind: 'cota_sem_cnpj', legacyId: 'desconhecido', name: 'BRL REFERENCIADO DI' }],
      resolver,
      OPTIONS,
    );
    expect(draft).toMatchObject({ subjectId: null, subjectLabel: 'BRL REFERENCIADO DI' });
  });

  it('a classe com ISIN de preenchimento guarda o período e a classe sugerida (FIDC HIGH BRAVE)', () => {
    const [draft] = pendenciesFromLoadReports(
      [
        {
          kind: 'classe_com_isin_de_preenchimento',
          fundCnpj: '66940344000199',
          from: '2026-05-29',
          to: '2026-07-08',
          suggestedClassKey: 'BR0SKGCTF003',
        },
      ],
      resolver,
      OPTIONS,
    );
    expect(draft).toMatchObject({
      subjectLabel: 'FIDC HIGH BRAVE',
      fundId: 'f-brave',
      details: { de: '2026-05-29', ate: '2026-07-08', classe_sugerida: 'BR0SKGCTF003' },
      dedupeKey: 'classe_com_isin_de_preenchimento|66940344000199|2026-05-29',
    });
  });

  it('a área vem de fora, por família', () => {
    const [draft] = pendenciesFromLoadReports(
      [{ kind: 'fundo_sem_gestora', fundCnpj: '66940344000199' }],
      resolver,
      { ...OPTIONS, areaOf: (family) => (family === 'cadastro' ? 'gestao' : 'backoffice') },
    );
    expect(draft.area).toBe('gestao');
  });
});

describe('catálogo de pendências', () => {
  it('todo tipo diz onde se resolve, e a área padrão existe no catálogo de áreas', () => {
    for (const spec of Object.values(PENDENCY_KINDS)) {
      expect(spec.resolvedAt.startsWith('/')).toBe(true);
    }
    expect(isValidArea('backoffice')).toBe(true);
  });
});
