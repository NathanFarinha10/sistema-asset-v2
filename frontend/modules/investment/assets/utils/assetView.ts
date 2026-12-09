import { formatDate } from '@/shared/utils/format';

/** As abas do ativo que já têm conteúdo (a aba sem conteúdo não aparece). */
export const ASSET_TABS = ['panorama', 'carteira', 'cadastro'] as const;
export type AssetTab = (typeof ASSET_TABS)[number];
export const isAssetTab = (tab: string): tab is AssetTab =>
  (ASSET_TABS as readonly string[]).includes(tab);

/**
 * De quando são as carteiras somadas: um dia só, ou o intervalo. A soma de carteiras de dias
 * diferentes não é foto de um dia, e a tela diz isso.
 */
export function positionWindow(oldest: string, newest: string): string {
  return oldest === newest
    ? `Carteiras de ${formatDate(oldest)}`
    : `Carteiras de ${formatDate(oldest)} a ${formatDate(newest)}`;
}

export const SOURCE_LABELS: Record<string, string> = {
  xml_anbima: 'XML do administrador',
  memoria_de_calculo: 'Memória de cálculo',
};

export const EXPOSURE_LABELS: Record<string, string> = {
  propria: 'Própria',
  participacao_intra_fundo: 'Intra-fundo (fora do total)',
};
