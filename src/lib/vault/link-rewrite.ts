// Atualiza os [[links]] quando notas ou anexos mudam de nome ou de lugar,
// como o Obsidian faz. Sem isso, renomear "Limites" quebraria todo [[Limites]].
//
// Regras:
//  - só mexe em links que apontavam para um arquivo que mudou de caminho;
//  - links feitos por "alias" ([[apelido]]) não são alterados (continuam válidos);
//  - usa o nome curto ([[Nota]]) quando ele é único no vault, senão o caminho
//    completo ([[Pasta/Nota]]); se o link já usava caminho, continua usando;
//  - mantém #seção e |apelido;
//  - nunca altera o que está dentro de blocos de código.

import { parseWikiLinkInner, WIKILINK_RE } from './parse.ts'
import type { VaultIndex } from './resolve.ts'

/** Aplica `fn` só nos trechos de texto que NÃO são código (``` ``` ```, ~~~ ou `inline`). */
export function replaceOutsideCode(text: string, fn: (chunk: string) => string): string {
  // O split com grupo de captura devolve [texto, código, texto, código, ...]
  const parts = text.split(/(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`)/)
  return parts.map((part, i) => (i % 2 === 1 ? part : fn(part))).join('')
}

const basename = (path: string) => path.split('/').pop() ?? path
const stripMd = (path: string) => path.replace(/\.md$/i, '')

/** Chave usada para saber se um nome curto é único: notas sem ".md", anexos com extensão. */
export const linkKey = (path: string) => (/\.md$/i.test(path) ? basename(stripMd(path)) : basename(path)).toLowerCase()

export function countLinkKeys(paths: Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>()
  for (const p of paths) counts.set(linkKey(p), (counts.get(linkKey(p)) ?? 0) + 1)
  return counts
}

export interface RewriteContext {
  /** Índice ANTES da mudança (para descobrir para onde cada link apontava). */
  index: VaultIndex
  /** Caminho antigo -> caminho novo, para cada arquivo que mudou. */
  mapping: Map<string, string>
  /** Quantos arquivos têm cada nome curto, antes e depois da mudança. */
  keyCountBefore: Map<string, number>
  keyCountAfter: Map<string, number>
}

/** O link foi escrito com o nome/caminho do arquivo (e não com um alias)? */
function writtenByName(target: string, id: string): boolean {
  const t = stripMd(target.trim().replace(/^\.?\//, '')).toLowerCase()
  const lowerId = id.toLowerCase()
  return lowerId === t || lowerId.endsWith('/' + t) || basename(lowerId) === t
}

function newLinkText(newFile: string, oldTarget: string, isAttachment: boolean, ctx: RewriteContext): string {
  const keepExtension = isAttachment || /\.md$/i.test(oldTarget.trim())
  const full = keepExtension ? newFile : stripMd(newFile)
  const ambiguous = (ctx.keyCountAfter.get(linkKey(newFile)) ?? 0) > 1
  return oldTarget.includes('/') || ambiguous ? full : basename(full)
}

/** Devolve o conteúdo da nota com os links atualizados (ou o mesmo texto, se nada mudou). */
export function rewriteLinks(raw: string, fromId: string, ctx: RewriteContext): string {
  return replaceOutsideCode(raw, (chunk) =>
    chunk.replace(new RegExp(WIKILINK_RE.source, 'g'), (match: string, bang: string, inner: string) => {
      const link = parseWikiLinkInner(inner, bang === '!')
      if (!link.target) return match
      const isAttachment = /\.[a-z0-9]+$/i.test(link.target) && !/\.md$/i.test(link.target)

      // 1. Para qual arquivo este link apontava antes da mudança?
      let oldFile: string | null = null
      if (isAttachment) {
        oldFile = ctx.index.resolveAttachment(link.target, fromId)
      } else {
        const id = ctx.index.resolveNote(link.target, fromId)
        if (!id || !writtenByName(link.target, id)) return match
        oldFile = ctx.index.byId.get(id)?.file ?? null
      }
      if (!oldFile) return match

      // 2. Precisa reescrever? Sim se o arquivo mudou de caminho, ou se o nome curto
      //    usado no link passou a ser ambíguo por causa da mudança.
      const newFile = ctx.mapping.get(oldFile) ?? oldFile
      const key = linkKey(newFile)
      const becameAmbiguous =
        !link.target.includes('/') && (ctx.keyCountBefore.get(key) ?? 0) <= 1 && (ctx.keyCountAfter.get(key) ?? 0) > 1
      if (newFile === oldFile && !becameAmbiguous) return match

      const target = newLinkText(newFile, link.target, isAttachment, ctx)
      if (target === link.target) return match
      const separator = inner.includes('\\|') ? '\\|' : '|' // links em tabelas usam "\|"
      return `${bang}[[${target}${link.heading ? '#' + link.heading : ''}${link.alias ? separator + link.alias : ''}]]`
    }),
  )
}
