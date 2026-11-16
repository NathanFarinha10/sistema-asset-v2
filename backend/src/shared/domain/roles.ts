/**
 * Os papéis do sistema (ADR 0012). Papel é o que a pessoa pode fazer; o cargo, o que ela é
 * no organograma. Cada papel dá as capacidades de `capabilities.ts`.
 */
export const ROLES = [
  { name: 'Administrador', description: 'Configura a plataforma e os acessos.' },
  { name: 'Diretor de gestão', description: 'Responde pela gestão; aprova no comitê.' },
  {
    name: 'Gestor de portfólio',
    description: 'Gere fundos; decide e emite ordens; aprova no comitê.',
  },
  { name: 'Analista de investimentos', description: 'Origina e analisa operações; emite parecer.' },
  { name: 'Trader', description: 'Executa e rateia as ordens.' },
  {
    name: 'Diretor de risco e compliance',
    description: 'Responde por risco e compliance; aprova no comitê.',
  },
  { name: 'Analista de risco e compliance', description: 'Monitora limites e enquadramento.' },
  { name: 'Operações', description: 'Backoffice: livro, ingestão, liquidação e conciliação.' },
  { name: 'Controller', description: 'Contabilidade, fechamento e conferência de taxas.' },
  { name: 'Comercial e RI', description: 'Relação com clientes, captação e materiais.' },
  {
    name: 'Desenvolvimento',
    description: 'Mantém a plataforma; entra no Painel de Desenvolvimento.',
  },
] as const;
export type RoleName = (typeof ROLES)[number]['name'];

/** Os papéis de antes do ADR 0012 e o nome que passam a ter. */
export const ROLE_RENAMES: Record<string, RoleName> = {
  Gestão: 'Diretor de gestão',
  Mesa: 'Gestor de portfólio',
  'Risco e compliance': 'Analista de risco e compliance',
  Backoffice: 'Operações',
};
