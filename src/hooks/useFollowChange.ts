// Quando o arquivo aberto é renomeado, movido ou excluído, a URL atual deixa de
// existir. Este hook diz para onde ir: o novo caminho, ou o início do projeto.
// As páginas usam isso em vez de mostrar "não encontrado".

import { useVaultData } from '../state/VaultContext.tsx'
import { isNotePath } from '../lib/vault/operations.ts'

export function useFollowChange(path: string): string | null {
  const { lastPlan, routes } = useVaultData()
  if (!lastPlan) return null
  const moved = lastPlan.moved.get(path)
  if (moved) return isNotePath(moved) ? routes.note(moved.slice(0, -3)) : routes.file(moved)
  if (lastPlan.changes.some((c) => c.kind === 'delete' && c.path === path)) return routes.home
  return null
}
