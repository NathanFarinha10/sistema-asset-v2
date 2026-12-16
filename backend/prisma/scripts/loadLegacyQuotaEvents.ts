/**
 * Carrega os eventos de cota do sistema anterior (pacote carteiras-reconstrucao; decisão do
 * usuário de 12/11/2026: entram como registrados, com a proveniência, o autor e a data
 * originais, marcados como "sem segundo olho"). O evento de uma subclasse que o cadastro não
 * conhece fica de fora e é listado. Carregar duas vezes não duplica.
 *
 * Uso (com o banco no ar):
 *   npm run events:load-legacy -- ../docs/migracao/pacotes/carteiras-reconstrucao/exportacao/eventos-cota.jsonl
 */
import { readFileSync } from 'node:fs';

import { z } from 'zod';

import * as repository from '../../src/modules/investment/events/repositories/quotaEventRepository';
import { prisma } from '../../src/shared/database/prisma';

const decimal = z
  .union([z.string(), z.number()])
  .nullable()
  .transform((v) => (v === null || v === '' ? null : Number(v)));

const legacyEventSchema = z.object({
  tipo: z.literal('evento_cota'),
  fundo_cnpj: z.string().regex(/^\d{14}$/),
  classe_chave: z.string().min(1),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  especie: z.enum(['amortizacao', 'rendimento']),
  valor_total: decimal,
  valor_por_cota: decimal,
  origem_registro: z.enum(['manual', 'memoria']),
  nota: z.string().nullable(),
  criado_por: z.object({ nome: z.string() }).nullable(),
  criado_em: z.string(),
});

async function main(): Promise<void> {
  const [path] = process.argv.slice(2);
  if (!path) throw new Error('Uso: <caminho do eventos-cota.jsonl>');
  const lines = readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as { tipo?: string });
  const header = lines.find((l) => l.tipo === 'cabecalho') as { formato?: string } | undefined;
  if (header?.formato !== 'sistema-asset.carteiras') {
    throw new Error('O arquivo não tem o cabeçalho do formato sistema-asset.carteiras.');
  }
  const events = lines
    .filter((l) => l.tipo === 'evento_cota')
    .map((l) => legacyEventSchema.parse(l));

  let created = 0;
  let existing = 0;
  const unknown = new Map<string, number>();
  for (const event of events) {
    const target = await repository.classByLegacyKey(event.fundo_cnpj, event.classe_chave);
    if (!target) {
      const key = `${event.fundo_cnpj} › ${event.classe_chave}`;
      unknown.set(key, (unknown.get(key) ?? 0) + 1);
      continue;
    }
    const same = (await repository.events({ classId: target.classId })).some(
      (e) => e.date === event.data && e.kind === event.especie,
    );
    if (same) {
      existing += 1;
      continue;
    }
    await repository.createEvents([
      {
        fundId: target.fundId,
        classId: target.classId,
        date: event.data,
        kind: event.especie,
        amount: event.valor_total,
        perQuota: event.valor_por_cota,
        factor: null,
        note: event.nota,
        source: 'sistema_anterior',
        secondEye: false,
        requestedBy: null,
        approvedBy: null,
        approvalId: null,
        legacyOrigin: event.origem_registro,
        legacyAuthor: event.criado_por?.nome ?? null,
        legacyCreatedAt: new Date(event.criado_em),
      },
    ]);
    created += 1;
  }
  console.log(
    `Eventos no arquivo: ${events.length}. Criados: ${created}. Já existiam: ${existing}.`,
  );
  for (const [key, count] of unknown) {
    console.log(`Subclasse fora do cadastro, ${count} evento(s) não carregado(s): ${key}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
