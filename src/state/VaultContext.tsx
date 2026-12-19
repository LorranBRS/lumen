// Carrega um vault (projeto), mantém o estado atual e executa as operações de arquivo.
//
// Fluxo ao abrir um projeto:
//   1. lista os arquivos (a árvore inteira do repositório, numa chamada à API)
//   2. baixa o conteúdo das notas .md (várias em paralelo, com barra de progresso)
//   3. extrai títulos, tags e [[links]] de cada nota e monta o índice
// Imagens não são baixadas aqui: só quando aparecem numa nota.
//
// Depois de cada operação (renomear, mover...), o estado é atualizado com o
// resultado do commit, sem recarregar a página.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { applyPlanToDrafts } from './drafts.ts'
import { buildVaultIndex, type VaultIndex } from '../lib/vault/resolve.ts'
import { parseNote } from '../lib/vault/parse.ts'
import { makeRoutes, type VaultRoutes } from '../lib/vault/paths.ts'
import { isHiddenPath, type VaultFileEntry, type VaultListing, type VaultSource } from '../lib/vault/sources.ts'
import type { OperationPlan, VaultSnapshot } from '../lib/vault/operations.ts'
import type { ProjectConfig } from '../lib/project/projects.ts'
import { describeError } from '../lib/github/client.ts'

export interface VaultData {
  index: VaultIndex
  source: VaultSource
  routes: VaultRoutes
  config: ProjectConfig
  /** Lista completa de arquivos (inclui ocultos, como .gitkeep). */
  listing: VaultListing
  /** Conteúdo bruto de cada nota, por caminho do arquivo. */
  contents: Map<string, string>
  /** Entradas de arquivo por caminho (guarda o SHA do Git). */
  files: Map<string, VaultFileEntry>
  /** Pastas visíveis na interface (inclusive vazias). */
  folders: string[]
  /** true se o repositório é grande demais e o GitHub não listou tudo. */
  truncated: boolean
  /** Última operação gravada: usada para seguir um arquivo renomeado/movido/excluído. */
  lastPlan?: OperationPlan
  /** true enquanto um commit está sendo gravado. */
  busy: boolean
  /**
   * Planeja e grava uma operação como um commit. Lança erro se algo der errado.
   * `onCommitted` roda junto com a atualização da tela (ideal para navegar para o novo caminho).
   */
  run(planner: (snapshot: VaultSnapshot) => OperationPlan, onCommitted?: (plan: OperationPlan) => void): Promise<OperationPlan>
  /**
   * Onde está agora um arquivo, consultando o estado mais recente: o próprio caminho,
   * o caminho novo (se acabou de ser movido/renomeado) ou null (se foi excluído).
   */
  currentPath(path: string): string | null
}

interface Loaded {
  listing: VaultListing
  contents: Map<string, string>
  config: ProjectConfig
  /** Última operação gravada (as páginas usam para seguir um arquivo que mudou de lugar). */
  lastPlan?: OperationPlan
}

type LoadState =
  { status: 'loading'; done: number; total: number } | { status: 'error'; message: string } | { status: 'ready'; loaded: Loaded }

const VaultContext = createContext<VaultData | null>(null)

/** Executa `fn` em todos os itens, no máximo `limit` ao mesmo tempo. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

const isVisibleNote = (path: string) => /\.md$/i.test(path) && !isHiddenPath(path)

/** Baixa as notas que ainda não estão em `contents`. */
async function fillContents(
  source: VaultSource,
  listing: VaultListing,
  contents: Map<string, string>,
  onProgress?: (done: number, total: number) => void,
) {
  const missing = listing.files.filter((f) => isVisibleNote(f.path) && !contents.has(f.path))
  let done = 0
  onProgress?.(0, missing.length)
  await mapLimit(missing, 8, async (file) => {
    contents.set(file.path, await source.readText(file))
    onProgress?.(++done, missing.length)
  })
}

/** Outra operação está gravando agora. Quem salva automaticamente pode tentar de novo depois. */
export class BusyError extends Error {
  constructor() {
    super('Aguarde a operação anterior terminar.')
    this.name = 'BusyError'
  }
}

export function VaultProvider({ source, base, children }: { source: VaultSource; base: string; children: ReactNode }) {
  const [state, setState] = useState<LoadState>({ status: 'loading', done: 0, total: 0 })
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false) // cópia "síncrona" do busy, para bloquear cliques duplos

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading', done: 0, total: 0 })

    async function load(): Promise<Loaded> {
      const [listing, config] = await Promise.all([source.load(), source.readConfig()])
      const contents = new Map<string, string>()
      await fillContents(source, listing, contents, (done, total) => {
        if (!cancelled) setState({ status: 'loading', done, total })
      })
      return { listing, contents, config }
    }

    load()
      .then((loaded) => !cancelled && setState({ status: 'ready', loaded }))
      .catch((err: unknown) => !cancelled && setState({ status: 'error', message: describeError(err) }))
    return () => {
      cancelled = true
    }
  }, [source])

  const loaded = state.status === 'ready' ? state.loaded : null

  // O índice é recalculado sempre que a lista de arquivos ou o conteúdo muda.
  const index = useMemo(() => {
    if (!loaded) return null
    const notes = loaded.listing.files.filter((f) => isVisibleNote(f.path)).map((f) => parseNote(f.path, loaded.contents.get(f.path) ?? ''))
    const attachments = loaded.listing.files.filter((f) => !isHiddenPath(f.path) && !isVisibleNote(f.path)).map((f) => f.path)
    return buildVaultIndex({ generatedAt: new Date().toISOString(), notes, attachments })
  }, [loaded])

  // Sempre a versão mais recente do estado. O `run` lê daqui (e não de uma cópia
  // antiga presa na função), porque o editor pode salvar ao ser fechado, usando
  // um `run` de uma renderização anterior.
  const latest = useRef({ loaded, index })
  latest.current = { loaded, index }

  const run = useCallback(
    async (planner: (snapshot: VaultSnapshot) => OperationPlan, onCommitted?: (plan: OperationPlan) => void) => {
      const { loaded, index } = latest.current
      if (!loaded || !index) throw new Error('O projeto ainda está carregando.')
      if (busyRef.current) throw new BusyError()
      const plan = planner({ listing: loaded.listing, contents: loaded.contents, index })
      if (plan.changes.length === 0) return plan // nada mudou: nada para gravar
      busyRef.current = true
      setBusy(true)
      try {
        const listing = await source.commit(plan.changes, plan.message)
        // Atualiza o conteúdo local com o que acabamos de gravar.
        const contents = new Map(loaded.contents)
        for (const change of plan.changes) {
          if (change.kind === 'write') contents.set(change.path, change.content)
          else if (change.kind === 'copy' && loaded.contents.has(change.from.path))
            contents.set(change.path, loaded.contents.get(change.from.path)!)
        }
        for (const change of plan.changes)
          if (change.kind === 'delete' && !plan.changes.some((c) => c.kind !== 'delete' && c.path === change.path))
            contents.delete(change.path)
        await fillContents(source, listing, contents) // por garantia: notas que ainda não temos
        // flushSync aplica o estado novo NA HORA; assim, quando `onCommitted` navegar
        // (ex.: para uma nota recém-criada), ela já existe no índice.
        flushSync(() => {
          setState({ status: 'ready', loaded: { ...loaded, listing, contents, lastPlan: plan } })
        })
        applyPlanToDrafts(source.id, source.persistent, plan) // rascunhos acompanham arquivos movidos
        onCommitted?.(plan)
        return plan
      } finally {
        busyRef.current = false
        setBusy(false)
      }
    },
    [source],
  )

  const currentPath = useCallback((path: string): string | null => {
    const { loaded } = latest.current
    if (!loaded) return null
    if (loaded.listing.files.some((f) => f.path === path)) return path
    return loaded.lastPlan?.moved.get(path) ?? null
  }, [])

  const data = useMemo<VaultData | null>(() => {
    if (!loaded || !index) return null
    return {
      index,
      source,
      config: loaded.config,
      listing: loaded.listing,
      contents: loaded.contents,
      truncated: loaded.listing.truncated,
      files: new Map(loaded.listing.files.map((f) => [f.path, f])),
      folders: loaded.listing.folders.filter((f) => !isHiddenPath(f)).sort((a, b) => a.localeCompare(b, 'pt-BR')),
      routes: makeRoutes(base),
      busy,
      lastPlan: loaded.lastPlan,
      run,
      currentPath,
    }
  }, [loaded, index, source, base, busy, run, currentPath])

  if (state.status === 'loading')
    return (
      <div className="splash">
        <p className="muted">Abrindo {source.label}…</p>
        {state.total > 0 && (
          <>
            <progress max={state.total} value={state.done} />
            <p className="muted small">
              {state.done} de {state.total} notas
            </p>
          </>
        )}
      </div>
    )

  if (state.status === 'error' || !data)
    return (
      <div className="splash">
        <p className="error">Não foi possível abrir {source.label}.</p>
        {state.status === 'error' && <p className="muted small">{state.message}</p>}
        <p>
          <a href="#/">Voltar aos projetos</a>
        </p>
      </div>
    )

  return <VaultContext.Provider value={data}>{children}</VaultContext.Provider>
}

export function useVaultData(): VaultData {
  const data = useContext(VaultContext)
  if (!data) throw new Error('useVaultData() fora do VaultProvider')
  return data
}

/** Atalho para o índice (títulos, tags, links). */
export const useVault = (): VaultIndex => useVaultData().index
export const useVaultRoutes = (): VaultRoutes => useVaultData().routes
