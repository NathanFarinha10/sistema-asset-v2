/**
 * Remove todos os caracteres que não são dígitos de uma string. Usado para
 * padronizar campos como CPF e telefone, que são salvos apenas com números
 * (sem máscara, pontuação ou espaços).
 */
export const onlyDigits = (value: string | null | undefined): string => {
  if (!value) {
    return '';
  }

  return value.replace(/\D/g, '');
};
