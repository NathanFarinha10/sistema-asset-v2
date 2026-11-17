import { logger } from '@shared/logger';

/**
 * Avisos entre módulos sem import cruzado (módulo não importa módulo): quem publica não sabe
 * quem escuta. O ouvinte roda depois da resposta e nunca derruba quem publicou; a falha vai
 * para o log, e o trabalho pode ser refeito (a sincronização é idempotente).
 */
export interface DomainEventMap {
  /** Uma execução da ingestão terminou (lida, recusada ou com falha). */
  'ingestao.execucao_concluida': { runId: string; fileId: string };
  /**
   * O cadastro ganhou identificadores (instrumento novo ou identificador incluído): as carteiras
   * com aquele papel sem par podem casar agora. `identifiers` no formato `tipo:valor`, o mesmo
   * dos achados `linha_sem_par` da ingestão.
   */
  'cadastro.identificadores_incluidos': { instrumentId: string; identifiers: string[] };
  /**
   * Um fundo foi criado no Cadastro a partir de um fundo em estruturação (Oportunidades): a
   * estruturação passa a apontar para ele.
   */
  'cadastro.fundo_criado_da_estruturacao': { fundId: string; structuringId: string };
  /** Um instrumento foi criado no Cadastro a partir de um ativo em análise (Novos Ativos). */
  'cadastro.instrumento_criado_do_ativo': { instrumentId: string; prospectId: string };
  /** A esteira de Trading abriu uma operação a partir de um ativo recomendado (Novos Ativos). */
  'esteira.operacao_aberta_do_ativo': { operationId: string; prospectId: string };
}

type Handler<K extends keyof DomainEventMap> = (payload: DomainEventMap[K]) => Promise<void>;

const handlers: { [K in keyof DomainEventMap]?: Handler<K>[] } = {};

export const domainEvents = {
  on<K extends keyof DomainEventMap>(name: K, handler: Handler<K>): void {
    const list = (handlers[name] ?? []) as Handler<K>[];
    list.push(handler);
    handlers[name] = list as (typeof handlers)[K];
  },

  /** Publica e espera os ouvintes; erro de ouvinte é registrado, nunca relançado. */
  async emit<K extends keyof DomainEventMap>(name: K, payload: DomainEventMap[K]): Promise<void> {
    const list = (handlers[name] ?? []) as Handler<K>[];
    for (const handler of list) {
      try {
        await handler(payload);
      } catch (error) {
        logger.error('domain_event_handler_failed', {
          event: name,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  },
};
