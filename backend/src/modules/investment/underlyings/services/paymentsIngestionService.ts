import { fundIdsInScope } from '@shared/database/managerScope';
import { dayInSaoPaulo } from '@shared/domain/calendar';
import { fundAllowed, type ManagerScope } from '@shared/domain/managerScope';
import { AppError } from '@shared/errors';
import { rawFileKey, rawFileStore, sha256Hex } from '@shared/storage/rawFileStore';

import * as repository from '../repositories/cashRepository';
import type { PaymentBatchFile } from '../repositories/cashRepository';
import * as credits from '../repositories/creditRepository';
import {
  cashCoverage,
  CASH_SERIES_ENGINE_VERSION,
  receiptSeries,
  vintageSeries,
} from '../utils/creditCashSeries';
import {
  batchesInScope,
  FILE_OUT_OF_SCOPE_MESSAGE,
  paymentsFunds,
  touchesOutOfScope,
  vehicleFundIndex,
} from '../utils/fileScope';
import {
  detectLayout,
  INSTALLMENT_FIELDS,
  MONTHLY_FIELDS,
  missingColumns,
  planCashFacts,
  PAYMENTS_READER_VERSION,
  readPayments,
  suggestColumns,
  type CashPlan,
  type PaymentLayout,
  type PaymentMapping,
  type PaymentRead,
} from '../utils/creditPayments';
import { headersSignature, parseCsv, tabulate } from '../utils/servicerSheet';

import { decodeSheet } from './servicerIngestionService';

/**
 * O arquivo de pagamentos da carteira de crédito (ADR 0007; pedido do usuário de 10/12/2026): guarda
 * o bruto pelo hash, lê as colunas pelo nome, deixa o mapeamento ser confirmado por quem envia (e
 * lembra o último confirmado para o mesmo leiaute) e grava o fato por veículo e mês. Dele nascem o
 * recebido por mês e o rastro de inadimplência, que no painel antigo eram números digitados no código.
 * Reenviar o mesmo arquivo não muda nada; reprocessar roda de novo sobre o mesmo bruto.
 */

export interface PaymentsOptions {
  layout?: PaymentLayout;
  mapping?: PaymentMapping<string>;
  /** A data-base de quem não a traz no arquivo (`AAAA-MM-DD`). */
  asOf?: string | null;
  /**
   * O escopo por gestora de quem envia. Com ele, o arquivo só passa se todos os veículos que ele
   * grava forem de fundos da gestora da pessoa; sem ele (jobs, reprocessamento interno) nada é conferido.
   */
  scope?: ManagerScope;
}

export interface PaymentsAnalysis {
  name: string;
  sha256: string;
  size: number;
  headers: string[];
  signature: string;
  layout: PaymentLayout | null;
  layoutProblem: string | null;
  mapping: PaymentMapping<string>;
  mappingSource: 'confirmado' | 'lembrado' | 'sugerido';
  mappingProblem: string | null;
  read: PaymentRead | null;
  plan: CashPlan | null;
}

export const paymentsIngestionService = {
  /** Lê o arquivo, resolve o leiaute e o mapeamento e planeja a gravação, sem gravar nada. */
  async analyse(
    bytes: Buffer,
    name: string,
    options: PaymentsOptions = {},
    now = new Date(),
  ): Promise<PaymentsAnalysis> {
    const { headers, rows } = tabulate(parseCsv(decodeSheet(bytes)));
    if (headers.length === 0) {
      throw new AppError('O arquivo não tem uma linha de cabeçalho com colunas.', 422, {
        code: 'ARQUIVO_SEM_CABECALHO',
      });
    }
    const signature = headersSignature(headers);
    const base = { name, sha256: sha256Hex(bytes), size: bytes.length, headers, signature };

    const layout = options.layout ?? detectLayout(headers);
    if (!layout) {
      return {
        ...base,
        layout: null,
        layoutProblem:
          'Não deu para reconhecer o formato pelas colunas. Escolha "por parcela" (código da CCI, vencimento e valor devido) ou "mensal por veículo" (veículo e mês).',
        mapping: {},
        mappingSource: 'sugerido',
        mappingProblem: null,
        read: null,
        plan: null,
      };
    }

    const fields = layout === 'parcelas' ? INSTALLMENT_FIELDS : MONTHLY_FIELDS;
    let mapping: PaymentMapping<string>;
    let mappingSource: PaymentsAnalysis['mappingSource'];
    if (options.mapping) {
      mapping = options.mapping;
      mappingSource = 'confirmado';
    } else {
      const remembered = await repository.lastPaymentMappingFor(signature, layout);
      mapping = remembered ?? (suggestColumns(fields, headers) as PaymentMapping<string>);
      mappingSource = remembered ? 'lembrado' : 'sugerido';
    }

    const unknown = Object.values(mapping).find((column) => column && !headers.includes(column));
    const used = Object.values(mapping).filter((c): c is string => !!c);
    const missing = missingColumns(fields, mapping);
    const mappingProblem = unknown
      ? `A coluna "${unknown}" não existe no arquivo.`
      : new Set(used).size !== used.length
        ? 'Uma coluna do arquivo não pode alimentar dois campos.'
        : missing.length > 0
          ? `Falta mapear: ${missing.join(', ')}.`
          : null;
    if (mappingProblem) {
      return {
        ...base,
        layout,
        layoutProblem: null,
        mapping,
        mappingSource,
        mappingProblem,
        read: null,
        plan: null,
      };
    }

    const vehicleByCode = layout === 'parcelas' ? await repository.vehicleNameByCode() : null;
    const read = readPayments(rows, {
      layout,
      mapping,
      today: dayInSaoPaulo(now),
      asOf: options.asOf,
      vehicleOfCode: vehicleByCode
        ? (code) => vehicleByCode.get(code.toUpperCase().replace(/[^A-Z0-9]/g, '')) ?? null
        : undefined,
    });
    if (options.scope && !options.scope.all) {
      const [allowed, vehicleRows] = await Promise.all([
        fundIdsInScope(options.scope),
        credits.vehiclesAt(now),
      ]);
      const funds = paymentsFunds(read.facts, vehicleFundIndex(vehicleRows.values()));
      if (touchesOutOfScope(funds, allowed)) {
        throw new AppError(FILE_OUT_OF_SCOPE_MESSAGE, 403, { code: 'FORA_DA_GESTORA' });
      }
    }
    const [known, vehicleIds] = await Promise.all([
      repository.openCashFacts(),
      repository.vehicleIdsByName(now),
    ]);
    const plan = read.refusal ? null : planCashFacts(read.facts, known, vehicleIds);
    return {
      ...base,
      layout,
      layoutProblem: null,
      mapping,
      mappingSource,
      mappingProblem: null,
      read,
      plan,
    };
  },

  /**
   * Grava o arquivo: o bruto pelo hash e o lote numa transação. O mapeamento precisa ter sido
   * confirmado por quem envia. Se nada muda (mesmo arquivo), não abre lote.
   */
  async receive(
    bytes: Buffer,
    name: string,
    options: PaymentsOptions & { layout: PaymentLayout; mapping: PaymentMapping<string> },
    importedBy: string | null,
    now = new Date(),
    trigger: 'envio' | 'reprocessamento' = 'envio',
  ) {
    const analysis = await this.analyse(bytes, name, options, now);
    if (analysis.mappingProblem || !analysis.read || !analysis.layout) {
      throw new AppError(analysis.mappingProblem ?? 'Mapeamento inválido.', 422, {
        code: 'MAPEAMENTO_INVALIDO',
      });
    }
    const { read, plan } = analysis;
    if (read.refusal || !plan) {
      throw new AppError(read.refusal?.message ?? 'Arquivo recusado.', 422, {
        code: read.refusal?.code ?? 'ARQUIVO_RECUSADO',
      });
    }
    if (plan.changed.length === 0) return { status: 'unchanged' as const, analysis };

    await rawFileStore.put({
      key: rawFileKey('credito-pagamentos', analysis.sha256),
      bytes,
      contentType: 'text/csv',
    });

    const file: PaymentBatchFile = {
      name,
      sha256: analysis.sha256,
      size: analysis.size,
      layout: analysis.layout,
      mapping: analysis.mapping as Record<string, string>,
      headersSignature: analysis.signature,
      options: { asOf: options.asOf ?? null },
    };
    const findings = [...read.findings, ...plan.findings];
    const result = await repository.applyPayments({
      layout: analysis.layout,
      referenceDate: read.asOf ?? dayInSaoPaulo(now),
      file,
      counts: {
        ...read.counts,
        changed: plan.changed.length,
        unchanged: plan.unchanged,
        unknownVehicles: plan.unknownVehicles.length,
        readerVersion: PAYMENTS_READER_VERSION,
        trigger,
      },
      findings,
      changed: plan.changed,
      asOf: read.asOf,
      importedBy,
      now,
    });
    return { status: 'imported' as const, analysis, result };
  },

  /** Roda de novo sobre o bruto de um lote, com o leiaute, o mapeamento e as opções que valeram nele. */
  async reprocess(
    batchId: string,
    importedBy: string | null,
    now = new Date(),
    scope?: ManagerScope,
  ) {
    const batch = await repository.paymentBatchById(batchId);
    const file = batch?.files[0];
    if (!batch || !file) {
      throw new AppError('Lote de pagamentos não encontrado.', 404, {
        code: 'LOTE_NAO_ENCONTRADO',
      });
    }
    const bytes = await rawFileStore.get(rawFileKey('credito-pagamentos', file.sha256));
    return this.receive(
      bytes,
      file.name,
      { layout: file.layout, mapping: file.mapping, asOf: file.options.asOf, scope },
      importedBy,
      now,
      'reprocessamento',
    );
  },

  /** O histórico: o lote é da casa inteira, então quem não vê todas só enxerga os que enviou. */
  async list(limit = 30, scope?: ManagerScope) {
    return batchesInScope(await repository.listPaymentBatches(limit), scope);
  },

  /** As séries de recebimento e de rastro do escopo (um veículo, ou todos) e a cobertura do dado. */
  async series(vehicle: string | null, months: number, scope?: ManagerScope) {
    const all = await repository.openCashFacts();
    // Com escopo, só os veículos dos fundos da gestora: o de fora nem aparece na lista.
    const [allowed, vehicleRows] = scope
      ? await Promise.all([fundIdsInScope(scope), credits.vehiclesAt(new Date())])
      : [null, null];
    const facts = all.filter((f) =>
      fundAllowed(allowed, vehicleRows?.get(f.vehicleId)?.fundId ?? null),
    );
    const known = [...new Set(facts.map((f) => f.vehicle))].sort((a, b) => a.localeCompare(b));
    const chosen =
      vehicle && known.some((v) => v.toLowerCase() === vehicle.toLowerCase())
        ? (known.find((v) => v.toLowerCase() === vehicle.toLowerCase()) as string)
        : null;
    if (vehicle && !chosen) {
      throw new AppError('Veículo sem pagamentos registrados.', 404, { code: 'VEICULO_SEM_DADO' });
    }
    return {
      version: CASH_SERIES_ENGINE_VERSION,
      vehicle: chosen,
      vehicles: known,
      receipts: receiptSeries(facts, chosen, months),
      vintage: vintageSeries(facts, chosen, months),
      coverage: cashCoverage(facts),
    };
  },
};
