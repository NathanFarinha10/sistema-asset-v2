// Versões de vitrine do `next/navigation`: rota e query fixas, navegação sem efeito.
export function usePathname(): string {
  return '/operacao/fundos';
}

export function useSearchParams(): URLSearchParams {
  return new URLSearchParams();
}

export function useRouter() {
  return {
    push: () => undefined,
    replace: () => undefined,
    back: () => undefined,
    refresh: () => undefined,
    prefetch: () => undefined,
  };
}
