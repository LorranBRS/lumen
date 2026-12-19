// Esqueleto da tela de um projeto: barra lateral + área principal.
// No celular a barra lateral vira uma "gaveta" aberta pelo botão ☰.

import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar.tsx'
import { useVaultRoutes } from '../state/VaultContext.tsx'

/** Extrai o id da nota da URL atual (para destacar na árvore). */
function activeNoteId(pathname: string, base: string): string | null {
  const prefix = `${base}/note/`
  if (!pathname.startsWith(prefix)) return null
  try {
    return decodeURIComponent(pathname.slice(prefix.length))
  } catch {
    return null
  }
}

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation()
  const routes = useVaultRoutes()
  const [drawerOpen, setDrawerOpen] = useState(false)

  // Fecha a gaveta sempre que o usuário navega.
  useEffect(() => setDrawerOpen(false), [location.pathname])

  return (
    <div className={`app ${drawerOpen ? 'drawer-open' : ''}`}>
      <button className="drawer-toggle" aria-label="Abrir menu" onClick={() => setDrawerOpen((v) => !v)}>
        ☰
      </button>
      <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
      <Sidebar activeId={activeNoteId(location.pathname, routes.base)} />
      <main className="main">{children}</main>
    </div>
  )
}
