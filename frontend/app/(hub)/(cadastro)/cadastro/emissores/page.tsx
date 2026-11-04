import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { IssuerCatalog } from '@/modules/registration/issuers';

/** Cadastro › Emissores e grupos (pacote cadastro-mestre). */
export default function Page() {
  return renderRegistrationPage('/cadastro/emissores', <IssuerCatalog />);
}
