'use client';

import type { Role } from '@/modules/management/auth';

import { RoleMatrix } from './RoleMatrix';
import { setRolePage } from '../services/access.service';
import { adjustmentFor, pageCell, pageSections } from '../utils/accessMatrix';

/** Quais páginas cada papel vê: o que está desmarcado some do menu e abre como restrito. */
export function RoleViewMatrix() {
  return (
    <RoleMatrix
      caption="Visualização por papel"
      firstHeader="Página"
      rowsOf={() =>
        pageSections().flatMap((section) =>
          section.pages.map((page) => ({ id: page.id, label: page.label, caption: section.label }))
        )
      }
      cellOf={(policy, rowId, role) => pageCell(policy, rowId, role as Role)}
      onToggle={(rowId, role, wanted, state) =>
        setRolePage(role, rowId, adjustmentFor(wanted, state.byDefault))
      }
    />
  );
}
