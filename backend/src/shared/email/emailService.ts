import { env } from '@shared/config/env';
import { AppError } from '@shared/errors';

import { getTransporter } from './transport';

export type EmailService = {
  sendPasswordResetCodeEmail(to: string, code: string): Promise<void>;
  sendWelcomeEmail(to: string, password: string): Promise<void>;
};

const PLATFORM_NAME = 'Plataforma de Investimentos Highpar';
const PASSWORD_RESET_SUBJECT = `${PLATFORM_NAME} — Código para redefinir sua senha`;
const WELCOME_SUBJECT = `${PLATFORM_NAME} — Sua conta foi criada`;

const buildPasswordResetText = (code: string): string =>
  [
    `${PLATFORM_NAME}`,
    '',
    'Olá,',
    '',
    `Recebemos uma solicitação para redefinir a senha da sua conta no ${PLATFORM_NAME}.`,
    'Use o código abaixo para concluir a redefinição:',
    '',
    `    ${code}`,
    '',
    'Este código expira em 15 minutos.',
    'Se você não solicitou a redefinição, ignore este e-mail com segurança.',
    '',
    `Equipe ${PLATFORM_NAME}`,
  ].join('\n');

const buildPasswordResetHtml = (code: string): string =>
  `
<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background-color:#f1f5f9;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f1f5f9" style="background-color:#f1f5f9;padding:32px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:480px;max-width:90%;background-color:#ffffff;border-radius:16px;overflow:hidden;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;box-shadow:0 4px 24px rgba(15,23,42,0.08);">
            <tr>
              <td bgcolor="#1d4ed8" style="background-color:#1d4ed8;background:linear-gradient(135deg,#1d4ed8,#0ea5e9);padding:28px 32px;">
                <span style="color:#ffffff;font-size:22px;font-weight:700;letter-spacing:0.5px;">Highpar&nbsp;Investimentos</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;color:#0f172a;">
                <h1 style="margin:0 0 16px;font-size:20px;font-weight:600;color:#0f172a;">Redefinição de senha</h1>
                <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#334155;">Olá,</p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#334155;">
                  Recebemos uma solicitação para redefinir a senha da sua conta no <strong>Plataforma de Investimentos Highpar</strong>.
                  Use o código abaixo para concluir a redefinição:
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" bgcolor="#f1f5f9" style="background-color:#f1f5f9;border:1px solid #e2e8f0;border-radius:12px;padding:20px;">
                      <span style="font-size:34px;font-weight:700;letter-spacing:10px;color:#1d4ed8;font-family:'Courier New',monospace;">${code}</span>
                    </td>
                  </tr>
                </table>
                <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#64748b;">
                  Este código expira em <strong>15 minutos</strong>.
                </p>
                <p style="margin:8px 0 0;font-size:14px;line-height:1.6;color:#64748b;">
                  Se você não solicitou a redefinição, ignore este e-mail com segurança.
                </p>
              </td>
            </tr>
            <tr>
              <td bgcolor="#f8fafc" style="background-color:#f8fafc;padding:20px 32px;border-top:1px solid #e2e8f0;">
                <p style="margin:0;font-size:12px;line-height:1.5;color:#94a3b8;">
                  Esta é uma mensagem automática da plataforma Plataforma de Investimentos Highpar. Por favor, não responda a este e-mail.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

const buildWelcomeText = (password: string): string =>
  [
    `${PLATFORM_NAME}`,
    '',
    'Olá,',
    '',
    `Sua conta no ${PLATFORM_NAME} foi criada por um administrador.`,
    'Use a senha provisória abaixo para acessar a plataforma pela primeira vez:',
    '',
    `    ${password}`,
    '',
    'Acesse a plataforma pelo link abaixo:',
    '',
    `    ${env.frontendUrl}`,
    '',
    'Por segurança, recomendamos alterar a senha após o primeiro acesso.',
    '',
    `Equipe ${PLATFORM_NAME}`,
  ].join('\n');

const buildWelcomeHtml = (password: string): string =>
  `
<!DOCTYPE html>
<html lang="pt-BR">
  <body style="margin:0;padding:0;background-color:#f1f5f9;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f1f5f9" style="background-color:#f1f5f9;padding:32px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:480px;max-width:90%;background-color:#ffffff;border-radius:16px;overflow:hidden;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;box-shadow:0 4px 24px rgba(15,23,42,0.08);">
            <tr>
              <td bgcolor="#1d4ed8" style="background-color:#1d4ed8;background:linear-gradient(135deg,#1d4ed8,#0ea5e9);padding:28px 32px;">
                <span style="color:#ffffff;font-size:22px;font-weight:700;letter-spacing:0.5px;">Highpar&nbsp;Investimentos</span>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;color:#0f172a;">
                <h1 style="margin:0 0 16px;font-size:20px;font-weight:600;color:#0f172a;">Bem-vindo ao Plataforma de Investimentos Highpar</h1>
                <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#334155;">Olá,</p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#334155;">
                  Sua conta no <strong>Plataforma de Investimentos Highpar</strong> foi criada por um administrador.
                  Use a senha provisória abaixo para acessar a plataforma pela primeira vez:
                </p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" bgcolor="#f1f5f9" style="background-color:#f1f5f9;border:1px solid #e2e8f0;border-radius:12px;padding:20px;">
                      <span style="font-size:22px;font-weight:700;letter-spacing:4px;color:#1d4ed8;font-family:'Courier New',monospace;">${password}</span>
                    </td>
                  </tr>
                </table>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" style="padding:24px 0 0;">
                      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
                        <tr>
                          <td align="center" bgcolor="#1d4ed8" style="background-color:#1d4ed8;background:linear-gradient(135deg,#1d4ed8,#0ea5e9);border-radius:12px;">
                            <a href="${env.frontendUrl}" target="_blank" style="display:inline-block;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;padding:14px 32px;border-radius:12px;">Acessar a plataforma</a>
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
                <p style="margin:24px 0 0;font-size:14px;line-height:1.6;color:#64748b;">
                  Por segurança, recomendamos <strong>alterar a senha</strong> após o primeiro acesso.
                </p>
              </td>
            </tr>
            <tr>
              <td bgcolor="#f8fafc" style="background-color:#f8fafc;padding:20px 32px;border-top:1px solid #e2e8f0;">
                <p style="margin:0;font-size:12px;line-height:1.5;color:#94a3b8;">
                  Esta é uma mensagem automática da plataforma Plataforma de Investimentos Highpar. Por favor, não responda a este e-mail.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

export const emailService: EmailService = {
  async sendPasswordResetCodeEmail(to: string, code: string): Promise<void> {
    try {
      await getTransporter().sendMail({
        from: env.mailFrom,
        to,
        subject: PASSWORD_RESET_SUBJECT,
        text: buildPasswordResetText(code),
        html: buildPasswordResetHtml(code),
      });
    } catch {
      throw new AppError('Não foi possível enviar o e-mail de redefinição', 502, {
        code: 'EMAIL_SEND_FAILED',
      });
    }
  },

  async sendWelcomeEmail(to: string, password: string): Promise<void> {
    try {
      await getTransporter().sendMail({
        from: env.mailFrom,
        to,
        subject: WELCOME_SUBJECT,
        text: buildWelcomeText(password),
        html: buildWelcomeHtml(password),
      });
    } catch {
      throw new AppError('Não foi possível enviar o e-mail de boas-vindas', 502, {
        code: 'EMAIL_SEND_FAILED',
      });
    }
  },
};
