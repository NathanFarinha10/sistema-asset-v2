import type { UserStatus } from '../schemas/users.schemas';

export const STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: 'Ativo',
  INACTIVE: 'Inativo',
  BLOCKED: 'Bloqueado',
};

/**
 * As áreas de trabalho, cada uma com a sua fila em Atividades. Espelho de
 * `backend/src/shared/domain/areas.ts`; a API recusa área que não esteja lá.
 */
export const WORK_AREAS = [
  { slug: 'backoffice', label: 'Backoffice' },
  { slug: 'mesa-credito', label: 'Mesa de crédito privado' },
  { slug: 'mesa-real-estate', label: 'Mesa de real estate' },
  { slug: 'mesa-renda-fixa', label: 'Mesa de renda fixa e caixa' },
  { slug: 'mesa-renda-variavel', label: 'Mesa de renda variável e fundos' },
  { slug: 'mesa-derivativos', label: 'Mesa de derivativos' },
  { slug: 'risco-compliance', label: 'Risco e compliance' },
  { slug: 'comercial', label: 'Comercial' },
  { slug: 'gestao', label: 'Gestão' },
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
