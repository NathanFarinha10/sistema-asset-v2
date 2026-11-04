import { app } from './app';
import { env } from '@shared/config/env';

app.listen(env.port, () => {
  console.log(`Server running on http://localhost:${env.port}`);
  console.log(`Docs running on http://localhost:${env.port}/docs`);

  if (env.authDisabled) {
    console.warn(
      '\n' +
        '  ⚠️  AUTENTICAÇÃO DESLIGADA (AUTH_DISABLED=true)\n' +
        `      Toda rota responde como ${env.devUserEmail} (Administrador).\n` +
        '      Uso local apenas — nunca exponha esta porta na rede.\n',
    );
  }
});
