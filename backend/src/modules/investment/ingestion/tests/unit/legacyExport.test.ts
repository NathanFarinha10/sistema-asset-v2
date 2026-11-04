import { describe, expect, it } from 'vitest';

import { buildLegacyDraft, resolveLegacyClass } from '../../utils/legacy/legacyDraft';
import { parseLegacyExport, type LegacyPortfolio } from '../../utils/legacy/legacyExport';
import type { RegistrySnapshot } from '../../utils/positionDraft';

const FII_HIGH = '41778415000178';
const header = {
  tipo: 'cabecalho',
  formato: 'sistema-asset.carteiras',
  versao: 1,
  gerado_em: '2026-11-04T18:32:51.322Z',
  fundo_cnpj: FII_HIGH,
  decimais: 'texto',
};

/** Uma carteira no formato da exportação (casos reais do pacote, encurtados). */
const portfolio = (over: Partial<LegacyPortfolio> = {}): LegacyPortfolio => ({
  tipo: 'carteira',
  id_sistema_anterior: 'd60fbff5-2c7b-4694-b4b6-d558554fb035',
  fundo_cnpj: FII_HIGH,
  classe_chave: 'BR0E33CTF018',
  classe_chave_provisoria: false,
  isin_header: 'BR0E33CTF018',
  data: '2022-11-04',
  origem: 'memoria',
  arquivo_fonte: 'Memória de Cálculo FII HIGH.xlsb',
  gerador: 'Sistema Asset · memória de cálculo',
  importada_em: '2026-09-28T19:36:11.825Z',
  alterada_em: '2026-09-28T19:36:11.825Z',
  importada_por: { id: 'u-1', nome: 'Nathan Farinha' },
  substituida_inferido: false,
  na_borda_entre_origens: false,
  conciliada: true,
  validada: null,
  manual: null,
  header: {
    nome_no_arquivo: 'FII HIGH SUB',
    tipo_fundo: '1353',
    administrador: { nome: 'VORTX DTVM LTDA', cnpj: '22610500000188' },
    gestor: { nome: 'HIGH ASSET', cnpj: '45036300000169' },
    custodiante: null,
    cota: '100',
    quantidade_cotas: '4300',
    pl: '430000',
    ativos: '4300000',
    a_receber: '0',
    a_pagar: '3870000',
    despesas: null,
  },
  linhas: [
    {
      ordem: 0,
      bloco: 'caixa',
      segmento: 'caixa',
      codigo: null,
      isin: null,
      descricao: 'Caixa',
      emissor: null,
      indexador: null,
      vencimento: null,
      quantidade: null,
      pu: null,
      valor: '4300000',
      operacao: 'C',
      nocional: '4300000',
      pdd_pct: null,
      nivel_risco: null,
      raw: { linha: 'caixa', origem: 'memoria', nome_memoria: 'Caixa' },
    },
  ],
  provisoes: [],
  ...over,
});

const file = (...portfolios: unknown[]) =>
  [JSON.stringify(header), ...portfolios.map((p) => JSON.stringify(p))].join('\n');

const registry: RegistrySnapshot = {
  fundsByCnpj: new Map([
    [
      FII_HIGH,
      {
        fundId: 'f-high',
        classes: [
          { classId: 'c-sub', isins: ['BR0E33CTF018'] },
          { classId: 'c-mz', isins: ['BR0E33CTF067'] },
          { classId: 'c-senior-v', isins: [], provisionalKeys: ['MEMORIA-SENIOR-V'] },
        ],
      },
    ],
    ['22922145000182', { fundId: 'f-multi', classes: [{ classId: 'c-multi', isins: [] }] }],
  ]),
  correspondence: {
    owners: new Map([
      ['rotulo_fonte|memoria_de_calculo|cri hgi', 'i-cri'],
      ['cetip|22G0893940', 'i-cri'],
    ]),
    isinsOf: new Map(),
  },
  houseClassIsins: new Set(['BR0E33CTF018', 'BR0E33CTF067']),
};

describe('exportação do sistema anterior (sistema-asset.carteiras v1)', () => {
  it('lê o cabeçalho e as carteiras, com decimais em texto', () => {
    const result = parseLegacyExport(file(portfolio()));
    expect(result).toMatchObject({ status: 'lido', fundCnpj: FII_HIGH, findings: [] });
    expect(result.status === 'lido' && result.portfolios[0].header.pl).toBe('430000');
  });

  it('formato ou versão desconhecidos recusam o arquivo', () => {
    const other = JSON.stringify({ ...header, versao: 2 });
    expect(parseLegacyExport(other)).toMatchObject({
      status: 'recusado',
      findings: [{ code: 'leiaute_desconhecido' }],
    });
  });

  it('carteira inválida vira achado e as outras entram', () => {
    const broken = { ...portfolio(), header: { ...portfolio().header, pl: 'quarenta' } };
    const result = parseLegacyExport(file(portfolio(), broken));
    expect(result.status === 'lido' && result.portfolios).toHaveLength(1);
    expect(result.status === 'lido' && result.findings[0]).toMatchObject({
      severity: 'erro',
      path: 'linha[3]',
    });
  });

  it('aceita o que a exportação real traz: PU em notação científica e validação com id e nome', () => {
    const option = {
      ...portfolio().linhas[0],
      bloco: 'opcoes',
      codigo: 'BEEFU521',
      pu: '2e-8',
      valor: '0',
      raw: {},
    };
    const result = parseLegacyExport(
      file(
        portfolio({
          linhas: [option],
          validada: { por: { id: 'u-1', nome: 'Nathan Farinha' }, em: '2026-08-28T14:24:00.472Z' },
        }),
      ),
    );
    expect(result).toMatchObject({ status: 'lido', findings: [] });
  });

  it('carteira de outro fundo no arquivo é achado, não mistura', () => {
    const result = parseLegacyExport(file(portfolio({ fundo_cnpj: '22922145000182' })));
    expect(result.status === 'lido' && result.findings).toHaveLength(1);
  });
});

describe('classe da carteira reconstruída', () => {
  const classes = registry.fundsByCnpj.get(FII_HIGH)?.classes ?? [];

  it('pelo ISIN, pela chave provisória ou pela classe única do fundo', () => {
    expect(resolveLegacyClass(portfolio(), classes).classId).toBe('c-sub');
    expect(
      resolveLegacyClass(
        portfolio({ classe_chave: 'MEMORIA-SENIOR-V', classe_chave_provisoria: true }),
        classes,
      ),
    ).toMatchObject({ classId: 'c-senior-v', match: 'chave_provisoria' });
    expect(
      resolveLegacyClass(
        portfolio({ fundo_cnpj: '22922145000182', classe_chave: '' }),
        registry.fundsByCnpj.get('22922145000182')?.classes ?? [],
      ),
    ).toMatchObject({ classId: 'c-multi', match: 'classe_unica' });
  });

  it('sem classe no fundo de várias classes, não escolhe', () => {
    expect(resolveLegacyClass(portfolio({ classe_chave: '' }), classes)).toMatchObject({
      classId: null,
      match: 'sem_isin',
    });
  });
});

describe('carteira reconstruída', () => {
  it('memória entra na série da memória, marcada como reconstrução, sabida desde a importação', () => {
    const draft = buildLegacyDraft(portfolio(), registry, 1);
    expect(draft).toMatchObject({
      classId: 'c-sub',
      status: 'publicada',
      reconciled: true,
      provenance: {
        source: 'memoria_de_calculo',
        reconstruction: true,
        legacyId: 'd60fbff5-2c7b-4694-b4b6-d558554fb035',
        knownFrom: new Date('2026-09-28T19:36:11.825Z'),
      },
    });
    // Na memória, só cota × quantidade, como alerta (a conferência entre abas não se refaz).
    expect(draft.checks.map((c) => [c.id, c.severity])).toEqual([['pl_cota', 'aviso']]);
  });

  it('a linha de memória casa pelo nome na planilha; a compromissada genérica é caixa', () => {
    const line = (nome: string, ordem: number) => ({
      ...portfolio().linhas[0],
      ordem,
      bloco: 'titprivado',
      descricao: nome,
      valor: '100',
      nocional: '100',
      raw: { linha: 'ativo', origem: 'memoria', nome_memoria: nome },
    });
    const draft = buildLegacyDraft(
      portfolio({
        linhas: [line('CRI HGI', 0), line('Operação Compromissada', 1), line('Outro', 2)],
      }),
      registry,
      1,
    );
    expect(draft.lines.map((l) => l.instrumentId)).toEqual(['i-cri', null, null]);
    expect(draft.issues).toEqual([
      expect.objectContaining({ kind: 'linha_sem_par', description: 'Outro' }),
    ]);
  });

  it('XML da MZ: linha com o ISIN da SUB é participação intra-fundo', () => {
    const draft = buildLegacyDraft(
      portfolio({
        origem: 'xml',
        classe_chave: 'BR0E33CTF067',
        isin_header: 'BR0E33CTF067',
        linhas: [
          {
            ...portfolio().linhas[0],
            bloco: 'titprivado',
            codigo: '09H00003977-',
            isin: 'BR0E33CTF018',
            descricao: '09H00003977-',
            valor: '90896526.23',
            nocional: '90896526.23',
            raw: { isin: 'BR0E33CTF018', codativo: '09H00003977-', valorfindisp: 90896526.23 },
          },
        ],
      }),
      registry,
      1,
    );
    expect(draft.provenance?.source).toBe('xml_anbima');
    expect(draft.lines[0]).toMatchObject({
      exposure: 'participacao_intra_fundo',
      fields: { isin: 'BR0E33CTF018', valorfindisp: '90896526.23' },
    });
  });
});
