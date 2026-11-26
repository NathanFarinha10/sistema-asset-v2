import type { UserStatus } from '../schemas/users.schemas';

export const STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
  BLOCKED: 'Bloqueado',
};

/**
 * As áreas de equipe, cada uma com a sua fila em Atividades (divisão de 26/11/2026: as mesas
 * viraram etiqueta). Espelho de `backend/src/shared/domain/areas.ts`; a API recusa área que não
 * esteja lá.
 */
export const WORK_AREAS = [
  { slug: 'analise', label: 'Análise' },
  { slug: 'monitoramento', label: 'Monitoramento' },
  { slug: 'gestao', label: 'Gestão' },
  { slug: 'backoffice', label: 'Backoffice' },
] as const;

export const areaLabel = (slug: string) => WORK_AREAS.find((a) => a.slug === slug)?.label ?? slug;

/** O que cada capacidade quer dizer, na matriz papel × capacidade. */
export const CAPABILITY_LABELS: Record<string, string> = {
  lancar_boleta: 'Lançar boleta',
  estornar_lancamento: 'Estornar lançamento',
  calcular_cota: 'Calcular a cota gerencial',
  enviar_arquivo: 'Enviar e reprocessar arquivo',
  sincronizar_pendencias: 'Sincronizar pendências',
  editar_organizacao: 'Editar a organização',
  editar_classificacao: 'Editar a classificação',
  gerir_enquadramento: 'Avaliar o enquadramento e gerir as regras',
  gerir_liquidez: 'Avaliar a liquidez e gerir os resgates programados',
  ver_passivo: 'Ver os cotistas e as movimentações do passivo',
  gerir_passivo: 'Lançar e anular movimentação de cotista e captação do fundo',
  informar_preco: 'Informar ou anular preço manual',
  gerir_risco: 'Avaliar o risco e gerir os cenários de stress',
  simular_operacao: 'Salvar e arquivar cenários do simulador',
};
