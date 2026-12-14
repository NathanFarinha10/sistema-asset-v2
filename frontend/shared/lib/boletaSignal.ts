import { createRefreshSignal } from './refreshSignal';

/**
 * Avisa as listas (quadro de boletas, movimentações do fundo) que uma boleta ou movimentação
 * mudou: quem grava chama `notify()`, quem lista soma `useVersion()` à chave da leitura.
 */
export const boletaSignal = createRefreshSignal();
