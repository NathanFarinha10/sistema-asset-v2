import { isPlaceholderIsin, realIsin } from '@shared/domain/isin';

import type { NormalizedLine } from '../../types/anbima.types';

/**
 * A classe de cada `<fundo>` e as linhas que são a própria casa (pacote, regras 1, 2 e 18;
 * Armadilhas 2 e 6; decisões do usuário 1 e 2).
 *
 * A classe vem do cadastro mestre: o `<isin>` do header é só um identificador a casar. O de
 * preenchimento não escolhe classe sozinho.
 */

/** Uma classe do fundo, como o cadastro a conhece. */
export interface FundClassRef {
  classId: string;
  /** ISINs reais da classe (tabela de correspondência). */
  isins: string[];
  /** Chaves provisórias da memória (`MEMORIA-…`), enquanto a classe não tem ISIN. */
  provisionalKeys?: string[];
}

/**
 * Decisão registrada sobre um header que não identifica a classe: no período, o ISIN do
 * header vale como a classe indicada.
 */
export interface HeaderClassDecision {
  fundCnpj: string;
  headerIsin: string;
  from: string;
  to: string;
  classIsin: string;
  /** Quem decidiu, quando e por quê (proveniência). */
  reason: string;
}

/**
 * FIDC HIGH BRAVE: o header trouxe `BR0000000000` de 29/05 a 08/07/2026 e `BR0SKGCTF003` a
 * partir de 09/07, com a mesma quantidade de cotas (4.466,39443) e a cota contínua. É a mesma
 * classe; o administrador cadastrou o ISIN depois.
 */
export const HEADER_CLASS_DECISIONS: HeaderClassDecision[] = [
  {
    fundCnpj: '66940344000199',
    headerIsin: 'BR0000000000',
    from: '2026-05-29',
    to: '2026-07-08',
    classIsin: 'BR0SKGCTF003',
    reason:
      'Decisão do usuário em 04/11/2026 (pacote ingestao-xml-anbima, decisão 2): mesma quantidade de cotas e cota contínua na troca de ISIN.',
  },
];

export type HeaderClassResult =
  | { status: 'casada'; classId: string; via: 'isin' | 'decisao'; decision?: HeaderClassDecision }
  | {
      status: 'pendente';
      reason: 'isin_de_preenchimento' | 'isin_sem_classe' | 'sem_isin';
      headerIsin: string | null;
    };

export function resolveHeaderClass(
  input: { fundCnpj: string; positionDate: string; headerIsin: string | null },
  classes: FundClassRef[],
  decisions: HeaderClassDecision[] = HEADER_CLASS_DECISIONS,
): HeaderClassResult {
  const byIsin = (isin: string) => classes.find((fundClass) => fundClass.isins.includes(isin));
  const isin = realIsin(input.headerIsin);

  if (isin) {
    const found = byIsin(isin);
    return found
      ? { status: 'casada', classId: found.classId, via: 'isin' }
      : { status: 'pendente', reason: 'isin_sem_classe', headerIsin: isin };
  }

  const headerIsin = input.headerIsin?.trim().toUpperCase() ?? null;
  const decision = decisions.find(
    (candidate) =>
      candidate.fundCnpj === input.fundCnpj &&
      candidate.headerIsin === headerIsin &&
      candidate.from <= input.positionDate &&
      input.positionDate <= candidate.to,
  );
  const decided = decision && byIsin(decision.classIsin);
  if (decision && decided) {
    return { status: 'casada', classId: decided.classId, via: 'decisao', decision };
  }
  return {
    status: 'pendente',
    reason: isPlaceholderIsin(headerIsin) ? 'isin_de_preenchimento' : 'sem_isin',
    headerIsin,
  };
}

/** Como a linha conta para a exposição da casa. */
export type LineExposure = 'propria' | 'participacao_intra_fundo';

/**
 * A linha cujo ISIN é **outra classe do mesmo fundo** é participação intra-fundo: fica no
 * ABOR como veio, mas não entra em exposição nem no consolidado (decisão do usuário 1). No
 * FII HIGH, as 87 linhas da MZ com o ISIN da SUB somam R$ 90,9 mi que já estão dentro da
 * HIGH DES IMO da SUB; o sistema anterior as contava duas vezes.
 */
export function lineExposure(
  line: Pick<NormalizedLine, 'isin' | 'block'>,
  ownClassIsins: readonly string[],
  fundClassIsins: readonly string[],
): LineExposure {
  if (line.block === 'caixa') return 'propria';
  const isin = realIsin(line.isin);
  if (!isin || ownClassIsins.includes(isin)) return 'propria';
  return fundClassIsins.includes(isin) ? 'participacao_intra_fundo' : 'propria';
}
