import { useEffect, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { useFollowChange } from '../hooks/useFollowChange.ts'
import { useVaultData } from '../state/VaultContext.tsx'
import { NotFoundPage } from './NotFoundPage.tsx'
import { ViewHeader, crumbsFromPath } from '../components/ui.tsx'

const IMAGE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i

/** Rota .../file/<caminho>: mostra um anexo (imagem) ou oferece abrir no GitHub. */
export function AttachmentPage() {
  const path = useParams()['*'] ?? ''
  const { files, source, routes } = useVaultData()
  const entry = files.get(path)
  const [url, setUrl] = useState<string | null>(null)
  const follow = useFollowChange(path)

  useEffect(() => {
    document.title = `${path.split('/').pop()} · ${source.label} · Lumen`
    if (!entry || !IMAGE.test(path)) return
    let cancelled = false
    source.attachmentUrl(entry).then((u) => !cancelled && setUrl(u))
    return () => {
      cancelled = true
    }
  }, [entry, path, source])

  if (!entry) return follow ? <Navigate to={follow} replace /> : <NotFoundPage what={`o arquivo "${path}"`} homeHref={routes.home} />

  return (
    <>
      <ViewHeader crumbs={crumbsFromPath(path)} />
      <article className="view-content note">
        <h1 className="note-title">{path.split('/').pop()}</h1>
        {IMAGE.test(path) ? (
          url ? (
            <img className="attachment-preview" src={url} alt={path} />
          ) : (
            <p className="muted">Carregando…</p>
          )
        ) : (
          <p className="muted">
            Pré-visualização indisponível para este tipo de arquivo.{' '}
            {source.externalUrl && (
              <a
                href={`${source.externalUrl}/blob/HEAD/${path.split('/').map(encodeURIComponent).join('/')}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Abrir no GitHub ↗
              </a>
            )}
          </p>
        )}
      </article>
    </>
  )
}
