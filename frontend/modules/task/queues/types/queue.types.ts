/** Rótulos da fila: o que a pessoa lê no lugar dos códigos da API. */

export const STATUS_LABELS: Record<string, string> = {
  aberto: 'Na fila',
  em_andamento: 'Em andamento',
  aguardando_terceiro: 'Aguardando terceiro',
  resolvido: 'Resolvido',
  cancelado: 'Cancelado',
};

export const PRIORITY_LABELS: Record<string, string> = {
  urgente: 'Urgente',
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
};

export const ORIGIN_LABELS: Record<string, string> = {
  pessoa: 'Atividade',
  esteira: 'Esteira',
  ingestao: 'Ingestão',
  cadastro: 'Cadastro',
  reconciliacao: 'Reconciliação',
  agenda: 'Agenda',
  solicitacao: 'Solicitação',
  estruturacao: 'Estruturação de fundo',
  oportunidade: 'Oportunidade de fundo',
  relacionamento: 'Relações com Investidores',
};

export const EVENT_LABELS: Record<string, string> = {
  criado: 'Aberto',
  reencontrado: 'Reencontrado',
  puxado: 'Puxado',
  devolvido: 'Devolvido à fila',
  aguardando: 'Aguardando terceiro',
  retomado: 'Retomado',
  resolvido: 'Resolvido',
  cancelado: 'Cancelado',
  reaberto: 'Reaberto',
  area_alterada: 'Mudou de área',
  // Só aparece em evento antigo: a etiqueta de mesa saiu do sistema.
  mesas_alteradas: 'Etiqueta alterada',
  documento_anexado: 'Documento anexado',
  documento_retirado: 'Documento retirado',
  lembrete_criado: 'Lembrete criado',
  lembrete_cancelado: 'Lembrete cancelado',
  atribuido: 'Delegado',
  comentario: 'Comentário',
};

export const DETAIL_LABELS: Record<string, string> = {
  mensagem: 'O que o leitor achou',
  caminho: 'Onde no arquivo',
  valor: 'Valor que chegou',
  identificadores: 'Identificadores da linha',
  instrumentos: 'Instrumentos em disputa',
  arquivos: 'Arquivos',
  motivo: 'Motivo',
  nome: 'Nome',
  isin: 'ISIN',
  cnpj: 'CNPJ',
  cnpjs: 'CNPJs',
  papeis: 'Papéis do emissor',
  gestora_cnpj: 'CNPJ da gestora',
  taxas: 'Taxas',
  de: 'De',
  ate: 'Até',
  classe_sugerida: 'Subclasse sugerida',
  tipo_sugerido: 'Tipo sugerido',
  identificador: 'Identificador',
};

export type QueueActionName =
  | 'puxar'
  | 'devolver'
  | 'aguardar'
  | 'retomar'
  | 'resolver'
  | 'cancelar'
  | 'reabrir'
  | 'delegar'
  | 'comentar';

/** As ações que pedem comentário (o motivo fica no evento). */
export const ACTIONS_NEEDING_COMMENT: readonly QueueActionName[] = [
  'aguardar',
  'cancelar',
  'reabrir',
  'comentar',
];

export const label = (labels: Record<string, string>, value: string | null) =>
  value === null ? '—' : (labels[value] ?? value);

/** As colunas do quadro de Minhas tarefas: a faixa do prazo, que a API calcula. */
export const DUE_BUCKETS = [
  { id: 'atrasado', label: 'Atrasadas' },
  { id: 'hoje', label: 'Hoje' },
  { id: 'proximos_dias', label: 'Próximos 5 dias úteis' },
  { id: 'depois', label: 'Depois' },
  { id: 'sem_prazo', label: 'Sem prazo' },
] as const;
