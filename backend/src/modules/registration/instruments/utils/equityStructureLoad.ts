import { checkHolders, roundPct } from '@shared/domain/ownership';
import { foldName } from './realEstateLoad';

/**
 * A carga da estrutura do Real Estate Equity no cadastro mestre (pacote real-estate-equity,
 * seções 3.2, 3.3 e 8). Função pura: planeja os cadastros dos 29 empreendimentos e das holdings,
 * as fichas e o quadro societário de cada um. Nada se grava aqui.
 *
 * O que entra e o que não entra:
 * - **Entra:** o empreendimento (um cadastro de participação por projeto, com a SPE e a cidade na
 *   ficha e o código da planilha como identificador), as holdings pelas quais a HDI participa
 *   (TGH, Palme, CINQDI22, Somos, Bird) e o quadro direto de cada SPE, com o percentual da fonte.
 * - **Não entra:** VGV, custo, unidades, status, fluxo, aportes e marcações. São do motor de
 *   projeção e da ingestão da planilha (etapa 3), e o valor da participação vem da carteira.
 * - **A fatia da HDI em cada holding não consta nos dados do sistema anterior** (varia até dentro
 *   da mesma holding: CINQDI22 vai de 59,4% a 99%). O vínculo é gravado sem percentual, e o
 *   look-through da planilha entra como valor informado na ficha, nunca calculado.
 * - **O que não fecha vira pendência, nunca dado errado em silêncio** (regra de dado 7): quadro
 *   que soma mais de 100% (Life: 100,1%), sócio que não casa com holding nenhuma (fica só como
 *   nome), HDI ausente do cadastro.
 */

export const EQUITY_STRUCTURE_LOAD_VERSION = '1.0.0';

/** Uma linha de `estrutura.csv` do pacote. */
export interface LegacyStructureRow {
  empreendimento: string;
  codigo: string;
  /** A sócia (holding) pela qual a HDI participa. */
  socia: string;
  spe: string;
  /** "SOMOS 10.0% · TGH 50.0%". */
  quadro: string;
  hdiLookThroughPct: number | null;
}

/** O que `empreendimentos.json` traz do projeto (só o cadastral). */
export interface LegacyProjectInfo {
  name: string;
  cidade: string | null;
  uf: string | null;
}

/** O instrumento que o cadastro já tem. */
export interface RegistryInstrument {
  id: string;
  name: string;
  category: string;
  identifiers: { kind: string; value: string; source: string }[];
}

export type ProfileValue = string | number | boolean;

/** Quem é o sócio num quadro planejado: o HDI, uma holding/empreendimento da carga ou só um nome. */
export type HolderRef =
  { kind: 'hdi' } | { kind: 'node'; key: string } | { kind: 'name'; name: string };

export interface PlannedHolder {
  ref: HolderRef;
  pct: number | null;
}

export interface NodePlan {
  /** A chave estável na carga: `empreendimento:<código>` ou `holding:<nome>`. */
  key: string;
  role: 'empreendimento' | 'holding';
  name: string;
  /** O código da planilha, identificador do empreendimento (`rotulo_fonte`, fonte sistema_anterior). */
  code: string | null;
  /** O cadastro que já existe para este nó; nulo se vai ser criado. */
  instrumentId: string | null;
  profile: Record<string, ProfileValue>;
  /** O quadro a gravar; nulo quando há pendência que o impede. */
  holders: PlannedHolder[] | null;
  note: string | null;
  pendencies: string[];
}

export interface EquityStructurePlan {
  version: string;
  /** O cadastro da HDI (HIGH DES IMO); nulo se a participação não está no cadastro. */
  hdi: { instrumentId: string; name: string } | null;
  nodes: NodePlan[];
  /** Pendências que não são de um nó só. */
  pendencies: string[];
  counts: {
    empreendimentos: number;
    holdings: number;
    criar: number;
    jaExistem: number;
    quadrosSemPendencia: number;
    quadrosComPendencia: number;
  };
}

/**
 * O cadastro da HDI: como a planilha (`HDI`), a memória de cálculo (`HIGH DES IMO`) e a carteira
 * (`HIGH DESENVOLVIMENTO IMOBILIÁRIO LTDA`) chamam a participação do FII HIGH SUB.
 */
const HDI_NAMES = new Set(['hdi', 'high des imo', 'high desenvolvimento imobiliario ltda']);

/** As palavras do nome, sem acento e sem zero à esquerda nos números ("01" e "1" são o mesmo). */
const tokens = (name: string) =>
  foldName(name)
    .split(/[^a-z0-9&]+/)
    .filter(Boolean)
    .map((token) => token.replace(/^0+(?=\d)/, ''));

const ownerIsHdi = (name: string) => HDI_NAMES.has(foldName(name));

/** "SOMOS 10.0% · TGH 50.0%" -> [{ name: 'SOMOS', pct: 10 }, ...]. */
export function parseQuadro(text: string): { name: string; pct: number }[] | null {
  const parts = text
    .split('·')
    .map((p) => p.trim())
    .filter(Boolean);
  const parsed: { name: string; pct: number }[] = [];
  for (const part of parts) {
    const match = /^(.*?)\s+(\d+(?:\.\d+)?)%$/.exec(part);
    if (!match) return null;
    parsed.push({ name: match[1].trim(), pct: Number(match[2]) });
  }
  return parsed;
}

const INTERMEDIATE_NOTE =
  'A fatia da HDI nesta holding não consta nos dados do sistema anterior (pacote real-estate-equity, 3.3).';

export function planEquityStructure(
  rows: readonly LegacyStructureRow[],
  projects: readonly LegacyProjectInfo[],
  registry: readonly RegistryInstrument[],
): EquityStructurePlan {
  const participations = registry.filter((instrument) => instrument.category === 'participacao');
  const hdiInstrument = participations.find((instrument) => ownerIsHdi(instrument.name)) ?? null;
  const byName = new Map(
    participations.map((instrument) => [foldName(instrument.name), instrument]),
  );
  const projectByName = new Map(projects.map((project) => [foldName(project.name), project]));
  const pendencies: string[] = [];
  if (!hdiInstrument) {
    pendencies.push(
      'A HDI (HIGH DES IMO) não está no cadastro de participações: o vínculo das holdings com ela não foi planejado.',
    );
  }

  // As holdings pelas quais a HDI participa: as sócias da planilha, menos a própria HDI.
  const holdingNames = new Map<string, string>();
  for (const row of rows) {
    if (!ownerIsHdi(row.socia)) holdingNames.set(foldName(row.socia), row.socia.trim());
  }
  const holdingKey = (name: string) => `holding:${foldName(name)}`;

  const nodes: NodePlan[] = [];
  for (const [folded, name] of [...holdingNames.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const existing = byName.get(folded) ?? null;
    nodes.push({
      key: holdingKey(name),
      role: 'holding',
      name,
      code: null,
      instrumentId: existing?.id ?? null,
      profile: { natureza: 'holding' },
      holders: hdiInstrument ? [{ ref: { kind: 'hdi' }, pct: null }] : null,
      note: hdiInstrument ? INTERMEDIATE_NOTE : null,
      pendencies: hdiInstrument
        ? []
        : ['Sem a HDI no cadastro, o quadro da holding não foi planejado.'],
    });
  }

  const refOfOwner = (name: string): HolderRef => {
    if (ownerIsHdi(name)) return { kind: 'hdi' };
    const folded = foldName(name);
    return holdingNames.has(folded)
      ? { kind: 'node', key: holdingKey(holdingNames.get(folded) as string) }
      : { kind: 'name', name: name.trim() };
  };

  for (const row of rows) {
    const existing =
      participations.find((instrument) =>
        instrument.identifiers.some(
          (id) =>
            id.kind === 'rotulo_fonte' &&
            id.source === 'sistema_anterior' &&
            id.value === row.codigo,
        ),
      ) ?? null;
    const info = projectByName.get(foldName(row.empreendimento));
    const node: NodePlan = {
      key: `empreendimento:${row.codigo}`,
      role: 'empreendimento',
      name: row.empreendimento.trim(),
      code: row.codigo,
      instrumentId: existing?.id ?? null,
      profile: {
        natureza: 'empreendimento',
        ...(row.spe.trim() ? { spe_nome: row.spe.trim() } : {}),
        ...(info?.cidade ? { cidade: info.cidade } : {}),
        ...(info?.uf ? { uf: info.uf } : {}),
        ...(row.hdiLookThroughPct !== null
          ? { participacao_efetiva_informada: roundPct(row.hdiLookThroughPct) }
          : {}),
      },
      holders: null,
      note: null,
      pendencies: [],
    };

    const parsed = parseQuadro(row.quadro);
    if (!parsed) {
      node.pendencies.push(`O quadro societário da fonte não pôde ser lido: "${row.quadro}".`);
    } else {
      const planned = parsed.map((item) => ({ ref: refOfOwner(item.name), pct: item.pct }));
      // As regras do quadro valem na carga como valem na tela: chaves no lugar dos ids.
      const asHolders = planned.map((item) =>
        item.ref.kind === 'name'
          ? { instrumentId: null, name: item.ref.name, pct: item.pct }
          : {
              instrumentId: item.ref.kind === 'hdi' ? 'hdi' : item.ref.key,
              name: null,
              pct: item.pct,
            },
      );
      const checked = checkHolders(node.key, asHolders, new Map());
      if (!checked.ok) {
        node.pendencies.push(
          `${checked.message} A fonte traz "${row.quadro}": confira e corrija na tela antes de gravar.`,
        );
      } else {
        node.holders = planned;
      }
    }
    nodes.push(node);
  }

  // Sócio que ficou só como nome mas parece um cadastro que já existe: dica, nunca vínculo
  // automático (o nome não identifica, regra de dado 2).
  const hinted = new Set<string>();
  for (const node of nodes) {
    for (const holder of node.holders ?? []) {
      if (holder.ref.kind !== 'name' || hinted.has(foldName(holder.ref.name))) continue;
      hinted.add(foldName(holder.ref.name));
      const wanted = tokens(holder.ref.name);
      // Uma palavra só ("NOVA") parece com qualquer coisa: só vale a partir de duas.
      if (wanted.length < 2) continue;
      const candidate = participations.find((instrument) => {
        const have = tokens(instrument.name);
        return wanted.every((token) => have.includes(token));
      });
      if (candidate) {
        pendencies.push(
          `O sócio "${holder.ref.name}" ficou só como nome; "${candidate.name}" é um cadastro parecido: confirme e vincule na tela.`,
        );
      }
    }
  }

  const empreendimentos = nodes.filter((n) => n.role === 'empreendimento');
  const quadros = nodes.filter((n) => n.holders !== null);
  return {
    version: EQUITY_STRUCTURE_LOAD_VERSION,
    hdi: hdiInstrument ? { instrumentId: hdiInstrument.id, name: hdiInstrument.name } : null,
    nodes,
    pendencies,
    counts: {
      empreendimentos: empreendimentos.length,
      holdings: nodes.length - empreendimentos.length,
      criar: nodes.filter((n) => n.instrumentId === null).length,
      jaExistem: nodes.filter((n) => n.instrumentId !== null).length,
      quadrosSemPendencia: quadros.length,
      quadrosComPendencia: nodes.length - quadros.length,
    },
  };
}
