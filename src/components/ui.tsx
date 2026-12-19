// Peças visuais pequenas, usadas em várias telas: logo, botão de tema e
// cabeçalho da área principal.

import { createContext, useContext, useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, ChevronRight, Monitor, Moon, PanelLeft, Pencil, Sun } from 'lucide-react'
import { setTheme, useThemePreference, type ThemePreference } from '../state/theme.ts'
import { toggleViewMode, useViewMode } from '../state/viewMode.ts'

/** O Layout de um projeto oferece o botão de mostrar/ocultar a barra lateral. */
export interface LayoutApi {
  toggleSidebar(): void
}
export const LayoutContext = createContext<LayoutApi | null>(null)

/** Fora de um projeto (ex.: login) devolve null. */
export const useLayout = () => useContext(LayoutContext)

/** Marca do Lumen: um brilho (luz) num quadrado com gradiente. */
export function Logo({ size = 24 }: { size?: number }) {
  // id único para o gradiente (pode haver mais de um logo na página); só letras e números.
  const id = 'lumen-logo-' + useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a294ff" />
          <stop offset="1" stopColor="#5b45e0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id})`} />
      <path d="M16 6c.9 6.2 3.8 9.1 10 10-6.2.9-9.1 3.8-10 10-.9-6.2-3.8-9.1-10-10 6.2-.9 9.1-3.8 10-10Z" fill="#fff" />
    </svg>
  )
}

const THEME_ORDER: ThemePreference[] = ['system', 'light', 'dark']
const THEME_INFO = {
  system: { label: 'Tema: igual ao sistema', icon: Monitor },
  light: { label: 'Tema: claro', icon: Sun },
  dark: { label: 'Tema: escuro', icon: Moon },
} as const

/** Alterna entre sistema → claro → escuro. */
export function ThemeToggle() {
  const preference = useThemePreference()
  const { label, icon: Icon } = THEME_INFO[preference]
  const next = THEME_ORDER[(THEME_ORDER.indexOf(preference) + 1) % THEME_ORDER.length]
  return (
    <button className="icon-btn" title={`${label} (clique para trocar)`} aria-label={label} onClick={() => setTheme(next)}>
      <Icon size={18} />
    </button>
  )
}

export interface Crumb {
  label: string
  to?: string
}

/**
 * Barra fixa no topo da área principal: botão da barra lateral, "migalhas"
 * (Pasta › Nota) e ações da página à direita.
 */
export function ViewHeader({ crumbs, actions }: { crumbs: Crumb[]; actions?: ReactNode }) {
  const layout = useLayout()
  return (
    <header className="view-header">
      {layout && (
        <button
          className="icon-btn"
          onClick={layout.toggleSidebar}
          title="Mostrar/ocultar barra lateral"
          aria-label="Mostrar ou ocultar a barra lateral"
        >
          <PanelLeft size={18} />
        </button>
      )}
      <nav className="crumbs" aria-label="Local">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1
          return (
            <span key={i} className={`crumb ${last ? 'current' : ''}`}>
              {i > 0 && <ChevronRight size={14} className="crumb-sep" aria-hidden />}
              {crumb.to && !last ? <Link to={crumb.to}>{crumb.label}</Link> : <span>{crumb.label}</span>}
            </span>
          )
        })}
      </nav>
      <div className="view-actions">{actions}</div>
    </header>
  )
}

/** Migalhas a partir de um caminho "Pasta/Sub/Nota". As pastas não têm link. */
export function crumbsFromPath(path: string, last?: string): Crumb[] {
  const parts = path.split('/')
  const crumbs: Crumb[] = parts.slice(0, -1).map((label) => ({ label }))
  crumbs.push({ label: last ?? parts[parts.length - 1] })
  return crumbs
}

/** Alterna a nota entre leitura e edição (atalho: Ctrl+E). */
export function ModeToggle() {
  const mode = useViewMode()
  const editing = mode === 'edit'
  const label = editing ? 'Ler' : 'Editar'
  return (
    <button
      className={`mode-toggle ${editing ? '' : 'primary'}`}
      onClick={toggleViewMode}
      title={`${editing ? 'Ver a nota formatada' : 'Editar o texto da nota'} (Ctrl+E)`}
    >
      {editing ? <BookOpen size={16} aria-hidden /> : <Pencil size={16} aria-hidden />}
      <span>{label}</span>
    </button>
  )
}
