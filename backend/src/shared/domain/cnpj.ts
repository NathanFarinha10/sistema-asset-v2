/**
 * CNPJ: 14 dígitos, com os dois dígitos verificadores. O cadastro guarda só os números; a
 * pontuação é da tela.
 */

const WEIGHTS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const WEIGHTS_2 = [6, ...WEIGHTS_1];

const checkDigit = (digits: number[], weights: number[]): number => {
  const rest = digits.reduce((sum, digit, i) => sum + digit * weights[i], 0) % 11;
  return rest < 2 ? 0 : 11 - rest;
};

/** Só os dígitos de um CNPJ digitado com ou sem pontuação. */
export const cnpjDigits = (value: string): string => value.replace(/\D/g, '');

/** O CNPJ tem 14 dígitos, não é uma sequência repetida e os verificadores conferem. */
export function isValidCnpj(value: string): boolean {
  const cnpj = cnpjDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digits = [...cnpj].map(Number);
  return (
    checkDigit(digits.slice(0, 12), WEIGHTS_1) === digits[12] &&
    checkDigit(digits.slice(0, 13), WEIGHTS_2) === digits[13]
  );
}

export const formatCnpj = (cnpj: string): string =>
  cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
