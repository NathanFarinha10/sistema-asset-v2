/**
 * Os acessos que a trilha de auditoria registra (entrada, saída e senha): o código estável e o
 * texto que a tela escreve. Mora em `shared` porque o módulo de acesso grava e o de Auditoria lê.
 */
export const ACCESS_ACTIONS = {
  login: 'Entrou',
  login_recusado: 'Tentou entrar e foi recusada',
  logout: 'Saiu',
  senha_codigo: 'Pediu o código de nova senha',
  senha_redefinida: 'Redefiniu a senha',
} as const;

export type AccessAction = keyof typeof ACCESS_ACTIONS;
