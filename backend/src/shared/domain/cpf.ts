/**
 * CPF: 11 dígitos, com os dois dígitos verificadores. O cadastro guarda só os números; a
 * pontuação e a máscara são da tela.
 */

const checkDigit = (digits: number[]): number => {
  const weightStart = digits.length + 1;
  const rest = (digits.reduce((sum, digit, i) => sum + digit * (weightStart - i), 0) * 10) % 11;
  return rest === 10 ? 0 : rest;
};

/** Só os dígitos de um CPF digitado com ou sem pontuação. */
export const cpfDigits = (value: string): string => value.replace(/\D/g, '');

/** O CPF tem 11 dígitos, não é uma sequência repetida e os verificadores conferem. */
export function isValidCpf(value: string): boolean {
  const cpf = cpfDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digits = [...cpf].map(Number);
  return (
    checkDigit(digits.slice(0, 9)) === digits[9] && checkDigit(digits.slice(0, 10)) === digits[10]
  );
}

export const formatCpf = (cpf: string): string =>
  cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');

/** O CPF para quem não precisa dele inteiro: só os seis dígitos do meio. */
export const maskCpf = (cpf: string): string =>
  cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '***.$2.$3-**');
