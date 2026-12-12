import { describe, expect, it } from 'vitest';

import {
  checkAdvance,
  checkBlock,
  checkCreateProposal,
  checkRecuse,
  checkReverse,
  checkEndLease,
  checkLease,
  checkSale,
  checkSetStatus,
  checkUnblock,
  deriveCommercialState,
  deriveProposals,
  liveEvents,
  nextStage,
  proposalsToRecuse,
  type StoredEvent,
} from '../../utils/realEstateFlow';

let counter = 0;
const event = (over: Partial<StoredEvent> & Pick<StoredEvent, 'kind'>): StoredEvent => {
  counter += 1;
  return {
    id: `e${counter}`,
    instrumentId: 'bv-204',
    proposalId: null,
    occurredOn: '2026-10-01',
    data: {},
    reversesId: null,
    recordedAt: `2026-10-01T10:00:${String(counter).padStart(2, '0')}.000Z`,
    recordedBy: 'u1',
    requestedBy: null,
    approvedBy: null,
    ...over,
  };
};

const created = (proposalId: string, over: Record<string, unknown> = {}, on = '2026-10-01') =>
  event({
    kind: 'proposta_criada',
    proposalId,
    occurredOn: on,
    data: { cliente: 'Maria', corretor: 'João', valor: 500_000, ...over },
  });
const step = (proposalId: string, etapa: string) =>
  event({ kind: 'proposta_etapa', proposalId, data: { etapa } });
const recused = (proposalId: string, motivo = 'preço baixo') =>
  event({ kind: 'proposta_recusada', proposalId, data: { motivo } });
const sale = (data: Record<string, unknown> = {}, over: Partial<StoredEvent> = {}) =>
  event({ kind: 'venda', data, ...over });

const TODAY = '2026-11-23';

describe('propostas derivadas dos fatos', () => {
  it('a proposta nasce recebida, avança uma etapa por vez e guarda o histórico com o autor', () => {
    const [p] = deriveProposals(
      [created('p1'), step('p1', 'em_analise'), step('p1', 'aprovada')],
      TODAY,
    );
    expect(p).toMatchObject({ id: 'p1', client: 'Maria', value: 500_000, stage: 'aprovada' });
    expect(p.history.map((h) => h.stage)).toEqual(['recebida', 'em_analise', 'aprovada']);
    expect(p.history[0].by).toBe('u1');
  });

  it('recusada fica fora da sequência, com o motivo', () => {
    const [p] = deriveProposals([created('p1'), recused('p1', 'valor')], TODAY);
    expect(p.stage).toBe('recusada');
    expect(p.recusedReason).toBe('valor');
  });

  it('o fato de venda leva a proposta a vendida', () => {
    const [p] = deriveProposals(
      [
        created('p1'),
        step('p1', 'em_analise'),
        step('p1', 'aprovada'),
        sale({ proposta_id: 'p1' }),
      ],
      TODAY,
    );
    expect(p.stage).toBe('vendida');
  });

  it('a validade vencida tira da negociação só quem ainda não foi aprovado', () => {
    const proposals = deriveProposals(
      [
        created('p1', { validade: '2026-11-01' }),
        created('p2', { validade: '2026-11-01' }),
        step('p2', 'em_analise'),
        step('p2', 'aprovada'),
      ],
      TODAY,
    );
    expect(proposals.find((p) => p.id === 'p1')?.expired).toBe(true);
    expect(proposals.find((p) => p.id === 'p2')?.expired).toBe(false);
  });

  it('o fato estornado não conta', () => {
    const recuse = recused('p1');
    const reversal = event({ kind: 'estorno', reversesId: recuse.id });
    expect(liveEvents([created('p1'), recuse, reversal]).map((e) => e.kind)).toEqual([
      'proposta_criada',
    ]);
  });
});

describe('estado comercial do imóvel', () => {
  const state = (
    events: StoredEvent[],
    carteira: 'na_carteira' | 'fora_da_carteira' | 'nunca_em_carteira' = 'na_carteira',
  ) => deriveCommercialState(events, deriveProposals(events, TODAY), carteira).state;

  it('na carteira e sem proposta é disponível; quem saiu da carteira conta como vendido (12/12/2026)', () => {
    expect(state([])).toBe('disponivel');
    expect(state([], 'fora_da_carteira')).toBe('vendido');
    expect(state([], 'nunca_em_carteira')).toBe('sem_carteira');
  });

  it('proposta em curso põe em negociação; recusar a última devolve o imóvel à venda sozinho', () => {
    expect(state([created('p1')])).toBe('em_negociacao');
    expect(state([created('p1'), recused('p1')])).toBe('disponivel');
  });

  it('proposta vencida não mantém a negociação', () => {
    expect(state([created('p1', { validade: '2026-11-01' })])).toBe('disponivel');
  });

  it('bloqueado vence a negociação; desbloquear volta', () => {
    const block = event({ kind: 'bloqueio', data: { justificativa: 'ação judicial' } });
    expect(state([created('p1'), block])).toBe('bloqueado');
    expect(state([created('p1'), block, event({ kind: 'desbloqueio' })])).toBe('em_negociacao');
  });

  it('vendido vence tudo, mesmo fora da carteira; data e preço ficam em branco se não houver', () => {
    const view = deriveCommercialState([sale()], [], 'fora_da_carteira');
    expect(view.state).toBe('vendido');
    expect(view.sale).toMatchObject({ price: null, buyer: null, proposalId: null });
    const dated = deriveCommercialState(
      [sale({ preco: 470_000, comprador: 'Maria' })],
      [],
      'na_carteira',
    );
    expect(dated.sale).toMatchObject({ price: 470_000, buyer: 'Maria', date: '2026-10-01' });
  });

  it('a origem do vendido diz se foi o fato registrado ou a saída da carteira', () => {
    expect(deriveCommercialState([], [], 'fora_da_carteira')).toMatchObject({
      state: 'vendido',
      soldBy: 'saida_da_carteira',
      sale: null,
    });
    expect(deriveCommercialState([sale()], [], 'na_carteira')).toMatchObject({
      soldBy: 'venda_registrada',
    });
    expect(deriveCommercialState([], [], 'na_carteira').soldBy).toBeNull();
  });

  it('locação em vigor põe o imóvel como alugado; o fim da locação o devolve à carteira', () => {
    const lease = event({
      kind: 'locacao',
      occurredOn: '2026-09-01',
      data: { inquilino: 'Ana', aluguel: 2_500, fim_previsto: '2027-08-31' },
    });
    const view = deriveCommercialState([lease], [], 'na_carteira');
    expect(view.state).toBe('alugado');
    expect(view.lease).toMatchObject({ tenant: 'Ana', rent: 2_500, start: '2026-09-01' });
    expect(state([lease, event({ kind: 'fim_locacao', occurredOn: '2026-12-01' })])).toBe(
      'disponivel',
    );
  });

  it('proposta em curso e bloqueio vencem a locação; a venda vence tudo', () => {
    const lease = event({ kind: 'locacao', occurredOn: '2026-09-01', data: {} });
    expect(state([lease, created('p1')])).toBe('em_negociacao');
    expect(state([lease, event({ kind: 'bloqueio', data: { justificativa: 'x' } })])).toBe(
      'bloqueado',
    );
    expect(state([lease, sale()])).toBe('vendido');
  });

  it('estornar a venda devolve o imóvel ao que a carteira conta', () => {
    const s = sale({}, { occurredOn: null });
    const reversal = event({ kind: 'estorno', reversesId: s.id });
    expect(state([s, reversal])).toBe('disponivel');
    expect(deriveCommercialState([s], [], 'na_carteira').sale?.date).toBeNull();
  });
});

describe('comandos conferidos antes de virar fato', () => {
  const available = { state: 'disponivel' as const, sale: null };
  const soldView = deriveCommercialState([sale()], [], 'na_carteira');

  it('proposta: cliente, valor positivo e validade não vencida; imóvel vendido ou bloqueado não recebe', () => {
    expect(
      checkCreateProposal(available, { client: 'Maria', value: 1, validUntil: null }, TODAY).ok,
    ).toBe(true);
    expect(
      checkCreateProposal(available, { client: ' ', value: 1, validUntil: null }, TODAY),
    ).toMatchObject({ code: 'CLIENTE_OBRIGATORIO' });
    expect(
      checkCreateProposal(available, { client: 'M', value: 0, validUntil: null }, TODAY),
    ).toMatchObject({ code: 'VALOR_INVALIDO' });
    expect(
      checkCreateProposal(available, { client: 'M', value: 1, validUntil: '2026-11-01' }, TODAY),
    ).toMatchObject({ code: 'VALIDADE_INVALIDA' });
    expect(
      checkCreateProposal({ state: 'vendido' }, { client: 'M', value: 1, validUntil: null }, TODAY),
    ).toMatchObject({ code: 'IMOVEL_VENDIDO' });
    expect(
      checkCreateProposal(
        { state: 'bloqueado' },
        { client: 'M', value: 1, validUntil: null },
        TODAY,
      ),
    ).toMatchObject({ code: 'IMOVEL_BLOQUEADO' });
  });

  it('avança uma etapa por vez; a venda não é etapa; a venda de uma proposta já vendida não repete', () => {
    const [p] = deriveProposals([created('p1')], TODAY);
    expect(nextStage('recebida')).toBe('em_analise');
    expect(nextStage('vendida')).toBeNull();
    expect(nextStage('recusada')).toBeNull();
    expect(checkAdvance(p, [p], available, 'em_analise').ok).toBe(true);
    expect(checkAdvance(p, [p], available, 'aprovada')).toMatchObject({
      code: 'ETAPA_FORA_DE_ORDEM',
    });
    expect(checkAdvance(p, [p], available, 'vendida')).toMatchObject({ code: 'VENDA_A_PARTE' });
  });

  it('só uma proposta aprovada por imóvel (exclusividade)', () => {
    const proposals = deriveProposals(
      [
        created('p1'),
        step('p1', 'em_analise'),
        step('p1', 'aprovada'),
        created('p2'),
        step('p2', 'em_analise'),
      ],
      TODAY,
    );
    const p2 = proposals.find((p) => p.id === 'p2')!;
    expect(checkAdvance(p2, proposals, available, 'aprovada')).toMatchObject({
      code: 'JA_HA_APROVADA',
    });
  });

  it('aprovar uma recusa sozinha as abertas ainda não aprovadas', () => {
    const proposals = deriveProposals(
      [created('p1'), step('p1', 'em_analise'), created('p2'), created('p3'), recused('p3')],
      TODAY,
    );
    expect(proposalsToRecuse(proposals, 'p1')).toEqual(['p2']);
  });

  it('proposta recusada, vencida ou de imóvel bloqueado não avança', () => {
    const [recusedProposal] = deriveProposals([created('p1'), recused('p1')], TODAY);
    expect(checkAdvance(recusedProposal, [recusedProposal], available, 'em_analise')).toMatchObject(
      { code: 'PROPOSTA_ENCERRADA' },
    );
    const [old] = deriveProposals([created('p1', { validade: '2026-11-01' })], TODAY);
    expect(checkAdvance(old, [old], available, 'em_analise')).toMatchObject({
      code: 'PROPOSTA_VENCIDA',
    });
    const [open] = deriveProposals([created('p1')], TODAY);
    expect(checkAdvance(open, [open], { state: 'bloqueado' }, 'em_analise')).toMatchObject({
      code: 'IMOVEL_BLOQUEADO',
    });
  });

  it('recusar pede o motivo e não recusa o que já acabou', () => {
    const [p] = deriveProposals([created('p1')], TODAY);
    expect(checkRecuse(p, '').ok).toBe(false);
    expect(checkRecuse(p, 'valor').ok).toBe(true);
    const [done] = deriveProposals([created('p1'), recused('p1')], TODAY);
    expect(checkRecuse(done, 'x')).toMatchObject({ code: 'PROPOSTA_ENCERRADA' });
  });

  it('venda: de proposta aprovada ou com contrato, ou histórica sem proposta; data nunca no futuro', () => {
    const proposals = deriveProposals(
      [created('p1'), created('p2'), step('p2', 'em_analise'), step('p2', 'aprovada')],
      TODAY,
    );
    expect(checkSale(available, proposals, { proposalId: 'p2', date: null }, TODAY).ok).toBe(true);
    expect(checkSale(available, proposals, { proposalId: 'p1', date: null }, TODAY)).toMatchObject({
      code: 'PROPOSTA_NAO_APROVADA',
    });
    expect(checkSale(available, proposals, { proposalId: 'x', date: null }, TODAY)).toMatchObject({
      code: 'PROPOSTA_NAO_ENCONTRADA',
    });
    // Venda antiga, sem proposta, sem data nem preço: passa e fica em branco.
    expect(checkSale(available, [], { proposalId: null, date: null }, TODAY).ok).toBe(true);
    expect(checkSale(available, [], { proposalId: null, date: '2027-01-01' }, TODAY)).toMatchObject(
      { code: 'DATA_INVALIDA' },
    );
    expect(checkSale(soldView, [], { proposalId: null, date: null }, TODAY)).toMatchObject({
      code: 'IMOVEL_VENDIDO',
    });
  });

  it('quem saiu da carteira ainda pode ter a venda registrada, para completar data e preço', () => {
    expect(
      checkSale({ state: 'vendido', sale: null }, [], { proposalId: null, date: null }, TODAY).ok,
    ).toBe(true);
  });

  it('locação: não vale em imóvel vendido, bloqueado ou já alugado; o início não é futuro', () => {
    const input = { start: '2026-09-01', plannedEnd: null, rent: 2_000 };
    expect(checkLease({ ...available, lease: null }, input, TODAY).ok).toBe(true);
    expect(checkLease({ state: 'vendido', lease: null }, input, TODAY)).toMatchObject({
      code: 'IMOVEL_VENDIDO',
    });
    expect(checkLease({ state: 'bloqueado', lease: null }, input, TODAY)).toMatchObject({
      code: 'IMOVEL_BLOQUEADO',
    });
    const lease = {
      eventId: 'l',
      tenant: null,
      rent: null,
      start: '2026-09-01',
      plannedEnd: null,
      note: null,
    };
    expect(checkLease({ state: 'alugado', lease }, input, TODAY)).toMatchObject({
      code: 'JA_ALUGADO',
    });
    // Status "alugado" definido à mão, sem locação registrada: ainda se pode registrar a locação.
    expect(checkLease({ state: 'alugado', lease: null }, input, TODAY).ok).toBe(true);
    expect(
      checkLease({ ...available, lease: null }, { ...input, start: '2027-05-01' }, TODAY),
    ).toMatchObject({
      code: 'DATA_INVALIDA',
    });
    expect(
      checkLease({ ...available, lease: null }, { ...input, plannedEnd: '2026-01-01' }, TODAY),
    ).toMatchObject({
      code: 'FIM_INVALIDO',
    });
  });

  it('fim da locação: só com locação em vigor, depois do início e sem data futura', () => {
    const rented = {
      state: 'alugado' as const,
      lease: {
        eventId: 'l',
        tenant: null,
        rent: null,
        start: '2026-09-01',
        plannedEnd: null,
        note: null,
      },
    };
    expect(checkEndLease(rented, '2026-11-01', TODAY).ok).toBe(true);
    expect(checkEndLease({ state: 'disponivel', lease: null }, '2026-11-01', TODAY)).toMatchObject({
      code: 'NAO_ALUGADO',
    });
    expect(checkEndLease(rented, '2026-08-01', TODAY)).toMatchObject({ code: 'DATA_INVALIDA' });
    expect(checkEndLease(rented, '2027-12-01', TODAY)).toMatchObject({ code: 'DATA_INVALIDA' });
  });

  it('bloqueio pede justificativa (o sistema anterior só pedia na tela); desbloquear só o bloqueado', () => {
    expect(checkBlock(available, ' ')).toMatchObject({ code: 'JUSTIFICATIVA_OBRIGATORIA' });
    expect(checkBlock(available, 'ação judicial').ok).toBe(true);
    expect(checkBlock({ state: 'bloqueado' }, 'x')).toMatchObject({ code: 'JA_BLOQUEADO' });
    expect(checkUnblock(available)).toMatchObject({ code: 'NAO_BLOQUEADO' });
    expect(checkUnblock({ state: 'bloqueado' }).ok).toBe(true);
  });

  it('status à mão: vale por cima dos fatos e da carteira, o último vence e o estorno devolve o automático', () => {
    const manual = (estado: string, justificativa = 'conferido com o jurídico') =>
      event({ kind: 'estado_manual', occurredOn: '2026-11-20', data: { estado, justificativa } });
    const auto = deriveCommercialState([], [], 'fora_da_carteira');
    expect(auto).toMatchObject({ state: 'vendido', soldBy: 'saida_da_carteira', manual: null });

    const m = manual('disponivel');
    const view = deriveCommercialState([m], [], 'fora_da_carteira');
    expect(view).toMatchObject({
      state: 'disponivel',
      soldBy: null,
      manual: { eventId: m.id, state: 'disponivel', justification: 'conferido com o jurídico' },
    });

    // Vale por cima de proposta em curso; o último fato à mão vence.
    const [open] = deriveProposals([created('p1')], TODAY);
    expect(deriveCommercialState([manual('alugado')], [open], 'na_carteira').state).toBe('alugado');
    const first = manual('alugado');
    const second = event({ ...manual('em_negociacao'), recordedAt: '2099-01-01T00:00:00.000Z' });
    expect(deriveCommercialState([first, second], [], 'na_carteira').state).toBe('em_negociacao');

    // Estornado, volta ao que os fatos e a carteira dão.
    const undone = deriveCommercialState(
      [m, event({ kind: 'estorno', reversesId: m.id })],
      [],
      'fora_da_carteira',
    );
    expect(undone).toMatchObject({ state: 'vendido', soldBy: 'saida_da_carteira', manual: null });

    // Os fatos continuam lá: a venda registrada segue como venda, mesmo com outro status à mão.
    const s = sale({ preco: 1 });
    expect(deriveCommercialState([s, manual('disponivel')], [], 'na_carteira')).toMatchObject({
      state: 'disponivel',
      sale: { eventId: s.id },
    });

    // Status que não se escolhe à mão é ignorado.
    expect(deriveCommercialState([manual('bloqueado')], [], 'na_carteira').state).toBe(
      'disponivel',
    );
  });

  it('definir o status à mão: um dos quatro, com justificativa e diferente do atual', () => {
    expect(checkSetStatus(available, 'alugado', 'contrato assinado fora do sistema').ok).toBe(true);
    expect(checkSetStatus(available, 'bloqueado', 'x')).toMatchObject({ code: 'STATUS_INVALIDO' });
    expect(checkSetStatus(available, 'sem_carteira', 'x')).toMatchObject({
      code: 'STATUS_INVALIDO',
    });
    expect(checkSetStatus(available, 'alugado', '  ')).toMatchObject({
      code: 'JUSTIFICATIVA_OBRIGATORIA',
    });
    expect(checkSetStatus(available, 'disponivel', 'x')).toMatchObject({ code: 'SEM_MUDANCA' });
    expect(checkReverse(event({ kind: 'estado_manual' }), []).ok).toBe(true);
  });

  it('estorna venda, bloqueio, desbloqueio e anotação; proposta se corrige recusando; só uma vez', () => {
    const s = sale();
    const reversal = event({ kind: 'estorno', reversesId: s.id });
    expect(checkReverse(s, [s]).ok).toBe(true);
    expect(checkReverse(s, [s, reversal])).toMatchObject({ code: 'JA_ESTORNADO' });
    const proposalEvent = created('p1');
    expect(checkReverse(proposalEvent, [proposalEvent])).toMatchObject({ code: 'NAO_ESTORNAVEL' });
  });
});
