// Exibe uma nota completa: título, tags, conteúdo e painel de conexões.

import { useEffect, useLayoutEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useVaultData, useVaultRoutes } from '../state/VaultContext.tsx'
import { splitFrontmatter } from '../lib/vault/parse.ts'
import { MarkdownView } from './MarkdownView.tsx'

/**
 * Muitas notas começam com "# Título" igual ao nome do arquivo. Como já mostramos
 * o título no cabeçalho, removemos esse primeiro H1 para não aparecer duas vezes.
 */
function stripDuplicateTitle(body: string, title: string): string {
  const match = /^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/.exec(body)
  if (match && match[1].trim().toLowerCase() === title.trim().toLowerCase()) return body.slice(match[0].length)
  return body
}

export function NoteView({ id }: { id: string }) {
  const { index, contents, routes, source } = useVaultData()
  const note = index.byId.get(id)!
  const raw = contents.get(note.file) ?? ''
  const [searchParams] = useSearchParams()
  const heading = searchParams.get('h')

  const body = useMemo(() => stripDuplicateTitle(splitFrontmatter(raw).body, note.title), [raw, note.title])
  const backlinks = useMemo(() => index.backlinks(id), [index, id])
  const outgoing = useMemo(() => {
    const ids = note.links.map((l) => index.resolveNote(l, id)).filter((x): x is string => !!x && x !== id)
    return [...new Set(ids)].map((x) => index.byId.get(x)!)
  }, [index, note, id])

  // Título da aba do navegador.
  useEffect(() => {
    document.title = `${note.title} · ${source.label} · Lumen`
  }, [note.title, source.label])

  // Depois de renderizar: rola até a seção pedida em [[nota#seção]] ou volta ao topo.
  useLayoutEffect(() => {
    const target = heading ? document.getElementById(heading) : null
    if (target) target.scrollIntoView({ block: 'start' })
    else window.scrollTo({ top: 0 })
  }, [id, heading])

  return (
    <article className="note">
      <header className="note-header">
        <p className="note-path muted small">
          {note.file}
          {source.editUrl && (
            <>
              {' · '}
              <a href={source.editUrl(note.file)} target="_blank" rel="noopener noreferrer">
                Editar no GitHub ↗
              </a>
            </>
          )}
        </p>
        <h1 className="note-title">{note.title}</h1>
        {note.tags.length > 0 && (
          <ul className="chips" aria-label="Tags">
            {note.tags.map((tag) => (
              <li key={tag}>
                <Link to={routes.tag(tag)} className="tag">
                  #{tag}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </header>

      {body.trim() ? (
        <MarkdownView body={body} noteId={id} />
      ) : (
        <p className="muted empty-note">
          Nota vazia. O editor do Lumen chega na próxima etapa
          {source.editUrl ? ' — por enquanto, use "Editar no GitHub" acima.' : '.'}
        </p>
      )}

      <footer className="connections">
        <section>
          <h2>Mencionada em ({backlinks.length})</h2>
          {backlinks.length === 0 ? (
            <p className="muted small">Nenhuma nota aponta para esta ainda.</p>
          ) : (
            <NoteList notes={backlinks} />
          )}
        </section>
        <section>
          <h2>Links desta nota ({outgoing.length})</h2>
          {outgoing.length === 0 ? <p className="muted small">Esta nota não tem links.</p> : <NoteList notes={outgoing} />}
        </section>
      </footer>
    </article>
  )
}

export function NoteList({ notes }: { notes: Array<{ id: string; title: string }> }) {
  const routes = useVaultRoutes()
  return (
    <ul className="note-list">
      {notes.map((n) => (
        <li key={n.id}>
          <Link to={routes.note(n.id)}>{n.title}</Link>
          {n.id.includes('/') && <span className="muted small"> — {n.id.slice(0, n.id.lastIndexOf('/'))}</span>}
        </li>
      ))}
    </ul>
  )
}
