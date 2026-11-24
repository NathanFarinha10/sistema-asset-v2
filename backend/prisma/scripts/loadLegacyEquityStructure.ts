/**
 * Carrega no cadastro mestre a estrutura do Real Estate Equity do sistema anterior (pacote
 * real-estate-equity): um cadastro de participação por empreendimento (29), as holdings pelas quais
 * a HDI participa, a ficha cadastral (SPE, cidade, look-through informado) e o quadro societário
 * direto de cada SPE. VGV, custo, fluxo, aportes e marcações NÃO entram (ver
 * `utils/equityStructureLoad.ts`).
 *
 * Sem `--aplicar`, só simula: mostra o que seria criado, o que já existe e as pendências. Com
 * `--aplicar`, grava pelos serviços do cadastro (cadastro, ficha e quadro, com fonte
 * `sistema_anterior` e vigência a partir de agora). Carregar duas vezes não duplica: o que já tem
 * o código da planilha, ou o nome da holding, é reaproveitado, e o que não mudou é pulado.
 *
 * Uso (com o banco no ar), apontando para a pasta `exportacao` do pacote:
 *   npm run registration:load-legacy-equity -- ../docs/migracao/pacotes/real-estate-equity/exportacao
 *   npm run registration:load-legacy-equity -- <pasta> --aplicar
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { AppError } from '../../src/shared/errors';
import { prisma } from '../../src/shared/database/prisma';
import { instrumentOwnershipService } from '../../src/modules/registration/instruments/services/instrumentOwnershipService';
import { instrumentProfileService } from '../../src/modules/registration/instruments/services/instrumentProfileService';
import { instrumentWriteService } from '../../src/modules/registration/instruments/services/instrumentWriteService';
import {
  planEquityStructure,
  type HolderRef,
  type LegacyProjectInfo,
  type LegacyStructureRow,
  type RegistryInstrument,
} from '../../src/modules/registration/instruments/utils/equityStructureLoad';
import type { Holder } from '../../src/modules/registration/instruments/utils/ownership';

const SOURCE = 'sistema_anterior';

const projectSchema = z.object({
  name: z.string(),
  cidade: z.string().nullable(),
  estado: z.string().nullable(),
});

/** `estrutura.csv`: separador `;`, decimais com ponto, UTF-8 (sem aspas no pacote). */
function readStructure(path: string): LegacyStructureRow[] {
  const text = readFileSync(path, 'utf8');
  // O Excel grava um BOM no começo do UTF-8; ele não faz parte do nome da primeira coluna.
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const [header, ...lines] = clean.split(/\r?\n/).filter((line) => line.trim() !== '');
  const columns = header.split(';');
  const at = (name: string) => {
    const index = columns.indexOf(name);
    if (index < 0) throw new Error(`Coluna "${name}" não achada em estrutura.csv.`);
    return index;
  };
  const [nameCol, codeCol, sociaCol, speCol, quadroCol, hdiCol] = [
    'empreendimento',
    'codigo_na_planilha',
    'socia_holding',
    'spe',
    'quadro_societario_direto',
    'hdi_look_through_pct',
  ].map(at);
  return lines.map((line) => {
    const cells = line.split(';');
    const pct = cells[hdiCol]?.trim();
    return {
      empreendimento: cells[nameCol],
      codigo: cells[codeCol],
      socia: cells[sociaCol],
      spe: cells[speCol] ?? '',
      quadro: cells[quadroCol] ?? '',
      hdiLookThroughPct: pct ? Number(pct) : null,
    };
  });
}

/** As participações do cadastro hoje, com os identificadores vigentes. */
async function registryParticipations(): Promise<RegistryInstrument[]> {
  const versions = await prisma.instrumentVersion.findMany({
    where: { category: 'participacao', knownTo: null, validTo: null },
    select: {
      instrumentId: true,
      name: true,
      category: true,
      instrument: {
        select: {
          identifiers: {
            where: { knownTo: null },
            select: { kind: true, value: true, source: true },
          },
        },
      },
    },
  });
  return versions.map((v) => ({
    id: v.instrumentId,
    name: v.name,
    category: v.category,
    identifiers: v.instrument.identifiers,
  }));
}

async function main(): Promise<void> {
  const [folder, ...flags] = process.argv.slice(2);
  if (!folder) throw new Error('Uso: <pasta exportacao do pacote> [--aplicar]');
  const apply = flags.includes('--aplicar');

  const rows = readStructure(join(folder, 'estrutura.csv'));
  const projects: LegacyProjectInfo[] = z
    .array(projectSchema)
    .parse(JSON.parse(readFileSync(join(folder, 'empreendimentos.json'), 'utf8')))
    .map((p) => ({ name: p.name, cidade: p.cidade, uf: p.estado }));

  const plan = planEquityStructure(rows, projects, await registryParticipations());
  const c = plan.counts;
  console.log(
    `${c.empreendimentos} empreendimentos e ${c.holdings} holdings: ${c.criar} a criar, ` +
      `${c.jaExistem} já no cadastro; ${c.quadrosSemPendencia} quadros planejados, ` +
      `${c.quadrosComPendencia} com pendência.`,
  );
  console.log(plan.hdi ? `HDI no cadastro: ${plan.hdi.name}.` : 'HDI NÃO está no cadastro.');
  for (const text of plan.pendencies) console.log(`  ! ${text}`);
  for (const node of plan.nodes.filter((n) => n.pendencies.length > 0)) {
    for (const text of node.pendencies) console.log(`  ! ${node.name}: ${text}`);
  }
  if (!apply) {
    console.log('Simulação: nada foi gravado. Use --aplicar.');
    return;
  }

  // 1. Os cadastros que faltam.
  const ids = new Map<string, string>();
  for (const node of plan.nodes) {
    if (node.instrumentId) {
      ids.set(node.key, node.instrumentId);
      continue;
    }
    const id = await instrumentWriteService.create(
      {
        name: node.name,
        category: 'participacao',
        desk: 'real-estate',
        issuerCnpj: null,
        notes: null,
        validFrom: null,
        identifiers: node.code ? [{ kind: 'rotulo_fonte', value: node.code, source: SOURCE }] : [],
      },
      null,
    );
    ids.set(node.key, id);
  }

  // 2. A ficha e 3. o quadro de cada nó.
  const resolve = (ref: HolderRef): Holder => {
    if (ref.kind === 'name') return { instrumentId: null, name: ref.name, pct: null };
    const id = ref.kind === 'hdi' ? plan.hdi?.instrumentId : ids.get(ref.key);
    if (!id) throw new Error('Sócio sem cadastro na carga.');
    return { instrumentId: id, name: null, pct: null };
  };
  let profiles = 0;
  let quadros = 0;
  let skipped = 0;
  for (const node of plan.nodes) {
    const id = ids.get(node.key) as string;
    try {
      await instrumentProfileService.updateProfile(
        id,
        node.profile,
        null,
        null,
        new Date(),
        SOURCE,
      );
      profiles += 1;
    } catch (error) {
      if (!(error instanceof AppError && error.code === 'SEM_MUDANCA')) throw error;
      skipped += 1;
    }
    if (!node.holders) continue;
    try {
      await instrumentOwnershipService.replace(
        id,
        {
          holders: node.holders.map((h) => ({ ...resolve(h.ref), pct: h.pct })),
          effectiveFrom: null,
          note: node.note,
        },
        null,
        SOURCE,
      );
      quadros += 1;
    } catch (error) {
      if (!(error instanceof AppError && error.code === 'SEM_MUDANCA')) throw error;
      skipped += 1;
    }
  }
  console.log(
    `Gravado: ${ids.size - c.jaExistem} cadastros novos, ${profiles} fichas, ${quadros} quadros; ` +
      `${skipped} já estavam iguais.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
