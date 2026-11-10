/**
 * Carrega as obrigações da agenda do sistema anterior (pacote atividades; decisão do usuário de
 * 09/11/2026: os modelos entram como sugestão e a obrigação do DAMA migra). Cada obrigação vira
 * uma série com a regra "uma vez só" na data original, marcada com o registro de origem. A
 * ocorrência nasce pendente e, já vencida, abre na fila da área dona pela sincronização.
 * Carregar duas vezes não duplica.
 *
 * Uso (com o banco no ar):
 *   npm run agenda:load-legacy -- ../docs/migracao/pacotes/atividades/exportacao/atividades.json
 */
import { readFileSync } from 'node:fs';

import { z } from 'zod';

import * as agenda from '../../src/modules/task/agenda/repositories/agendaRepository';
import { agendaService } from '../../src/modules/task/agenda/services/agendaService';
import {
  DEFAULT_AREA_BY_CATEGORY,
  DEFAULT_LEAD_DAYS,
  OBLIGATION_CATEGORIES,
} from '../../src/modules/task/agenda/utils/governance';
import { prisma } from '../../src/shared/database/prisma';
import { ONCE } from '../../src/shared/domain/recurrence';

const legacyObligationSchema = z.object({
  id: z.string().min(1),
  fundo_cnpj: z.string().regex(/^\d{14}$/),
  titulo: z.string().min(1),
  categoria: z.enum(OBLIGATION_CATEGORIES),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  situacao: z.string(),
  recorrencia: z.unknown(),
  notas: z.string().nullable(),
  criada_em: z.string(),
});

const exportSchema = z.object({
  formato: z.literal('sistema-asset.atividades'),
  agenda: z.object({ obrigacoes: z.array(legacyObligationSchema) }),
});

async function main(): Promise<void> {
  const [path] = process.argv.slice(2);
  if (!path) throw new Error('Uso: <caminho do atividades.json>');
  const file = exportSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
  let loaded = 0;
  for (const o of file.agenda.obrigacoes) {
    if (await agenda.legacySeriesExists(o.id)) {
      console.log(`= ${o.titulo} (${o.fundo_cnpj}): já carregada`);
      continue;
    }
    if (o.recorrencia !== null) {
      throw new Error(
        `A obrigação ${o.id} tem recorrência; o pacote só trouxe obrigações avulsas.`,
      );
    }
    if (o.situacao !== 'pendente') {
      console.log(`- ${o.titulo}: situação ${o.situacao}, não migra (o pacote só traz a pendente)`);
      continue;
    }
    const fundId = await agenda.fundIdByCnpj(o.fundo_cnpj);
    if (!fundId) throw new Error(`Fundo ${o.fundo_cnpj} não está no cadastro.`);
    await agenda.createSeries({
      fundId,
      title: o.titulo,
      category: o.categoria,
      areaSlug: DEFAULT_AREA_BY_CATEGORY[o.categoria],
      rule: { ...ONCE },
      startsOn: new Date(`${o.data}T00:00:00Z`),
      leadDays: DEFAULT_LEAD_DAYS,
      notes: o.notas,
      legacyRef: { origem: 'sistema-asset', id: o.id, criada_em: o.criada_em },
      createdBy: null,
    });
    loaded += 1;
    console.log(`+ ${o.titulo} (${o.fundo_cnpj}), vencimento ${o.data}`);
  }
  const r = await agendaService.sync();
  console.log(
    `${loaded} obrigação(ões) carregada(s); ${r.created} ocorrência(s) e ${r.opened} item(ns) na fila.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
