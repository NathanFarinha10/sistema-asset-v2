import { isValidElement, type ReactNode } from 'react';

/** O texto de um nó do React, sem montar a árvore: texto, número, lista e filhos de elemento. */
export function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join('');
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return '';
}

// Sinal de menos (hífen ou o sinal tipográfico), a moeda opcional e um dígito: "-R$ 1,00", "-0,5%".
const NEGATIVE_NUMBER = /^[-−]\s*(R\$\s*)?\d/;

/**
 * O conteúdo de uma célula numérica é um número negativo? Só olha o começo do texto: o traço
 * de "sem valor" ("—") e as datas não contam. Serve para pintar o negativo em `text-negative`.
 */
export function isNegativeNumber(node: ReactNode): boolean {
  return NEGATIVE_NUMBER.test(nodeText(node).trim());
}

/** A classe de cor do número: `text-negative` quando for negativo; nada nos demais. */
export function negativeClass(node: ReactNode): string {
  return isNegativeNumber(node) ? 'text-negative' : '';
}
