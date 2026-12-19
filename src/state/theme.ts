// Tema claro/escuro.
//
// A preferência ("sistema", "claro" ou "escuro") fica no localStorage. O tema
// efetivo vai no atributo <html data-theme="light|dark">, que o CSS usa para
// escolher as cores. Um script no index.html aplica o tema antes da página
// aparecer, para não "piscar" branco ao abrir no modo escuro.

import { useSyncExternalStore } from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'lumen.theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function read(): ThemePreference {
  const value = localStorage.getItem(STORAGE_KEY)
  return value === 'light' || value === 'dark' ? value : 'system'
}

let current = read()

function apply() {
  const dark = current === 'dark' || (current === 'system' && media.matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

// Se a preferência é "sistema", acompanha quando o sistema troca de tema.
media.addEventListener('change', apply)
apply()

export function setTheme(preference: ThemePreference) {
  current = preference
  if (preference === 'system') localStorage.removeItem(STORAGE_KEY)
  else localStorage.setItem(STORAGE_KEY, preference)
  apply()
  listeners.forEach((notify) => notify())
}

/** Preferência atual. Todos os componentes que usam este hook ficam sincronizados. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => current,
  )
}
