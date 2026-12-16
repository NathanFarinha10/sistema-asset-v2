import { fundsPublishedByRun } from '@shared/database/publishedPortfolios';
import { runInBackground } from '@shared/events/background';
import { domainEvents } from '@shared/events/domainEvents';

/**
 * A avaliação automática dos controles: quando uma execução da ingestão termina e publicou
 * carteiras, o controle reavalia só os fundos dela, em segundo plano, com a data de hoje (a
 * carteira mais recente de cada subclasse até hoje). Quem envia o arquivo não espera. A execução
 * gravada leva `disparo = carteira_publicada`, e o botão "Avaliar agora" continua existindo.
 *
 * Cada controle registra o seu, no próprio `routes.ts`, passando a função de avaliação: a
 * ingestão não sabe quem escuta.
 */
export const PUBLISHED_TRIGGER = 'carteira_publicada';

export function evaluateOnPublishedPortfolios(
  label: string,
  evaluate: (fundIds: string[], trigger: string) => Promise<unknown>,
): void {
  domainEvents.on('ingestao.execucao_concluida', async ({ runId }) => {
    const fundIds = await fundsPublishedByRun(runId);
    if (fundIds.length === 0) return;
    runInBackground(`${label} (${fundIds.length} fundo(s))`, () =>
      evaluate(fundIds, PUBLISHED_TRIGGER),
    );
  });
}
