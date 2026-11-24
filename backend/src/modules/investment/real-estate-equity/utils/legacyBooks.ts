/**
 * A carga dos books do sistema anterior (pacote real-estate-equity, seção 3.1): o Palme Book
 * (Santuá, Senda, Uniq e Jd da Luz a 100%) e o "Novo book", vazio e criado no dia 30/10/2026 como
 * teste. Função pura: troca o id do empreendimento do sistema anterior pelo código da planilha
 * (a chave que o cadastro novo conhece) e separa o que entra do que fica de fora.
 *
 * - **Book vazio não entra:** é teste, sem alocação nenhuma (o dado manual a trazer é só o real).
 * - **Alocação de empreendimento que sumiu não é ignorada em silêncio** (o sistema anterior não
 *   tinha chave estrangeira e a simulação pulava o id órfão): vira pendência e o book entra sem ela.
 */

export interface LegacyBook {
  name: string;
  notes: string | null;
  allocations: { projectId: string; stakePct: number }[];
}

export interface PlannedBook {
  name: string;
  notes: string | null;
  allocations: { code: string; stakePct: number }[];
}

export interface BookFinding {
  bookName: string;
  message: string;
}

export function planLegacyBooks(
  books: readonly LegacyBook[],
  codeOfProject: ReadonlyMap<string, string>,
): { books: PlannedBook[]; findings: BookFinding[]; skipped: string[] } {
  const planned: PlannedBook[] = [];
  const findings: BookFinding[] = [];
  const skipped: string[] = [];
  for (const book of books) {
    if (book.allocations.length === 0) {
      skipped.push(book.name);
      continue;
    }
    const allocations: PlannedBook['allocations'] = [];
    for (const item of book.allocations) {
      const code = codeOfProject.get(item.projectId);
      if (!code) {
        findings.push({
          bookName: book.name,
          message: `O empreendimento ${item.projectId} da alocação não existe mais: fica de fora do book.`,
        });
        continue;
      }
      allocations.push({ code, stakePct: item.stakePct });
    }
    planned.push({ name: book.name, notes: book.notes, allocations });
  }
  return { books: planned, findings, skipped };
}
