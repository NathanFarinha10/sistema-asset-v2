/** Como cada controle chegou à execução que está valendo. */
export function triggerLabel(trigger: string | null): string {
  if (trigger === 'carteira_publicada') return 'automática, ao chegar a carteira';
  if (trigger === 'manual') return 'pelo botão Avaliar agora';
  return trigger ?? '—';
}

/** A tela do controle, onde se reavalia ou se vê o detalhe. */
export const CONTROL_ROUTES: Record<string, string> = {
  enquadramento: '/operacao/controle/enquadramento',
  liquidez: '/operacao/controle/liquidez',
  risco: '/operacao/controle/risco',
};

/** A sub-aba da página do fundo que mostra o controle. */
export const CONTROL_FUND_SUB_TABS: Record<string, string> = {
  enquadramento: 'enquadramento',
  liquidez: 'liquidez',
  risco: 'indicadores',
};
