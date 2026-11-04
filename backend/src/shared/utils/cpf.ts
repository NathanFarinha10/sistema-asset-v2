import { z } from 'zod';

import { AppError } from '@shared/errors';

import { onlyDigits } from './onlyDigits';

/** Quantidade de dígitos de um CPF. */
export const CPF_LENGTH = 11;

/** Quantidade de dígitos de um CNPJ. */
export const CNPJ_LENGTH = 14;

/**
 * Documento do cliente: CPF (11 dígitos) ou CNPJ (14 dígitos). Aceita máscara na
 * entrada e normaliza para somente dígitos antes de chegar ao service.
 *
 * Compartilhado por leads, prospects e clients: os três gravam na mesma coluna
 * `Client.cpf`. Como a unicidade é comparada byte a byte pelos services, formatos
 * divergentes por módulo deixariam o mesmo documento passar duas vezes.
 */
export const cpfSchema = z
  .string({ message: 'O CPF ou CNPJ é obrigatório' })
  .transform(onlyDigits)
  .refine((value) => value.length === CPF_LENGTH || value.length === CNPJ_LENGTH, {
    message: 'O CPF ou CNPJ deve conter 11 ou 14 dígitos numéricos',
  });

/**
 * Erro de documento já cadastrado em outro cliente. Construído aqui para que os
 * três módulos respondam exatamente a mesma coisa — a checagem vive no service de
 * cada um, e o banco não tem restrição que produza este erro por conta própria.
 */
export const cpfAlreadyRegisteredError = (): AppError =>
  new AppError('CPF ou CNPJ já cadastrado', 409, { code: 'CPF_ALREADY_REGISTERED' });
