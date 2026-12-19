import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useVaultData } from '../state/VaultContext.tsx'
import { planCreateNote } from '../lib/vault/operations.ts'
import { describeError } from '../lib/github/client.ts'

/** Página para rotas inexistentes ou notas que não estão no projeto. */
export function NotFoundPage({ what = 'esta página', homeHref = '/' }: { what?: string; homeHref?: string }) {
  useEffect(() => {
    document.title = 'Não encontrado · Lumen'
  }, [])

  return (
    <article className="note">
      <h1 className="note-title">Não encontrado</h1>
      <p>Não achei {what}.</p>
      <p>
        <Link to={homeHref}>Voltar ao início</Link>
      </p>
    </article>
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
    <article className="note">
      <h1 className="note-title">{name}</h1>
      <p className="muted">Esta nota ainda não existe.</p>
      <p>
        <button className="button" onClick={create} disabled={busy}>
          {busy ? 'Criando…' : `Criar "${target}"`}
        </button>
      </p>
      {error && <p className="error small">{error}</p>}
      <p>
        <Link to={homeHref}>Voltar ao início do projeto</Link>
      </p>
    </article>
  )
}
