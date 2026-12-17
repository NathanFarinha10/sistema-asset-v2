import { z } from 'zod';

/** Quantos documentos ficaram fora do que vale hoje, por motivo (resposta do Cadastro). */
export const outsideCurrentSchema = z.object({
  vencidos: z.number(),
  substituidos: z.number(),
  retirados: z.number(),
  comunicados: z.number(),
});
export type OutsideCurrent = z.infer<typeof outsideCurrentSchema>;

/**
 * O aviso do Cadastro sobre o que não aparece ali ("2 versões anteriores, 1 vencido"); `null`
 * quando nada ficou de fora. O Histórico da Governança traz tudo.
 */
export function outsideNote(outside: OutsideCurrent): string | null {
  const kinds: readonly [number, string, string][] = [
    [outside.comunicados, 'comunicado', 'comunicados'],
    [outside.substituidos, 'versão anterior', 'versões anteriores'],
    [outside.vencidos, 'vencido', 'vencidos'],
    [outside.retirados, 'retirado', 'retirados'],
  ];
  const parts = kinds.flatMap(([count, one, many]) =>
    count > 0 ? [`${count} ${count === 1 ? one : many}`] : []
  );
  return parts.length > 0 ? parts.join(', ') : null;
}
