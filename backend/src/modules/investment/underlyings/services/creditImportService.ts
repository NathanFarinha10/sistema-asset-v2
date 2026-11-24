import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/creditRepository';
import type { BatchFile } from '../repositories/creditRepository';
import type { CreditFinding, CreditLoadPlan } from '../utils/legacyCreditLoad';

/**
 * A importação das CCIs (pacote gestao-de-ccis, etapa 1). Guarda cada arquivo bruto pelo hash
 * (ADR 0007), liga cada veículo ao fundo da plataforma e grava o lote numa transação só.
 * Reimportar os mesmos arquivos não faz nada; arquivos novos fecham o conhecimento do que mudou e
 * abrem o novo, sem apagar (o sistema anterior regravava a linha da CCI a cada importação).
 *
 * O cadastro de cada CCI (o instrumento) é criado antes, pelo cadastro mestre; aqui chega o id.
 */

export const IMPORT_SOURCE = 'exportacao_sistema_anterior';
/** A fonte que o dado carrega: de onde ele veio, para a precedência futura (servicer > digitado). */
const FACT_SOURCE = 'sistema_anterior';

export interface SourceFile {
  name: string;
  bytes: Buffer;
  contentType: string;
}

export type CreditImportOutcome =
  | { status: 'already_imported'; batchId: string }
  | {
      status: 'imported';
      batchId: string;
      contracts: number;
      findings: CreditFinding[];
      facts: { opened: number; closed: number };
      corrections: { opened: number; closed: number };
      executions: { opened: number };
      analysis: { opened: number; closed: number };
      collaterals: { opened: number; closed: number };
      transfers: { opened: number };
      vehicles: { opened: number; closed: number };
    };

export const creditImportService = {
  /**
   * @param instrumentIds o cadastro de cada CCI, pelo código da servicer (do plano).
   */
  async importPlan(
    plan: CreditLoadPlan,
    instrumentIds: ReadonlyMap<string, string>,
    sources: readonly SourceFile[],
    importedBy: string | null,
    now = new Date(),
  ): Promise<CreditImportOutcome> {
    const files: BatchFile[] = sources.map((file) => ({
      name: file.name,
      sha256: sha256Hex(file.bytes),
      size: file.bytes.length,
    }));

    const existing = await repository.findBatchWithFiles(IMPORT_SOURCE, files, plan.version);
    if (existing) return { status: 'already_imported', batchId: existing.id };

    // O bruto fica guardado antes de qualquer gravação: se o lote falhar, o arquivo não se perde.
    for (const file of sources) {
      await rawFileStore.put({
        key: rawFileKey('credit', sha256Hex(file.bytes)),
        bytes: file.bytes,
        contentType: file.contentType,
      });
    }

    const findings: CreditFinding[] = [...plan.findings];
    const funds = await repository.fundIdsByCnpj(
      plan.vehicles.flatMap((vehicle) => (vehicle.fundCnpj ? [vehicle.fundCnpj] : [])),
    );
    const importable = plan.contracts.filter((contract) => {
      if (instrumentIds.has(contract.code)) return true;
      findings.push({
        code: 'cci_sem_cadastro',
        contractCode: contract.code,
        message: `${contract.code} não está no cadastro de instrumentos: a CCI não entra.`,
      });
      return false;
    });

    // O vínculo do veículo com o fundo: CNPJ que não é de fundo da plataforma não liga a nada, e
    // avisa (antes do lote, para a pendência ficar gravada nele).
    const fundOf = new Map<string, string | null>();
    for (const vehicle of plan.vehicles) {
      const fundId = vehicle.fundCnpj ? (funds.get(vehicle.fundCnpj) ?? null) : null;
      fundOf.set(vehicle.name, fundId);
      if (vehicle.fundCnpj && !fundId) {
        findings.push({
          code: 'fundo_nao_encontrado',
          contractCode: null,
          message: `O veículo "${vehicle.name}" aponta o CNPJ ${vehicle.fundCnpj}, que não é de um fundo da plataforma; ficou sem vínculo.`,
        });
      }
    }

    return repository.inTransaction(async (tx) => {
      const batchId = await repository.createBatch(tx, {
        source: IMPORT_SOURCE,
        referenceDate: plan.referenceDate,
        files,
        counts: { ...plan.counts, imported: importable.length, planVersion: plan.version },
        findings,
        importedBy,
        now,
      });

      const vehicleIds = new Map<string, string>();
      const vehicles = { opened: 0, closed: 0 };
      for (const vehicle of plan.vehicles) {
        const outcome = await repository.applyVehicle(
          tx,
          vehicle,
          fundOf.get(vehicle.name) ?? null,
          FACT_SOURCE,
          plan.referenceDate,
          now,
        );
        vehicleIds.set(vehicle.name.toLowerCase(), outcome.vehicleId);
        if (outcome.opened) vehicles.opened += 1;
        if (outcome.closed) vehicles.closed += 1;
      }

      const total = {
        facts: { opened: 0, closed: 0 },
        corrections: { opened: 0, closed: 0 },
        executions: { opened: 0 },
        analysis: { opened: 0, closed: 0 },
        collaterals: { opened: 0, closed: 0 },
        transfers: { opened: 0 },
      };
      for (const contract of importable) {
        const vehicleName = contract.fact.vehicle?.toLowerCase();
        const outcome = await repository.applyContract(
          tx,
          instrumentIds.get(contract.code) as string,
          batchId,
          vehicleName ? (vehicleIds.get(vehicleName) ?? null) : null,
          contract,
          FACT_SOURCE,
          now,
        );
        total.facts.opened += outcome.facts.opened;
        total.facts.closed += outcome.facts.closed;
        total.corrections.opened += outcome.corrections.opened;
        total.corrections.closed += outcome.corrections.closed;
        total.executions.opened += outcome.executions.opened;
        total.analysis.opened += outcome.analysis.opened;
        total.analysis.closed += outcome.analysis.closed;
        total.collaterals.opened += outcome.collaterals.opened;
        total.collaterals.closed += outcome.collaterals.closed;
        total.transfers.opened += outcome.transfers.opened;
      }

      return {
        status: 'imported' as const,
        batchId,
        contracts: importable.length,
        findings,
        ...total,
        vehicles,
      };
    });
  },
};
