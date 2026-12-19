// Modo de exibição das notas: leitura (Markdown renderizado) ou edição (texto).
// Vale para todas as notas e fica salvo no navegador, como no Obsidian.

import { useSyncExternalStore } from 'react'

export type ViewMode = 'read' | 'edit'

const STORAGE_KEY = 'lumen.view-mode'
const listeners = new Set<() => void>()
let current: ViewMode = localStorage.getItem(STORAGE_KEY) === 'edit' ? 'edit' : 'read'

export function setViewMode(mode: ViewMode) {
  current = mode
  localStorage.setItem(STORAGE_KEY, mode)
  listeners.forEach((notify) => notify())
}

export const toggleViewMode = () => setViewMode(current === 'edit' ? 'read' : 'edit')

export function useViewMode(): ViewMode {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => current,
  )
}
