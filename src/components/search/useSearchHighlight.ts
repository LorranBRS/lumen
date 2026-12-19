// Destaca na nota aberta os termos da busca que levou até ela.
//
// Usa a "CSS Custom Highlight API": em vez de mexer no HTML (envolver palavras em
// <mark>, o que brigaria com o React), registramos intervalos de texto e o CSS
// pinta com ::highlight(lumen-search). Navegadores antigos simplesmente não destacam.

import { useEffect, type RefObject } from 'react'
import { findRanges, parseQuery } from '../../lib/search/search.ts'
import { searchHighlight, searchQuery } from '../../state/search.ts'

const NAME = 'lumen-search'

/** Partes da página onde vale destacar (o texto da nota e o título). */
const SELECTOR = '.note-title, .markdown'

export function useSearchHighlight(container: RefObject<HTMLElement | null>, noteId: string, content: string) {
  const highlight = searchHighlight.use()
  // Limpar a busca (botão X ou Esc) também tira o destaque.
  const active = searchQuery.use().trim() !== ''

  useEffect(() => {
    const registry = typeof CSS !== 'undefined' && 'highlights' in CSS ? CSS.highlights : null
    const root = container.current
    // Só destaca a nota que foi aberta pelo resultado da busca.
    if (!registry || !root || !active || highlight?.noteId !== noteId) return

    const terms = parseQuery(highlight.query).include
    const ranges: globalThis.Range[] = []
    for (const part of root.querySelectorAll(SELECTOR)) {
      const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
        // Pula fórmulas (o KaTeX guarda o código LaTeX escondido) e os links de "#seção".
        if (node.parentElement?.closest('.katex-mathml, .heading-anchor')) continue
        for (const [start, end] of findRanges(node.data, terms)) {
          const range = document.createRange()
          range.setStart(node, start)
          range.setEnd(node, end)
          ranges.push(range)
        }
      }
    }
    registry.set(NAME, new Highlight(...ranges))
    // Rola até a primeira ocorrência no texto (se não for só no título).
    const first = ranges.find((r) => r.startContainer.parentElement?.closest('.markdown'))
    first?.startContainer.parentElement?.scrollIntoView({ block: 'center' })

    return () => {
      registry.delete(NAME)
    }
  }, [highlight, active, noteId, content, container])
}
