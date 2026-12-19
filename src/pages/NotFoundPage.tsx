import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'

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

/** Rota .../missing/<alvo>: o usuário clicou num [[link]] para uma nota que ainda não existe. */
export function MissingNotePage({ homeHref }: { homeHref: string }) {
  const target = useParams().target ?? ''

  useEffect(() => {
    document.title = `${target} (não existe) · Lumen`
  }, [target])

  return (
    <article className="note">
      <h1 className="note-title">{target}</h1>
      <p className="muted">
        Esta nota ainda não existe. Crie o arquivo <code>{target}.md</code> no repositório para que o link funcione.
      </p>
      <p>
        <Link to={homeHref}>Voltar ao início do projeto</Link>
      </p>
    </article>
  )
}
