// Gera shared/config/navigation.data.ts a partir de docs/plano/navegacao.json (ADR 0009).
// Uso: npm run nav:generate. O teste de paridade falha se os dois divergirem.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sourcePath = fileURLToPath(new URL('../../docs/plano/navegacao.json', import.meta.url));
const targetPath = fileURLToPath(new URL('../shared/config/navigation.data.ts', import.meta.url));

const source = JSON.parse(readFileSync(sourcePath, 'utf8'));

const page = (raw) => ({
  id: raw.id,
  label: raw.label,
  route: raw.rota,
  question: raw.pergunta,
  ...(raw.conteudo ? { content: raw.conteudo } : {}),
  actions: raw.acoes ?? [],
  ...(raw.emBreve ? { comingSoon: true } : {}),
  ...(raw.entidade ? { entity: raw.entidade } : {}),
  ...(raw.mesa ? { desk: raw.mesa } : {}),
  ...(raw.dentroDe ? { parent: raw.dentroDe } : {}),
  ...(raw.rotuloNaFaixa ? { bandLabel: raw.rotuloNaFaixa } : {}),
  ...(raw.detalhe ? { detailRoute: raw.detalhe } : {}),
  ...(raw.ferramentas
    ? { tools: raw.ferramentas.map((tool) => ({ label: tool.label, route: tool.rota })) }
    : {}),
});

const data = {
  version: source.versao,
  tabs: source.abas.map((tab) => ({ id: tab.id, label: tab.label, question: tab.pergunta })),
  desks: source.mesas.map((desk) => ({ id: desk.id, label: desk.label })),
  sections: source.secoes.map((section) => ({
    id: section.id,
    label: section.label,
    icon: section.icone,
    description: section.descricao,
    domain: section.dominio,
    entryRoute: section.abreEm,
    hasDeskSelector: Boolean(section.faixa?.seletorDeMesa),
    hasReferenceDate: Boolean(section.faixa?.dataDeReferencia),
    groups: section.grupos.map((group) => ({ label: group.label, pages: group.paginas.map(page) })),
  })),
  entities: source.entidades.map((entity) => ({
    id: entity.id,
    label: entity.label,
    route: entity.rota,
    ...(entity.rotaCurta ? { shortRoute: entity.rotaCurta } : {}),
    tabs: entity.abas,
    subTabs: entity.subAbas ?? {},
  })),
  devPanel: {
    label: source.painelDesenvolvimento.label,
    entryRoute: source.painelDesenvolvimento.abreEm,
    pages: source.painelDesenvolvimento.paginas.map(page),
  },
  flows: source.fluxos.map((flow) => ({ id: flow.id, label: flow.label, steps: flow.passos })),
  routesOutsideSidebar: source.rotasForaDaBarra.map((item) => ({
    route: item.rota,
    label: item.label,
  })),
};

const output = `// ARQUIVO GERADO por scripts/generate-navigation.mjs a partir de docs/plano/navegacao.json.
// Não edite à mão: altere o JSON e rode \`npm run nav:generate\`.
import type { NavigationData } from './navigation.types';

export const NAVIGATION_DATA: NavigationData = ${JSON.stringify(data, null, 2)};
`;

writeFileSync(targetPath, output);
console.log(`navigation.data.ts gerado (versão ${data.version}).`);
