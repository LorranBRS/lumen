import { useEffect } from 'react'
import { useVaultData } from '../state/VaultContext.tsx'
import { NoteList, NoteView } from '../components/NoteView.tsx'
import { ViewHeader } from '../components/ui.tsx'

/**
 * Página inicial de um projeto: mostra a nota definida em .lumen/config.json ("homeNote").
 * Se ela não existir, mostra a lista de todas as notas.
 */
export function HomePage() {
  const { index, config, source } = useVaultData()
  const homeId = index.resolveNote(config.homeNote)

  useEffect(() => {
    if (!homeId) document.title = `${source.label} · Lumen`
  }, [homeId, source.label])

  if (homeId) return <NoteView key={homeId} id={homeId} />

  return (
    <>
      <ViewHeader crumbs={[{ label: source.label }]} />
      <article className="view-content note">
        <h1 className="note-title">{source.label}</h1>
        {index.notes.length === 0 ? (
          <p className="muted">Este projeto ainda não tem notas. Crie a primeira pela barra lateral.</p>
        ) : (
          <>
            <p className="muted">{index.notes.length} notas</p>
            <NoteList notes={index.notes} />
          </>
        )}
      </article>
    </>
  )
}
