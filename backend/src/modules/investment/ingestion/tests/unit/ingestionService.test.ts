import { describe, expect, it } from 'vitest';

import type { RawFileStore } from '@shared/storage/rawFileStore';

import {
  receiveAnbimaFile,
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
