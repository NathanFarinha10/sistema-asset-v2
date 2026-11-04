import { randomInt } from 'node:crypto';

import bcrypt from 'bcrypt';

import { env } from '@shared/config/env';

export const hashPassword = (plainPassword: string): Promise<string> => {
  return bcrypt.hash(plainPassword, env.bcryptSaltRounds);
};

export const comparePassword = (
  plainPassword: string,
  hashedPassword: string,
): Promise<boolean> => {
  return bcrypt.compare(plainPassword, hashedPassword);
};

const PASSWORD_CHARSETS = {
  uppercase: 'ABCDEFGHJKLMNPQRSTUVWXYZ',
  lowercase: 'abcdefghijkmnopqrstuvwxyz',
  digits: '23456789',
  symbols: '!@#$%&*?',
} as const;

const MIN_RANDOM_PASSWORD_LENGTH = 12;
const DEFAULT_RANDOM_PASSWORD_LENGTH = 16;

const pickRandomChar = (charset: string): string => charset[randomInt(0, charset.length)];

const shuffle = (chars: string[]): string[] => {
  const result = [...chars];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(0, index + 1);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
};

export const generateRandomPassword = (length: number = DEFAULT_RANDOM_PASSWORD_LENGTH): string => {
  const finalLength = Math.max(length, MIN_RANDOM_PASSWORD_LENGTH);
  const allCharset = Object.values(PASSWORD_CHARSETS).join('');

  const guaranteed = Object.values(PASSWORD_CHARSETS).map(pickRandomChar);
  const remainingLength = finalLength - guaranteed.length;
  const remaining = Array.from({ length: remainingLength }, () => pickRandomChar(allCharset));

  return shuffle([...guaranteed, ...remaining]).join('');
};
