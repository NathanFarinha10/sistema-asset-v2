/**
 * Onde duas bases de crédito falam do mesmo ativo (pacote gestao-de-ccis, seção 1.8; AGENTS.md do
 * sistema anterior §19). A CCI tem dois cadastros possíveis: os fatos da servicer e a carteira do
 * administrador do fundo que a detém (uma posição de título privado). São fontes independentes e,
 * quando uma exposição existe nas duas, somá-las conta duas vezes.
 *
 * O cruzamento existe para DIZER ISSO EM VOZ ALTA antes de alguém somar as duas leituras: é aviso,
 * não dedução, e nada aqui apaga ou ajusta valor. A solução de fundo é a identidade única do cadastro
 * (ADR 0005): quando o CETIP da CCI for carregado, a proposta de união junta os dois instrumentos.
 */

export interface MatchContract {
  id: string;
  code: string;
  /** O código na instituição financeira (CETIP), a ponte com a carteira. */
  ifCode: string | null;
  balance: number | null;
}

export interface MatchPosition {
  code: string | null;
  isin: string | null;
  description: string;
  value: number;
  fund: string;
}

export interface PortfolioMatch {
  contractId: string;
  code: string;
  /** O identificador que casou (o código da servicer ou o IF). */
  matchedBy: string;
  fund: string;
  servicerBalance: number;
  portfolioValue: number;
}

/** Só letras e números, em maiúsculas: pontuação e caixa não impedem o encontro. */
const alphanumeric = (text: string | null | undefined) =>
  (text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Chave curta demais casaria por acidente ("1", "CRI"). */
const MIN_KEY_LENGTH = 6;

export function matchWithPortfolio(
  contracts: readonly MatchContract[],
  positions: readonly MatchPosition[],
): PortfolioMatch[] {
  const byKey = new Map<string, MatchPosition>();
  for (const position of positions) {
    for (const raw of [position.code, position.isin, position.description]) {
      const key = alphanumeric(raw);
      if (key.length >= MIN_KEY_LENGTH && !byKey.has(key)) byKey.set(key, position);
    }
  }

  const matches: PortfolioMatch[] = [];
  for (const contract of contracts) {
    for (const raw of [contract.code, contract.ifCode]) {
      const key = alphanumeric(raw);
      const position = key.length >= MIN_KEY_LENGTH ? byKey.get(key) : undefined;
      if (!position) continue;
      matches.push({
        contractId: contract.id,
        code: contract.code,
        matchedBy: raw as string,
        fund: position.fund,
        servicerBalance: contract.balance ?? 0,
        portfolioValue: position.value,
      });
      break; // uma CCI casa uma vez: o primeiro identificador basta
    }
  }
  return matches;
}
