/**
 * As etiquetas de mesa de uma atividade (a mesa não é fila): a lista de slugs que a tela liga e
 * desliga. As mesas vêm da organização; aqui só se monta a lista.
 */

/** Liga a mesa se estava desligada, desliga se estava ligada; a ordem de escolha se mantém. */
export const toggleDesk = (current: readonly string[], slug: string): string[] =>
  current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];

/** O nome da mesa para exibir; sem a mesa no catálogo (encerrada, por exemplo), o próprio slug. */
export const deskName = (catalog: readonly { slug: string; nome: string }[], slug: string) =>
  catalog.find((desk) => desk.slug === slug)?.nome ?? slug;
