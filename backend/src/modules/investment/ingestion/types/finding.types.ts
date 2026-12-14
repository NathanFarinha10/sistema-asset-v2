/**
 * O que a ingestão acha num arquivo. Nada disso é erro na tela: **todo achado vira pendência
 * com dono** (ADR 0007; AGENTS.md, regra de dado 7), e o arquivo bruto fica guardado para
 * ser reprocessado depois da correção.
 *
 * A severidade diz só se o achado impede publicar a carteira: `erro` impede, `aviso` não
 * (campo desconhecido, linha sem par).
 */

export type FindingSeverity = 'erro' | 'aviso';

export const FINDING_CODES = {
  falha_tecnica: 'Falha técnica na execução',
  leiaute_desconhecido: 'Leiaute desconhecido',
  xml_malformado: 'XML malformado',
  xml_fora_do_contexto: 'XML pendente na Gestão Diária',
  sem_fundo: 'Arquivo sem <fundo>',
  sem_header: '<fundo> sem <header>',
  bloco_desconhecido: 'Bloco que o leitor não conhece',
  bloco_sem_leitor: 'Bloco do leiaute ainda sem leitor',
  campo_desconhecido: 'Campo que o leitor não conhece',
  campo_repetido: 'Campo repetido no mesmo bloco',
  campo_obrigatorio_ausente: 'Campo obrigatório ausente',
  numero_invalido: 'Número inválido',
  data_invalida: 'Data inválida',
  operacao_invalida: 'Natureza da operação inválida',
  credito_debito_invalido: 'Sentido da provisão inválido',
  fundo_sem_cadastro: 'Fundo que o cadastro não conhece',
  classe_nao_casada: 'Classe do header sem casamento',
  linha_sem_par: 'Linha sem instrumento no cadastro',
  linha_em_conflito: 'Linha reivindicada por dois instrumentos',
  carteira_manual: 'Carteira montada à mão a partir de um XML',
} as const;
export type FindingCode = keyof typeof FINDING_CODES;

export interface IngestionFinding {
  code: FindingCode;
  severity: FindingSeverity;
  /** Onde no arquivo: `fundo[1]/titprivado[3]/coupom`. */
  path: string;
  /** O que a pessoa lê, em português, sem prefixo técnico. */
  message: string;
  /** O valor que chegou, quando houver. */
  value?: string;
  /** O que a pessoa precisa para decidir (identificadores, instrumentos em disputa). */
  details?: Record<string, unknown>;
}
