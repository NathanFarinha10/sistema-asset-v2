'use client';

import { useRouter } from 'next/navigation';

import { ROLE_LABELS, ROLE_ORDER } from '../roles';
import type { Role } from '../types/auth.types';
import { setActiveRole } from '../utils/session';

interface RoleSelectionProps {
  userName: string;
  roles: Role[];
}

export function RoleSelection({ userName, roles }: RoleSelectionProps) {
  const router = useRouter();
  const orderedRoles = ROLE_ORDER.filter((role) => roles.includes(role));

  function handleSelect(role: Role) {
    setActiveRole(role);
    router.push('/inicio');
  }

  return (
    <div className="w-full">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">
        Olá, {userName.split(' ')[0]}
      </h1>
      <p className="mb-8 mt-1 text-sm text-ink-mute">
        Você tem mais de um perfil. Escolha com qual deseja entrar.
      </p>

      <div className="space-y-3">
        {orderedRoles.map((role) => (
          <button
            key={role}
            onClick={() => handleSelect(role)}
            className="group flex w-full items-center justify-between rounded-lg border border-hairline bg-canvas px-5 py-4 text-ink transition-all hover:border-primary/40 hover:bg-canvas-soft"
          >
            <span className="text-sm font-medium">{ROLE_LABELS[role]}</span>
            <ArrowRightIcon />
          </button>
        ))}
      </div>
    </div>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-ink-mute transition-colors group-hover:text-gold"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}
