/**
 * A carga das unidades do Real Estate Assets no cadastro mestre (pacote real-estate-assets,
 * seções 3.3 e 8). Função pura: casa cada unidade do sistema anterior com o imóvel que a carteira
 * já criou no cadastro e planeja o que entra (a matrícula como identificador e a ficha).
 *
 * O que entra e o que não entra:
 * - **Entra:** identificação (empreendimento, torre, unidade), localização, cartório, datas da
 *   matrícula e da certidão, indisponibilidade, garagens e escaninhos, e a matrícula como
 *   identificador, com fonte `sistema_anterior`.
 * - **Não entra:** status, valores (aquisição, mercado, contábil, proposta), `pagamento_final`,
 *   `fluxo`, comissão e datas de aquisição, estoque e venda. São campos digitados que significam
 *   várias coisas em escalas diferentes (armadilhas 2 a 5 do pacote): o valor vem da carteira, e o
 *   estado do imóvel vai derivar de eventos.
 * - **Nunca por nome sozinho em silêncio:** o casamento pelo nome é o único elo que existe (a
 *   matrícula nunca foi o elo), por isso cada casamento diz como foi feito, e o que não casa ou é
 *   ambíguo vira pendência.
 */

export const REAL_ESTATE_LOAD_VERSION = '1.0.0';

/** O que a unidade do sistema anterior traz (`unidades.json` do pacote). */
export interface LegacyUnit {
  id: string;
  codigo: string;
  tipo: string | null;
  ap: string | null;
  torre: string | null;
  empreendimento: string | null;
  endereco: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
  cartorio: string | null;
  areaTotal: number | null;
  matricula: string | null;
  matriculaData: string | null;
  certidaoOnusData: string | null;
  indisponivel: boolean | null;
  indisponibilidadeDesc: string | null;
  garagens: string[] | null;
  escaninhos: string[] | null;
}

/** O imóvel que o cadastro já tem. */
export interface RegistryProperty {
  id: string;
  name: string;
  /** Os identificadores vigentes (tipo e valor). */
  identifiers: { kind: string; value: string }[];
}

export type UnitMatch = 'casada' | 'sem_cadastro' | 'ambigua';

export type ProfileValue = string | number | boolean;

export interface UnitPlan {
  unit: LegacyUnit;
  /** O nome que a carteira usa: `empreendimento torre unidade`. */
  carteiraName: string;
  match: UnitMatch;
  instrumentId: string | null;
  /** A matrícula a acrescentar como identificador; nula sem matrícula ou se o imóvel já a tem. */
  identifier: { kind: 'matricula'; value: string } | null;
  /** Os campos da ficha a gravar (só os que a unidade preenche). */
  profile: Record<string, ProfileValue>;
  /** O que impede ou pede olhar: pendência com dono, nunca erro. */
  pendencies: string[];
}

export interface RealEstateLoadPlan {
  version: string;
  units: UnitPlan[];
  /** Imóveis da carteira no cadastro que nenhuma unidade reivindica (ex.: unidades já baixadas). */
  propertiesWithoutUnit: RegistryProperty[];
  counts: Record<UnitMatch, number> & { semMatricula: number; matriculaRepetida: number };
}

/** Sem acento, caixa nem espaço sobrando: a forma em que os nomes se comparam. */
export function foldName(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** O nome da unidade como a carteira o escreve: `Bella Aurora 101`, ou `Belvedere 301` sem torre. */
export function carteiraNameOf(unit: Pick<LegacyUnit, 'empreendimento' | 'torre' | 'ap'>): string {
  return [unit.empreendimento, unit.torre, unit.ap]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

/**
 * A matrícula sem pontuação, espaço ou zeros à esquerda: `28.778` e `28778` são a mesma. Vazia
 * ou sem dígito, nada (uma matrícula não é o nome do bloco).
 */
export function normalizeRegistration(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim();
  // Letras não são pontuação: o nome do bloco da carteira ("Bella Aurora 101") não é matrícula.
  if (text === '' || !/^[\d.\s/-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, '').replace(/^0+/, '');
  return digits === '' ? null : digits;
}

/** O cartório sem a duplicação de espaços que o cadastro antigo trouxe ("Cartório  de"). */
const tidy = (text: string | null | undefined): string | null => {
  const value = (text ?? '').replace(/\s+/g, ' ').trim();
  return value === '' ? null : value;
};

function profileOf(unit: LegacyUnit): Record<string, ProfileValue> {
  const profile: Record<string, ProfileValue> = {};
  const put = (key: string, value: ProfileValue | null) => {
    if (value !== null) profile[key] = value;
  };
  put('empreendimento', tidy(unit.empreendimento));
  put('torre', tidy(unit.torre));
  put('unidade', tidy(unit.ap));
  put('tipo_unidade', tidy(unit.tipo));
  put('area_total', unit.areaTotal !== null && unit.areaTotal > 0 ? unit.areaTotal : null);
  put('endereco', tidy(unit.endereco));
  put('cidade', tidy(unit.cidade));
  put('uf', tidy(unit.uf));
  put('cep', tidy(unit.cep));
  put('cartorio', tidy(unit.cartorio));
  put('matricula_data', unit.matriculaData);
  put('certidao_onus_data', unit.certidaoOnusData);
  put('indisponivel', unit.indisponivel);
  put('indisponibilidade_descricao', tidy(unit.indisponibilidadeDesc));
  put('garagens', unit.garagens && unit.garagens.length > 0 ? unit.garagens.join(', ') : null);
  put(
    'escaninhos',
    unit.escaninhos && unit.escaninhos.length > 0 ? unit.escaninhos.join(', ') : null,
  );
  return profile;
}

/**
 * Planeja a carga. O casamento é pelo nome da carteira (único elo que existe): uma unidade casa
 * com um imóvel quando os nomes, sem acento e caixa, são iguais; mais de um imóvel com o mesmo
 * nome é ambíguo e não se grava.
 */
export function planRealEstateLoad(
  units: LegacyUnit[],
  properties: RegistryProperty[],
): RealEstateLoadPlan {
  const byName = new Map<string, RegistryProperty[]>();
  for (const property of properties) {
    const key = foldName(property.name);
    byName.set(key, [...(byName.get(key) ?? []), property]);
  }

  // A mesma matrícula em duas unidades do mesmo cartório não identifica: pendência.
  const seen = new Map<string, string[]>();
  for (const unit of units) {
    const registration = normalizeRegistration(unit.matricula);
    if (!registration) continue;
    const key = `${foldName(unit.cartorio ?? '')}|${registration}`;
    seen.set(key, [...(seen.get(key) ?? []), unit.codigo]);
  }

  const claimed = new Set<string>();
  const planned: UnitPlan[] = units.map((unit) => {
    const carteiraName = carteiraNameOf(unit);
    const pendencies: string[] = [];
    const candidates = byName.get(foldName(carteiraName)) ?? [];
    const match: UnitMatch =
      candidates.length === 1 ? 'casada' : candidates.length === 0 ? 'sem_cadastro' : 'ambigua';
    const property = match === 'casada' ? candidates[0] : null;
    if (property) claimed.add(property.id);
    if (match === 'sem_cadastro') {
      pendencies.push(
        `"${carteiraName}" não está no cadastro: nenhuma carteira trouxe este imóvel.`,
      );
    }
    if (match === 'ambigua') {
      pendencies.push(`"${carteiraName}" tem mais de um cadastro (${candidates.length}).`);
    }

    const registration = normalizeRegistration(unit.matricula);
    if (!registration) {
      const raw = (unit.matricula ?? '').trim();
      pendencies.push(raw === '' ? 'Sem matrícula.' : `Matrícula em formato estranho: "${raw}".`);
    }
    const cartorio = tidy(unit.cartorio);
    if (registration && !cartorio)
      pendencies.push('Matrícula sem cartório: ela só vale dentro dele.');
    const repeated = registration
      ? (seen.get(`${foldName(unit.cartorio ?? '')}|${registration}`) ?? [])
      : [];
    if (repeated.length > 1) {
      pendencies.push(`Matrícula ${registration} repetida em ${repeated.join(', ')}.`);
    }

    const alreadyHas =
      property !== null &&
      registration !== null &&
      property.identifiers.some(
        (i) => i.kind === 'matricula' && normalizeRegistration(i.value) === registration,
      );
    // Repetida ou sem dono certo, a matrícula não vira identificador.
    const identifier =
      property && registration && !alreadyHas && repeated.length <= 1
        ? ({ kind: 'matricula', value: registration } as const)
        : null;

    return {
      unit,
      carteiraName,
      match,
      instrumentId: property?.id ?? null,
      identifier,
      profile: profileOf(unit),
      pendencies,
    };
  });

  return {
    version: REAL_ESTATE_LOAD_VERSION,
    units: planned,
    propertiesWithoutUnit: properties.filter((p) => !claimed.has(p.id)),
    counts: {
      casada: planned.filter((u) => u.match === 'casada').length,
      sem_cadastro: planned.filter((u) => u.match === 'sem_cadastro').length,
      ambigua: planned.filter((u) => u.match === 'ambigua').length,
      semMatricula: planned.filter((u) => normalizeRegistration(u.unit.matricula) === null).length,
      matriculaRepetida: planned.filter((u) => u.pendencies.some((p) => p.includes('repetida')))
        .length,
    },
  };
}
