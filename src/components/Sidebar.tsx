// Barra lateral do projeto: nome do projeto e o painel escolhido no ribbon
// (explorador de arquivos, busca ou lista de tags).

import { Link, NavLink } from 'react-router-dom'
import { ExternalLink, Hash, TriangleAlert } from 'lucide-react'
import { useVaultData } from '../state/VaultContext.tsx'
import { FileExplorer } from './explorer/FileExplorer.tsx'
import { SearchPanel } from './search/SearchPanel.tsx'

export type Panel = 'files' | 'search' | 'tags'

export function Sidebar({ panel, activePath, searchFocus }: { panel: Panel; activePath: string | null; searchFocus: number }) {
  const { index, routes, source, truncated } = useVaultData()

  return (
    <nav className="sidebar" aria-label="Navegação do projeto">
      <header className="sidebar-header">
        <div className="project-heading">
          <Link to={routes.home} className="project-name" title={source.label}>
            {source.label}
          </Link>
          <span className="faint small">
            {index.notes.length} {index.notes.length === 1 ? 'nota' : 'notas'}
          </span>
        </div>
        {source.externalUrl && (
          <a
            className="icon-btn"
            href={source.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir repositório no GitHub"
            aria-label="Abrir repositório no GitHub"
          >
            <ExternalLink size={16} />
          </a>
        )}
      </header>
      {truncated && (
        <p className="sidebar-warning small">
          <TriangleAlert size={14} /> Repositório grande demais: nem todos os arquivos foram listados.
        </p>
      )}

      <div className="sidebar-body">
        {panel === 'files' ? (
          <FileExplorer activePath={activePath} />
        ) : panel === 'search' ? (
          <SearchPanel focusSignal={searchFocus} />
        ) : (
          <div className="panel">
            <div className="panel-title">Tags</div>
            {index.tags.length === 0 ? (
              <p className="faint small pad">Nenhuma tag ainda. Escreva #tag numa nota.</p>
            ) : (
              <ul className="tag-list">
                {index.tags.map(({ tag, count }) => (
                  <li key={tag}>
                    <NavLink to={routes.tag(tag)} className={({ isActive }) => (isActive ? 'active' : '')}>
                      <Hash size={14} className="faint" aria-hidden />
                      <span className="tag-name">{tag}</span>
                      <span className="count">{count}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </nav>
  )
}
