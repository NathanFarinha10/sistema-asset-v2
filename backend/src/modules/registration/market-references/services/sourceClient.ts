/**
 * As chamadas às fontes públicas (sem chave): o SGS e o Focus do BCB e a ETTJ da ANBIMA. Só
 * busca; quem lê e confere são os leitores puros de `utils/sources.ts`.
 */

const TIMEOUT_MS = 30_000;

const br = (iso: string) => iso.split('-').reverse().join('/');

async function getJson(url: string, label: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
  return res.json();
}

/** Uma série do SGS entre duas datas (o SGS limita a dez anos por pedido nas diárias). */
export function fetchSgs(code: string, from: string, to: string): Promise<unknown> {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?formato=json&dataInicial=${br(from)}&dataFinal=${br(to)}`;
  return getJson(url, `SGS ${code}`);
}

/** As medianas anuais de um indicador do Focus, das pesquisas a partir de uma data. */
export function fetchFocus(indicator: string, since: string): Promise<unknown> {
  const filter = encodeURIComponent(
    `Indicador eq '${indicator}' and baseCalculo eq 0 and Data ge '${since}'`,
  );
  const url = `https://olinda.bcb.gov.br/olinda/servico/Expectativas/versao/v1/odata/ExpectativasMercadoAnuais?$format=json&$top=5000&$filter=${filter}`;
  return getJson(url, `Focus ${indicator}`);
}

/** O CSV da ETTJ de um dia; vazio quando a ANBIMA não tem a data (ela guarda poucos dias). */
export async function fetchEttj(date: string): Promise<string> {
  const res = await fetch('https://www.anbima.com.br/informacoes/est-termo/CZ-down.asp', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `Idioma=PT&Dt_Ref=${br(date)}&saida=csv`,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`ETTJ ${date}: HTTP ${res.status}`);
  // A ANBIMA responde em Latin-1.
  return new TextDecoder('latin1').decode(await res.arrayBuffer());
}
