// Esqueleto da tela de um projeto: barra lateral + área principal.
// No celular a barra lateral vira uma "gaveta" aberta pelo botão ☰.

import { useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar.tsx'
import { useVaultData } from '../state/VaultContext.tsx'

/** Caminho do arquivo aberto agora (nota ou anexo), a partir da URL. */
function useActivePath(): string | null {
  const { pathname } = useLocation()
  const { routes, index } = useVaultData()
  const decode = (s: string) => {
    try {
      return decodeURIComponent(s)
    } catch {
      return null
    }
  }
  const notePrefix = `${routes.base}/note/`
  const filePrefix = `${routes.base}/file/`
  if (pathname.startsWith(notePrefix)) {
    const id = decode(pathname.slice(notePrefix.length))
    return id ? (index.byId.get(id)?.file ?? null) : null
  }
  if (pathname.startsWith(filePrefix)) return decode(pathname.slice(filePrefix.length))
  return null
}

export function Layout({ children }: { children: ReactNode }) {
  const location = useLocation()
  const activePath = useActivePath()
  const [drawerOpen, setDrawerOpen] = useState(false)

  // Fecha a gaveta sempre que o usuário navega.
  useEffect(() => setDrawerOpen(false), [location.pathname])

  return (
    <div className={`app ${drawerOpen ? 'drawer-open' : ''}`}>
      <button className="drawer-toggle" aria-label="Abrir menu" onClick={() => setDrawerOpen((v) => !v)}>
        ☰
      </button>
      <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
      <Sidebar activePath={activePath} />
      <main className="main">{children}</main>
    </div>
  )
}
