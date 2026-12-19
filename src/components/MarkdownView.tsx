// Renderiza o Markdown de uma nota com suporte a:
//  - GFM (tabelas, checklists, ~~riscado~~)       -> remark-gfm
//  - Fórmulas LaTeX: $inline$ e $$bloco$$          -> remark-math + rehype-katex
//  - [[links]], ![[imagens]], #tags e callouts     -> nossos plugins em remark-obsidian.ts
//  - Âncoras nos títulos (para [[nota#seção]])     -> rehype-slug
//
// Observação de segurança: react-markdown NÃO executa HTML embutido nas notas,
// então uma nota não consegue injetar scripts no site (onde o token está guardado).

import { useEffect, useMemo, useState, type ComponentProps } from 'react'
import ReactMarkdown, { type Options } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeSlug from 'rehype-slug'
import { Link } from 'react-router-dom'
import { remarkCallouts, remarkWikiLinks } from '../lib/markdown/remark-obsidian.ts'
import { useVaultData } from '../state/VaultContext.tsx'

type WithNode<T> = T & { node?: unknown }

/** Links internos (#/...) usam o roteador; externos abrem em nova aba. */
function MarkdownLink({ href = '', children, className, node: _node, ...rest }: WithNode<ComponentProps<'a'>>) {
  if (href.startsWith('#/')) {
    return (
      <Link to={href.slice(1)} className={className}>
        {children}
      </Link>
    )
  }
  const external = /^https?:\/\//.test(href)
  return (
    <a href={href} className={className} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>
      {children}
    </a>
  )
}

/**
 * Imagens do vault (![[figura.png]]): em repositório privado o navegador não
 * consegue abrir a URL direto, então baixamos o arquivo pela API e exibimos.
 */
function MarkdownImage({ node: _node, ...props }: WithNode<ComponentProps<'img'>>) {
  const { source, files } = useVaultData()
  const attachment = (props as Record<string, unknown>)['data-attachment'] as string | undefined
  const [src, setSrc] = useState<string | undefined>(attachment ? undefined : props.src)

  useEffect(() => {
    const entry = attachment ? files.get(attachment) : undefined
    if (!entry) return
    let cancelled = false
    source
      .attachmentUrl(entry)
      .then((url) => !cancelled && setSrc(url))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [attachment, files, source])

  if (!src) return <span className="img-loading muted small">{props.alt ?? 'imagem'}</span>
  return <img {...props} src={src} loading="lazy" />
}

export function MarkdownView({ body, noteId }: { body: string; noteId: string }) {
  const { index, routes } = useVaultData()

  // useMemo: só recria a lista de plugins quando a nota muda.
  const remarkPlugins = useMemo<Options['remarkPlugins']>(
    () => [remarkGfm, remarkMath, [remarkWikiLinks, { index, routes, currentId: noteId }], remarkCallouts],
    [index, routes, noteId],
  )

  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={[rehypeSlug, rehypeKatex]}
        components={{ a: MarkdownLink, img: MarkdownImage }}
      >
        {body}
      </ReactMarkdown>
    </div>
  )
}
