import { renderRegistrationPage } from '@/app/(hub)/(cadastro)/_lib/registrationPage';
import { InstrumentCatalog } from '@/modules/registration/instruments';

/** Cadastro › Instrumentos (pacote cadastro-mestre). */
export default function Page() {
  return renderRegistrationPage('/cadastro/instrumentos', <InstrumentCatalog />);
}
