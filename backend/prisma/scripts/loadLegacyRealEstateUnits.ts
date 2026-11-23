/**
 * Carrega no cadastro mestre as unidades do Real Estate Assets do sistema anterior (pacote
 * real-estate-assets): cada unidade casa, pelo nome da carteira, com o imóvel que a carteira já
 * criou no cadastro, e ganha a matrícula como identificador e a ficha (identificação, local,
 * cartório, datas, vagas). Valores, status, propostas e fluxos NÃO entram (ver
 * `utils/realEstateLoad.ts`).
 *
 * Sem `--aplicar`, só simula: mostra o que casou, o que entraria e as pendências. Com `--aplicar`,
 * grava pelos serviços do cadastro (identificador e ficha, ambos com fonte `sistema_anterior` e
 * vigência a partir de agora). Carregar duas vezes não duplica: o que já tem a matrícula e a ficha
 * com os mesmos valores é pulado.
 *
 * Uso (com o banco no ar):
 *   npm run registration:load-legacy-real-estate -- ../docs/migracao/pacotes/real-estate-assets/exportacao/unidades.json
 *   npm run registration:load-legacy-real-estate -- <unidades.json> --aplicar
 */
import { readFileSync } from 'node:fs';

import { z } from 'zod';

import { AppError } from '../../src/shared/errors';
import { prisma } from '../../src/shared/database/prisma';
import { instrumentProfileService } from '../../src/modules/registration/instruments/services/instrumentProfileService';
import { instrumentWriteService } from '../../src/modules/registration/instruments/services/instrumentWriteService';
import {
  planRealEstateLoad,
  type LegacyUnit,
  type RegistryProperty,
} from '../../src/modules/registration/instruments/utils/realEstateLoad';

const SOURCE = 'sistema_anterior';

const nullableText = z.string().nullable();
const unitSchema = z.object({
  id: z.string(),
  codigo: z.string(),
  tipo: nullableText,
  ap: nullableText,
  torre: nullableText,
  empreendimento: nullableText,
  endereco: nullableText,
  cidade: nullableText,
  uf: nullableText,
  cep: nullableText,
  cartorio: nullableText,
  areaTotal: z.number().nullable(),
  matricula: nullableText,
  matriculaData: nullableText,
  certidaoOnusData: nullableText,
  // O sistema anterior guardava "Sim" (ou nada): vira sim ou não; vazio fica vazio.
  indisponivel: z
    .union([z.boolean(), z.string()])
    .nullable()
    .transform((value) => {
      if (value === null || value === '') return null;
      if (typeof value === 'boolean') return value;
      const text = value.trim().toLowerCase();
      return text === 'sim' ? true : text === 'não' || text === 'nao' ? false : null;
    }),
  indisponibilidadeDesc: nullableText,
  garagens: z.array(z.string()).nullable(),
  escaninhos: z.array(z.string()).nullable(),
});

/** Os imóveis do cadastro hoje, com os identificadores vigentes. */
async function registryProperties(): Promise<RegistryProperty[]> {
  const versions = await prisma.instrumentVersion.findMany({
    where: { category: 'imovel', knownTo: null, validTo: null },
    select: {
      instrumentId: true,
      name: true,
      instrument: {
        select: {
          identifiers: { where: { knownTo: null }, select: { kind: true, value: true } },
        },
      },
    },
  });
  return versions.map((v) => ({
    id: v.instrumentId,
    name: v.name,
    identifiers: v.instrument.identifiers,
  }));
}

async function main(): Promise<void> {
  const [path, ...flags] = process.argv.slice(2);
  if (!path) throw new Error('Uso: <caminho do unidades.json> [--aplicar]');
  const apply = flags.includes('--aplicar');
  const units: LegacyUnit[] = z.array(unitSchema).parse(JSON.parse(readFileSync(path, 'utf8')));

  const plan = planRealEstateLoad(units, await registryProperties());
  console.log(
    `${units.length} unidades: ${plan.counts.casada} casadas, ${plan.counts.sem_cadastro} sem cadastro, ` +
      `${plan.counts.ambigua} ambíguas, ${plan.counts.semMatricula} sem matrícula, ` +
      `${plan.counts.matriculaRepetida} com matrícula repetida.`,
  );
  for (const item of plan.units.filter((u) => u.pendencies.length > 0)) {
    console.log(`  ! ${item.unit.codigo} (${item.carteiraName}): ${item.pendencies.join(' ')}`);
  }
  for (const property of plan.propertiesWithoutUnit) {
    console.log(`  · no cadastro sem unidade: ${property.name}`);
  }
  if (!apply) {
    const identifiers = plan.units.filter((u) => u.identifier).length;
    const profiles = plan.units.filter((u) => u.instrumentId).length;
    console.log(
      `Simulação: entrariam ${identifiers} matrículas e ${profiles} fichas. Use --aplicar.`,
    );
    return;
  }

  let identifiers = 0;
  let profiles = 0;
  let skipped = 0;
  for (const item of plan.units) {
    if (!item.instrumentId) continue;
    if (item.identifier) {
      await instrumentWriteService.addIdentifier(
        item.instrumentId,
        { kind: item.identifier.kind, value: item.identifier.value, source: SOURCE },
        null,
      );
      identifiers += 1;
    }
    try {
      await instrumentProfileService.updateProfile(
        item.instrumentId,
        item.profile,
        null,
        null,
        new Date(),
        SOURCE,
      );
      profiles += 1;
    } catch (error) {
      // "Nada mudou" é o que se espera ao carregar de novo.
      if (error instanceof AppError && error.code === 'SEM_MUDANCA') {
        skipped += 1;
        continue;
      }
      throw error;
    }
  }
  console.log(
    `Gravado: ${identifiers} matrículas, ${profiles} fichas; ${skipped} fichas já iguais.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
