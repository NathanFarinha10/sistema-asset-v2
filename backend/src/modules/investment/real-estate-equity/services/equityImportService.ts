import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/equityDataRepository';
import type { BatchFile } from '../repositories/equityDataRepository';
import type { EquityImportPlan, ImportFinding } from '../utils/legacyImport';

/**
 * A importação dos dados do Real Estate Equity (pacote real-estate-equity, etapa 3). Guarda cada
 * arquivo bruto pelo hash (ADR 0007), casa os projetos com o cadastro pelo código da planilha e
 * grava o lote numa transação só. Reimportar os mesmos arquivos não faz nada; arquivos novos
 * fecham o conhecimento do que mudou e abrem o novo, sem apagar (o sistema anterior apagava e
 * recriava o fluxo e os aportes de cada projeto).
 */

export const IMPORT_SOURCE = 'exportacao_sistema_anterior';

export interface SourceFile {
  name: string;
  bytes: Buffer;
  contentType: string;
}

export type ImportOutcome =
  | { status: 'already_imported'; batchId: string }
  | {
      status: 'imported';
      batchId: string;
      projects: number;
      findings: ImportFinding[];
      /** O que abriu e o que fechou, somado de todos os projetos, por tabela. */
      opened: repository.ApplyResult['opened'];
      closed: repository.ApplyResult['closed'];
    };

const sum = (a: repository.ApplyResult['opened'], b: repository.ApplyResult['opened']) => ({
  flow: a.flow + b.flow,
  movements: a.movements + b.movements,
  valuations: a.valuations + b.valuations,
  measurements: a.measurements + b.measurements,
  facts: a.facts + b.facts,
});

export const equityImportService = {
  async importPlan(
    plan: EquityImportPlan,
    sources: readonly SourceFile[],
    importedBy: string | null,
    now = new Date(),
  ): Promise<ImportOutcome> {
    const files: BatchFile[] = sources.map((file) => ({
      name: file.name,
      sha256: sha256Hex(file.bytes),
      size: file.bytes.length,
    }));

    const existing = await repository.findBatchWithFiles(IMPORT_SOURCE, files, plan.version);
    if (existing) return { status: 'already_imported', batchId: existing.id };

    // O bruto fica guardado antes de qualquer gravação: se o lote falhar, o arquivo não se perde.
    for (const file of sources) {
      const sha256 = sha256Hex(file.bytes);
      await rawFileStore.put({
        key: rawFileKey('equity', sha256),
        bytes: file.bytes,
        contentType: file.contentType,
      });
    }

    const instruments = await repository.instrumentsByCode(plan.projects.map((p) => p.code));
    const findings: ImportFinding[] = [...plan.findings];
    const importable = plan.projects.filter((project) => {
      if (instruments.has(project.code)) return true;
      findings.push({
        code: 'projeto_sem_cadastro',
        projectCode: project.code,
        message: `"${project.name}" (código ${project.code}) não está no cadastro: o projeto não entra.`,
      });
      return false;
    });

    return repository.inTransaction(async (tx) => {
      const batchId = await repository.createBatch(tx, {
        source: IMPORT_SOURCE,
        referenceDate: plan.referenceDate,
        files,
        counts: {
          ...plan.counts,
          importedProjects: importable.length,
          planVersion: plan.version,
        },
        findings,
        importedBy,
        now,
      });
      let opened = { flow: 0, movements: 0, valuations: 0, measurements: 0, facts: 0 };
      let closed = { flow: 0, movements: 0, valuations: 0, measurements: 0, facts: 0 };
      for (const project of importable) {
        const applied = await repository.applyProjectDataset(
          tx,
          instruments.get(project.code) as string,
          batchId,
          project,
          now,
        );
        opened = sum(opened, applied.opened);
        closed = sum(closed, applied.closed);
      }
      return {
        status: 'imported' as const,
        batchId,
        projects: importable.length,
        findings,
        opened,
        closed,
      };
    });
  },
};
