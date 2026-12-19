// Estado da busca que precisa sobreviver à troca de painel e de página:
// - o texto digitado no painel de busca (some ao recarregar, de propósito);
// - qual nota foi aberta a partir de um resultado, para destacar os termos nela.

import { useSyncExternalStore } from 'react'

function createStore<T>(initial: T) {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next: T) {
      if (Object.is(next, value)) return
      value = next
      listeners.forEach((notify) => notify())
    },
    use(): T {
      return useSyncExternalStore(
        (notify) => {
          listeners.add(notify)
          return () => listeners.delete(notify)
        },
        () => value,
      )
    },
  }
}

/** Texto digitado no painel de busca. */
export const searchQuery = createStore('')

/** Nota aberta pela busca e o texto buscado (os termos ficam destacados nela). */
export const searchHighlight = createStore<{ noteId: string; query: string } | null>(null)
