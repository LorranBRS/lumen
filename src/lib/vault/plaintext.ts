// Converte o Markdown de uma nota em texto puro para a busca.
//
// Não precisa ser perfeito: o objetivo é que a busca encontre as PALAVRAS
// que a pessoa leu na nota, sem lixo de sintaxe (**, [[, ](url), etc.).
// Fórmulas LaTeX e código são mantidos, porque estudante busca por eles também.

import { parseWikiLinkInner, splitFrontmatter, WIKILINK_RE } from './parse.ts'
import type { NoteMeta, SearchDoc } from './types.ts'

/** Remove a sintaxe Markdown de uma linha, mantendo o texto legível. */
function stripInline(line: string): string {
  return (
    line
      // ![[imagem.png]] -> some; [[nota|apelido]] -> apelido; [[nota]] -> nota
      .replace(new RegExp(WIKILINK_RE.source, 'g'), (_m, bang: string, inner: string) => {
        if (bang) return ''
        const link = parseWikiLinkInner(inner)
        return link.alias ?? (link.heading ? `${link.target} ${link.heading}` : link.target)
      })
      // ![alt](url) -> alt ; [texto](url) -> texto
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      // ênfase, código inline, riscado, destaque
      .replace(/(\*\*|__|\*|_|~~|==|`)/g, '')
      // "[!tip] Título" dos callouts -> "Título"
      .replace(/\[![\w-]+\][+-]?\s*/g, '')
  )
}

/** Extrai títulos de seção e texto corrido do corpo de uma nota. */
export function markdownToPlainText(body: string): { headings: string[]; text: string } {
  const headings: string[] = []
  const lines: string[] = []

  for (const rawLine of body.split(/\r?\n/)) {
    let line = rawLine
    // Cercas de bloco de código (``` / ~~~) e réguas (---) não têm conteúdo.
    if (/^\s*(```|~~~)/.test(line) || /^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) continue
    // Linhas de separação de tabela: | --- | :---: |
    if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)) continue

    const heading = /^\s*#{1,6}\s+(.*?)\s*#*\s*$/.exec(line)
    if (heading) {
      const text = stripInline(heading[1]).trim()
      if (text) headings.push(text)
      lines.push(text)
      continue
    }

    line = line
      .replace(/^\s*>+\s?/, '') // citações / callouts
      .replace(/^\s*([-*+]|\d+[.)])\s+(\[[ xX]\]\s+)?/, '') // listas e checklists

    // Primeiro os [[links]] (que podem ter "|apelido"), depois as colunas de tabela.
    lines.push(stripInline(line).replace(/\\?\|/g, ' '))
  }

  const text = lines
    .join('\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  return { headings, text }
}

/** Monta o documento de busca de uma nota a partir dos metadados e do conteúdo bruto. */
export function buildSearchDoc(meta: NoteMeta, raw: string): SearchDoc {
  const { headings, text } = markdownToPlainText(splitFrontmatter(raw).body)
  return { id: meta.id, title: meta.title, aliases: meta.aliases, tags: meta.tags, headings, text }
}
