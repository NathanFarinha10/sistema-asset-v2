import { describe, expect, it } from 'vitest';

import { ENTITIES } from '@/shared/config/navigation';

import { EXAMPLE_ENTITIES } from '../../data/entities';
import { TAB_CONTENT } from '../../data/tabContent';
import { exampleBreadcrumb, exampleEntityHref, findExampleEntity } from '../../utils/entities';

describe('entidades de exemplo', () => {
  it('existe uma por tipo de entidade do mapa', () => {
    const types = EXAMPLE_ENTITIES.map((entity) => entity.type).sort();
    expect(types).toEqual(ENTITIES.map((entity) => entity.id).sort());
  });

  it('toda aba do tipo tem o conteúdo previsto descrito', () => {
    for (const entity of ENTITIES) {
      const content = TAB_CONTENT[entity.id as keyof typeof TAB_CONTENT];
      for (const tab of entity.tabs) {
        expect(content[tab as keyof typeof content], `${entity.id}/${tab}`).toBeTruthy();
      }
    }
  });

  it('acha pelo tipo e pelo id', () => {
    expect(findExampleEntity('ativo', 'cri-exemplo')?.name).toBe('CRI Exemplo');
    expect(findExampleEntity('fundo', 'cri-exemplo')).toBeNull();
  });

  it('monta o caminho na cadeia até a entidade', () => {
    const cci = findExampleEntity('lastro', 'cci-exemplo-001')!;
    expect(exampleBreadcrumb(cci).map((item) => item.label)).toEqual([
      'Gestora Exemplo',
      'Fundo Exemplo FIM',
      'CRI Exemplo',
      'CCI Exemplo 001',
    ]);
    expect(exampleBreadcrumb(cci)[1].href).toBe('/operacao/fundos/fundo-exemplo-fim/panorama');
  });

  it('a classe abre dentro do fundo dono dela', () => {
    const classe = findExampleEntity('classe', 'classe-senior-exemplo')!;
    expect(exampleEntityHref(classe, 'risco')).toBe(
      '/operacao/fundos/fundo-exemplo-fim/classes/classe-senior-exemplo/risco'
    );
  });
});
