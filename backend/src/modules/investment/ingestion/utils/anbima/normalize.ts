import type {
  AnbimaLine,
  AnbimaOperation,
  NormalizedLine,
  RawBlock,
} from '../../types/anbima.types';

import { parseDecimal, parseLayoutDate } from './parser';

/**
 * Do bloco do XML para a linha comum (pacote, regras 3 a 6). Função pura.
 *
 * Valor da linha por bloco:
 * - título público, privado e ação: `valorfindisp` + `valorfinemgar` − `tributos`;
 * - opção: `valorfinanceiro` − `tributos`;
 * - cota: `qtdisponivel` × `puposicao` − `tributos` (o bloco não traz valor financeiro);
 * - caixa: `saldo` (pode ser negativo: é saldo devedor, não erro);
 * - imóvel: `valorcontabil`.
 *
 * PU é `puposicao`; quantidade é `qtdisponivel` (a quantidade em garantia não soma, mas o
 * valor em garantia soma). PDD é `percprovcred`.
 */

const num = (raw: RawBlock, key: string): number | null =>
  raw[key] === undefined ? null : (parseDecimal(raw[key]) ?? null);
const n0 = (raw: RawBlock, key: string): number => num(raw, key) ?? 0;
const text = (raw: RawBlock, key: string): string | null => raw[key] ?? null;
const date = (raw: RawBlock, key: string): string | null =>
  raw[key] === undefined ? null : (parseLayoutDate(raw[key]) ?? null);

function operationOf(raw: RawBlock): AnbimaOperation | null {
  const value = raw.classeoperacao?.toUpperCase();
  return value === 'C' || value === 'V' || value === 'T' ? value : null;
}

/**
 * Sinal da operação, conferido contra o `<valorativos>` do Xeque-Mate: das quatro
 * convenções, só "V negativa, T fora" fecha. A ação tomada em aluguel é de terceiros; fica
 * com valor zero e a face em `notional`.
 */
export function signedValue(operation: AnbimaOperation | null, face: number): number {
  if (operation === 'V') return -face;
  if (operation === 'T') return 0;
  return face;
}

export function normalizeLine(line: AnbimaLine): NormalizedLine {
  const raw = line.fields;
  const base = {
    block: line.block,
    order: line.order,
    code: null as string | null,
    isin: text(raw, 'isin'),
    issuerCnpj: null as string | null,
    indexer: text(raw, 'indexador'),
    maturity: null as string | null,
    quantity: num(raw, 'qtdisponivel'),
    unitPrice: num(raw, 'puposicao'),
    provisionPct: num(raw, 'percprovcred'),
    riskLevel: text(raw, 'nivelrsc'),
  };
  const operation = operationOf(raw);

  switch (line.block) {
    case 'titpublico':
    case 'titprivado': {
      const face = n0(raw, 'valorfindisp') + n0(raw, 'valorfinemgar') - n0(raw, 'tributos');
      const code = text(raw, 'codativo');
      const fallback = line.block === 'titpublico' ? 'Título público' : 'Título privado';
      const label = code ?? base.isin ?? fallback;
      return {
        ...base,
        code,
        issuerCnpj: line.block === 'titprivado' ? text(raw, 'cnpjemissor') : null,
        maturity: date(raw, 'dtvencimento'),
        description: line.repo ? `${label} (compromissada)` : label,
        marketValue: signedValue(operation, face),
        operation,
        notional: face,
      };
    }
    case 'acoes': {
      const face = n0(raw, 'valorfindisp') + n0(raw, 'valorfinemgar') - n0(raw, 'tributos');
      const code = text(raw, 'codativo');
      return {
        ...base,
        code,
        indexer: 'RV',
        description: code ?? base.isin ?? 'Ação ou cota listada',
        marketValue: signedValue(operation, face),
        operation,
        notional: face,
      };
    }
    case 'opcoesacoes': {
      const face = n0(raw, 'valorfinanceiro') - n0(raw, 'tributos');
      const code = text(raw, 'codativo');
      const underlying = text(raw, 'ativobase');
      const label = code ?? base.isin ?? 'Opção';
      return {
        ...base,
        code,
        indexer: 'RV',
        maturity: date(raw, 'dtvencimento'),
        description: underlying ? `${label} sobre ${underlying}` : label,
        marketValue: signedValue(operation, face),
        operation,
        notional: face,
      };
    }
    case 'cotas': {
      const face = n0(raw, 'qtdisponivel') * n0(raw, 'puposicao') - n0(raw, 'tributos');
      const fundCnpj = text(raw, 'cnpjfundo');
      return {
        ...base,
        issuerCnpj: fundCnpj,
        description: base.isin ?? fundCnpj ?? 'Cota de fundo',
        marketValue: face,
        operation: 'C',
        notional: face,
      };
    }
    case 'caixa': {
      const balance = n0(raw, 'saldo');
      const bank = text(raw, 'isininstituicao');
      return {
        ...base,
        isin: bank,
        description: `Caixa (${bank ?? 'conta'})`,
        quantity: null,
        unitPrice: null,
        marketValue: balance,
        operation: 'C',
        notional: balance,
      };
    }
    case 'imoveis': {
      const value = n0(raw, 'valorcontabil');
      const place = [text(raw, 'cidade'), text(raw, 'estado')].filter(Boolean).join('/');
      return {
        ...base,
        isin: null,
        code: text(raw, 'matricula'),
        description: [text(raw, 'nomecomercial'), place].filter(Boolean).join(' — ') || 'Imóvel',
        quantity: null,
        unitPrice: null,
        marketValue: value,
        operation: 'C',
        notional: value,
      };
    }
  }
}

export function normalizeLines(lines: AnbimaLine[]): NormalizedLine[] {
  return lines.map(normalizeLine);
}
