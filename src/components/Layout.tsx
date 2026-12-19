// Esqueleto da tela de um projeto, no estilo do Obsidian:
//
//   ┌────┬──────────────┬──────────────────────────────┐
//   │ ri │  barra       │  cabeçalho (migalhas, ações) │
//   │ bb │  lateral     ├──────────────────────────────┤
//   │ on │ (arquivos,   │  conteúdo da página          │
//   │    │  busca, tags)│                              │
//   └────┴──────────────┴──────────────────────────────┘
//
// "Ribbon" é a faixa fina de ícones à esquerda. No computador a barra lateral
// pode ser recolhida; no celular, ribbon + barra lateral viram uma "gaveta".

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { FileSearch, FolderTree, Hash, LayoutGrid, LogIn, Search } from 'lucide-react'
import { Sidebar, type Panel } from './Sidebar.tsx'
import { LayoutContext, ThemeToggle } from './ui.tsx'
import { QuickSwitcher } from './search/QuickSwitcher.tsx'
import { useVaultData } from '../state/VaultContext.tsx'
import { useAuth } from '../state/AuthContext.tsx'

const SIDEBAR_KEY = 'lumen.sidebar'
const MOBILE = window.matchMedia('(max-width: 820px)')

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
  const { state: auth } = useAuth()
  const [panel, setPanel] = useState<Panel>('files')
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_KEY) === 'closed')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  // Muda a cada pedido de "abrir a busca": o painel usa para pôr o cursor no campo.
  const [searchFocus, setSearchFocus] = useState(0)

  // No celular, fecha a gaveta sempre que o usuário navega.
  useEffect(() => setDrawerOpen(false), [location.pathname])

  const setCollapsedSaved = (value: boolean) => {
    setCollapsed(value)
    localStorage.setItem(SIDEBAR_KEY, value ? 'closed' : 'open')
  }

  const toggleSidebar = useCallback(() => {
    if (MOBILE.matches) setDrawerOpen((v) => !v)
    else
      setCollapsed((v) => {
        localStorage.setItem(SIDEBAR_KEY, v ? 'open' : 'closed')
        return !v
      })
  }, [])

  /** Clicar no ícone do painel já aberto recolhe a barra (como no Obsidian). */
  const choosePanel = (next: Panel) => {
    if (next === panel && !collapsed && !MOBILE.matches) setCollapsedSaved(true)
    else {
      setPanel(next)
      setCollapsedSaved(false)
    }
  }

  /** Mostra o painel de busca com o cursor no campo (atalho Ctrl+Shift+F). */
  const openSearch = useCallback(() => {
    setPanel('search')
    setCollapsed(false)
    localStorage.setItem(SIDEBAR_KEY, 'open')
    if (MOBILE.matches) setDrawerOpen(true)
    setSearchFocus((n) => n + 1)
  }, [])

  // Atalhos globais: Ctrl+Shift+F (buscar nas notas) e Ctrl+O (abrir nota pelo nome).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const key = e.key.toLowerCase()
      if (e.shiftKey && key === 'f') {
        e.preventDefault()
        e.stopPropagation() // não deixa o editor abrir a busca dele
        openSearch()
      } else if (!e.shiftKey && key === 'o') {
        e.preventDefault()
        setSwitcherOpen(true)
      }
    }
    // true = fase de captura: roda antes do editor, que tem atalhos parecidos.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [openSearch])

  const api = useMemo(() => ({ toggleSidebar }), [toggleSidebar])

  const ribbonButton = (id: Panel, label: string, Icon: typeof FolderTree) => (
    <button
      className={`icon-btn ${panel === id && !collapsed ? 'active' : ''}`}
      title={label}
      aria-label={label}
      aria-pressed={panel === id && !collapsed}
      onClick={() => {
        choosePanel(id)
        if (id === 'search') setSearchFocus((n) => n + 1)
      }}
    >
      <Icon size={18} />
    </button>
  )

  return (
    <LayoutContext.Provider value={api}>
      <div className={`app ${collapsed ? 'sidebar-collapsed' : ''} ${drawerOpen ? 'drawer-open' : ''}`}>
        <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)} />
        <div className="side">
          <nav className="ribbon" aria-label="Painéis">
            {ribbonButton('files', 'Arquivos', FolderTree)}
            {ribbonButton('search', 'Buscar (Ctrl+Shift+F)', Search)}
            {ribbonButton('tags', 'Tags', Hash)}
            <button
              className="icon-btn"
              title="Abrir nota pelo nome (Ctrl+O)"
              aria-label="Abrir nota pelo nome"
              onClick={() => setSwitcherOpen(true)}
            >
              <FileSearch size={18} />
            </button>
            <span className="ribbon-spacer" />
            <ThemeToggle />
            <Link to="/" className="icon-btn" title="Todos os projetos" aria-label="Todos os projetos">
              <LayoutGrid size={18} />
            </Link>
            {auth.status === 'signed-in' ? (
              <Link to="/" className="ribbon-avatar" title={`Conectado como ${auth.user.login}`}>
                <img src={auth.user.avatar_url} alt={auth.user.login} width={26} height={26} />
              </Link>
            ) : (
              <Link to="/entrar" className="icon-btn" title="Entrar com GitHub" aria-label="Entrar com GitHub">
                <LogIn size={18} />
              </Link>
            )}
          </nav>
          <Sidebar panel={panel} activePath={activePath} searchFocus={searchFocus} />
        </div>
        <main className="main">{children}</main>
      </div>
      {switcherOpen && <QuickSwitcher onClose={() => setSwitcherOpen(false)} />}
    </LayoutContext.Provider>
  )
}
