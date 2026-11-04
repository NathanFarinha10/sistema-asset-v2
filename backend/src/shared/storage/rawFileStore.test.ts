import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { localRawFileStore, rawFileKey, sha256Hex } from './rawFileStore';

describe('arquivo bruto imutável (ADR 0007)', () => {
  let dir: string | null = null;
  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
    dir = null;
  });

  it('a chave é o hash do conteúdo', () => {
    const sha = sha256Hex(Buffer.from('abc'));
    expect(sha).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(rawFileKey('xml_anbima', sha)).toBe(`bruto/xml_anbima/ba/${sha}`);
  });

  it('gravar o mesmo conteúdo de novo não muda nada; outro conteúdo na mesma chave é recusado', async () => {
    dir = await mkdtemp(join(tmpdir(), 'bruto-'));
    const store = localRawFileStore(dir);
    const key = 'bruto/xml_anbima/aa/teste';

    await store.put({ key, bytes: Buffer.from('um'), contentType: 'application/xml' });
    await store.put({ key, bytes: Buffer.from('um'), contentType: 'application/xml' });
    expect((await store.get(key)).toString()).toBe('um');

    await expect(
      store.put({ key, bytes: Buffer.from('dois'), contentType: 'application/xml' }),
    ).rejects.toMatchObject({ code: 'BRUTO_DIVERGENTE' });
    expect((await store.get(key)).toString()).toBe('um');
  });

  it('bruto que não existe é erro com código estável', async () => {
    dir = await mkdtemp(join(tmpdir(), 'bruto-'));
    await expect(localRawFileStore(dir).get('bruto/nada')).rejects.toMatchObject({
      code: 'BRUTO_NAO_ENCONTRADO',
    });
  });
});
