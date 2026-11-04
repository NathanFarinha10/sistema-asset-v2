'use client';

import { useEffect, useState } from 'react';

// Atrasa a propagação de um valor até que ele pare de mudar por `delay` ms. Usado,
// por exemplo, na busca por nome — evita disparar uma requisição a cada tecla.
export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
