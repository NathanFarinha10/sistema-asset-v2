import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  allPages,
  bandGroups,
  bandPageId,
  DEV_PANEL,
  ENTITIES,
  entityHref,
  findDevPageByPath,
  findPageByPath,
  findSection,
  findSectionByPath,
  FLOWS,
  isDevPanelPath,
  pageViews,
  resolveRoute,
  SECTIONS,
  tabsForEntity,
} from '@/shared/config/navigation';

interface RawPage {
  rota: string;
}
interface RawJson {
  versao: string;
  secoes: { id: string; grupos: { paginas: RawPage[] }[] }[];
  entidades: { id: string; rota: string; abas: string[] }[];
  fluxos: { id: string; passos: string[] }[];
  painelDesenvolvimento: { paginas: RawPage[] };
}

const jsonPath = fileURLToPath(new URL('../../../../docs/plano/navegacao.json', import.meta.url));
const raw = JSON.parse(readFileSync(jsonPath, 'utf8')) as RawJson;

describe('paridade com docs/plano/navegacao.json', () => {
  it('tem as mesmas rotas de página', () => {
    const fromJson = raw.secoes.flatMap((section) =>
      section.grupos.flatMap((group) => group.paginas.map((page) => page.rota))
    );
    expect(allPages().map(({ page }) => page.route)).toEqual(fromJson);
  });

  it('tem as mesmas seções, entidades, abas, e fluxos', () => {
    expect(SECTIONS.map((section) => section.id)).toEqual(raw.secoes.map((section) => section.id));
    expect(ENTITIES.map((entity) => [entity.id, entity.route, entity.tabs])).toEqual(
      raw.entidades.map((entity) => [entity.id, entity.rota, entity.abas])
    );
    expect(FLOWS.map((flow) => [flow.id, flow.steps])).toEqual(
      raw.fluxos.map((flow) => [flow.id, flow.passos])
    );
  });
});

describe('o mapa', () => {
  it('tem as seis seções na ordem da barra lateral', () => {
    expect(SECTIONS.map((section) => section.label)).toEqual([
      'Dashboard',
      'Atividades',
      'Cadastro',
      'Oportunidades',
      'Operação',
      'Gestão',
    ]);
  });

  // 53: Classificações, Índices e Fontes saíram do Cadastro para o Painel de Desenvolvimento.
  // 52: Novos Produtos saiu de Oportunidades; a viabilidade virou etapa do funil (17/11/2026).
  // 49: Portfólios e Cotistas saíram do mapa por ora (23/11/2026).
  // 45: Fechamento do Dia, Eventos, Preços e Passivo saíram do mapa por ora (23/11/2026).
  // 48: entrou Imóveis em Monitoramento, com as visões Estoque e Propostas (23/11/2026).
  // 46: saiu a Visão das Mesas com as cinco mesas (rascunhos); entrou Real Estate Equity ao lado
  //     de Imóveis, com as visões Empreendimentos, Books e Organograma (24/11/2026).
  // 45: saiu Pendências de Dados de Atividades: toda pendência já é tarefa nas filas (27/11/2026).
  // 44: saiu Solicitações de Atividades (27/11/2026).
  // 45: o Cadastro foi reorganizado (27/11/2026): saiu Pessoas; entraram Gestoras e Prestadores.
  // 44: saiu Entidades e Emissores do Cadastro (4/12/2026).
  // 40: Gestão ficou com Usuários e Acessos, Auditoria e Organização (8/12/2026): saíram
  //     Metodologias, Catálogo de Métricas, Relatórios e Configurações.
  // 37: Enquadramento, Liquidez e Performance ficam só dentro de cada fundo (11/12/2026).
  // 35 páginas e 7 tipos: saiu Ativos › Emissores, com o tipo Emissor (11/12/2026), e saiu
  // Trading › Ideias (12/12/2026).
  // 34: saiu o Livro de Transações (14/12/2026, ADR 0003, adendo).
  it('tem 34 páginas e 7 tipos de entidade', () => {
    expect(allPages()).toHaveLength(34);
    expect(ENTITIES).toHaveLength(7);
  });

  it('não repete rota nem id de página', () => {
    const routes = allPages().map(({ page }) => page.route);
    const ids = allPages().map(({ page }) => page.id);
    expect(new Set(routes).size).toBe(routes.length);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('página ativa', () => {
  it('é a de prefixo mais longo', () => {
    expect(findPageByPath('/inicio')?.page.id).toBe('visao-gestora');
    expect(findPageByPath('/inicio/mercado')?.page.id).toBe('mercado');
    expect(findPageByPath('/atividades/filas')?.page.id).toBe('filas');
  });

  it('a página de entidade acende a lista de onde ela vem', () => {
    expect(findPageByPath('/operacao/fundos/fundo-exemplo/risco')?.page.id).toBe('fundos');
    expect(findPageByPath('/operacao/real-estate-equity/empreendimentos/e1/risco')?.page.id).toBe(
      'equity-empreendimentos'
    );
  });

  it('casa por segmento inteiro', () => {
    expect(findPageByPath('/iniciox')).toBeNull();
  });

  it('acha a seção mesmo fora das páginas da faixa', () => {
    expect(findSectionByPath('/operacao/trading/operacoes/123')?.id).toBe('operacao');
    expect(findSectionByPath('/conta')).toBeNull();
  });
});

describe('Painel de Desenvolvimento', () => {
  it('tem as mesmas páginas do JSON e fica fora das seções', () => {
    expect(DEV_PANEL.pages.map((page) => page.route)).toEqual(
      raw.painelDesenvolvimento.paginas.map((page) => page.rota)
    );
    expect(findSectionByPath('/desenvolvimento/fontes')).toBeNull();
    expect(findPageByPath('/desenvolvimento/fontes')).toBeNull();
  });

  it('acha a página pelo caminho e reconhece o prefixo', () => {
    expect(findDevPageByPath('/desenvolvimento/mercado')?.id).toBe('mercado-referencias');
    expect(findDevPageByPath('/desenvolvimento')).toBeNull();
    expect(isDevPanelPath('/desenvolvimento')).toBe(true);
    expect(isDevPanelPath('/desenvolvimentox')).toBe(false);
  });
});

describe('resolveRoute', () => {
  it('abre a página exata do mapa', () => {
    const resolved = resolveRoute('/gestao/auditoria');
    expect(resolved?.kind).toBe('page');
    expect(resolved?.page.label).toBe('Auditoria');
  });

  it('abre o detalhe declarado no JSON', () => {
    const resolved = resolveRoute('/operacao/trading/operacoes/op-1');
    expect(resolved).toMatchObject({ kind: 'detail', detailId: 'op-1' });
    expect(resolved?.page.id).toBe('esteira');
    expect(resolveRoute('/operacao/trading/comite/reuniao-9')?.page.id).toBe('comite');
  });

  it('não inventa página', () => {
    expect(resolveRoute('/operacao/trading/inexistente')).toBeNull();
    expect(resolveRoute('/gestao/auditoria/extra')).toBeNull();
    expect(resolveRoute('/gestao/metricas')).toBeNull();
  });
});

describe('faixa da seção', () => {
  const operacao = findSection('operacao')!;
  const band = () =>
    Object.fromEntries(
      bandGroups(operacao).map((group) => [
        group.label,
        group.pages.map((page) => page.bandLabel ?? page.label),
      ])
    );

  // 23/11/2026: Gestoras, Fundos (com Risco), Backoffice (com Gestão Diária e Trading), Ativos e
  // Monitoramento (Imóveis e Real Estate Equity). Portfólios e Cotistas saíram da faixa por ora.
  it('mostra só as páginas-mãe, na ordem pedida', () => {
    expect(band()).toEqual({
      Gestoras: ['Gestoras'],
      Fundos: ['Fundos'],
      Backoffice: ['Nova Carteira', 'Trading'],
      Ativos: ['Ativos'],
      Monitoramento: ['Imóveis', 'Real Estate Equity', 'CCIs'],
    });
    expect(Object.keys(band())).toEqual([
      'Gestoras',
      'Fundos',
      'Backoffice',
      'Ativos',
      'Monitoramento',
    ]);
  });

  it('Risco, Enquadramento, Liquidez e Performance moram só na página de cada fundo (11/12/2026)', () => {
    for (const route of [
      '/operacao/controle/risco',
      '/operacao/controle/enquadramento',
      '/operacao/controle/liquidez',
      '/operacao/controle/performance',
    ]) {
      expect(findPageByPath(route)).toBeNull();
    }
    expect(
      allPages().filter(({ page }) => page.route.startsWith('/operacao/controle/'))
    ).toHaveLength(0);
  });

  it('Trading reúne as outras páginas como subabas (visões)', () => {
    const views = (path: string) => pageViews(findPageByPath(path)!.page).map((p) => p.label);
    expect(views('/operacao/trading/boletas')).toEqual([
      'Esteira',
      'Pré Trading',
      'Boletas',
      'Comitê e Pareceres',
    ]);
    // A subaba Ideias saiu (12/12/2026).
    expect(findPageByPath('/operacao/trading/ideias')).toBeNull();
  });

  it('Imóveis reúne Dashboard, Estoque e Propostas como visões (23/11 e 10/12/2026)', () => {
    const views = pageViews(findPageByPath('/operacao/imoveis/estoque')!.page).map((p) => p.label);
    expect(views).toEqual(['Dashboard', 'Estoque', 'Propostas']);
    // Na faixa, a página-mãe segue se chamando Imóveis (rótulo próprio da faixa).
    const mother = findPageByPath('/operacao/imoveis')!.page;
    expect(mother.bandLabel).toBe('Imóveis');
  });

  it('Real Estate Equity reúne Empreendimentos, Books e Organograma como visões (24/11/2026)', () => {
    const views = pageViews(findPageByPath('/operacao/real-estate-equity/books')!.page);
    expect(views.map((p) => p.label)).toEqual([
      'Real Estate Equity',
      'Empreendimentos',
      'Books',
      'Organograma',
    ]);
    const detail = resolveRoute('/operacao/real-estate-equity/empreendimentos/e1');
    expect(detail).toMatchObject({ kind: 'detail', detailId: 'e1' });
    expect(detail?.page.id).toBe('equity-empreendimentos');
  });

  it('toda visão aponta para uma mãe que existe na faixa', () => {
    const ids = new Set(allPages().map(({ page }) => page.id));
    for (const { page } of allPages()) {
      if (page.parent) expect(ids.has(page.parent)).toBe(true);
    }
  });

  it('CCIs é uma aba de Monitoramento, ao lado de Imóveis e Real Estate Equity (24/11/2026)', () => {
    const ccis = findPageByPath('/operacao/ccis')!.page;
    expect(bandPageId(ccis)).toBe('ccis');
    expect(pageViews(ccis)).toEqual([]);
    expect(entityHref({ entityType: 'lastro', id: 'c1' })).toBe('/operacao/ccis/c1/panorama');
  });

  it('a visão acende a mãe na faixa e mostra a troca de visão', () => {
    const simulador = findPageByPath('/operacao/trading/simulador')!.page;
    expect(bandPageId(simulador)).toBe('esteira');
    expect(pageViews(simulador).map((page) => page.label)).toContain('Pré Trading');
    expect(pageViews(findPageByPath('/operacao/trading/esteira')!.page).map((p) => p.id)).toEqual([
      'esteira',
      'simulador',
      'boletas',
      'comite',
    ]);
  });

  it('página sem visões não mostra a troca', () => {
    expect(pageViews(findPageByPath('/operacao/carteiras/gestao-diaria')!.page)).toEqual([]);
  });
});

describe('entidades', () => {
  it('monta o endereço com a aba', () => {
    expect(entityHref({ entityType: 'fundo', id: 'f1', tab: 'risco' })).toBe(
      '/operacao/fundos/f1/risco'
    );
    expect(entityHref({ entityType: 'ativo', id: 'a1' })).toBe('/operacao/ativos/a1/panorama');
    expect(entityHref({ entityType: 'classe', id: 'senior', parentId: 'f1' })).toBe(
      '/operacao/fundos/f1/classes/senior/panorama'
    );
  });

  it('só mostra as abas do tipo, na ordem fixa', () => {
    const portfolio = ENTITIES.find((entity) => entity.id === 'portfolio')!;
    expect(tabsForEntity(portfolio).map((tab) => tab.id)).toEqual([
      'panorama',
      'carteira',
      'resultados',
      'risco',
      'governanca',
    ]);
  });
});
