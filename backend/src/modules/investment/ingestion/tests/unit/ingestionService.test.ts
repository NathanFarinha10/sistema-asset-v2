import { describe, expect, it } from 'vitest';

import type { RawFileStore } from '@shared/storage/rawFileStore';

import {
  previewAnbimaFile,
  receiveAnbimaFile,
  receiveLegacyExportFile,
  reprocessFile,
  type IngestionDeps,
} from '../../services/ingestionService';
import type { PositionDraft, RegistrySnapshot } from '../../utils/positionDraft';

import { fileXml, fundXml } from './anbimaXml';

const NOW = new Date('2026-11-04T12:00:00Z');

const registry: RegistrySnapshot = {
  fundsByCnpj: new Map([
    [
      '41778415000178',
      { fundId: 'f-high', classes: [{ classId: 'c-sub', isins: ['BR0E33CTF018'] }] },
    ],
  ]),
  correspondence: { owners: new Map(), isinsOf: new Map() },
  houseClassIsins: new Set(['BR0E33CTF018']),
};

/** Banco e armazenamento em memória, só com o que o pipeline usa. */
function fakeDeps() {
  const blobs = new Map<string, Buffer>();
  const files: { id: string; sha256: string; storageKey: string }[] = [];
  const runs: { id: string; fileId: string; status: string; trigger: string; findings: unknown }[] =
    [];
  const saved: PositionDraft[][] = [];

  const store: RawFileStore = {
    async put({ key, bytes }) {
      blobs.set(key, bytes);
    },
    async get(key) {
      const bytes = blobs.get(key);
      if (!bytes) throw new Error('sem bruto');
      return bytes;
    },
  };

  const repo = {
    async findFileBySha(sha256: string) {
      const file = files.find((f) => f.sha256 === sha256);
      return file ? { ...file, runs: runs.filter((r) => r.fileId === file.id).slice(-1) } : null;
    },
    async findFileById(id: string) {
      return files.find((f) => f.id === id) ?? null;
    },
    async createFile(data: { sha256: string; storageKey: string }) {
      const file = { id: `file-${files.length + 1}`, ...data };
      files.push(file);
      return file;
    },
    async createRun(data: { fileId: string; trigger: string }) {
      const run = { id: `run-${runs.length + 1}`, status: 'RUNNING', findings: [], ...data };
      runs.push(run);
      return run;
    },
    async finishRun(runId: string, result: { status: string; findings: unknown }) {
      Object.assign(runs.find((r) => r.id === runId) ?? {}, result);
    },
    async savePositions(params: { runId: string; drafts: PositionDraft[] }) {
      saved.push(params.drafts);
      Object.assign(runs.find((r) => r.id === params.runId) ?? {}, { status: 'DONE' });
      return { superseded: saved.length - 1 };
    },
    async saveReconstruction(params: { runId: string; drafts: PositionDraft[] }) {
      saved.push(params.drafts);
      Object.assign(runs.find((r) => r.id === params.runId) ?? {}, { status: 'DONE' });
      const lines = params.drafts.reduce((n, d) => n + d.lines.length, 0);
      return {
        inserted: params.drafts.length,
        skipped: 0,
        superseded: 0,
        insertedClosed: 0,
        lines,
      };
    },
  } as unknown as IngestionDeps['repo'];

  const notified: string[] = [];
  const deps: IngestionDeps = {
    store,
    repo,
    loadRegistry: async () => registry,
    now: () => NOW,
    notify: async ({ runId }) => {
      notified.push(runId);
    },
  };
  return { deps, blobs, files, runs, saved, notified };
}

const file = (body: string) => ({
  bytes: Buffer.from(body, 'latin1'),
  originalName: 'FD41778415000178_20260504_PosicaoFundo_5520.xml',
  contentType: 'application/xml',
  userId: 'u-1',
});

const sub = fileXml(
  fundXml({
    cnpj: '41778415000178',
    isin: 'BR0E33CTF018',
    dtposicao: '20260504',
    patliq: 100,
    valorativos: 100,
    quantidade: 100,
    lines: [{ cod: 'PETR4', valor: 100, op: 'C' }],
  }),
);

describe('pipeline do XML ANBIMA', () => {
  it('a prévia mostra as divergências de valores sem guardar o XML ou a carteira', async () => {
    const { deps, blobs, runs, saved } = fakeDeps();
    const xml = sub.replace('<patliq>100</patliq>', '<patliq>120</patliq>');
    const preview = await previewAnbimaFile(file(xml).bytes, deps);

    expect(preview.positions).toMatchObject([
      {
        fundName: 'FUNDO TESTE',
        reconciled: false,
        checks: expect.arrayContaining([
          expect.objectContaining({ id: 'pl_cota', expected: 120, actual: 100, ok: false }),
        ]),
      },
    ]);
    expect(blobs.size).toBe(0);
    expect(runs).toHaveLength(0);
    expect(saved).toHaveLength(0);
  });

  it('guarda o bruto pelo hash, lê, casa e grava a carteira', async () => {
    const { deps, blobs, saved, runs } = fakeDeps();
    const summary = await receiveAnbimaFile(file(sub), deps);

    expect(summary).toMatchObject({ duplicate: false, runStatus: 'DONE', superseded: 0 });
    expect(summary.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect([...blobs.keys()]).toEqual([
      `bruto/xml_anbima/${summary.sha256.slice(0, 2)}/${summary.sha256}`,
    ]);
    expect(summary.positions).toMatchObject([
      {
        fundCnpj: '41778415000178',
        positionDate: '2026-05-04',
        status: 'publicada',
        classMatch: 'isin',
      },
    ]);
    expect(saved).toHaveLength(1);
    expect(runs[0]).toMatchObject({ trigger: 'envio', status: 'DONE' });
  });

  it('o mesmo arquivo de novo não é lido outra vez', async () => {
    const { deps, saved, runs } = fakeDeps();
    const first = await receiveAnbimaFile(file(sub), deps);
    const again = await receiveAnbimaFile(
      { ...file(sub), originalName: 'renomeado à mão.xml' },
      deps,
    );

    expect(again).toMatchObject({ duplicate: true, fileId: first.fileId, runId: first.runId });
    expect(saved).toHaveLength(1);
    expect(runs).toHaveLength(1);
  });

  it('leiaute desconhecido: o bruto fica guardado e a execução termina recusada, sem carteira', async () => {
    const { deps, blobs, saved, runs } = fakeDeps();
    const summary = await receiveAnbimaFile(file('<outroleiaute><fundo/></outroleiaute>'), deps);

    expect(summary).toMatchObject({ runStatus: 'REFUSED', positions: [] });
    expect(summary.fileFindings[0].code).toBe('leiaute_desconhecido');
    expect(blobs.size).toBe(1);
    expect(saved).toHaveLength(0);
    expect(runs[0].status).toBe('REFUSED');
  });

  it('<fundo> sem header utilizável não vira carteira; o achado fica na execução', async () => {
    const { deps } = fakeDeps();
    const broken = fileXml(
      fundXml({ patliq: 1, valorativos: 1 }).replace(/<patliq>1<\/patliq>/, ''),
    );
    const summary = await receiveAnbimaFile(file(broken), deps);

    expect(summary.positions).toEqual([]);
    expect(summary.fileFindings).toMatchObject([{ code: 'campo_obrigatorio_ausente' }]);
  });

  it('reprocessar lê de novo o mesmo bruto e cria outra execução', async () => {
    const { deps, saved, runs } = fakeDeps();
    const first = await receiveAnbimaFile(file(sub), deps);
    const again = await reprocessFile(first.fileId, 'u-2', deps);

    expect(again).toMatchObject({ runStatus: 'DONE', superseded: 1 });
    expect(saved).toHaveLength(2);
    expect(runs.map((r) => r.trigger)).toEqual(['envio', 'reprocessamento']);
  });

  it('falha técnica marca a execução como falha e deixa o bruto para reprocessar', async () => {
    const { deps, blobs, runs } = fakeDeps();
    deps.loadRegistry = async () => {
      throw new Error('banco fora');
    };
    await expect(receiveAnbimaFile(file(sub), deps)).rejects.toThrow('banco fora');
    expect(runs[0]).toMatchObject({ status: 'FAILED' });
    expect(blobs.size).toBe(1);
  });

  it('avisa a fila ao fim de cada execução (lida, recusada ou com falha), não no repetido', async () => {
    const { deps, notified } = fakeDeps();
    await receiveAnbimaFile(file(sub), deps);
    await receiveAnbimaFile({ ...file(sub), originalName: 'outro nome.xml' }, deps);
    await receiveAnbimaFile(file('<outroleiaute/>'), deps);
    expect(notified).toEqual(['run-1', 'run-2']);

    deps.loadRegistry = async () => {
      throw new Error('banco fora');
    };
    await expect(
      receiveAnbimaFile(file(sub.replace('20260504', '20260505')), deps),
    ).rejects.toThrow();
    expect(notified).toEqual(['run-1', 'run-2', 'run-3']);
  });

  it('arquivo vazio é recusado na borda', async () => {
    const { deps } = fakeDeps();
    await expect(receiveAnbimaFile(file(''), deps)).rejects.toMatchObject({
      code: 'ARQUIVO_VAZIO',
    });
  });
});

describe('reconstrução do sistema anterior', () => {
  const header = JSON.stringify({
    tipo: 'cabecalho',
    formato: 'sistema-asset.carteiras',
    versao: 1,
    gerado_em: '2026-11-04T18:32:51.322Z',
    fundo_cnpj: '41778415000178',
    decimais: 'texto',
  });
  const portfolio = JSON.stringify({
    tipo: 'carteira',
    id_sistema_anterior: 'legacy-1',
    fundo_cnpj: '41778415000178',
    classe_chave: 'BR0E33CTF018',
    classe_chave_provisoria: false,
    isin_header: 'BR0E33CTF018',
    data: '2022-11-04',
    origem: 'memoria',
    arquivo_fonte: 'Memória de Cálculo FII HIGH.xlsb',
    gerador: null,
    importada_em: '2026-09-28T19:36:11.825Z',
    alterada_em: null,
    importada_por: null,
    substituida_inferido: false,
    na_borda_entre_origens: false,
    conciliada: true,
    validada: null,
    manual: null,
    header: {
      nome_no_arquivo: 'FII HIGH SUB',
      tipo_fundo: '1353',
      administrador: null,
      gestor: null,
      custodiante: null,
      cota: '100',
      quantidade_cotas: '4300',
      pl: '430000',
      ativos: '430000',
      a_receber: '0',
      a_pagar: '0',
      despesas: null,
    },
    linhas: [],
    provisoes: [],
  });
  const legacy = () => ({
    bytes: Buffer.from(`${header}\n${portfolio}\n`, 'utf8'),
    originalName: '41778415000178.jsonl',
    userId: null,
  });

  it('guarda o arquivo como bruto do sistema anterior e grava as carteiras como reconstrução', async () => {
    const { deps, blobs, saved, notified } = fakeDeps();
    const summary = await receiveLegacyExportFile(legacy(), deps);
    expect(summary).toMatchObject({ runStatus: 'DONE', portfolios: 1, inserted: 1, pending: 0 });
    expect([...blobs.keys()][0]).toMatch(/^bruto\/sistema_anterior\//);
    expect(saved[0][0].provenance).toMatchObject({
      source: 'memoria_de_calculo',
      reconstruction: true,
      legacyId: 'legacy-1',
    });
    expect(notified).toHaveLength(1);
  });

  it('o arquivo que não confere com o manifesto é recusado antes de guardar', async () => {
    const { deps, blobs } = fakeDeps();
    await expect(
      receiveLegacyExportFile({ ...legacy(), expectedSha256: 'f'.repeat(64) }, deps),
    ).rejects.toMatchObject({ code: 'BRUTO_DIVERGENTE' });
    expect(blobs.size).toBe(0);
  });

  it('o mesmo arquivo não é carregado de novo', async () => {
    const { deps, saved } = fakeDeps();
    await receiveLegacyExportFile(legacy(), deps);
    const again = await receiveLegacyExportFile(legacy(), deps);
    expect(again).toMatchObject({ duplicate: true, inserted: 0 });
    expect(saved).toHaveLength(1);
  });
});
