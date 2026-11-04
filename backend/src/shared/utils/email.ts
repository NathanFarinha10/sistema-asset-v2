import { z } from 'zod';

import { AppError } from '@shared/errors';

/**
 * E-mail do cliente. Normaliza a entrada (remove espaços nas bordas e converte
 * para minúsculas) antes de validar o formato e de chegar ao service.
 *
 * Compartilhado por leads, prospects e clients: os três gravam na mesma coluna
 * `Client.email`. Como a unicidade é comparada byte a byte pelos services,
 * normalizar aqui é o que faz `Joao@X.com` e `joao@x.com` contarem como o mesmo
 * e-mail — assim como o `cpfSchema` reduz o documento a somente dígitos.
 */
export const emailSchema = z
  .string({ message: 'Informe um e-mail válido' })
  .trim()
  .toLowerCase()
  .pipe(z.email('Informe um e-mail válido'));

/**
 * Erro de e-mail já cadastrado em outro cliente. Construído aqui para que os três
 * módulos respondam exatamente a mesma coisa — a checagem vive no service de cada
 * um, e o banco não tem restrição que produza este erro por conta própria.
 */
export const emailAlreadyRegisteredError = (): AppError =>
  new AppError('E-mail já cadastrado', 409, { code: 'EMAIL_ALREADY_REGISTERED' });
