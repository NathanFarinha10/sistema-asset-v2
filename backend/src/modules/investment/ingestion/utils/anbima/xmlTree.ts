/**
 * Árvore de tags do XML de posição, sem dependência.
 *
 * O leiaute ANBIMA é raso: sem namespace, sem atributo fora da raiz, com um só aninhamento
 * (`<compromisso>`). Um tokenizador de pilha basta. Diferente do sistema anterior, tag que
 * fecha fora de ordem não é engolida: o arquivo é malformado e quem chama fica sabendo.
 */

export interface XmlNode {
  name: string;
  children: XmlNode[];
  text: string;
}

export type XmlTreeResult = { ok: true; root: XmlNode } | { ok: false; message: string };

function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCharCode(Number(digits)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&');
}

const TOKEN = /<(\/?)([A-Za-z_][\w.:-]*)[^>]*?(\/?)>|([^<]+)/g;

export function parseXmlTree(xml: string): XmlTreeResult {
  const clean = xml
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, content: string) =>
      content.replace(/&/g, '&amp;').replace(/</g, '&lt;'),
    );

  const root: XmlNode = { name: '#root', children: [], text: '' };
  const stack: XmlNode[] = [root];

  for (const match of clean.matchAll(TOKEN)) {
    const [, closing, name, selfClose, textChunk] = match;
    const top = stack[stack.length - 1];
    if (textChunk !== undefined) {
      const text = textChunk.trim();
      if (text) top.text += decodeEntities(text);
      continue;
    }
    if (closing) {
      if (top.name !== name) {
        return {
          ok: false,
          message: `A tag </${name}> fecha sem ter sido aberta (esperava </${top.name}>).`,
        };
      }
      stack.pop();
      continue;
    }
    const node: XmlNode = { name, children: [], text: '' };
    top.children.push(node);
    if (!selfClose) stack.push(node);
  }

  if (stack.length > 1) {
    return { ok: false, message: `A tag <${stack[stack.length - 1].name}> não foi fechada.` };
  }
  return { ok: true, root };
}

/** O comentário de quem gerou o arquivo ("Gerado pelo Sinqia - Versao 10.6.3…"). */
export function generatorComment(xml: string): string | null {
  return /<!--\s*(Gerado[^>]*?)-->/.exec(xml)?.[1]?.trim() ?? null;
}
