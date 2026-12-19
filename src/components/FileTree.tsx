// Árvore de pastas e notas, como o explorador de arquivos do Obsidian.

import { useEffect, useMemo, useState } from 'react'
import { NavLink } from 'react-router-dom'
import type { NoteMeta } from '../lib/vault/types.ts'
import { useVaultRoutes } from '../state/VaultContext.tsx'

interface TreeFolder {
  name: string
  path: string
  folders: TreeFolder[]
  notes: NoteMeta[]
}

/** Converte a lista plana de ids ("A/B/nota") numa árvore de pastas. */
function buildTree(notes: NoteMeta[]): TreeFolder {
  const root: TreeFolder = { name: '', path: '', folders: [], notes: [] }
  for (const note of notes) {
    const parts = note.id.split('/')
    let folder = root
    for (const part of parts.slice(0, -1)) {
      const path = folder.path ? `${folder.path}/${part}` : part
      let child = folder.folders.find((f) => f.name === part)
      if (!child) {
        child = { name: part, path, folders: [], notes: [] }
        folder.folders.push(child)
      }
      folder = child
    }
    folder.notes.push(note)
  }
  const sortRec = (f: TreeFolder) => {
    f.folders.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    f.notes.sort((a, b) => basename(a.id).localeCompare(basename(b.id), 'pt-BR'))
    f.folders.forEach(sortRec)
  }
  sortRec(root)
  return root
}

const basename = (id: string) => id.split('/').pop() ?? id

/** "A/B/nota" -> ["A", "A/B"] */
function ancestorsOf(id: string): string[] {
  const parts = id.split('/').slice(0, -1)
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'))
}

export function FileTree({ notes, activeId }: { notes: NoteMeta[]; activeId: string | null }) {
  const routes = useVaultRoutes()
  const tree = useMemo(() => buildTree(notes), [notes])
  const [open, setOpen] = useState<Set<string>>(() => new Set(activeId ? ancestorsOf(activeId) : []))

  // Ao abrir uma nota, expande automaticamente as pastas onde ela está.
  useEffect(() => {
    if (!activeId) return
    setOpen((prev) => {
      const next = new Set(prev)
      ancestorsOf(activeId).forEach((p) => next.add(p))
      return next.size === prev.size ? prev : next
    })
  }, [activeId])

  const toggle = (path: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  function renderFolder(folder: TreeFolder, depth: number) {
    return (
      <ul className="tree" role={depth === 0 ? 'tree' : 'group'}>
        {folder.folders.map((sub) => {
          const isOpen = open.has(sub.path)
          return (
            <li key={sub.path} role="treeitem" aria-expanded={isOpen}>
              <button className="tree-folder" style={{ paddingLeft: `${depth * 12 + 8}px` }} onClick={() => toggle(sub.path)}>
                <span className={`chevron ${isOpen ? 'open' : ''}`} aria-hidden>
                  ▸
                </span>
                {sub.name}
              </button>
              {isOpen && renderFolder(sub, depth + 1)}
            </li>
          )
        })}
        {folder.notes.map((note) => (
          <li key={note.id} role="treeitem">
            <NavLink
              to={routes.note(note.id)}
              className={() => `tree-note ${note.id === activeId ? 'active' : ''}`}
              style={{ paddingLeft: `${depth * 12 + 22}px` }}
              title={note.title}
            >
              {basename(note.id)}
            </NavLink>
          </li>
        ))}
      </ul>
    )
  }

  if (notes.length === 0) return <p className="muted pad">Nenhuma nota em /vault ainda.</p>
  return renderFolder(tree, 0)
}
