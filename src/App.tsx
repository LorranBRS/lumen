// Mapa de rotas do site.
//
//   /                    -> página inicial explicando o Lumen (ou projetos, se já entrou)
//   /entrar              -> tela de entrada com o token do GitHub
//   /sobre               -> página inicial, mesmo para quem já entrou
//   /p/<dono>/<repo>/... -> projeto aberto (notas lidas do GitHub)
//   /demo/...            -> projeto de demonstração, sem login
//
// Por que HashRouter? O GitHub Pages só serve arquivos estáticos: se alguém abrir
// direto ".../p/fulano/notas", o servidor procura esse arquivo, não acha e devolve 404.
// Com HashRouter a rota fica depois do "#" (".../#/p/fulano/notas"), parte que o
// navegador NUNCA envia ao servidor. Resultado: qualquer link funciona, inclusive
// ao recarregar a página.

import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './state/AuthContext.tsx'
import { LoginPage } from './pages/LoginPage.tsx'
import { LandingPage } from './pages/LandingPage.tsx'
import { ProjectsPage } from './pages/ProjectsPage.tsx'
import { DemoVaultScreen, GitHubVaultScreen } from './pages/VaultScreen.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'

const Splash = () => <div className="splash muted">Conectando ao GitHub…</div>

function StartPage() {
  const { state } = useAuth()
  if (state.status === 'checking') return <Splash />
  if (state.status === 'anonymous') return <LandingPage />
  return <ProjectsPage />
}

/** Tela do token. Quem já entrou (ou acabou de entrar) vai para os projetos. */
function SignInPage() {
  const { state } = useAuth()
  if (state.status === 'checking') return <Splash />
  if (state.status === 'signed-in') return <Navigate to="/" replace />
  return <LoginPage />
}

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          <Route path="/" element={<StartPage />} />
          <Route path="/entrar" element={<SignInPage />} />
          <Route path="/sobre" element={<LandingPage />} />
          <Route path="/p/:owner/:repo/*" element={<GitHubVaultScreen />} />
          <Route path="/demo/*" element={<DemoVaultScreen />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  )
}
