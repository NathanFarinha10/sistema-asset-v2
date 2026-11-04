import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { FundCatalog } from '@/modules/registration/fund-structures';

/** Cadastro › Fundos e classes (pacote cadastro-mestre). */
export default function Page() {
  return renderRegistrationPage('/cadastro/fundos', <FundCatalog />);
}
