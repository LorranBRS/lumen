// Modo de edição de uma nota: editor de texto + salvamento como commit.
//
// Quando o texto é salvo (cada salvamento = 1 commit):
//  - Ctrl+S ou o botão "Salvar"
//  - ao voltar para o modo leitura ou abrir outra nota
//  - sozinho, AUTOSAVE_MS depois da última tecla
//
// Entre um commit e outro, o texto fica num rascunho no navegador (state/drafts.ts),
// então nada se perde se a aba fechar.

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, ExternalLink, LoaderCircle, Save } from 'lucide-react'
import { useVaultData, BusyError } from '../../state/VaultContext.tsx'
import { getDraft, setDraft, type Draft } from '../../state/drafts.ts'
import { planEditNote } from '../../lib/vault/operations.ts'
import { describeError } from '../../lib/github/client.ts'
import { ModeToggle, ViewHeader, crumbsFromPath } from '../ui.tsx'
import type { LinkTarget } from './MarkdownEditor.tsx'
import { ErrorBoundary } from '../ErrorBoundary.tsx'

// O editor (CodeMirror) só é baixado quando alguém abre o modo de edição.
const MarkdownEditor = lazy(() => import('./MarkdownEditor.tsx'))

/** Tempo sem digitar até salvar sozinho. Não é menor para não encher o histórico de commits. */
const AUTOSAVE_MS = 30_000
/** Tempo sem digitar até atualizar o rascunho local. */
const DRAFT_MS = 400

type Status = { kind: 'saved' } | { kind: 'dirty' } | { kind: 'saving' } | { kind: 'error'; message: string }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function NoteEditView({ id }: { id: string }) {
  const { index, contents, source, run, currentPath } = useVaultData()
  const note = index.byId.get(id)!
  const path = note.file
  const saved = contents.get(path) ?? ''

  // ----- Texto inicial: o salvo, ou um rascunho que ficou pendente -----
  const [start] = useState(() => {
    const draft = getDraft(source.id, source.persistent, path)
    if (draft && draft.base === saved) return { text: draft.text, conflict: null }
    // Rascunho feito sobre uma versão que mudou depois (ex.: editada pelo GitHub): pergunta.
    if (draft && draft.text !== saved) return { text: saved, conflict: draft }
    return { text: saved, conflict: null as Draft | null }
  })
  const [editor, setEditor] = useState({ key: 0, text: start.text }) // trocar a key recria o editor
  const [conflict, setConflict] = useState(start.conflict)
  const [status, setStatus] = useState<Status>(start.text === saved ? { kind: 'saved' } : { kind: 'dirty' })

  // Refs: valores que os timers e a limpeza final precisam ler sempre atualizados.
  const textRef = useRef(start.text)
  const savedRef = useRef(saved)
  const mounted = useRef(true)
  const saving = useRef(false)
  const saveAgain = useRef(false)
  const timers = useRef<{ draft?: ReturnType<typeof setTimeout>; autosave?: ReturnType<typeof setTimeout> }>({})

  /** Grava o rascunho agora (em `target`, se a nota acabou de mudar de lugar). */
  const writeDraft = useCallback(
    (target: string = path) => {
      clearTimeout(timers.current.draft)
      const text = textRef.current
      setDraft(
        source.id,
        source.persistent,
        target,
        text === savedRef.current ? null : { text, base: savedRef.current, updatedAt: Date.now() },
      )
    },
    [source, path],
  )

  /** Grava o texto atual como commit (se mudou). Pode ser chamada várias vezes seguidas. */
  const save = useCallback(async () => {
    clearTimeout(timers.current.autosave)
    if (saving.current) {
      saveAgain.current = true // já está salvando: salva de novo no fim, com o texto mais novo
      return
    }
    saving.current = true
    try {
      do {
        saveAgain.current = false
        const text = textRef.current
        if (text === savedRef.current) continue
        if (mounted.current) setStatus({ kind: 'saving' })
        // Se outra operação (ex.: mover arquivo) estiver gravando, espera e tenta de novo.
        for (let attempt = 0; ; attempt++) {
          try {
            await run((snapshot) => planEditNote(snapshot, path, text))
            break
          } catch (err) {
            if (err instanceof BusyError && attempt < 40) await sleep(500)
            else throw err
          }
        }
        savedRef.current = text
      } while (saveAgain.current)
      writeDraft()
      if (mounted.current) setStatus(textRef.current === savedRef.current ? { kind: 'saved' } : { kind: 'dirty' })
    } catch (err) {
      writeDraft() // o rascunho garante que o texto não se perde
      if (mounted.current) setStatus({ kind: 'error', message: describeError(err) })
    } finally {
      saving.current = false
    }
  }, [run, path, writeDraft])

  const onChange = useCallback(
    (text: string) => {
      textRef.current = text
      const dirty = text !== savedRef.current
      setStatus((prev) => (dirty ? (prev.kind === 'dirty' ? prev : { kind: 'dirty' }) : prev.kind === 'saved' ? prev : { kind: 'saved' }))
      clearTimeout(timers.current.draft)
      timers.current.draft = setTimeout(() => writeDraft(), DRAFT_MS)
      clearTimeout(timers.current.autosave)
      if (dirty) timers.current.autosave = setTimeout(save, AUTOSAVE_MS)
    },
    [writeDraft, save],
  )

  // Se a nota mudou por outro motivo (ex.: um link dentro dela foi atualizado ao
  // renomear outra nota) e não há edição pendente, mostra a versão nova.
  useEffect(() => {
    if (saved === savedRef.current) return
    const pending = textRef.current !== savedRef.current
    savedRef.current = saved
    if (!pending && !saving.current) {
      textRef.current = saved
      setEditor((e) => ({ key: e.key + 1, text: saved }))
    }
  }, [saved])

  // Ctrl+S mesmo com o foco fora do editor; aviso ao fechar a aba com algo não salvo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        save()
      }
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (textRef.current !== savedRef.current) {
        writeDraft()
        e.preventDefault()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [save, writeDraft])

  // Ao sair (outra nota ou modo leitura): grava o rascunho e salva o que faltou.
  useEffect(() => {
    mounted.current = true
    const pending = timers.current
    return () => {
      mounted.current = false
      clearTimeout(pending.autosave)
      if (textRef.current === savedRef.current) return
      const now = currentPath(path)
      if (now === null) {
        clearTimeout(pending.draft) // a nota foi excluída: não há onde salvar
        return
      }
      writeDraft(now)
      // Se a nota foi renomeada/movida, o editor no lugar novo retoma o rascunho.
      if (now === path) save()
    }
  }, [save, writeDraft, currentPath, path])

  // Título da aba.
  useEffect(() => {
    document.title = `${status.kind === 'saved' ? '' : '• '}${note.title} · ${source.label} · Lumen`
  }, [status.kind, note.title, source.label])

  /** Notas e tags atuais, para as sugestões de [[link]] e #tag. */
  const suggestions = useCallback(() => {
    const count = new Map<string, number>()
    for (const n of index.notes) {
      const name = n.id.split('/').pop()!.toLowerCase()
      count.set(name, (count.get(name) ?? 0) + 1)
    }
    const notes: LinkTarget[] = index.notes
      .filter((n) => n.id !== id)
      .map((n) => {
        const name = n.id.split('/').pop()!
        return {
          link: count.get(name.toLowerCase())! > 1 ? n.id : name,
          folder: n.id.includes('/') ? n.id.slice(0, n.id.lastIndexOf('/')) : '',
        }
      })
    return { notes, tags: index.tags.map((t) => t.tag) }
  }, [index, id])

  function restoreDraft() {
    if (!conflict) return
    textRef.current = conflict.text
    setEditor((e) => ({ key: e.key + 1, text: conflict.text }))
    setConflict(null)
    onChange(conflict.text)
  }

  function discardDraft() {
    setDraft(source.id, source.persistent, path, null)
    setConflict(null)
  }

  const actions = (
    <>
      <SaveStatus status={status} />
      <button
        className="icon-btn"
        onClick={save}
        disabled={status.kind === 'saved' || status.kind === 'saving'}
        title="Salvar agora (Ctrl+S)"
        aria-label="Salvar agora"
      >
        <Save size={17} />
      </button>
      <ModeToggle />
      {source.editUrl && (
        <a
          className="icon-btn"
          href={source.editUrl(path)}
          target="_blank"
          rel="noopener noreferrer"
          title="Abrir no GitHub"
          aria-label="Abrir no GitHub"
        >
          <ExternalLink size={17} />
        </a>
      )}
    </>
  )

  return (
    <>
      <ViewHeader crumbs={crumbsFromPath(path, note.title)} actions={actions} />
      <div className="view-content note editing">
        {conflict && (
          <div className="banner warning" role="alert">
            <span>
              Há um rascunho não salvo desta nota (de {new Date(conflict.updatedAt).toLocaleString('pt-BR')}), mas a nota foi alterada
              depois em outro lugar.
            </span>
            <span className="banner-actions">
              <button className="button secondary small-button" onClick={restoreDraft}>
                Usar rascunho
              </button>
              <button className="button secondary small-button" onClick={discardDraft}>
                Descartar
              </button>
            </span>
          </div>
        )}
        {status.kind === 'error' && (
          <div className="banner warning" role="alert">
            <span>Não foi possível salvar: {status.message} O texto continua guardado neste navegador.</span>
            <button className="button secondary small-button" onClick={save}>
              Tentar de novo
            </button>
          </div>
        )}
        <h1 className="note-title">{note.title}</h1>
        {!source.persistent && <p className="faint small edit-hint">Demonstração: o que você salvar fica só nesta aba.</p>}
        <ErrorBoundary
          fallback={() => (
            <div className="banner warning" role="alert">
              <span>Não foi possível carregar o editor (talvez o Lumen tenha sido atualizado). Recarregue a página.</span>
              <button className="button secondary small-button" onClick={() => location.reload()}>
                Recarregar
              </button>
            </div>
          )}
        >
          <Suspense
            fallback={
              <p className="faint">
                <LoaderCircle size={16} className="spin" aria-hidden /> Carregando editor…
              </p>
            }
          >
            <MarkdownEditor
              key={editor.key}
              initialText={editor.text}
              onChange={onChange}
              onSave={save}
              suggestions={suggestions}
              autoFocus
            />
          </Suspense>
        </ErrorBoundary>
      </div>
    </>
  )
}

function SaveStatus({ status }: { status: Status }) {
  if (status.kind === 'saving')
    return (
      <span className="save-status saving-now">
        <LoaderCircle size={14} className="spin" aria-hidden /> Salvando…
      </span>
    )
  if (status.kind === 'dirty')
    return (
      <span className="save-status dirty" title="Alterações ainda não salvas no GitHub">
        <span className="dot" aria-hidden /> Não salvo
      </span>
    )
  if (status.kind === 'error')
    return (
      <span className="save-status error" title={status.message}>
        <CircleAlert size={14} aria-hidden /> Erro ao salvar
      </span>
    )
  return (
    <span className="save-status">
      <CircleCheck size={14} aria-hidden /> Salvo
    </span>
  )
}
