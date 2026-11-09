import { describe, expect, it } from 'vitest';

import {
  committeeItemProblem,
  ESG_PILLAR_KEYS,
  ESG_PILLARS,
  esgLabel,
  esgPendingOnApproval,
  esgReviewsSchema,
  esgSummary,
  normalizeEsg,
  quorumProblems,
  type ApprovalItem,
  type EsgReview,
} from '../../utils/committee';

// Os 15 testes de `comite-esg.test.ts` do sistema anterior (pacote esteira-e-comite), mais o
// quórum e o item da ata, que são novos.

const analysed = (pillar: EsgReview['pillar'], evidencia: string | null = null): EsgReview => ({
  pillar,
  analisado: true,
  evidencia,
});

describe('adequação ESG — normalização', () => {
  it('ata antiga (sem a seção) vira os três pilares em branco', () => {
    const r = normalizeEsg(null);
    expect(r.map((x) => x.pillar)).toEqual([...ESG_PILLAR_KEYS]);
    expect(r.every((x) => !x.analisado && x.evidencia === null)).toBe(true);
  });

  it('lixo no JSON não derruba a leitura da ata', () => {
    for (const input of [undefined, 42, 'texto', {}, [null, 7, { pillar: 'marte' }]]) {
      const r = normalizeEsg(input);
      expect(r).toHaveLength(3);
      expect(r.every((x) => x.analisado === false)).toBe(true);
    }
  });

  it('respeita a ordem do modelo mesmo se o JSON vier embaralhado', () => {
    const r = normalizeEsg([analysed('governanca'), analysed('ambiental')]);
    expect(r.map((x) => x.pillar)).toEqual([...ESG_PILLAR_KEYS]);
    expect(r.map((x) => x.analisado)).toEqual([true, false, true]);
  });

  it('evidência em branco vira null, e a preenchida é preservada sem espaços', () => {
    const r = normalizeEsg([
      { pillar: 'ambiental', analisado: true, evidencia: '   ' },
      { pillar: 'social', analisado: false, evidencia: '  NRs auditadas em 2026-08  ' },
    ]);
    expect(r[0].evidencia).toBeNull();
    expect(r[1].evidencia).toBe('NRs auditadas em 2026-08');
  });

  it('pilar repetido não duplica linha: vale o último', () => {
    const r = normalizeEsg([
      { pillar: 'social', analisado: false, evidencia: null },
      { pillar: 'social', analisado: true, evidencia: 'auditoria ok' },
    ]);
    expect(r).toHaveLength(3);
    expect(r[1].analisado).toBe(true);
  });

  it('valor não booleano em `analisado` não conta como analisado', () => {
    expect(
      normalizeEsg([{ pillar: 'ambiental', analisado: 'sim', evidencia: null }])[0].analisado,
    ).toBe(false);
  });
});

describe('adequação ESG — resumo e aviso', () => {
  it('conta os pilares analisados', () => {
    const s = esgSummary(normalizeEsg([analysed('ambiental'), analysed('social')]));
    expect(s.analisados).toBe(2);
    expect(s.total).toBe(ESG_PILLARS.length);
    expect(s.completo).toBe(false);
    expect(s.pendentes).toEqual(['governanca']);
  });

  it('completo quando os três estão marcados', () => {
    const all = normalizeEsg(ESG_PILLAR_KEYS.map((k) => analysed(k)));
    expect(esgSummary(all).completo).toBe(true);
    expect(esgSummary(all).pendentes).toEqual([]);
    expect(esgLabel(all)).toBe('3/3');
  });

  it("vazio distingue 'ninguém tocou' de 'analisou e não marcou'", () => {
    expect(esgSummary(normalizeEsg([])).vazio).toBe(true);
    const withNote = normalizeEsg([
      { pillar: 'ambiental', analisado: false, evidencia: 'aguardando LI' },
    ]);
    expect(esgSummary(withNote).vazio).toBe(false);
  });

  it('aprovar sem fechar os três pilares gera aviso', () => {
    const partial = normalizeEsg([analysed('ambiental')]);
    expect(esgPendingOnApproval('aprovado', partial)).toBe(true);
    expect(esgPendingOnApproval('aprovado_ressalvas', partial)).toBe(true);
  });

  it('reprovar ou deixar pendente não exige ESG completo', () => {
    const partial = normalizeEsg([analysed('ambiental')]);
    expect(esgPendingOnApproval('reprovado', partial)).toBe(false);
    expect(esgPendingOnApproval('pendente', partial)).toBe(false);
  });

  it('aprovar com os três analisados não gera aviso', () => {
    expect(
      esgPendingOnApproval('aprovado', normalizeEsg(ESG_PILLAR_KEYS.map((k) => analysed(k)))),
    ).toBe(false);
  });
});

describe('adequação ESG — validação na borda', () => {
  it('aceita o payload que a tela manda', () => {
    expect(() =>
      esgReviewsSchema.parse(normalizeEsg([analysed('ambiental', 'LP e LI conferidas')])),
    ).not.toThrow();
  });

  it('rejeita pilar inventado e evidência gigante', () => {
    expect(esgReviewsSchema.safeParse([{ pillar: 'clima', analisado: true }]).success).toBe(false);
    expect(
      esgReviewsSchema.safeParse([
        { pillar: 'social', analisado: true, evidencia: 'x'.repeat(2001) },
      ]).success,
    ).toBe(false);
  });

  it('o catálogo de pilares bate com o modelo da ata', () => {
    expect([...ESG_PILLAR_KEYS]).toEqual(['ambiental', 'social', 'governanca']);
    expect(ESG_PILLARS.every((p) => p.factorTitle && p.factor && p.mitigation)).toBe(true);
  });
});

describe('quórum do comitê', () => {
  const risk = {
    userId: 'r',
    role: 'Diretor de risco e compliance' as const,
    vote: 'favoravel' as const,
  };
  const manager = { userId: 'g', role: 'Gestor de portfólio' as const, vote: 'favoravel' as const };

  it('aprova com risco e compliance mais gestão ou o gestor', () => {
    expect(quorumProblems('aprovado', [risk, manager])).toEqual([]);
    expect(quorumProblems('aprovado', [risk, { ...manager, role: 'Diretor de gestão' }])).toEqual(
      [],
    );
  });

  it('sem o Diretor de risco e compliance favorável, não aprova', () => {
    expect(quorumProblems('aprovado', [manager])).toHaveLength(1);
    expect(quorumProblems('aprovado', [{ ...risk, vote: 'contrario' }, manager])[0]).toMatch(
      /risco e compliance/,
    );
  });

  it('sem gestão favorável, não aprova', () => {
    expect(quorumProblems('aprovado_ressalvas', [risk, { ...manager, vote: 'abstencao' }])).toEqual(
      ['Falta o voto favorável do Diretor de gestão ou do Gestor de portfólio.'],
    );
  });

  it('convidado não conta; reprovar pede ao menos um votante', () => {
    expect(
      quorumProblems('reprovado', [{ userId: 'c', role: 'Convidado', vote: 'favoravel' }]),
    ).toHaveLength(1);
    expect(quorumProblems('reprovado', [{ ...risk, vote: 'contrario' }])).toEqual([]);
  });
});

describe('item da ata aprova uma operação nomeada', () => {
  const item: ApprovalItem = {
    id: 'i1',
    side: 'compra',
    instrumentId: 'fii-srv',
    assetLabel: 'HIGH FII SRV',
    maxAmount: 2_000_000,
    minute: {
      fundId: 'dama',
      status: 'fechada',
      decision: 'aprovado',
      legacy: false,
      meetingDate: '2026-07-06',
    },
    consumedBy: null,
  };
  const op = {
    id: 'op1',
    fundId: 'dama',
    side: 'compra',
    instrumentId: 'fii-srv',
    amount: 2_000_000,
  };

  it('mesmo fundo, sentido, ativo e valor dentro do máximo: aprova', () => {
    expect(committeeItemProblem(item, op)).toBeNull();
  });

  it('a ata de R$ 2 mi não aprova uma operação de R$ 50 mi (armadilha 2)', () => {
    expect(committeeItemProblem(item, { ...op, amount: 50_000_000 })).toMatch(/máximo/);
  });

  it('outro fundo, outro ativo ou outro sentido são recusados', () => {
    expect(committeeItemProblem(item, { ...op, fundId: 'outro' })).toMatch(/outro fundo/);
    expect(committeeItemProblem(item, { ...op, instrumentId: 'fii-mez' })).toMatch(/outro ativo/);
    expect(committeeItemProblem(item, { ...op, side: 'venda' })).toMatch(/sentido/);
  });

  it('item já usado por outra operação não serve de novo', () => {
    expect(committeeItemProblem({ ...item, consumedBy: 'op0' }, op)).toMatch(/já aprovou/);
    expect(committeeItemProblem({ ...item, consumedBy: 'op1' }, op)).toBeNull();
  });

  it('rascunho, ata reprovada e ata do sistema anterior não aprovam', () => {
    expect(
      committeeItemProblem({ ...item, minute: { ...item.minute, status: 'rascunho' } }, op),
    ).toMatch(/fechada/);
    expect(
      committeeItemProblem({ ...item, minute: { ...item.minute, decision: 'reprovado' } }, op),
    ).toMatch(/não aprovou/);
    expect(committeeItemProblem({ ...item, minute: { ...item.minute, legacy: true } }, op)).toMatch(
      /histórico/,
    );
  });
});
