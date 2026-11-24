/**
 * Ingere o arquivo mensal da servicer de crédito (pacote gestao-de-ccis, etapa 3): lê o CSV, acha as
 * colunas pelo nome, casa cada linha com o cadastro, grava o fato da data-base e abre as pendências
 * (CCI sem cadastro, CCI que sumiu do arquivo, CETIP novo, servicer que discorda de uma correção).
 *
 * Sem `--aplicar`, só simula: mostra o mapeamento (o lembrado do último envio com o mesmo leiaute ou o
 * sugerido pelo nome das colunas), o que entraria e as pendências. Com `--aplicar`, guarda o arquivo
 * bruto pelo hash e grava o lote numa transação; o mapeamento mostrado na simulação é o que vale.
 * Reenviar o mesmo arquivo não muda nada.
 *
 * Duas opções cruzam para o cadastro mestre (um script pode; a API de Lastros não escreve no
 * cadastro de outro módulo): `--criar-cadastro` cria o instrumento das CCIs novas do arquivo, e
 * `--incluir-cetip` inclui no cadastro o CETIP que a servicer traz e o cadastro não tem.
 *
 * Uso (com o banco no ar; o arquivo é CSV com ponto e vírgula, o Excel não é lido):
 *   npm run investment:ingest-servicer -- <arquivo.csv>
 *   npm run investment:ingest-servicer -- <arquivo.csv> --aplicar [--criar-cadastro] [--incluir-cetip]
 *   opções: --data-base=AAAA-MM-DD  --veiculo-padrao="FIDC X"  --mapeamento=<json>
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

import { prisma } from '../../src/shared/database/prisma';
import { instrumentWriteService } from '../../src/modules/registration/instruments/services/instrumentWriteService';
import { servicerUploadBodySchema } from '../../src/modules/investment/underlyings/schemas/servicerSchemas';
import {
  servicerIngestionService,
  type ServicerOptions,
} from '../../src/modules/investment/underlyings/services/servicerIngestionService';

const flagValue = (flags: string[], name: string) =>
  flags.find((f) => f.startsWith(`--${name}=`))?.slice(name.length + 3);

async function main(): Promise<void> {
  const [file, ...flags] = process.argv.slice(2);
  if (!file) throw new Error('Uso: <arquivo.csv> [--aplicar] [--criar-cadastro] [--incluir-cetip]');
  const apply = flags.includes('--aplicar');
  const bytes = readFileSync(file);
  const name = basename(file);

  const body = servicerUploadBodySchema.parse({
    mapeamento: flagValue(flags, 'mapeamento'),
    data_base: flagValue(flags, 'data-base'),
    veiculo_padrao: flagValue(flags, 'veiculo-padrao'),
  });
  const options: ServicerOptions = {
    mapping: body.mapeamento,
    dataBase: body.data_base,
    defaultVehicle: body.veiculo_padrao,
  };

  const analysis = await servicerIngestionService.analyse(bytes, name, options);
  console.log(`Arquivo ${name} (${analysis.size} bytes, sha256 ${analysis.sha256.slice(0, 12)}…).`);
  console.log(`Mapeamento ${analysis.mappingSource}:`);
  for (const [field, column] of Object.entries(analysis.mapping))
    console.log(`  ${field} ← "${column}"`);
  if (analysis.mappingProblem || !analysis.plan) {
    throw new Error(`Mapeamento inválido: ${analysis.mappingProblem}`);
  }
  const { plan } = analysis;
  if (plan.refusal)
    throw new Error(`Arquivo recusado (${plan.refusal.code}): ${plan.refusal.message}`);

  const c = plan.counts;
  console.log(
    `Data-base ${plan.dataBase}: ${c.rows} linhas, ${c.matched} casadas (${c.changed} com fato novo, ` +
      `${c.unchanged} sem mudança), ${c.unmatched} sem cadastro, ${c.absent} ausentes do arquivo, ` +
      `${c.refusedRows} recusadas, ${c.carriedFields} campos herdados, ${c.newVehicles} veículos novos.`,
  );
  const byCode = new Map<string, number>();
  for (const finding of plan.findings)
    byCode.set(finding.code, (byCode.get(finding.code) ?? 0) + 1);
  for (const [code, count] of byCode) console.log(`  ! ${code}: ${count}`);
  for (const finding of plan.findings.filter((f) => (byCode.get(f.code) ?? 0) <= 3)) {
    console.log(`    ${finding.contractCode ?? '-'}: ${finding.message}`);
  }
  if (!apply) {
    console.log('Simulação: nada foi gravado. Use --aplicar.');
    return;
  }

  // O cadastro mestre (só por script): as CCIs novas e o CETIP que a servicer trouxe.
  let created = 0;
  let cetips = 0;
  if (flags.includes('--criar-cadastro')) {
    for (const row of plan.unmatched) {
      await instrumentWriteService.create(
        {
          name: /^CCI\b/i.test(row.code) ? row.code : `CCI ${row.code}`,
          category: 'cci',
          desk: 'credito',
          issuerCnpj: null,
          notes: null,
          validFrom: null,
          identifiers: [{ kind: 'rotulo_fonte', value: row.code, source: 'servicer' }],
        },
        null,
      );
      created += 1;
    }
  }
  if (flags.includes('--incluir-cetip')) {
    for (const item of plan.items.filter((i) => i.newCetip)) {
      await instrumentWriteService.addIdentifier(
        item.instrumentId,
        { kind: 'cetip', value: item.newCetip as string, source: 'servicer' },
        null,
      );
      cetips += 1;
    }
  }
  if (created > 0 || cetips > 0) {
    console.log(`Cadastro: ${created} CCIs criadas, ${cetips} CETIPs incluídos.`);
  }

  const outcome = await servicerIngestionService.receive(
    bytes,
    name,
    {
      ...options,
      mapping: analysis.mapping,
    },
    null,
  );
  if (outcome.status === 'unchanged') {
    console.log('Nada mudou: o arquivo já tinha sido ingerido e as pendências estão em dia.');
    return;
  }
  const r = outcome.result;
  console.log(
    `Lote ${r.batchId}: fatos abertos ${r.facts.opened}, fechados ${r.facts.closed}; veículos novos ` +
      `${r.vehiclesOpened}; pendências abertas ${r.pendenciesOpened}, resolvidas ${r.pendenciesResolved}.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
