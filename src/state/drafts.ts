// Rascunhos: o texto que está sendo editado e ainda não virou commit.
//
// O editor grava aqui logo depois que você para de digitar. Assim, se a aba
// fechar, a internet cair ou o commit falhar, o texto não se perde: ao abrir a
// nota de novo, o Lumen oferece o rascunho.
//
// Em projetos do GitHub os rascunhos ficam no localStorage (sobrevivem a
// recarregar a página). Na demonstração ficam só na memória, como o resto dela.

import { useSyncExternalStore } from 'react'
import type { OperationPlan } from '../lib/vault/operations.ts'

export interface Draft {
  /** Texto em edição. */
  text: string
  /** Conteúdo salvo da nota quando a edição começou (para detectar mudanças feitas em outro lugar). */
  base: string
  /** Momento da última alteração (ms desde 1970). */
  updatedAt: number
}

type ProjectDrafts = Map<string, Draft>

const projects = new Map<string, { drafts: ProjectDrafts; persistent: boolean }>()
const listeners = new Set<() => void>()
/** Cache do conjunto de caminhos com rascunho, recriado só quando o conjunto muda. */
const pathSets = new Map<string, Set<string>>()

const storageKey = (projectId: string) => `lumen.drafts.${projectId}`

function project(projectId: string, persistent: boolean) {
  let entry = projects.get(projectId)
  if (!entry) {
    let drafts: ProjectDrafts = new Map()
    if (persistent) {
      try {
        drafts = new Map(Object.entries(JSON.parse(localStorage.getItem(storageKey(projectId)) ?? '{}') as Record<string, Draft>))
      } catch {
        // rascunho corrompido: começa do zero
      }
    }
    entry = { drafts, persistent }
    projects.set(projectId, entry)
  }
  return entry
}

function save(projectId: string, entry: { drafts: ProjectDrafts; persistent: boolean }, pathsChanged: boolean) {
  if (entry.persistent) {
    try {
      if (entry.drafts.size === 0) localStorage.removeItem(storageKey(projectId))
      else localStorage.setItem(storageKey(projectId), JSON.stringify(Object.fromEntries(entry.drafts)))
    } catch {
      // localStorage cheio ou bloqueado: o rascunho fica só na memória
    }
  }
  if (pathsChanged) {
    pathSets.delete(projectId)
    listeners.forEach((notify) => notify())
  }
}

export function getDraft(projectId: string, persistent: boolean, path: string): Draft | undefined {
  return project(projectId, persistent).drafts.get(path)
}

/** Grava (ou apaga, com `null`) o rascunho de uma nota. */
export function setDraft(projectId: string, persistent: boolean, path: string, draft: Draft | null) {
  const entry = project(projectId, persistent)
  const had = entry.drafts.has(path)
  if (draft) entry.drafts.set(path, draft)
  else entry.drafts.delete(path)
  save(projectId, entry, had !== !!draft)
}

/** Depois de renomear/mover/excluir, os rascunhos acompanham os arquivos. */
export function applyPlanToDrafts(projectId: string, persistent: boolean, plan: OperationPlan) {
  const entry = project(projectId, persistent)
  let changed = false
  for (const [from, to] of plan.moved) {
    const draft = entry.drafts.get(from)
    if (draft) {
      entry.drafts.delete(from)
      entry.drafts.set(to, draft)
      changed = true
    }
  }
  for (const change of plan.changes) {
    if (change.kind === 'delete' && !plan.moved.has(change.path) && entry.drafts.delete(change.path)) changed = true
  }
  if (changed) save(projectId, entry, true)
}

/** Caminhos das notas com rascunho (o explorador mostra um ponto nelas). */
export function useDraftPaths(projectId: string, persistent: boolean): Set<string> {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => {
      let set = pathSets.get(projectId)
      if (!set) {
        set = new Set(project(projectId, persistent).drafts.keys())
        pathSets.set(projectId, set)
      }
      return set
    },
  )
}
