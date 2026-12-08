'use client';

import { RoleMatrix } from './RoleMatrix';
import { setRoleCapability } from '../services/access.service';
import { adjustmentFor, capabilityCell, capitalize } from '../utils/accessMatrix';

/** O que cada papel pode editar (as capacidades de escrita), uma por linha. */
export function RoleEditMatrix() {
  return (
    <RoleMatrix
      caption="Edição por papel"
      firstHeader="Ação"
      rowsOf={(policy) =>
        policy.capacidades.map((capability) => ({
          id: capability.id,
          label: capitalize(capability.nome),
        }))
      }
      cellOf={(policy, rowId, role) => capabilityCell(policy, rowId, role)}
      onToggle={(rowId, role, wanted, state) =>
        setRoleCapability(role, rowId, adjustmentFor(wanted, state.byDefault))
      }
    />
  );
}
