import { describe, expect, it } from 'vitest';

import {
  scenarioListSchema,
  simulationResultSchema,
  simulatorContextSchema,
} from '../../schemas/simulator.schemas';
import {
  buildScenarioBody,
  buildSimulationBody,
  coverageLabel,
  draftsFromScenario,
  emptyFlow,
  emptyOperation,
  horizonLabel,
  readNumber,
} from '../../utils/simulatorForm';

const context = {
  contexto: {
    fundo_id: 'f1',
    fundo: 'Fundo A',
    classe_id: 'c1',
    classe: 'Classe única',
    base: { carteira_id: 'p1', data: '2026-09-24', pl: 123.45, fonte: 'xml' },
    base_da_regra: 'classe',
    perfil: 'fii',
    ativos_da_carteira: [
      { instrumento_id: 'i1', nome: 'TGAR11', segmento: 'renda_variavel', valor: 100 },
    ],
    instrumentos: [{ id: 'i2', nome: 'CRI X', categoria: 'cri', segmento: 'credito_privado' }],
    segmentos: [{ id: 'credito_privado', nome: 'Crédito privado' }],
  },
};

const result = {
  simulacao: {
    versao: '1.1.0',
    base: { classe_id: 'c1', carteira_id: 'p1', data: '2026-09-24', pl: 1.0 },
    pl_antes: 1.0,
    pl_depois: 1.0,
    impacto_no_caixa: -1000000,
    veredito: { situacao: 'com_alertas', bloqueantes: 0, alertas: 1 },
    metricas: [{ rotulo: 'Caixa', unidade: 'pp', antes: 5.1, depois: 3.2 }],
    enquadramento: [
      {
        regra_id: 'r1',
        nome: 'Concentração',
        fonte: 'regulamento',
        fonte_nome: 'Regulamento',
        modelo: false,
        severidade: 'bloqueante',
        direcao: 'max',
        limite: 20,
        antes: 12.3,
        depois: 21.0,
        ok_antes: true,
        ok_depois: false,
        novo_rompimento: true,
        curada: false,
      },
    ],
    liquidez: {
      curva: [{ prazo_dias: 0, pct_antes: 10.0, pct_depois: 8.0 }],
      cobertura: {
        antes: { situacao: 'coberta', exigido: 1.0, liquidavel: 2.0, razao: 2.0 },
        depois: { situacao: 'insuficiente', exigido: 1.0, liquidavel: 0.5, razao: 0.5 },
      },
      nota: null,
    },
    risco: {
      hhi_emissor: { antes: 0.12, depois: 0.15 },
      stress: [
        {
          cenario_id: 's1',
          cenario: 'Choque de juros',
          antes: -100.0,
          depois: -150.0,
          antes_pct_pl: -1.0,
          depois_pct_pl: -1.5,
        },
      ],
      nota: null,
    },
    alertas: [{ id: 'a1', nivel: 'alerta', mensagem: 'Concentração acima do limite' }],
    avisos: [{ tipo: 'sem_emissor', texto: 'Sem emissor' }],
  },
};

describe('respostas do simulador', () => {
  it('lê o contexto da classe', () => {
    const parsed = simulatorContextSchema.parse(context);
    expect(parsed.contexto.ativos_da_carteira[0].valor).toBe(100);
    expect(parsed.contexto.segmentos[0].nome).toBe('Crédito privado');
  });

  it('aceita classe sem carteira-base', () => {
    const parsed = simulatorContextSchema.parse({
      contexto: { ...context.contexto, base: null },
    });
    expect(parsed.contexto.base).toBeNull();
  });

  it('lê o resultado completo', () => {
    const parsed = simulationResultSchema.parse(result).simulacao;
    expect(parsed.veredito.situacao).toBe('com_alertas');
    expect(parsed.enquadramento[0].novo_rompimento).toBe(true);
    expect(parsed.liquidez.cobertura?.depois.situacao).toBe('insuficiente');
  });

  it('aceita cobertura nula com nota, stress vazio e HHI nulo', () => {
    const sparse = {
      simulacao: {
        ...result.simulacao,
        liquidez: { curva: [], cobertura: null, nota: 'Sem passivo cadastrado' },
        risco: { hhi_emissor: null, stress: [], nota: 'Sem cenário' },
      },
    };
    const parsed = simulationResultSchema.parse(sparse).simulacao;
    expect(parsed.liquidez.cobertura).toBeNull();
    expect(parsed.liquidez.nota).toBe('Sem passivo cadastrado');
    expect(parsed.risco.hhi_emissor).toBeNull();
    expect(parsed.risco.nota).toBe('Sem cenário');
  });

  it('aceita antes e depois nulos no enquadramento e razão nula', () => {
    const [rule] = result.simulacao.enquadramento;
    const parsed = simulationResultSchema.parse({
      simulacao: {
        ...result.simulacao,
        enquadramento: [{ ...rule, antes: null, depois: null, ok_antes: null, ok_depois: null }],
        liquidez: {
          ...result.simulacao.liquidez,
          cobertura: {
            antes: { situacao: 'nao_avaliada', exigido: null, liquidavel: null, razao: null },
            depois: { situacao: 'nao_avaliada', exigido: null, liquidavel: null, razao: null },
          },
        },
      },
    }).simulacao;
    expect(parsed.enquadramento[0].antes).toBeNull();
    expect(parsed.liquidez.cobertura?.antes.razao).toBeNull();
  });

  it('recusa veredito desconhecido', () => {
    const verdict = { situacao: 'talvez', bloqueantes: 0, alertas: 0 };
    const broken = { simulacao: { ...result.simulacao, veredito: verdict } };
    expect(simulationResultSchema.safeParse(broken).success).toBe(false);
  });

  it('lê a lista de cenários, com campos opcionais ausentes', () => {
    const parsed = scenarioListSchema.parse({
      cenarios: [
        {
          id: 'x1',
          nome: 'Resgate de novembro',
          nota: null,
          fundo_id: 'f1',
          fundo: 'Fundo A',
          classe_id: 'c1',
          classe: 'Classe única',
          operacoes: [{ lado: 'venda', instrumento_id: 'i1', valor: 1000 }],
          fluxos: [{ tipo: 'resgate', valor: 500000, data: '2026-11-20' }],
          criado_por: 'Fulano',
          criado_em: '2026-11-15T12:00:00.000Z',
          atualizado_por: null,
          atualizado_em: null,
        },
      ],
    }).cenarios;
    expect(parsed[0].operacoes[0].descricao).toBeNull();
    expect(parsed[0].operacoes[0].valor).toBe(1000);
  });
});

describe('números digitados', () => {
  it('aceita vírgula decimal e ponto de milhar', () => {
    expect(readNumber('1.500.000,25')).toEqual({ value: 1_500_000.25, invalid: false });
    expect(readNumber('12,5')).toEqual({ value: 12.5, invalid: false });
    expect(readNumber('2.000.000')).toEqual({ value: 2_000_000, invalid: false });
  });

  it('vazio é nulo e texto solto é inválido', () => {
    expect(readNumber('  ')).toEqual({ value: null, invalid: false });
    expect(readNumber('abc')).toEqual({ value: null, invalid: true });
  });
});

describe('corpo montado a partir do formulário', () => {
  const sale = {
    ...emptyOperation(),
    side: 'venda' as const,
    instrumentId: 'i1',
    amount: '1.000,50',
  };

  it('monta a venda com valor em vírgula decimal', () => {
    const built = buildSimulationBody({
      classId: 'c1',
      asOf: null,
      operations: [sale],
      flows: [],
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.data).toBeNull();
    expect(built.data.operacoes[0]).toMatchObject({
      lado: 'venda',
      instrumento_id: 'i1',
      descricao: null,
      valor: 1000.5,
      quantidade: null,
    });
  });

  it('monta a compra de ativo livre com todos os campos', () => {
    const free = {
      ...emptyOperation(),
      free: true,
      description: 'CRI novo',
      segment: 'credito_privado',
      issuerCnpj: '12.345.678/0001-90',
      indexer: 'CDI+',
      rate: '2,5',
      maturity: '2030-01-15',
      liquidityDays: '30',
      quantity: '10',
      price: '1.000',
    };
    const built = buildSimulationBody({
      classId: 'c1',
      asOf: '2026-09-24',
      operations: [free],
      flows: [{ ...emptyFlow(), amount: '500.000', date: '2026-11-20' }],
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.data).toBe('2026-09-24');
    expect(built.data.operacoes[0]).toMatchObject({
      lado: 'compra',
      instrumento_id: null,
      descricao: 'CRI novo',
      segmento: 'credito_privado',
      emissor_cnpj: '12345678000190',
      taxa: 2.5,
      prazo_liquidez_dias: 30,
      valor: null,
      quantidade: 10,
      preco: 1000,
    });
    expect(built.data.fluxos[0]).toEqual({ tipo: 'resgate', valor: 500000, data: '2026-11-20' });
  });

  it('ignora o ativo do cadastro quando a compra é livre e vice-versa', () => {
    const mixed = {
      ...emptyOperation(),
      instrumentId: 'i2',
      description: 'sobra',
      segment: 'caixa',
      amount: '10',
    };
    const built = buildSimulationBody({
      classId: 'c1',
      asOf: null,
      operations: [mixed],
      flows: [],
    });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.operacoes[0]).toMatchObject({
      instrumento_id: 'i2',
      descricao: null,
      segmento: null,
    });
  });

  it('recusa venda sem ativo, apontando a linha', () => {
    const built = buildSimulationBody({
      classId: 'c1',
      asOf: null,
      operations: [{ ...sale, instrumentId: '' }],
      flows: [],
    });
    expect(built).toEqual({
      ok: false,
      error: 'Operação 1: Escolha o ativo da carteira a vender',
    });
  });

  it('recusa compra sem valor e sem quantidade e preço', () => {
    const built = buildSimulationBody({
      classId: 'c1',
      asOf: null,
      operations: [{ ...emptyOperation(), instrumentId: 'i2' }],
      flows: [],
    });
    expect(built).toEqual({
      ok: false,
      error: 'Operação 1: Informe o valor, ou a quantidade e o preço',
    });
  });

  it('recusa número que não é número; fluxo sem data vai como nulo', () => {
    const bad = buildSimulationBody({
      classId: 'c1',
      asOf: null,
      operations: [{ ...sale, amount: '12 mil' }],
      flows: [],
    });
    expect(bad).toEqual({ ok: false, error: 'Operação 1: o valor não é um número' });

    const noDate = buildSimulationBody({
      classId: 'c1',
      asOf: null,
      operations: [],
      flows: [{ ...emptyFlow(), amount: '100' }],
    });
    expect(noDate.ok && noDate.data.fluxos[0].data).toBeNull();
  });

  it('exige ao menos uma operação ou um fluxo', () => {
    const built = buildSimulationBody({ classId: 'c1', asOf: null, operations: [], flows: [] });
    expect(built).toEqual({ ok: false, error: 'Inclua ao menos uma operação ou um fluxo' });
  });

  it('o cenário leva nome e nota, e valida o tamanho do nome', () => {
    const base = { classId: 'c1', operations: [sale], flows: [] };
    const ok = buildScenarioBody({ ...base, name: '  Venda de TGAR11  ', note: '' });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.data.nome).toBe('Venda de TGAR11');
      expect(ok.data.nota).toBeNull();
    }
    const short = buildScenarioBody({ ...base, name: 'ab', note: '' });
    expect(short.ok).toBe(false);
    const longNote = buildScenarioBody({ ...base, name: 'Cenário', note: 'x'.repeat(501) });
    expect(longNote.ok).toBe(false);
  });

  it('um cenário salvo volta ao formulário e gera o mesmo corpo', () => {
    const [scenario] = scenarioListSchema.parse({
      cenarios: [
        {
          id: 'x1',
          nome: 'Teste',
          fundo_id: 'f1',
          fundo: 'Fundo A',
          classe_id: 'c1',
          classe: 'Classe única',
          operacoes: [
            {
              lado: 'compra',
              instrumento_id: null,
              descricao: 'CRI',
              segmento: 'credito_privado',
              valor: 1500.5,
            },
          ],
          fluxos: [{ tipo: 'captacao', valor: 1000, data: '2026-12-01' }],
          criado_em: '2026-11-15T12:00:00.000Z',
        },
      ],
    }).cenarios;
    const drafts = draftsFromScenario(scenario);
    expect(drafts.operations[0].free).toBe(true);
    expect(drafts.operations[0].amount).toBe('1500,5');
    const built = buildSimulationBody({
      classId: 'c1',
      asOf: null,
      operations: drafts.operations,
      flows: drafts.flows,
    });
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.data.operacoes[0].valor).toBe(1500.5);
      expect(built.data.fluxos[0].tipo).toBe('captacao');
    }
  });
});

describe('rótulos', () => {
  it('a situação da cobertura tem rótulo e cai num texto legível', () => {
    expect(coverageLabel('coberta')).toBe('Coberta');
    expect(coverageLabel('nao_avaliada')).toBe('Não avaliada');
    expect(coverageLabel('parcial_incerta')).toBe('Parcial incerta');
    expect(coverageLabel('')).toBe('Não informada');
  });

  it('o prazo zero é à vista', () => {
    expect(horizonLabel(0)).toBe('À vista');
    expect(horizonLabel(1)).toBe('1 dia');
    expect(horizonLabel(30)).toBe('30 dias');
  });
});
