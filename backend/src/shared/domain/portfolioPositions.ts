import { formatCnpj } from './cnpj';
import type { RulePosition } from './complianceRules';
import { BLOCK_SEGMENTS, CATEGORY_SEGMENTS, type Segment } from './segments';

/**
 * Os segmentos em que um ativo tem de ter emissor para a regra de emissor enxergá-lo. Imóvel e
 * caixa não têm emissor; título público é do Tesouro; a cota de fundo é o seu próprio emissor.
 */
export const ISSUER_REQUIRED_SEGMENTS = ['credito_privado', 'renda_variavel'];

/** As categorias do cadastro em que o emissor gravado é a securitizadora, não o devedor. */
export const SECURITIZED_CATEGORIES = ['cri', 'cra'];

/**
 * Da carteira do administrador às posições que as regras leem. Puro. Promovido a `shared/`
 * porque o Enquadramento e o Risco medem a concentração sobre as mesmas posições. O que é
 * declarado aqui, e não deduzido (decisões do usuário de 13/11/2026):
 * - o segmento é o da categoria do cadastro; sem cadastro, o do bloco do arquivo;
 * - o emissor é o do cadastro; sem cadastro, o do arquivo;
 * - a cota de fundo é emissor por subclasse investida (cada instrumento de cota é um emissor), e
 *   não por CNPJ: a Senior V e a Subordinada do mesmo fundo não somam;
 * - o emissor de CRI e CRA é a securitizadora, e a posição leva a marca;
 * - os lotes do mesmo instrumento somam na regra por ativo;
 * - o caixa é uma linha só.
 */

export interface PortfolioLine {
  block: string;
  description: string;
  isin: string | null;
  code: string | null;
  issuerCnpj: string | null;
  indexer: string | null;
  marketValue: number;
  /** `propria` ou `participacao_intra_fundo` (a cota de uma subclasse do próprio fundo). */
  exposure: string;
  instrumentId: string | null;
}

export interface InstrumentInfo {
  name: string;
  category: string;
  issuerCnpj: string | null;
}

export interface CompliancePosition extends RulePosition {
  segment: Segment;
  instrumentId: string | null;
  /** O emissor gravado é a securitizadora (CRI e CRA). */
  securitized: boolean;
  /** Devia ter emissor e não tem: a regra de emissor não a enxerga. */
  missingIssuer: boolean;
}

export interface BuiltPositions {
  positions: CompliancePosition[];
  /** Blocos do arquivo que não estão na tabela de segmentos: a linha fica de fora, com aviso. */
  unknownBlocks: string[];
  /** Cotas de subclasses do próprio fundo deixadas de fora (só na base "fundo"). */
  intraFund: { count: number; value: number };
}

export function buildPositions(
  lines: PortfolioLine[],
  instruments: Map<string, InstrumentInfo>,
  issuerNames: Map<string, string>,
  options: { skipIntraFund: boolean },
): BuiltPositions {
  const positions: CompliancePosition[] = [];
  const unknown = new Set<string>();
  const intraFund = { count: 0, value: 0 };
  let cash = 0;
  let hasCash = false;

  for (const line of lines) {
    const info = line.instrumentId ? (instruments.get(line.instrumentId) ?? null) : null;
    const segment = (info && CATEGORY_SEGMENTS[info.category]) ?? BLOCK_SEGMENTS[line.block];
    if (!segment) {
      unknown.add(line.block);
      continue;
    }
    if (segment === 'caixa') {
      cash += line.marketValue;
      hasCash = true;
      continue;
    }
    if (options.skipIntraFund && line.exposure === 'participacao_intra_fundo') {
      intraFund.count += 1;
      intraFund.value += line.marketValue;
      continue;
    }
    const name = info?.name ?? line.description;
    const assetKey = line.instrumentId ?? `linha:${line.isin ?? line.code ?? line.description}`;
    let issuer: string | null;
    let issuerLabel: string | null;
    if (segment === 'fundos') {
      issuer = `cota:${assetKey}`;
      issuerLabel = name;
    } else {
      issuer = info?.issuerCnpj ?? line.issuerCnpj ?? null;
      issuerLabel = issuer ? (issuerNames.get(issuer) ?? formatCnpj(issuer)) : null;
    }
    positions.push({
      segment,
      description: name,
      issuer,
      issuerLabel,
      indexer: line.indexer,
      marketValue: line.marketValue,
      assetKey,
      instrumentId: line.instrumentId,
      securitized: Boolean(info && SECURITIZED_CATEGORIES.includes(info.category)),
      missingIssuer: !issuer && ISSUER_REQUIRED_SEGMENTS.includes(segment),
    });
  }
  if (hasCash) {
    positions.push({
      segment: 'caixa',
      description: 'Caixa',
      issuer: null,
      issuerLabel: null,
      indexer: null,
      marketValue: cash,
      assetKey: 'caixa',
      instrumentId: null,
      securitized: false,
      missingIssuer: false,
    });
  }
  return { positions, unknownBlocks: [...unknown], intraFund };
}
