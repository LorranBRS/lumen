// Explorador de arquivos do projeto, no estilo do Obsidian:
//  - árvore de pastas, notas e anexos
//  - menu de ações (clique direito ou botão ⋯): nova nota/pasta, renomear, mover,
//    duplicar, copiar para, copiar link, excluir
//  - arrastar e soltar para mover (no computador)
// Cada ação vira UM commit no repositório.

import { useCallback, useEffect, useMemo, useState, type DragEvent, type MouseEvent } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useVaultData } from '../../state/VaultContext.tsx'
import { describeError } from '../../lib/github/client.ts'
import { isHiddenPath } from '../../lib/vault/sources.ts'
import {
  baseName,
  isNotePath,
  joinPath,
  parentOf,
  planCopy,
  planCreateFolder,
  planCreateNote,
  planDelete,
  planDuplicate,
  planMove,
  splitExtension,
  validateName,
  type OperationPlan,
  type VaultSnapshot,
} from '../../lib/vault/operations.ts'
import { ContextMenu, type MenuItem } from './ContextMenu.tsx'
import {
  ChevronRight,
  ChevronsDownUp,
  CircleAlert,
  CircleCheck,
  Copy,
  CopyPlus,
  ExternalLink,
  File,
  FileImage,
  FilePlus,
  FolderInput,
  FolderPlus,
  Link2,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Trash2,
  X,
} from 'lucide-react'
import { ConfirmDialog, FolderPickerDialog, NameDialog } from './ExplorerDialogs.tsx'
import { useDraftPaths } from '../../state/drafts.ts'

// ---------- Árvore ----------

interface TreeNode {
  kind: 'folder' | 'note' | 'file'
  path: string
  name: string
  children: TreeNode[]
}

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

function buildTree(folders: string[], files: string[]): TreeNode {
  const root: TreeNode = { kind: 'folder', path: '', name: '', children: [] }
  const byPath = new Map<string, TreeNode>([['', root]])

  const ensureFolder = (path: string): TreeNode => {
    const existing = byPath.get(path)
    if (existing) return existing
    const node: TreeNode = { kind: 'folder', path, name: baseName(path), children: [] }
    byPath.set(path, node)
    ensureFolder(parentOf(path)).children.push(node)
    return node
  }

  folders.forEach(ensureFolder)
  for (const file of files) {
    const note = isNotePath(file)
    ensureFolder(parentOf(file)).children.push({
      kind: note ? 'note' : 'file',
      path: file,
      name: note ? baseName(file).slice(0, -3) : baseName(file),
      children: [],
    })
  }

  const sort = (node: TreeNode) => {
    node.children.sort((a, b) =>
      (a.kind === 'folder') !== (b.kind === 'folder') ? (a.kind === 'folder' ? -1 : 1) : collator.compare(a.name, b.name),
    )
    node.children.forEach(sort)
  }
  sort(root)
  return root
}

const ancestorsOf = (path: string) => {
  const parts = path.split('/').slice(0, -1)
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'))
}

const IMAGE_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i

const DRAG_TYPE = 'application/x-lumen-path'

// ---------- Diálogos abertos ----------

type Dialog =
  | { kind: 'new-note'; folder: string }
  | { kind: 'new-folder'; folder: string }
  | { kind: 'rename'; node: TreeNode }
  | { kind: 'move' | 'copy'; node: TreeNode }
  | { kind: 'delete'; node: TreeNode }

type Status = { tone: 'ok' | 'error'; text: string } | null

// ---------- Componente ----------

export function FileExplorer({ activePath }: { activePath: string | null }) {
  const { listing, folders, routes, run, busy, source } = useVaultData()
  const drafts = useDraftPaths(source.id, source.persistent) // notas com edição ainda não salva
  const navigate = useNavigate()

  const visibleFiles = useMemo(() => listing.files.map((f) => f.path).filter((p) => !isHiddenPath(p)), [listing])
  const tree = useMemo(() => buildTree(folders, visibleFiles), [folders, visibleFiles])

  const [open, setOpen] = useState<Set<string>>(() => new Set(activePath ? ancestorsOf(activePath) : []))
  const [menu, setMenu] = useState<{ x: number; y: number; node: TreeNode } | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [status, setStatus] = useState<Status>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)

  // Ao abrir um arquivo, expande as pastas onde ele está.
  useEffect(() => {
    if (!activePath) return
    setOpen((prev) => {
      const missing = ancestorsOf(activePath).filter((p) => !prev.has(p))
      return missing.length ? new Set([...prev, ...missing]) : prev
    })
  }, [activePath])

  // A mensagem de sucesso some sozinha depois de alguns segundos.
  useEffect(() => {
    if (status?.tone !== 'ok') return
    const timer = setTimeout(() => setStatus(null), 4000)
    return () => clearTimeout(timer)
  }, [status])

  const toggle = (path: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  const routeFor = useCallback((path: string) => (isNotePath(path) ? routes.note(path.slice(0, -3)) : routes.file(path)), [routes])

  /**
   * Depois de um commit: abre a nota recém-criada e mostra o resultado.
   * (Se o arquivo aberto foi renomeado, movido ou excluído, a própria página
   * percebe e redireciona — veja hooks/useFollowChange.ts.)
   */
  const afterCommit = useCallback(
    (plan: OperationPlan, success: string) => {
      if (plan.created && isNotePath(plan.created)) {
        setOpen((prev) => new Set([...prev, ...ancestorsOf(plan.created!)]))
        navigate(routeFor(plan.created))
      }
      const links = plan.linksUpdated ? ` Links atualizados em ${plan.linksUpdated} ${plan.linksUpdated === 1 ? 'nota' : 'notas'}.` : ''
      setStatus({ tone: 'ok', text: success + links })
    },
    [navigate, routeFor],
  )

  /** Executa uma operação. Devolve a mensagem de erro (para o diálogo mostrar) ou null. */
  const execute = useCallback(
    async (planner: (s: VaultSnapshot) => OperationPlan, success: string): Promise<string | null> => {
      try {
        await run(planner, (plan) => afterCommit(plan, success))
        return null
      } catch (err) {
        return describeError(err)
      }
    },
    [run, afterCommit],
  )

  /** Para ações sem diálogo (duplicar, arrastar): erro vai para a barra de status. */
  const executeNow = (planner: (s: VaultSnapshot) => OperationPlan, success: string) =>
    execute(planner, success).then((error) => error && setStatus({ tone: 'error', text: error }))

  const copyText = (text: string, what: string) =>
    navigator.clipboard
      .writeText(text)
      .then(() => setStatus({ tone: 'ok', text: `${what} copiado: ${text}` }))
      .catch(() => setStatus({ tone: 'error', text: 'O navegador não permitiu copiar.' }))

  function menuItems(node: TreeNode): MenuItem[] {
    const isFolder = node.kind === 'folder'
    const items: MenuItem[] = []
    if (isFolder) {
      items.push({
        label: 'Nova nota aqui',
        icon: <FilePlus size={15} />,
        onSelect: () => setDialog({ kind: 'new-note', folder: node.path }),
      })
      items.push({
        label: 'Nova pasta aqui',
        icon: <FolderPlus size={15} />,
        onSelect: () => setDialog({ kind: 'new-folder', folder: node.path }),
      })
    }
    items.push({ label: 'Renomear…', icon: <Pencil size={15} />, onSelect: () => setDialog({ kind: 'rename', node }), separator: isFolder })
    items.push({ label: 'Mover para…', icon: <FolderInput size={15} />, onSelect: () => setDialog({ kind: 'move', node }) })
    items.push({
      label: 'Duplicar',
      icon: <CopyPlus size={15} />,
      onSelect: () => executeNow((s) => planDuplicate(s, node.path, isFolder), `"${node.name}" duplicado.`),
    })
    items.push({ label: 'Copiar para…', icon: <Copy size={15} />, onSelect: () => setDialog({ kind: 'copy', node }) })
    if (node.kind === 'note')
      items.push({
        label: 'Copiar link [[…]]',
        icon: <Link2 size={15} />,
        onSelect: () => copyText(`[[${node.name}]]`, 'Link'),
        separator: true,
      })
    if (node.kind === 'file')
      items.push({
        label: 'Copiar embed ![[…]]',
        icon: <Link2 size={15} />,
        onSelect: () => copyText(`![[${node.name}]]`, 'Embed'),
        separator: true,
      })
    if (!isFolder && source.editUrl) {
      const url = source.editUrl(node.path)
      items.push({ label: 'Abrir no GitHub', icon: <ExternalLink size={15} />, onSelect: () => window.open(url, '_blank', 'noopener') })
    }
    items.push({
      label: 'Excluir…',
      icon: <Trash2 size={15} />,
      onSelect: () => setDialog({ kind: 'delete', node }),
      danger: true,
      separator: true,
    })
    return items
  }

  const openMenu = (event: MouseEvent, node: TreeNode) => {
    event.preventDefault()
    event.stopPropagation()
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    // Clique direito: abre no cursor. Botão ⋯: abre logo abaixo do botão.
    setMenu(event.type === 'contextmenu' ? { x: event.clientX, y: event.clientY, node } : { x: rect.left, y: rect.bottom + 4, node })
  }

  // ----- Arrastar e soltar -----

  const onDragStart = (event: DragEvent, node: TreeNode) => {
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ path: node.path, isFolder: node.kind === 'folder' }))
    event.dataTransfer.effectAllowed = 'move'
  }

  const onDragOver = (event: DragEvent, folder: string) => {
    if (!event.dataTransfer.types.includes(DRAG_TYPE)) return
    event.preventDefault() // sem isso o navegador não deixa soltar aqui
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'
    setDropTarget(folder)
  }

  const onDrop = (event: DragEvent, folder: string) => {
    event.preventDefault()
    event.stopPropagation()
    setDropTarget(null)
    const raw = event.dataTransfer.getData(DRAG_TYPE)
    if (!raw) return
    const { path, isFolder } = JSON.parse(raw) as { path: string; isFolder: boolean }
    if (parentOf(path) === folder || path === folder) return // já está aí
    executeNow(
      (s) => planMove(s, path, joinPath(folder, baseName(path)), isFolder),
      `"${baseName(path)}" movido para "${folder || 'raiz'}".`,
    )
  }

  // ----- Renderização -----

  function renderChildren(node: TreeNode, depth: number) {
    return (
      <ul className="tree" role={depth === 0 ? 'tree' : 'group'}>
        {node.children.map((child) => {
          const actions = (
            <button className="row-menu" aria-label={`Ações de ${child.name}`} onClick={(e) => openMenu(e, child)}>
              <MoreHorizontal size={16} />
            </button>
          )

          if (child.kind === 'folder') {
            const isOpen = open.has(child.path)
            return (
              <li key={child.path} role="treeitem" aria-expanded={isOpen}>
                <div
                  className={`tree-row ${dropTarget === child.path ? 'drop-target' : ''}`}
                  draggable
                  onDragStart={(e) => onDragStart(e, child)}
                  onDragOver={(e) => onDragOver(e, child.path)}
                  onDragLeave={() => setDropTarget(null)}
                  onDrop={(e) => onDrop(e, child.path)}
                  onContextMenu={(e) => openMenu(e, child)}
                >
                  <button className="tree-folder" onClick={() => toggle(child.path)}>
                    <ChevronRight size={14} className={`chevron ${isOpen ? 'open' : ''}`} aria-hidden />
                    {child.name}
                  </button>
                  {actions}
                </div>
                {isOpen && renderChildren(child, depth + 1)}
              </li>
            )
          }

          return (
            <li key={child.path} role="treeitem">
              <div className="tree-row" draggable onDragStart={(e) => onDragStart(e, child)} onContextMenu={(e) => openMenu(e, child)}>
                <NavLink
                  to={routeFor(child.path)}
                  className={() => `tree-note ${child.kind === 'file' ? 'tree-file' : ''} ${child.path === activePath ? 'active' : ''}`}
                  title={child.path}
                  draggable={false}
                >
                  {child.kind === 'file' &&
                    (IMAGE_RE.test(child.name) ? (
                      <FileImage size={14} className="file-icon" aria-hidden />
                    ) : (
                      <File size={14} className="file-icon" aria-hidden />
                    ))}
                  <span className="tree-label">{child.name}</span>
                  {drafts.has(child.path) && <span className="unsaved-dot" title="Alterações ainda não salvas" aria-label="não salvo" />}
                </NavLink>
                {actions}
              </div>
            </li>
          )
        })}
      </ul>
    )
  }

  // ----- Diálogos -----

  function renderDialog() {
    if (!dialog) return null
    const close = () => setDialog(null)

    if (dialog.kind === 'new-note')
      return (
        <NameDialog
          title={dialog.folder ? `Nova nota em "${dialog.folder}"` : 'Nova nota'}
          label="Nome da nota"
          submitLabel="Criar"
          onClose={close}
          onSubmit={(name) => execute((s) => planCreateNote(s, dialog.folder, name), `Nota "${name.trim()}" criada.`)}
        />
      )

    if (dialog.kind === 'new-folder')
      return (
        <NameDialog
          title={dialog.folder ? `Nova pasta em "${dialog.folder}"` : 'Nova pasta'}
          label="Nome da pasta"
          submitLabel="Criar"
          onClose={close}
          onSubmit={(name) => execute((s) => planCreateFolder(s, dialog.folder, name), `Pasta "${name.trim()}" criada.`)}
        />
      )

    const { node } = dialog
    const isFolder = node.kind === 'folder'

    if (dialog.kind === 'rename') {
      // Notas: edita o nome sem ".md". Anexos: a extensão fica fixa. Pastas: nome inteiro.
      const [stem, ext] = node.kind === 'file' ? splitExtension(node.name) : [node.name, node.kind === 'note' ? '.md' : '']
      return (
        <NameDialog
          title={`Renomear "${node.name}"`}
          label="Novo nome"
          initial={stem}
          suffix={node.kind === 'file' ? ext : undefined}
          submitLabel="Renomear"
          onClose={close}
          onSubmit={async (name) => {
            const error = validateName(name)
            if (error) return error
            if (name.trim() === stem) return null
            const to = joinPath(parentOf(node.path), name.trim() + ext)
            return execute((s) => planMove(s, node.path, to, isFolder), `Renomeado para "${name.trim()}".`)
          }}
        />
      )
    }

    if (dialog.kind === 'move' || dialog.kind === 'copy') {
      const moving = dialog.kind === 'move'
      return (
        <FolderPickerDialog
          title={`${moving ? 'Mover' : 'Copiar'} "${node.name}" para…`}
          folders={folders}
          initial={parentOf(node.path)}
          disabled={(f) => (moving && f === parentOf(node.path)) || (isFolder && (f === node.path || f.startsWith(node.path + '/')))}
          submitLabel={moving ? 'Mover' : 'Copiar'}
          onClose={close}
          onSubmit={(folder) => {
            const to = joinPath(folder, baseName(node.path))
            return moving
              ? execute((s) => planMove(s, node.path, to, isFolder), `"${node.name}" movido para "${folder || 'raiz'}".`)
              : execute((s) => planCopy(s, node.path, to, isFolder), `"${node.name}" copiado para "${folder || 'raiz'}".`)
          }}
        />
      )
    }

    // Excluir
    const count = isFolder ? listing.files.filter((f) => f.path.startsWith(node.path + '/') && !isHiddenPath(f.path)).length : 0
    return (
      <ConfirmDialog
        title={`Excluir "${node.name}"?`}
        submitLabel="Excluir"
        onClose={close}
        onSubmit={() => execute((s) => planDelete(s, node.path, isFolder), `"${node.name}" excluído.`)}
      >
        <p>{isFolder ? `A pasta e os ${count} arquivos dentro dela serão removidos.` : 'O arquivo será removido do projeto.'}</p>
        <p className="muted small">Dá para recuperar depois pelo histórico de commits no GitHub.</p>
      </ConfirmDialog>
    )
  }

  return (
    <div className="explorer">
      <div className="panel-title">
        <span>Arquivos</span>
        {busy && (
          <span className="saving" title="Salvando no GitHub…">
            <LoaderCircle size={14} className="spin" aria-hidden /> Salvando…
          </span>
        )}
        <span className="panel-actions">
          <button
            className="icon-btn sm"
            onClick={() => setDialog({ kind: 'new-note', folder: '' })}
            disabled={busy}
            title="Nova nota"
            aria-label="Nova nota"
          >
            <FilePlus size={16} />
          </button>
          <button
            className="icon-btn sm"
            onClick={() => setDialog({ kind: 'new-folder', folder: '' })}
            disabled={busy}
            title="Nova pasta"
            aria-label="Nova pasta"
          >
            <FolderPlus size={16} />
          </button>
          <button
            className="icon-btn sm"
            onClick={() => setOpen(new Set())}
            title="Recolher todas as pastas"
            aria-label="Recolher todas as pastas"
          >
            <ChevronsDownUp size={16} />
          </button>
        </span>
      </div>

      {/* A área vazia da árvore aceita itens soltos = mover para a raiz. */}
      <div
        className={`explorer-tree ${dropTarget === '' ? 'drop-target' : ''}`}
        onDragOver={(e) => onDragOver(e, '')}
        onDragLeave={() => setDropTarget(null)}
        onDrop={(e) => onDrop(e, '')}
      >
        {tree.children.length === 0 ? <p className="faint pad small">Projeto vazio. Crie a primeira nota.</p> : renderChildren(tree, 0)}
      </div>

      {status && (
        <div className={`toast ${status.tone}`} role="status">
          {status.tone === 'ok' ? <CircleCheck size={16} aria-hidden /> : <CircleAlert size={16} aria-hidden />}
          <span>{status.text}</span>
          <button className="icon-btn sm" aria-label="Fechar" onClick={() => setStatus(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu.node)} onClose={() => setMenu(null)} />}
      {renderDialog()}
    </div>
  )
}
