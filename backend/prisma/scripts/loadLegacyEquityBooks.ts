/**
 * Carrega os books do Real Estate Equity do sistema anterior (pacote real-estate-equity): o Palme
 * Book, com Santuá, Senda, Uniq e Jd da Luz a 100%. O "Novo book", vazio e de teste, não entra. As
 * alocações trocam o id do sistema anterior pelo código da planilha, que o cadastro conhece. Rode
 * depois de `investment:load-legacy-equity-data`: o book só aceita empreendimento com fluxo.
 *
 * Sem `--aplicar`, só simula. Carregar de novo não duplica: o book que já existe pelo nome é pulado.
 *
 * Uso (com o banco no ar):
 *   npm run investment:load-legacy-equity-books -- ../docs/migracao/pacotes/real-estate-equity/exportacao
 *   npm run investment:load-legacy-equity-books -- <pasta> --aplicar
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { prisma } from '../../src/shared/database/prisma';
import { equityBookService } from '../../src/modules/investment/real-estate-equity/services/equityBookService';
import * as repository from '../../src/modules/investment/real-estate-equity/repositories/equityDataRepository';
import { planLegacyBooks } from '../../src/modules/investment/real-estate-equity/utils/legacyBooks';

const bookSchema = z.object({
  name: z.string(),
  notes: z.string().nullable(),
  allocations: z.array(z.object({ empreendimento_id: z.string(), stake_pct: z.number() })),
});
const projectSchema = z.object({ id: z.string(), notes: z.string().nullable() });

const codeOf = (notes: string | null): string | null =>
  notes?.match(/^Código na planilha:\s*(\S+)/m)?.[1] ?? null;

async function main(): Promise<void> {
  const [folder, ...flags] = process.argv.slice(2);
  if (!folder) throw new Error('Uso: <pasta exportacao do pacote> [--aplicar]');
  const apply = flags.includes('--aplicar');

  const read = (name: string) => JSON.parse(readFileSync(join(folder, name), 'utf8')) as unknown;
  const legacyBooks = z.array(bookSchema).parse(read('books.json'));
  const projects = z.array(projectSchema).parse(read('empreendimentos.json'));
  const codeOfProject = new Map(
    projects.flatMap((p) => {
      const code = codeOf(p.notes);
      return code ? [[p.id, code] as const] : [];
    }),
  );

  const plan = planLegacyBooks(
    legacyBooks.map((b) => ({
      name: b.name,
      notes: b.notes,
      allocations: b.allocations.map((a) => ({
        projectId: a.empreendimento_id,
        stakePct: a.stake_pct,
      })),
    })),
    codeOfProject,
  );
  console.log(
    `${plan.books.length} book(s) a carregar; fora: ${plan.skipped.join(', ') || 'nenhum'} (vazio, teste).`,
  );
  for (const finding of plan.findings) console.log(`  ! ${finding.bookName}: ${finding.message}`);
  if (!apply) {
    console.log('Simulação: nada foi gravado. Use --aplicar.');
    return;
  }

  const instruments = await repository.instrumentsByCode(
    plan.books.flatMap((b) => b.allocations.map((a) => a.code)),
  );
  const existing = new Set(
    (await equityBookService.list(new Date().toISOString().slice(0, 10))).map((b) => b.name),
  );
  for (const book of plan.books) {
    if (existing.has(book.name)) {
      console.log(`  = ${book.name}: já existe, pulado.`);
      continue;
    }
    const allocations = book.allocations.map((a) => {
      const instrumentId = instruments.get(a.code);
      if (!instrumentId) throw new Error(`Código ${a.code} não está no cadastro.`);
      return { instrumentId, stakePct: a.stakePct };
    });
    const id = await equityBookService.create(
      { name: book.name, notes: book.notes, allocations },
      null,
    );
    console.log(`  + ${book.name}: criado (${id}), ${allocations.length} empreendimentos.`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
