// Plugins "remark" que ensinam o renderizador Markdown a sintaxe do Obsidian.
//
// Como funciona o pipeline (react-markdown):
//   texto .md --(remark)--> árvore Markdown (mdast) --(rehype)--> árvore HTML --> React
// Nossos plugins andam pela árvore mdast e trocam pedaços de texto por nós de link/imagem.

import type { Root, PhrasingContent, Blockquote, Paragraph } from 'mdast'
import { findAndReplace } from 'mdast-util-find-and-replace'
import { visit } from 'unist-util-visit'
import { slug } from 'github-slugger'
import { parseWikiLinkInner, normalizeTag, TAG_RE, WIKILINK_RE } from '../vault/parse.ts'
import type { VaultIndex } from '../vault/resolve.ts'
import type { VaultRoutes } from '../vault/paths.ts'

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i

interface WikiLinkOptions {
  index: VaultIndex
  routes: VaultRoutes
  /** Id da nota sendo renderizada (para desempatar links ambíguos). */
  currentId: string
}

/** [[links]] e ![[embeds]] -> links internos / imagens. */
export function remarkWikiLinks({ index, routes, currentId }: WikiLinkOptions) {
  return (tree: Root) => {
    findAndReplace(
      tree,
      [
        [
          new RegExp(WIKILINK_RE.source, 'g'),
          (_match: string, bang: string, inner: string): PhrasingContent | false => {
            const link = parseWikiLinkInner(inner, bang === '!')

            // ![[imagem.png]] -> <img>. "|300" no Obsidian é a largura.
            if (link.embed && IMAGE_EXT.test(link.target)) {
              const file = index.resolveAttachment(link.target, currentId)
              const width = link.alias && /^\d+(x\d+)?$/.test(link.alias) ? link.alias.split('x')[0] : undefined
              return {
                type: 'image',
                // A URL real é resolvida pelo componente de imagem (pode exigir download com token).
                url: '',
                alt: link.target,
                data: { hProperties: { width, dataAttachment: file ?? undefined, className: file ? undefined : ['embed-missing'] } },
              }
            }

            // [[nota]] -> link interno. (![[nota]] vira link por enquanto; transclusão fica para depois.)
            const id = index.resolveNote(link.target, currentId)
            const label = link.alias ?? (link.heading ? `${link.target} › ${link.heading}` : link.target)
            const href = '#' + (id ? routes.note(id, link.heading ? slug(link.heading) : null) : routes.missing(link.target))
            return {
              type: 'link',
              url: href,
              children: [{ type: 'text', value: label || id || link.target }],
              data: {
                hProperties: {
                  className: ['wikilink', id ? '' : 'wikilink-missing', link.embed ? 'wikilink-embed' : ''].filter(Boolean),
                },
              },
            }
          },
        ],
        [
          // #tag -> link para a página da tag
          new RegExp(TAG_RE.source, 'gu'),
          (_match: string, prefix: string, tag: string): PhrasingContent[] => [
            { type: 'text', value: prefix },
            {
              type: 'link',
              url: '#' + routes.tag(normalizeTag(tag)),
              children: [{ type: 'text', value: `#${tag}` }],
              data: { hProperties: { className: ['tag'] } },
            },
          ],
        ],
      ],
      // Não mexe em textos que já estão dentro de links.
      { ignore: ['link', 'linkReference'] },
    )
  }
}

/**
 * Callouts do Obsidian:
 *   > [!tip] Dica de prova
 *   > Conteúdo...
 * viram <div class="callout" data-callout="tip"> com um título.
 */
export function remarkCallouts() {
  return (tree: Root) => {
    visit(tree, 'blockquote', (node: Blockquote) => {
      const first = node.children[0]
      if (!first || first.type !== 'paragraph') return
      const text = first.children[0]
      if (!text || text.type !== 'text') return

      const match = /^\[!([\w-]+)\]([+-]?)[ \t]*([^\n]*)\n?/.exec(text.value)
      if (!match) return

      const type = match[1].toLowerCase()
      const title = match[3].trim() || type.charAt(0).toUpperCase() + type.slice(1)

      // Remove a linha "[!tipo] título" do primeiro parágrafo.
      text.value = text.value.slice(match[0].length)
      if (text.value === '') first.children.shift()
      if (first.children.length === 0) node.children.shift()

      const titleNode: Paragraph = {
        type: 'paragraph',
        data: { hName: 'div', hProperties: { className: ['callout-title'] } },
        children: [{ type: 'text', value: title }],
      }
      node.children.unshift(titleNode)
      node.data = { ...node.data, hName: 'div', hProperties: { className: ['callout'], 'data-callout': type } }
    })
  }
}
