import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useVaultData } from '../state/VaultContext.tsx'
import { planCreateNote } from '../lib/vault/operations.ts'
import { describeError } from '../lib/github/client.ts'
import { FilePlus, SearchX } from 'lucide-react'
import { ViewHeader } from '../components/ui.tsx'

/** Página para rotas inexistentes ou notas que não estão no projeto. */
export function NotFoundPage({ what = 'esta página', homeHref = '/' }: { what?: string; homeHref?: string }) {
  useEffect(() => {
    document.title = 'Não encontrado · Lumen'
  }, [])

  return (
    <>
      <ViewHeader crumbs={[{ label: 'Não encontrado' }]} />
      <div className="view-content empty-page">
        <SearchX size={36} aria-hidden />
        <h1>Não encontrado</h1>
        <p className="muted">Não achei {what}.</p>
        <Link to={homeHref} className="button secondary">
          Voltar ao início
        </Link>
      </div>
    </>
  )
}

/**
 * Rota .../missing/<alvo>: o usuário clicou num [[link]] para uma nota que ainda
 * não existe. Como no Obsidian, dá para criá-la com um clique.
 */
export function MissingNotePage({ homeHref }: { homeHref: string }) {
  const target = useParams().target ?? ''
  const { run, routes, busy } = useVaultData()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    document.title = `${target} (não existe) · Lumen`
  }, [target])

  // "[[Pasta/Nota]]" cria dentro de "Pasta"; "[[Nota]]" cria na raiz.
  const folder = target.includes('/') ? target.slice(0, target.lastIndexOf('/')) : ''
  const name = target.split('/').pop() ?? target

  async function create() {
    setError(null)
    try {
      await run(
        (s) => planCreateNote(s, folder, name),
        (plan) => navigate(routes.note(plan.created!.slice(0, -3)), { replace: true }),
      )
    } catch (err) {
      setError(describeError(err))
    }
  }

  return (
    <>
      <ViewHeader crumbs={[...(folder ? folder.split('/').map((label) => ({ label })) : []), { label: name }]} />
      <div className="view-content empty-page">
        <FilePlus size={36} aria-hidden />
        <h1>{name}</h1>
        <p className="muted">Esta nota ainda não existe.</p>
        <div className="button-row">
          <button className="button" onClick={create} disabled={busy}>
            {busy ? 'Criando…' : `Criar "${target}"`}
          </button>
          <Link to={homeHref} className="button secondary">
            Voltar ao início
          </Link>
        </div>
        {error && <p className="error small">{error}</p>}
      </div>
    </>
  )
}
