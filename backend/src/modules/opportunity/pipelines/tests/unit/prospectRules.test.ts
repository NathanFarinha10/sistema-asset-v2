import { describe, expect, it } from 'vitest';

import {
  applyDetails,
  ASSET_CLASSES,
  CLASS_SPECS,
  currentOpinions,
  planOpinion,
  planProspectMove,
  PROSPECT_STAGES,
  prospectBoard,
  prospectCriteria,
  readDetails,
  type ProspectFacts,
} from '../../utils/prospectRules';

const NOW = new Date('2026-12-08T12:00:00Z');

const creditReady: ProspectFacts = {
  opinionStages: ['analise', 'due_diligence', 'analise_final'],
  counterpartyName: 'Securitizadora X',
  amount: 10_000_000,
  code: 'CRI24A0001',
  indexer: 'IPCA',
  rate: 7.5,
  maturityDate: '2030-12-15',
  recommendation: null,
};

describe('o fluxo único de Novos Ativos', () => {
  it('toda classe passa por Originação, Análise do Ativo e Viabilidade, Due Diligence, Análise Final e Conclusão', () => {
    expect(PROSPECT_STAGES.map((s) => s.label)).toEqual([
      'Originação',
      'Análise do Ativo e Viabilidade',
      'Due Diligence',
      'Análise Final',
      'Conclusão',
    ]);
  });

  it('as classes de ativo cobrem as categorias do Cadastro e cada uma tem ficha própria', () => {
    expect(ASSET_CLASSES).toHaveLength(8);
    const categories = ASSET_CLASSES.flatMap((c) => CLASS_SPECS[c].categories.map((x) => x.id));
    for (const category of ['cri', 'cota_fidc', 'acao', 'cota_fii', 'imovel', 'participacao']) {
      expect(categories).toContain(category);
    }
    for (const c of ASSET_CLASSES) expect(CLASS_SPECS[c].fields.length).toBeGreaterThan(0);
    expect(CLASS_SPECS.acoes.fields.map((f) => f.key)).not.toEqual(
      CLASS_SPECS.credito_privado.fields.map((f) => f.key),
    );
  });
});

describe('critérios (bloqueiam)', () => {
  it('entrar numa etapa pede o parecer de cada etapa de análise anterior', () => {
    const none = { ...creditReady, opinionStages: [] };
    expect(prospectCriteria('credito_privado', 'analise', none)).toEqual([]);
    expect(prospectCriteria('credito_privado', 'due_diligence', none)).toEqual([
      { id: 'parecer:analise', label: 'Parecer de análise do ativo e viabilidade', met: false },
    ]);
    expect(
      prospectCriteria('credito_privado', 'conclusao', {
        ...creditReady,
        opinionStages: ['analise', 'analise_final'],
      })
        .filter((i) => !i.met)
        .map((i) => i.id),
    ).toEqual(['parecer:due_diligence']);
  });

  it('aprovar pede os pareceres, os dados da classe e a recomendação', () => {
    const missing = prospectCriteria('credito_privado', 'aprovado', {
      ...creditReady,
      rate: null,
      opinionStages: ['analise'],
    }).filter((i) => !i.met);
    expect(missing.map((i) => i.id)).toEqual([
      'parecer:due_diligence',
      'parecer:analise_final',
      'taxa',
      'recomendacao',
    ]);
  });

  it('cada classe exige os próprios dados: fundo pede o CNPJ; ação, só contraparte e valor', () => {
    const fund = prospectCriteria('multiestrategia', 'aprovado', creditReady).map((i) => i.id);
    expect(fund).toContain('codigo');
    expect(fund).not.toContain('taxa');
    const stock = prospectCriteria('acoes', 'aprovado', creditReady).map((i) => i.id);
    expect(stock).toEqual([
      'parecer:analise',
      'parecer:due_diligence',
      'parecer:analise_final',
      'contraparte',
      'valor',
      'recomendacao',
    ]);
  });

  it('a reprovação e a primeira etapa não têm critério', () => {
    expect(
      prospectCriteria('credito_privado', 'reprovado', { ...creditReady, opinionStages: [] }),
    ).toEqual([]);
    expect(prospectCriteria('credito_privado', 'originacao', creditReady)).toEqual([]);
  });
});

describe('mover o ativo', () => {
  it('aprovar com tudo pronto fecha e grava a recomendação', () => {
    expect(
      planProspectMove(
        'credito_privado',
        'conclusao',
        'aprovado',
        { recommendation: 'Comprar R$ 10 mi para o FIDC' },
        creditReady,
        NOW,
      ),
    ).toEqual({
      ok: true,
      closedAt: NOW,
      lostReason: null,
      recommendation: 'Comprar R$ 10 mi para o FIDC',
    });
  });

  it('sem a recomendação escrita, bloqueia com a lista do que falta', () => {
    expect(
      planProspectMove('credito_privado', 'conclusao', 'aprovado', {}, creditReady, NOW),
    ).toMatchObject({
      ok: false,
      code: 'CRITERIO_PENDENTE',
      message: 'Para mover, falta: recomendação escrita.',
    });
  });

  it('sem o parecer da etapa, o ativo não segue', () => {
    expect(
      planProspectMove(
        'credito_privado',
        'analise',
        'due_diligence',
        {},
        { ...creditReady, opinionStages: [] },
        NOW,
      ),
    ).toMatchObject({
      ok: false,
      message: 'Para mover, falta: parecer de análise do ativo e viabilidade.',
    });
  });

  it('reprovar pede o motivo; voltar a uma etapa aberta reabre', () => {
    expect(
      planProspectMove('credito_privado', 'conclusao', 'reprovado', {}, creditReady, NOW),
    ).toMatchObject({ code: 'MOTIVO_OBRIGATORIO' });
    expect(
      planProspectMove(
        'credito_privado',
        'conclusao',
        'reprovado',
        { reason: 'Garantia insuficiente' },
        creditReady,
        NOW,
      ),
    ).toMatchObject({ ok: true, closedAt: NOW, lostReason: 'Garantia insuficiente' });
    expect(
      planProspectMove('credito_privado', 'reprovado', 'originacao', {}, creditReady, NOW),
    ).toMatchObject({ ok: true, closedAt: null, lostReason: null });
    expect(planProspectMove('acoes', 'originacao', 'termos', {}, creditReady, NOW)).toMatchObject({
      code: 'ETAPA_INVALIDA',
    });
  });
});

describe('o parecer da etapa', () => {
  it('só das etapas de análise, já alcançadas, num ativo aberto e com texto', () => {
    const text = 'Lastro e garantias conferidos.';
    expect(planOpinion('due_diligence', 'analise', text)).toEqual({ ok: true, text });
    expect(planOpinion('due_diligence', 'due_diligence', text)).toMatchObject({ ok: true });
    expect(planOpinion('originacao', 'originacao', text)).toMatchObject({
      code: 'ETAPA_SEM_PARECER',
    });
    expect(planOpinion('analise', 'analise_final', text)).toMatchObject({
      code: 'ETAPA_NAO_ALCANCADA',
    });
    expect(planOpinion('analise', 'analise', 'ok')).toMatchObject({ code: 'PARECER_CURTO' });
    expect(planOpinion('aprovado', 'analise', text)).toMatchObject({ code: 'ATIVO_ENCERRADO' });
  });

  it('o parecer mais recente de cada etapa é o que vale', () => {
    const at = (day: number) => new Date(`2026-12-0${day}T10:00:00Z`);
    const vigentes = currentOpinions([
      { id: 'a1', stage: 'analise', at: at(1) },
      { id: 'a2', stage: 'analise', at: at(3) },
      { id: 'd1', stage: 'due_diligence', at: at(2) },
    ]);
    expect(vigentes.map((o) => o.id)).toEqual(['a2', 'd1']);
  });
});

describe('a ficha da classe', () => {
  it('grava os campos do catálogo da classe e limpa com vazio', () => {
    const r = applyDetails(
      'credito_privado',
      {},
      { securitizadora: ' Sec X ', amortizacao: 'sac' },
    );
    expect(r).toEqual({ ok: true, details: { securitizadora: 'Sec X', amortizacao: 'sac' } });
    expect(
      applyDetails('credito_privado', { securitizadora: 'Sec X' }, { securitizadora: null }),
    ).toEqual({ ok: true, details: {} });
  });

  it('recusa campo de outra classe e valor fora da lista', () => {
    expect(applyDetails('acoes', {}, { securitizadora: 'X' })).toMatchObject({ ok: false });
    expect(applyDetails('acoes', {}, { especie: 'xyz' })).toMatchObject({
      ok: false,
      field: 'Espécie',
    });
    expect(applyDetails('ativos_reais', {}, { vacancia: -1 })).toMatchObject({ ok: false });
  });

  it('lê só valores simples do JSON do banco', () => {
    expect(readDetails({ a: 'x', b: 2, c: true, d: { e: 1 }, f: null })).toEqual({
      a: 'x',
      b: 2,
      c: true,
    });
    expect(readDetails(null)).toEqual({});
  });
});

describe('o quadro único de Novos Ativos', () => {
  it('conta e soma por etapa; em análise só as abertas', () => {
    const s = prospectBoard([
      { stage: 'due_diligence', amount: 5_000_000 },
      { stage: 'due_diligence', amount: 3_000_000 },
      { stage: 'aprovado', amount: 2_000_000 },
      { stage: 'reprovado', amount: 1_000_000 },
      { stage: 'due_diligence', amount: null },
    ]);
    expect(s.openCount).toBe(3);
    expect(s.openAmount).toBe(8_000_000);
    expect(s.columns.find((c) => c.column === 'due_diligence')).toEqual({
      column: 'due_diligence',
      count: 3,
      amount: 8_000_000,
    });
    expect(s.columns.find((c) => c.column === 'conclusao')?.count).toBe(0);
    expect(s.approved).toEqual({ count: 1, amount: 2_000_000 });
    expect(s.rejected).toEqual({ count: 1, amount: 1_000_000 });
  });
});
