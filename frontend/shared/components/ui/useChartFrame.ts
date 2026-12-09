'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import type { Frame } from '@/shared/utils/chartScale';

const MIN_WIDTH = 280;

/**
 * A moldura de um gráfico com a largura real do contêiner: o SVG é desenhado em pixels (1 para 1),
 * então a fonte e a altura ficam do tamanho do projeto em qualquer largura de tela, em vez de
 * crescer junto com o cartão. `base.width` vale só até a primeira medição.
 */
export function useChartFrame(base: Frame) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(base.width);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setWidth(Math.max(Math.round(element.clientWidth), MIN_WIDTH));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const frame = useMemo(() => ({ ...base, width }), [base, width]);
  return { ref, frame };
}
