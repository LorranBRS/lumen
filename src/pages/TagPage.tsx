import { useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { useVaultData } from '../state/VaultContext.tsx'
import { NoteList } from '../components/NoteView.tsx'
import { ViewHeader } from '../components/ui.tsx'

/**
 * Rota .../tag/<tag>. Como no Obsidian, tags aninhadas contam para o "pai":
 * a página #calculo também lista notas com #calculo/limites.
 */
export function TagPage() {
  const tag = (useParams()['*'] ?? '').toLowerCase()
  const { index, source } = useVaultData()
  const notes = index.notes.filter((n) => n.tags.some((t) => t === tag || t.startsWith(tag + '/')))

  useEffect(() => {
    document.title = `#${tag} · ${source.label} · Lumen`
  }, [tag, source.label])

  return (
    <>
      <ViewHeader crumbs={[{ label: 'Tags' }, { label: `#${tag}` }]} />
      <article className="view-content note">
        <h1 className="note-title">#{tag}</h1>
        <p className="muted">
          {notes.length} {notes.length === 1 ? 'nota' : 'notas'}
        </p>
        <NoteList notes={notes} />
      </article>
    </>
  )
}
