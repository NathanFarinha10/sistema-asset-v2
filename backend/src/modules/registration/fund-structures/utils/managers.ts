/**
 * A gestora de cada fundo (`gestorasDosFundos`, §24), portada do sistema anterior.
 *
 * Quem identifica é o **CNPJ**: a mesma gestora chega com nomes diferentes ("HIGH GESTAO" e
 * "HIGH GESTAO E INVESTIMENTOS LTDA"), e o rótulo é o nome mais completo que apareceu.
 * Precedência: o CNPJ da ficha do fundo; depois o da carteira mais recente que o traz; por
 * fim o nome, **só** se casar com uma gestora única (prefixo palavra a palavra). O que não
 * casa fica sem gestora: atribuir por palpite poria o fundo na gestora errada.
 */

export interface ManagerSighting {
  fundCnpj: string;
  /** Data da carteira que trouxe o cabeçalho (AAAA-MM-DD). */
  date: string;
  managerCnpj: string | null;
  managerName: string | null;
}

export interface ManagerSheet {
  managerCnpj: string | null;
  managerName: string | null;
}

export interface FundManager {
  cnpj: string;
  label: string;
  /** Como a gestora foi resolvida: ficha, carteira ou nome (este, a confirmar). */
  resolvedBy: 'ficha' | 'carteira' | 'nome';
}

const normalizeName = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Um nome é prefixo do outro, palavra a palavra ("high asset" e "high asset management"). */
const sameBaseName = (a: string, b: string): boolean =>
  `${a} `.startsWith(`${b} `) || `${b} `.startsWith(`${a} `);

export function resolveFundManagers(
  sightings: ManagerSighting[],
  sheets: ReadonlyMap<string, ManagerSheet> = new Map(),
): Map<string, FundManager | null> {
  const newestFirst = [...sightings].sort((a, b) => b.date.localeCompare(a.date));

  const namesByCnpj = new Map<string, Set<string>>();
  const note = (cnpj: string, name: string | null) => {
    const names = namesByCnpj.get(cnpj) ?? new Set<string>();
    if (name?.trim()) names.add(name.trim());
    namesByCnpj.set(cnpj, names);
  };
  for (const s of newestFirst) if (s.managerCnpj) note(s.managerCnpj, s.managerName);
  for (const sheet of sheets.values())
    if (sheet.managerCnpj) note(sheet.managerCnpj, sheet.managerName);
  const label = (cnpj: string) =>
    [...(namesByCnpj.get(cnpj) ?? [])].sort((a, b) => b.length - a.length)[0] ?? `Gestora ${cnpj}`;

  const result = new Map<string, FundManager | null>();
  const nameOnly = new Map<string, string | null>();

  for (const [fund, sheet] of sheets) {
    if (sheet.managerCnpj) {
      result.set(fund, {
        cnpj: sheet.managerCnpj,
        label: label(sheet.managerCnpj),
        resolvedBy: 'ficha',
      });
    } else if (sheet.managerName?.trim()) {
      nameOnly.set(fund, sheet.managerName.trim());
    }
  }
  for (const s of newestFirst) {
    if (result.has(s.fundCnpj)) continue;
    if (s.managerCnpj) {
      result.set(s.fundCnpj, {
        cnpj: s.managerCnpj,
        label: label(s.managerCnpj),
        resolvedBy: 'carteira',
      });
      nameOnly.delete(s.fundCnpj);
    } else if (!nameOnly.get(s.fundCnpj) && s.managerName?.trim()) {
      nameOnly.set(s.fundCnpj, s.managerName.trim());
    } else if (!nameOnly.has(s.fundCnpj)) {
      nameOnly.set(s.fundCnpj, null);
    }
  }

  for (const [fund, name] of nameOnly) {
    if (result.has(fund)) continue;
    const target = name ? normalizeName(name) : '';
    const candidates = target
      ? [...namesByCnpj.entries()]
          .filter(([, names]) => [...names].some((n) => sameBaseName(target, normalizeName(n))))
          .map(([cnpj]) => cnpj)
      : [];
    result.set(
      fund,
      candidates.length === 1
        ? { cnpj: candidates[0], label: label(candidates[0]), resolvedBy: 'nome' }
        : null,
    );
  }
  return result;
}
