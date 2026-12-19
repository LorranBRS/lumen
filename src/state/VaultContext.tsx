// Carrega um vault (projeto) e deixa os dados disponíveis para toda a interface.
//
// Fluxo ao abrir um projeto:
//   1. lista os arquivos (1 chamada à API: a árvore inteira do repositório)
//   2. baixa o conteúdo das notas .md (várias em paralelo, com barra de progresso)
//   3. extrai títulos, tags e [[links]] de cada nota e monta o índice
// Imagens não são baixadas aqui: só quando aparecem numa nota.

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { buildVaultIndex, type VaultIndex } from '../lib/vault/resolve.ts'
import { parseNote } from '../lib/vault/parse.ts'
import { makeRoutes, type VaultRoutes } from '../lib/vault/paths.ts'
import type { VaultFileEntry, VaultSource } from '../lib/vault/sources.ts'
import type { NoteMeta } from '../lib/vault/types.ts'
import type { ProjectConfig } from '../lib/project/projects.ts'
import { describeError } from '../lib/github/client.ts'

export interface VaultData {
  index: VaultIndex
  source: VaultSource
  routes: VaultRoutes
  config: ProjectConfig
  /** Conteúdo bruto de cada nota, por caminho do arquivo. */
  contents: Map<string, string>
  /** Entradas de arquivo por caminho (guarda o SHA, necessário para editar depois). */
  files: Map<string, VaultFileEntry>
  /** true se o repositório é grande demais e o GitHub não listou tudo. */
  truncated: boolean
}

type LoadState =
  | { status: 'loading'; done: number; total: number }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: VaultData }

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

const isNote = (path: string) => path.toLowerCase().endsWith('.md')

export function VaultProvider({ source, base, children }: { source: VaultSource; base: string; children: ReactNode }) {
  const [state, setState] = useState<LoadState>({ status: 'loading', done: 0, total: 0 })

  useEffect(() => {
    let cancelled = false
    setState({ status: 'loading', done: 0, total: 0 })

    async function load() {
      const [{ files, truncated }, config] = await Promise.all([source.listFiles(), source.readConfig()])
      const noteFiles = files.filter((f) => isNote(f.path))
      let done = 0
      if (!cancelled) setState({ status: 'loading', done, total: noteFiles.length })

      const contents = new Map<string, string>()
      const notes: NoteMeta[] = await mapLimit(noteFiles, 8, async (file) => {
        const raw = await source.readText(file)
        contents.set(file.path, raw)
        done++
        if (!cancelled) setState({ status: 'loading', done, total: noteFiles.length })
        return parseNote(file.path, raw)
      })

      const index = buildVaultIndex({
        generatedAt: new Date().toISOString(),
        notes,
        attachments: files.filter((f) => !isNote(f.path)).map((f) => f.path),
      })
      return {
        index,
        source,
        config,
        contents,
        truncated,
        routes: makeRoutes(base),
        files: new Map(files.map((f) => [f.path, f])),
      }
    }

    load()
      .then((data) => !cancelled && setState({ status: 'ready', data }))
      .catch((err: unknown) => !cancelled && setState({ status: 'error', message: describeError(err) }))
    return () => {
      cancelled = true
    }
  }, [source, base])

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

  if (state.status === 'error')
    return (
      <div className="splash">
        <p className="error">Não foi possível abrir {source.label}.</p>
        <p className="muted small">{state.message}</p>
        <p>
          <a href="#/">Voltar aos projetos</a>
        </p>
      </div>
    )

  return <VaultContext.Provider value={state.data}>{children}</VaultContext.Provider>
}

export function useVaultData(): VaultData {
  const data = useContext(VaultContext)
  if (!data) throw new Error('useVaultData() fora do VaultProvider')
  return data
}

/** Atalho para o índice (títulos, tags, links). */
export const useVault = (): VaultIndex => useVaultData().index
export const useVaultRoutes = (): VaultRoutes => useVaultData().routes
