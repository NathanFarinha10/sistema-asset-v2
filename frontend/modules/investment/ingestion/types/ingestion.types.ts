/** Rótulos da Ingestão: o que a pessoa lê no lugar dos códigos da API. */

export const FILE_FILTERS = ['com_pendente', 'com_achado', 'nao_concilia', 'recusado'] as const;
export type FileFilter = (typeof FILE_FILTERS)[number];

export const FILE_FILTER_LABELS: Record<FileFilter, string> = {
  com_pendente: 'Cadastro ou leitura pendente',
  com_achado: 'Com ocorrências',
  nao_concilia: 'Valores divergentes',
  recusado: 'Recusado',
};

export const RUN_STATUS_LABELS: Record<string, string> = {
  em_execucao: 'Em execução',
  concluida: 'Lido',
  recusada: 'Recusado',
  falhou: 'Falha técnica',
};

export const RUN_TRIGGER_LABELS: Record<string, string> = {
  envio: 'Envio',
  gestao_diaria: 'Gestão Diária',
  reprocessamento: 'Reprocessamento',
};

export const CLASS_MATCH_LABELS: Record<string, string> = {
  isin: 'Identificada pelo ISIN do arquivo',
  decisao: 'por decisão registrada',
  isin_de_preenchimento: 'O arquivo informa um ISIN genérico',
  isin_sem_classe: 'ISIN sem subclasse no cadastro',
  sem_isin: 'O arquivo não informa um ISIN',
  fundo_sem_cadastro: 'fundo sem cadastro',
  classe_unica: 'pela classe única do fundo',
  chave_provisoria: 'pela chave provisória da memória',
  chave_provisoria_sem_classe: 'chave provisória sem subclasse no cadastro',
};

export const FINDING_LABELS: Record<string, string> = {
  falha_tecnica: 'Falha técnica',
  leiaute_desconhecido: 'Leiaute desconhecido',
  xml_malformado: 'XML malformado',
  xml_fora_do_contexto: 'XML pendente na Gestão Diária',
  sem_fundo: 'Arquivo sem fundo',
  sem_header: 'Fundo sem header',
  bloco_desconhecido: 'Bloco desconhecido',
  bloco_sem_leitor: 'Bloco sem leitor',
  campo_desconhecido: 'Campo fora do leiaute',
  campo_repetido: 'Campo repetido',
  campo_obrigatorio_ausente: 'Campo obrigatório ausente',
  numero_invalido: 'Número inválido',
  data_invalida: 'Data inválida',
  operacao_invalida: 'Operação inválida',
  credito_debito_invalido: 'Sentido da provisão inválido',
  fundo_sem_cadastro: 'Fundo sem cadastro',
  classe_nao_casada: 'Subclasse sem casamento',
  linha_sem_par: 'Papel sem cadastro',
  linha_em_conflito: 'Papel com dois cadastros',
};

export const BLOCK_LABELS: Record<string, string> = {
  titpublico: 'Título público',
  titprivado: 'Título privado',
  acoes: 'Ação',
  opcoesacoes: 'Opção',
  cotas: 'Cota',
  caixa: 'Caixa',
  imoveis: 'Imóvel',
};

export const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  xml_gestao_diaria: 'XML da Gestão Diária',
  memoria_de_calculo: 'Memória de cálculo',
  sistema_anterior: 'Histórico importado',
};

export const label = (labels: Record<string, string>, value: string | null) =>
  value === null ? '—' : (labels[value] ?? value);
