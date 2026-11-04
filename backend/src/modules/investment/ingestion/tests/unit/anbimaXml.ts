/**
 * Monta um XML de posição mínimo para os testes (o `xml({...})` do sistema anterior).
 * Os arquivos brutos não existem: os casos reais entram pelos números do pacote.
 */

export interface XmlLine {
  block?: 'acoes' | 'titpublico' | 'titprivado' | 'caixa' | 'cotas';
  /** Corpo do bloco, quando o caso precisa de campos próprios. */
  body?: string;
  cod?: string;
  valor?: number;
  op?: string | null;
}

export interface XmlOptions {
  patliq: number;
  valorativos: number;
  cota?: number;
  quantidade?: number;
  isin?: string;
  cnpj?: string;
  dtposicao?: string;
  receber?: number;
  pagar?: number;
  emitir?: number;
  resgatar?: number;
  lines?: XmlLine[];
  provisoes?: { cod: string; credeb: string; valor: number }[];
  /** Blocos extras dentro do `<fundo>`, como vieram. */
  extra?: string;
  /** Campos extras no header. */
  headerExtra?: string;
}

function line(item: XmlLine): string {
  const block = item.block ?? 'acoes';
  if (item.body !== undefined) return `<${block}>${item.body}</${block}>`;
  const cod = item.cod ?? 'PETR4';
  const op = item.op ? `<classeoperacao>${item.op}</classeoperacao>` : '';
  return `<${block}>
    <isin>BR${cod}ACNOR0</isin><codativo>${cod}</codativo>
    <qtdisponivel>100</qtdisponivel><valorfindisp>${item.valor ?? 0}</valorfindisp>
    <valorfinemgar>0</valorfinemgar><tributos>0</tributos><puposicao>10</puposicao>${op}
  </${block}>`;
}

export function fundXml(opts: XmlOptions): string {
  const provisions = (opts.provisoes ?? [])
    .map(
      (p) =>
        `<provisao><codprov>${p.cod}</codprov><credeb>${p.credeb}</credeb><dt>20251229</dt><valor>${p.valor}</valor></provisao>`,
    )
    .join('');
  return `<fundo>
    <header>
      <isin>${opts.isin ?? 'BRTESTCTF001'}</isin><cnpb></cnpb><nome>FUNDO TESTE</nome>
      <cnpj>${opts.cnpj ?? '43049803000143'}</cnpj><dtposicao>${opts.dtposicao ?? '20251229'}</dtposicao>
      <nomeadm>ADM</nomeadm><cnpjadm>11111111000111</cnpjadm>
      <nomegestor>GESTOR</nomegestor><cnpjgestor>22222222000122</cnpjgestor>
      <nomecustodiante>CUST</nomecustodiante><cnpjcustodiante>33333333000133</cnpjcustodiante>
      <valorcota>${opts.cota ?? 1}</valorcota><quantidade>${opts.quantidade ?? opts.patliq}</quantidade>
      <patliq>${opts.patliq}</patliq><valorativos>${opts.valorativos}</valorativos>
      <valorreceber>${opts.receber ?? 0}</valorreceber><valorpagar>${opts.pagar ?? 0}</valorpagar>
      <vlcotasemitir>${opts.emitir ?? 0}</vlcotasemitir><vlcotasresgatar>${opts.resgatar ?? 0}</vlcotasresgatar>
      <tipofundo>331</tipofundo><nivelrsc>1</nivelrsc>${opts.headerExtra ?? ''}
    </header>
    ${(opts.lines ?? []).map(line).join('')}
    ${provisions}
    ${opts.extra ?? ''}
  </fundo>`;
}

export function fileXml(...funds: string[]): string {
  return `<?xml version="1.0" encoding="ISO-8859-1"?>
<!-- Gerado pelo Sinqia - Versao 10.6.3-hotfix.7 - Base Diaria -->
<arquivoposicao_4_01>
  ${funds.join('\n')}
</arquivoposicao_4_01>`;
}

export const xml = (opts: XmlOptions): string => fileXml(fundXml(opts));
