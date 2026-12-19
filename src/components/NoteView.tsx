// Exibe uma nota: no modo leitura (Markdown formatado, com conexões) ou no modo
// edição (texto, ver editor/NoteEditView.tsx). Ctrl+E alterna entre os dois.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, CornerDownLeft, ExternalLink, FileText, PenLine } from 'lucide-react'
import { useVaultData, useVaultRoutes } from '../state/VaultContext.tsx'
import { splitFrontmatter } from '../lib/vault/parse.ts'
import { MarkdownView } from './MarkdownView.tsx'
import { ModeToggle, ViewHeader, crumbsFromPath } from './ui.tsx'
import { NoteEditView } from './editor/NoteEditView.tsx'
import { setViewMode, toggleViewMode, useViewMode } from '../state/viewMode.ts'
import { useSearchHighlight } from './search/useSearchHighlight.ts'

/**
 * Muitas notas começam com "# Título" igual ao nome do arquivo. Como já mostramos
 * o título no cabeçalho, removemos esse primeiro H1 para não aparecer duas vezes.
 */
function stripDuplicateTitle(body: string, title: string): string {
  const match = /^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/.exec(body)
  if (match && match[1].trim().toLowerCase() === title.trim().toLowerCase()) return body.slice(match[0].length)
  return body
}

/** Conta palavras do texto (aproximado: ignora sinais de Markdown). */
function countWords(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}

export function NoteView({ id }: { id: string }) {
  const mode = useViewMode()

  // Atalho Ctrl+E: alterna leitura / edição.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        toggleViewMode()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return mode === 'edit' ? <NoteEditView id={id} /> : <NoteReadView id={id} />
}

function NoteReadView({ id }: { id: string }) {
  const { index, contents, routes, source } = useVaultData()
  const note = index.byId.get(id)!
  const raw = contents.get(note.file) ?? ''
  const [searchParams] = useSearchParams()
  const heading = searchParams.get('h')

  const body = useMemo(() => stripDuplicateTitle(splitFrontmatter(raw).body, note.title), [raw, note.title])
  const words = useMemo(() => countWords(body), [body])
  const articleRef = useRef<HTMLElement>(null)
  useSearchHighlight(articleRef, id, body)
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

  const actions = (
    <>
      <ModeToggle />
      {source.editUrl && (
        <a
          className="icon-btn"
          href={source.editUrl(note.file)}
          target="_blank"
          rel="noopener noreferrer"
          title="Abrir no GitHub"
          aria-label="Abrir no GitHub"
        >
          <ExternalLink size={17} />
        </a>
      )}
    </>
  )

  return (
    <>
      <ViewHeader crumbs={crumbsFromPath(note.file, note.title)} actions={actions} />
      <article className="view-content note" ref={articleRef}>
        <header className="note-header">
          <h1 className="note-title">{note.title}</h1>
          <div className="note-meta">
            {note.tags.map((tag) => (
              <Link key={tag} to={routes.tag(tag)} className="tag">
                #{tag}
              </Link>
            ))}
            <span className="faint small">
              {words} {words === 1 ? 'palavra' : 'palavras'}
            </span>
          </div>
        </header>

        {body.trim() ? (
          <MarkdownView body={body} noteId={id} />
        ) : (
          <div className="empty-note">
            <FileText size={28} aria-hidden />
            <p>Nota vazia.</p>
            <button className="button" onClick={() => setViewMode('edit')}>
              <PenLine size={16} aria-hidden /> Começar a escrever
            </button>
          </div>
        )}

        <footer className="connections">
          <section className="connection-card">
            <h2>
              <CornerDownLeft size={14} aria-hidden /> Mencionada em <span className="count">{backlinks.length}</span>
            </h2>
            {backlinks.length === 0 ? <p className="faint small">Nenhuma nota aponta para esta ainda.</p> : <NoteList notes={backlinks} />}
          </section>
          <section className="connection-card">
            <h2>
              <ArrowUpRight size={14} aria-hidden /> Links desta nota <span className="count">{outgoing.length}</span>
            </h2>
            {outgoing.length === 0 ? <p className="faint small">Esta nota não tem links.</p> : <NoteList notes={outgoing} />}
          </section>
        </footer>
      </article>
    </>
  )
}

export function NoteList({ notes }: { notes: Array<{ id: string; title: string }> }) {
  const routes = useVaultRoutes()
  return (
    <ul className="note-list">
      {notes.map((n) => (
        <li key={n.id}>
          <Link to={routes.note(n.id)}>
            <FileText size={14} aria-hidden className="faint" />
            <span>{n.title}</span>
            {n.id.includes('/') && <span className="faint small">{n.id.slice(0, n.id.lastIndexOf('/'))}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
