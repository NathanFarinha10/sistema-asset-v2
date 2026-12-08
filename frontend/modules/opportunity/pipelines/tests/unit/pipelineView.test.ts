import { describe, expect, it } from 'vitest';

import {
  formatFileSize,
  FUNNEL_COPY,
  funnelKind,
  hasStageRequirements,
  matchesQuery,
  OWNER_SELF,
  ownerText,
  parseAmount,
  pendingCriteria,
  parsePipelineState,
  queueOfOwner,
  TABS_OF_AREA,
  withPipelineState,
} from '../../utils/pipelineView';

const ID = '1b978f1d-8c83-4542-8121-4d06f82492e6';

describe('abas de cada área', () => {
  it('Investment Solutions e Discricionários têm as mesmas abas; RI, só o funil', () => {
    expect(TABS_OF_AREA.investment_solutions.map((t) => t.id)).toEqual(['funil', 'estruturacao']);
    expect(TABS_OF_AREA.discricionarios).toEqual(TABS_OF_AREA.investment_solutions);
    expect(TABS_OF_AREA.investidores.map((t) => t.id)).toEqual(['funil']);
  });

  it('o funil de cada área', () => {
    expect(funnelKind('investidores')).toBe('investidores');
    expect(funnelKind('discricionarios')).toBe('fundos');
  });
});

describe('estado do funil na URL', () => {
  it('aba de outra área ou inválida volta para o funil', () => {
    expect(parsePipelineState('investidores', new URLSearchParams('aba=estruturacao')).tab).toBe(
      'funil'
    );
    expect(parsePipelineState('discricionarios', new URLSearchParams('aba=fundos')).tab).toBe(
      'funil'
    );
    expect(parsePipelineState('discricionarios', new URLSearchParams('aba=estruturacao')).tab).toBe(
      'estruturacao'
    );
  });

  it('ir à estruturação aberta troca a aba e mantém a estruturação', () => {
    const next = withPipelineState(new URLSearchParams(`oportunidade=${ID}`), {
      tab: 'estruturacao',
      structuringId: ID,
    });
    expect(next.toString()).toBe(`aba=estruturacao&estruturacao=${ID}`);
  });

  it('trocar de aba fecha o item aberto; o padrão não vai para a URL', () => {
    const opened = withPipelineState(new URLSearchParams(), { opportunityId: ID });
    expect(parsePipelineState('investment_solutions', opened).opportunityId).toBe(ID);
    expect(withPipelineState(opened, { tab: 'funil' }).toString()).toBe('');
  });
});

describe('critérios e requisitos da etapa', () => {
  const criteria = [
    {
      etapa: 'estruturacao',
      itens: [
        { id: 'termos_proposta:proposta', nome: 'Proposta ou term sheet anexado', cumprido: true },
        { id: 'comite:comite', nome: 'Decisão do Comitê de Produtos', cumprido: false },
      ],
    },
  ];

  it('lista o que a API mandou para chegar à etapa escolhida', () => {
    const items = pendingCriteria(criteria, 'estruturacao');
    expect(items).toHaveLength(2);
    expect(items.filter((c) => !c.cumprido).map((c) => c.id)).toEqual(['comite:comite']);
  });

  it('etapa sem critério não pede nada', () => {
    expect(pendingCriteria(criteria, 'analise_viabilidade')).toEqual([]);
  });

  it('"Requisitos da etapa" só aparece se a etapa tem aprovação ou checklist', () => {
    const requirements = [
      { etapa: 'analise_viabilidade', aprovacoes: [], checklist: [] },
      { etapa: 'comite', aprovacoes: [{}], checklist: [] },
      { etapa: 'originacao', aprovacoes: [], checklist: [{}] },
    ];
    expect(hasStageRequirements(requirements, 'analise_viabilidade')).toBe(false);
    expect(hasStageRequirements(requirements, 'comite')).toBe(true);
    expect(hasStageRequirements(requirements, 'originacao')).toBe(true);
    expect(hasStageRequirements(requirements, 'reprovada')).toBe(false);
  });
});
describe('tamanho do arquivo', () => {
  it('KB até 1 MB, MB acima', () => {
    expect(formatFileSize(300)).toBe('1 KB');
    expect(formatFileSize(2_621_440)).toBe('2,5 MB');
  });
});

describe('valor digitado', () => {
  it('lê o formato brasileiro; vazio e texto inválido são nulos', () => {
    expect(parseAmount('1.500.000')).toBe(1_500_000);
    expect(parseAmount('2.000.000,50')).toBe(2_000_000.5);
    expect(parseAmount('750000')).toBe(750_000);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});

describe('busca nas listas', () => {
  const fields = ['Fundo Crédito Aurora', 'Multimercado', null, 'Maria Souza'];

  it('ignora acento e maiúsculas, e busca vazia deixa tudo passar', () => {
    expect(matchesQuery('credito', fields)).toBe(true);
    expect(matchesQuery('MARIA', fields)).toBe(true);
    expect(matchesQuery('   ', fields)).toBe(true);
    expect(matchesQuery('', [])).toBe(true);
  });

  it('todas as palavras precisam aparecer, em qualquer campo', () => {
    expect(matchesQuery('aurora maria', fields)).toBe(true);
    expect(matchesQuery('aurora joao', fields)).toBe(false);
    expect(matchesQuery('xyz', [null, undefined])).toBe(false);
  });
});

describe('a ficha da oportunidade de fundo (7/12/2026)', () => {
  it('usa os textos novos no funil de fundos e mantém os do funil de investidores', () => {
    expect(FUNNEL_COPY.fundos.person).toBe('Cliente ou parceiro');
    expect(FUNNEL_COPY.fundos.closeDate).toBe('Previsão de Início');
    expect(FUNNEL_COPY.fundos.notes).toBe('Observações e Descrição da Estrutura do Fundo');
    expect(FUNNEL_COPY.investidores.closeDate).toBe('Previsão');
    expect(FUNNEL_COPY.investidores.notes).toBe('Observações');
  });

  it('"Eu" não manda fila; uma fila manda o slug da área', () => {
    expect(queueOfOwner(OWNER_SELF)).toBeNull();
    expect(queueOfOwner('')).toBeNull();
    expect(queueOfOwner('analise')).toBe('analise');
  });

  it('quem responde: o nome, a fila enquanto ninguém puxou, ou os dois', () => {
    expect(ownerText('Ana', null)).toBe('Ana');
    expect(ownerText(null, 'Análise')).toBe('Fila Análise');
    expect(ownerText('Ana', 'Análise')).toBe('Ana (fila Análise)');
    expect(ownerText(null, null)).toBeNull();
  });
});
