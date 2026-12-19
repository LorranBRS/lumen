// Sessão do usuário: guarda o token pessoal do GitHub e os dados da conta.
//
// Onde o token fica:
//  - "Lembrar neste dispositivo" marcado  -> localStorage (sobrevive a fechar o navegador)
//  - desmarcado                            -> sessionStorage (some ao fechar a aba)
// Ele NUNCA vai para outro lugar além de api.github.com.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { GitHubClient, GitHubError, describeError, type GitHubUser } from '../lib/github/client.ts'

const STORAGE_KEY = 'lumen.github-token'

type AuthState =
  | { status: 'checking' }
  | { status: 'anonymous'; error?: string }
  | { status: 'signed-in'; user: GitHubUser; gh: GitHubClient; scopeWarning: string | null }

interface AuthApi {
  state: AuthState
  /** Valida o token no GitHub e, se der certo, inicia a sessão. Devolve a mensagem de erro, se houver. */
  signIn(token: string, remember: boolean): Promise<string | null>
  signOut(): void
}

const AuthContext = createContext<AuthApi | null>(null)

function readStoredToken(): string | null {
  return localStorage.getItem(STORAGE_KEY) ?? sessionStorage.getItem(STORAGE_KEY)
}

function clearStoredToken() {
  localStorage.removeItem(STORAGE_KEY)
  sessionStorage.removeItem(STORAGE_KEY)
}

/** Tokens clássicos informam os escopos; avisamos se faltar o "repo". */
function scopeWarningFor(scopes: string[] | null): string | null {
  if (scopes === null || scopes.includes('repo')) return null
  if (scopes.includes('public_repo'))
    return 'Seu token só acessa repositórios públicos. Para projetos privados, gere um token com o escopo "repo".'
  return 'Seu token não tem o escopo "repo": não será possível criar nem abrir projetos.'
}

async function validate(token: string) {
  const gh = new GitHubClient(token)
  const { user, scopes } = await gh.getUser()
  return { gh, user, scopeWarning: scopeWarningFor(scopes) }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => (readStoredToken() ? { status: 'checking' } : { status: 'anonymous' }))

  // Ao abrir o site com um token salvo, confere se ele ainda é válido.
  useEffect(() => {
    const token = readStoredToken()
    if (!token) return
    let cancelled = false
    validate(token)
      .then((s) => !cancelled && setState({ status: 'signed-in', ...s }))
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof GitHubError && err.status === 401) clearStoredToken()
        setState({ status: 'anonymous', error: describeError(err) })
      })
    return () => {
      cancelled = true
    }
  }, [])

  const signIn = useCallback(async (rawToken: string, remember: boolean) => {
    const token = rawToken.trim()
    if (!token) return 'Cole o seu token.'
    try {
      const session = await validate(token)
      clearStoredToken()
      ;(remember ? localStorage : sessionStorage).setItem(STORAGE_KEY, token)
      setState({ status: 'signed-in', ...session })
      return null
    } catch (err) {
      return describeError(err)
    }
  }, [])

  const signOut = useCallback(() => {
    clearStoredToken()
    setState({ status: 'anonymous' })
  }, [])

  const api = useMemo(() => ({ state, signIn, signOut }), [state, signIn, signOut])
  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth() fora do AuthProvider')
  return ctx
}
