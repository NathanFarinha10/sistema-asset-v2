import nodemailer, { type Transporter } from 'nodemailer';

import { env } from '@shared/config/env';

let transporter: Transporter | null = null;

/**
 * Lazily creates a single nodemailer transporter from the SMTP credentials in
 * `env`. The transporter is only built on first send so that simply importing
 * the email module (transitively pulled in by the auth router) never opens an
 * SMTP connection during bootstrap.
 */
export const getTransporter = (): Transporter => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.mailHost,
      port: env.mailPort,
      secure: env.mailSecure,
      auth: {
        user: env.mailUsername,
        pass: env.mailPassword,
      },
    });
  }

  return transporter;
};
