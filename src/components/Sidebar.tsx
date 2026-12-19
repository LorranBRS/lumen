// Barra lateral do projeto: navegação por arquivos ou por tags, e conta do usuário.

import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useVaultData } from '../state/VaultContext.tsx'
import { useAuth } from '../state/AuthContext.tsx'
import { FileExplorer } from './explorer/FileExplorer.tsx'

type Tab = 'files' | 'tags'

export function Sidebar({ activePath }: { activePath: string | null }) {
  const { index, routes, source, truncated } = useVaultData()
  const { state: auth } = useAuth()
  const [tab, setTab] = useState<Tab>('files')

  return (
    <nav className="sidebar" aria-label="Navegação do projeto">
      <header className="sidebar-header">
        <Link to="/" className="back-link small" title="Voltar à lista de projetos">
          ← Projetos
        </Link>
        <Link to={routes.home} className="project-name" title={source.label}>
          {source.label}
        </Link>
        <span className="muted small">
          {index.notes.length} notas
          {source.externalUrl && (
            <>
              {' · '}
              <a href={source.externalUrl} target="_blank" rel="noopener noreferrer">
                GitHub ↗
              </a>
            </>
          )}
        </span>
        {truncated && <p className="error small">Repositório grande demais: nem todos os arquivos foram listados.</p>}
      </header>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'files'} className={tab === 'files' ? 'active' : ''} onClick={() => setTab('files')}>
          Arquivos
        </button>
        <button role="tab" aria-selected={tab === 'tags'} className={tab === 'tags' ? 'active' : ''} onClick={() => setTab('tags')}>
          Tags
        </button>
      </div>

      <div className="sidebar-body">
        {tab === 'files' ? (
          <FileExplorer activePath={activePath} />
        ) : index.tags.length === 0 ? (
          <p className="muted pad">Nenhuma tag ainda.</p>
        ) : (
          <ul className="tag-list">
            {index.tags.map(({ tag, count }) => (
              <li key={tag}>
                <NavLink to={routes.tag(tag)} className={({ isActive }) => (isActive ? 'active' : '')}>
                  <span>#{tag}</span>
                  <span className="muted small">{count}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        )}
      </div>

      <footer className="sidebar-footer">
        {auth.status === 'signed-in' ? (
          <span className="account small">
            <img src={auth.user.avatar_url} alt="" width={20} height={20} /> {auth.user.login}
          </span>
        ) : (
          <Link to="/" className="small">
            Entrar com GitHub
          </Link>
        )}
      </footer>
    </nav>
  )
}
