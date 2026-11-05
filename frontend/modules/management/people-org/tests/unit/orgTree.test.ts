import { describe, expect, it } from 'vitest';

import type { OrgMember, OrgUnit } from '../../schemas/org.schemas';
import { buildTree, peopleUnder } from '../../utils/orgTree';

const unit = (id: string, tipo: OrgUnit['tipo'], nome: string, mae_id: string | null): OrgUnit => ({
  id,
  slug: id,
  tipo,
  nome,
  mae_id,
  cnpj: null,
  tipo_area: null,
  especialidade: null,
  gestora_id: null,
  descricao: null,
  desde: null,
});
const member = (usuario_id: string, unidade_id: string): OrgMember => ({
  id: `${usuario_id}-${unidade_id}`,
  usuario_id,
  nome: usuario_id,
  email: `${usuario_id}@highpar.com.br`,
  unidade_id,
  cargo_id: 'c',
  cargo: 'Gestor de portfólio',
  inicio: '2026-11-05',
});

const unidades = [
  unit('g', 'grupo', 'Grupo Highpar', null),
  unit('inv', 'area', 'Investimentos', 'g'),
  unit('ha', 'gestora', 'HIGH ASSET', 'g'),
  unit('re', 'mesa', 'Real estate', 'inv'),
  unit('cr', 'mesa', 'Crédito privado', 'inv'),
  unit('solta', 'mesa', 'Mesa sem área', 'apagada'),
];

describe('organograma', () => {
  it('monta grupo › áreas e gestoras › mesas, em ordem de nome', () => {
    const { group } = buildTree({ unidades, pessoas: [], fundos: [] });
    expect(group?.children.map((c) => c.unit.nome)).toEqual(['HIGH ASSET', 'Investimentos']);
    const investimentos = group?.children.find((c) => c.unit.id === 'inv');
    expect(investimentos?.children.map((c) => c.unit.nome)).toEqual([
      'Crédito privado',
      'Real estate',
    ]);
  });

  it('unidade cuja mãe não veio aparece à parte, não some', () => {
    expect(buildTree({ unidades, pessoas: [], fundos: [] }).orphans.map((n) => n.unit.id)).toEqual([
      'solta',
    ]);
  });

  it('conta cada pessoa uma vez, mesmo estando em duas mesas', () => {
    const { group } = buildTree({
      unidades,
      pessoas: [member('ana', 're'), member('ana', 'cr'), member('bia', 'cr')],
      fundos: [],
    });
    const investimentos = group?.children.find((c) => c.unit.id === 'inv');
    expect(investimentos && peopleUnder(investimentos)).toBe(2);
  });
});
