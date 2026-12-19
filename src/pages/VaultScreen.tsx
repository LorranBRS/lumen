// Tela de um projeto aberto (estilo Obsidian). Serve tanto para projetos do
// GitHub (/p/<dono>/<repo>) quanto para o modo demonstração (/demo).

import { useMemo } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { VaultProvider } from '../state/VaultContext.tsx'
import { useAuth } from '../state/AuthContext.tsx'
import { demoSource, gitHubSource, type VaultSource } from '../lib/vault/sources.ts'
import { Layout } from '../components/Layout.tsx'
import { HomePage } from './HomePage.tsx'
import { NotePage } from './NotePage.tsx'
import { TagPage } from './TagPage.tsx'
import { AttachmentPage } from './AttachmentPage.tsx'
import { MissingNotePage, NotFoundPage } from './NotFoundPage.tsx'

/** Rotas internas do projeto. São relativas: "note/x" vira "/p/dono/repo/note/x". */
function VaultRoutesView({ source, base }: { source: VaultSource; base: string }) {
  return (
    <VaultProvider source={source} base={base}>
      <Layout>
        <Routes>
          <Route index element={<HomePage />} />
          <Route path="note/*" element={<NotePage />} />
          <Route path="tag/*" element={<TagPage />} />
          <Route path="file/*" element={<AttachmentPage />} />
          <Route path="missing/:target" element={<MissingNotePage homeHref={base} />} />
          <Route path="*" element={<NotFoundPage homeHref={base} />} />
        </Routes>
      </Layout>
    </VaultProvider>
  )
}

export function GitHubVaultScreen() {
  const { owner = '', repo = '' } = useParams()
  const { state } = useAuth()
  const gh = state.status === 'signed-in' ? state.gh : null
  // useMemo: a mesma "fonte" é reaproveitada enquanto dono/repo não mudarem.
  const source = useMemo(() => (gh ? gitHubSource(gh, owner, repo) : null), [gh, owner, repo])

  if (state.status === 'checking') return <div className="splash muted">Conectando ao GitHub…</div>
  if (!source) return <Navigate to="/" replace />
  return <VaultRoutesView key={`${owner}/${repo}`} source={source} base={`/p/${owner}/${repo}`} />
}

export function DemoVaultScreen() {
  const source = useMemo(() => demoSource(), [])
  return <VaultRoutesView source={source} base="/demo" />
}
