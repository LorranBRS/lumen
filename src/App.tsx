// Mapa de rotas do site.
//
//   /                    -> tela de login (ou lista de projetos, se já entrou)
//   /p/<dono>/<repo>/... -> projeto aberto (notas lidas do GitHub)
//   /demo/...            -> projeto de demonstração, sem login
//
// Por que HashRouter? O GitHub Pages só serve arquivos estáticos: se alguém abrir
// direto ".../p/fulano/notas", o servidor procura esse arquivo, não acha e devolve 404.
// Com HashRouter a rota fica depois do "#" (".../#/p/fulano/notas"), parte que o
// navegador NUNCA envia ao servidor. Resultado: qualquer link funciona, inclusive
// ao recarregar a página.

import { HashRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './state/AuthContext.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { ProjectsPage } from './pages/ProjectsPage.tsx'
import { DemoVaultScreen, GitHubVaultScreen } from './pages/VaultScreen.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'

function StartPage() {
  const { state } = useAuth()
  if (state.status === 'checking') return <div className="splash muted">Conectando ao GitHub…</div>
  if (state.status === 'anonymous') return <LoginPage />
  return <ProjectsPage />
}

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<StartPage />} />
          <Route path="/p/:owner/:repo/*" element={<GitHubVaultScreen />} />
          <Route path="/demo/*" element={<DemoVaultScreen />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
