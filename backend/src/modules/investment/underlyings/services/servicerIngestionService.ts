import { fundIdsInScope } from '@shared/database/managerScope';
import { addBusinessDays, dayInSaoPaulo } from '@shared/domain/calendar';
import type { ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as credits from '../repositories/creditRepository';
import * as repository from '../repositories/servicerRepository';
import type { ServicerBatchFile } from '../repositories/servicerRepository';
import {
  batchesInScope,
  FILE_OUT_OF_SCOPE_MESSAGE,
  servicerPlanFunds,
  touchesOutOfScope,
  vehicleFundIndex,
} from '../utils/fileScope';
import {
  planServicerIngestion,
  SERVICER_INGESTION_VERSION,
  type ServicerPlan,
} from '../utils/servicerIngestion';
import {
  checkMapping,
  convertRows,
  headersSignature,
  parseCsv,
  SERVICER_SHEET_READER_VERSION,
  suggestMapping,
  tabulate,
  type ColumnMapping,
  type ServicerRow,
} from '../utils/servicerSheet';

/**
 * A ingestão do arquivo mensal da servicer (ADR 0007; pacote gestao-de-ccis, etapa 3): guarda o
 * arquivo bruto pelo hash, lê as colunas pelo nome, deixa o mapeamento ser confirmado por quem envia
 * (e lembra o último confirmado para o mesmo leiaute), casa cada linha com o cadastro, grava o fato
 * da data-base e abre as pendências. Uma ingestão só, com uma regra só para o campo em branco, no
 * lugar das duas telas (JSON e planilha) do sistema anterior. Reenviar o mesmo arquivo não muda nada;
 * reprocessar roda de novo sobre o mesmo bruto (depois de a CCI ganhar cadastro, por exemplo).
 */

/** O prazo das pendências, em dias úteis (o Monitoramento responde). */
const PENDENCY_BUSINESS_DAYS = 5;

export interface ServicerOptions {
  mapping?: ColumnMapping;
  /** A data-base de quem não a traz no arquivo (`AAAA-MM-DD`). */
  dataBase?: string | null;
  /** O veículo de quem veio sem. */
  defaultVehicle?: string | null;
  /**
   * O escopo por gestora de quem envia. Com ele, o arquivo só passa se todos os seus efeitos caírem
   * em fundos da gestora da pessoa; sem ele (jobs, reprocessamento interno) nada é conferido.
   */
  scope?: ManagerScope;
}

export interface ServicerAnalysis {
  name: string;
  sha256: string;
  size: number;
  headers: string[];
  signature: string;
  mapping: ColumnMapping;
  /** De onde veio o mapeamento: o enviado (`confirmado`), o do último envio (`lembrado`) ou o `sugerido`. */
  mappingSource: 'confirmado' | 'lembrado' | 'sugerido';
  mappingProblem: string | null;
  rows: ServicerRow[];
  withoutCode: number;
  plan: ServicerPlan | null;
}

/** O texto do arquivo: UTF-8; se não for, o Windows-1252 que o Excel brasileiro grava. */
export function decodeSheet(bytes: Buffer): string {
  if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    throw new AppError(
      'Este arquivo é uma planilha do Excel. Salve como CSV (separado por ponto e vírgula) e envie de novo.',
      415,
      { code: 'FORMATO_NAO_SUPORTADO' },
    );
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return bytes.toString('latin1');
  }
}

export const servicerIngestionService = {
  /** Lê o arquivo, resolve o mapeamento e planeja a ingestão, sem gravar nada. */
  async analyse(
    bytes: Buffer,
    name: string,
    options: ServicerOptions = {},
    now = new Date(),
  ): Promise<ServicerAnalysis> {
    const { headers, rows: sheetRows } = tabulate(parseCsv(decodeSheet(bytes)));
    if (headers.length === 0) {
      throw new AppError('O arquivo não tem uma linha de cabeçalho com colunas.', 422, {
        code: 'ARQUIVO_SEM_CABECALHO',
      });
    }
    const signature = headersSignature(headers);

    let mapping: ColumnMapping;
    let mappingSource: ServicerAnalysis['mappingSource'];
    if (options.mapping) {
      mapping = options.mapping;
      mappingSource = 'confirmado';
    } else {
      const remembered = await repository.lastMappingFor(signature);
      mapping = remembered ?? suggestMapping(headers);
      mappingSource = remembered ? 'lembrado' : 'sugerido';
    }

    const check = checkMapping(mapping, headers);
    const base = {
      name,
      sha256: sha256Hex(bytes),
      size: bytes.length,
      headers,
      signature,
      mapping,
      mappingSource,
    };
    if (!check.ok) {
      return { ...base, mappingProblem: check.reason, rows: [], withoutCode: 0, plan: null };
    }

    const converted = convertRows(sheetRows, mapping, {
      defaultVehicle: options.defaultVehicle,
      dataBase: options.dataBase,
    });
    const [known, vehicles] = await Promise.all([
      repository.knownCredits(now),
      repository.knownVehicleNames(now),
    ]);
    const plan = planServicerIngestion(converted.rows, known, {
      referenceDate: dayInSaoPaulo(now),
      withoutCode: converted.withoutCode,
      knownVehicles: vehicles,
    });
    if (options.scope && !options.scope.all) {
      const [allowed, vehicleRows] = await Promise.all([
        fundIdsInScope(options.scope),
        credits.vehiclesAt(now),
      ]);
      if (
        touchesOutOfScope(servicerPlanFunds(plan, vehicleFundIndex(vehicleRows.values())), allowed)
      ) {
        throw new AppError(FILE_OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });
      }
    }
    return {
      ...base,
      mappingProblem: null,
      rows: converted.rows,
      withoutCode: converted.withoutCode,
      plan,
    };
  },

  /**
   * Grava o arquivo: o bruto pelo hash e o lote numa transação. O mapeamento precisa ter sido
   * confirmado por quem envia. Se nada muda (mesmo arquivo, mesmas pendências), não abre lote.
   */
  async receive(
    bytes: Buffer,
    name: string,
    options: ServicerOptions & { mapping: ColumnMapping },
    importedBy: string | null,
    now = new Date(),
    trigger: 'envio' | 'reprocessamento' = 'envio',
  ) {
    const analysis = await this.analyse(bytes, name, options, now);
    if (analysis.mappingProblem || !analysis.plan) {
      throw new AppError(analysis.mappingProblem ?? 'Mapeamento inválido.', 422, {
        code: 'MAPEAMENTO_INVALIDO',
      });
    }
    const { plan } = analysis;
    if (plan.refusal) {
      throw new AppError(plan.refusal.message, 422, { code: plan.refusal.code.toUpperCase() });
    }

    const today = dayInSaoPaulo(now);
    const keys = [...plan.pendencies.map((p) => p.dedupeKey), ...plan.resolvedKeys];
    const open = await repository.openPendencyKeys(keys);
    const newPendencies = plan.pendencies.filter((p) => !open.has(p.dedupeKey));
    const resolvable = plan.resolvedKeys.filter((k) => open.has(k));
    if (
      plan.counts.changed === 0 &&
      plan.newVehicles.length === 0 &&
      newPendencies.length === 0 &&
      resolvable.length === 0
    ) {
      return { status: 'unchanged' as const, plan, analysis };
    }

    // O bruto fica guardado antes de qualquer gravação: se o lote falhar, o arquivo não se perde.
    await rawFileStore.put({
      key: rawFileKey('credito-servicer', analysis.sha256),
      bytes,
      contentType: 'text/csv',
    });

    const file: ServicerBatchFile = {
      name,
      sha256: analysis.sha256,
      size: analysis.size,
      mapping: analysis.mapping,
      headersSignature: analysis.signature,
      options: {
        dataBase: options.dataBase ?? null,
        defaultVehicle: options.defaultVehicle ?? null,
      },
    };
    const result = await repository.applyServicerPlan({
      referenceDate: plan.dataBase ?? today,
      file,
      counts: {
        ...plan.counts,
        planVersion: SERVICER_INGESTION_VERSION,
        readerVersion: SERVICER_SHEET_READER_VERSION,
        trigger,
      },
      findings: plan.findings,
      items: plan.items,
      newVehicles: plan.newVehicles,
      pendencies: plan.pendencies,
      resolvedKeys: plan.resolvedKeys,
      dueDate: addBusinessDays(today, PENDENCY_BUSINESS_DAYS),
      importedBy,
      now,
    });
    return { status: 'imported' as const, plan, analysis, result };
  },

  /** Roda de novo sobre o bruto de um lote, com o mapeamento e as opções que valeram nele. */
  async reprocess(
    batchId: string,
    importedBy: string | null,
    now = new Date(),
    scope?: ManagerScope,
  ) {
    const batch = await repository.servicerBatchById(batchId);
    const file = batch?.files[0];
    if (!batch || !file) {
      throw new AppError('Lote da servicer não encontrado.', 404, { code: 'LOTE_NAO_ENCONTRADO' });
    }
    const bytes = await rawFileStore.get(rawFileKey('credito-servicer', file.sha256));
    return this.receive(
      bytes,
      file.name,
      {
        mapping: file.mapping,
        dataBase: file.options.dataBase,
        defaultVehicle: file.options.defaultVehicle,
        scope,
      },
      importedBy,
      now,
      'reprocessamento',
    );
  },

  /** O histórico: o lote é da casa inteira, então quem não vê todas só enxerga os que enviou. */
  async list(limit = 30, scope?: ManagerScope) {
    return batchesInScope(await repository.listServicerBatches(limit), scope);
  },
};
