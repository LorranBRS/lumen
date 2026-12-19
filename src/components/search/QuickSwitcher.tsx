// "Abrir nota rápida" (Ctrl+O): digita parte do nome, escolhe com as setas e Enter.
// Se não existir nota com aquele nome, a última opção cria uma nova.

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, FilePlus, FileText, LoaderCircle } from 'lucide-react'
import { useVaultData } from '../../state/VaultContext.tsx'
import { fold, rankTitles } from '../../lib/search/search.ts'
import { planCreateNote, validateName } from '../../lib/vault/operations.ts'
import { describeError } from '../../lib/github/client.ts'
import { Highlighted } from './SearchPanel.tsx'

export function QuickSwitcher({ onClose }: { onClose(): void }) {
  const { index, routes, run, busy } = useVaultData()
  const navigate = useNavigate()
  const ref = useRef<HTMLDialogElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [input, setInput] = useState('')
  const [selected, setSelected] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const matches = useMemo(() => rankTitles(index.notes, input), [index, input])

  // Oferece "Criar nota" quando o texto não é exatamente o nome de uma nota.
  const name = input.trim().replace(/\.md$/i, '')
  const exists = index.notes.some((n) => [n.id, n.title, ...n.aliases].some((x) => fold(x) === fold(name)))
  const createError = name ? validateName(name.split('/').pop() ?? '') : null
  const canCreate = !!name && !exists && !createError
  const options = matches.length + (canCreate ? 1 : 0)

  // Mantém a opção escolhida dentro da lista e visível.
  useEffect(() => setSelected(0), [input])
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  function open(id: string) {
    onClose()
    navigate(routes.note(id))
  }

  async function create() {
    // "Pasta/Nome" cria dentro da pasta (como num [[link]]).
    const folder = name.includes('/') ? name.slice(0, name.lastIndexOf('/')) : ''
    const base = name.split('/').pop() ?? name
    setError(null)
    try {
      await run(
        (s) => planCreateNote(s, folder, base),
        (plan) => {
          onClose()
          navigate(routes.note(plan.created!.slice(0, -3)))
        },
      )
    } catch (err) {
      setError(describeError(err))
    }
  }

  function choose(i: number) {
    if (i < matches.length) open(matches[i].id)
    else if (canCreate) void create()
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (options === 0) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setSelected((s) => (s + step + options) % options)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (!busy && options > 0) choose(selected)
    }
  }

  return (
    <dialog
      ref={ref}
      className="modal quick-switcher"
      aria-label="Abrir nota"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      // Clique fora da caixa (no fundo escurecido) fecha.
      onClick={(e) => {
        if (e.target === ref.current && !busy) onClose()
      }}
    >
      <div className="switcher-box">
        <input
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Nome da nota…"
          aria-label="Nome da nota"
          role="combobox"
          aria-expanded="true"
          aria-controls="switcher-list"
          aria-activedescendant={options > 0 ? `switcher-option-${selected}` : undefined}
          spellCheck={false}
        />
        <ul id="switcher-list" role="listbox" ref={listRef} className="switcher-list">
          {matches.map((m, i) => {
            const note = index.byId.get(m.id)
            const folder = m.id.includes('/') ? m.id.slice(0, m.id.lastIndexOf('/')) : ''
            return (
              <li
                key={m.id}
                id={`switcher-option-${i}`}
                role="option"
                aria-selected={i === selected}
                className={i === selected ? 'selected' : ''}
                onMouseMove={() => setSelected(i)}
                onClick={() => choose(i)}
              >
                <FileText size={15} className="faint" aria-hidden />
                <span className="switcher-name">
                  {m.alias ? (
                    <>
                      <Highlighted text={m.alias} ranges={m.ranges} />
                      <span className="faint"> → {note?.title}</span>
                    </>
                  ) : (
                    <Highlighted text={m.title} ranges={m.ranges} />
                  )}
                </span>
                {folder && <span className="switcher-folder faint">{folder}</span>}
              </li>
            )
          })}
          {canCreate && (
            <li
              id={`switcher-option-${matches.length}`}
              role="option"
              aria-selected={selected === matches.length}
              className={`create ${selected === matches.length ? 'selected' : ''}`}
              onMouseMove={() => setSelected(matches.length)}
              onClick={() => choose(matches.length)}
            >
              {busy ? <LoaderCircle size={15} className="spin" aria-hidden /> : <FilePlus size={15} aria-hidden />}
              <span className="switcher-name">
                Criar nota <strong>{name}</strong>
              </span>
            </li>
          )}
          {options === 0 && <li className="switcher-empty faint">{createError ?? 'Nenhuma nota encontrada.'}</li>}
        </ul>
        {error && <p className="error small pad">{error}</p>}
        <footer className="switcher-hint faint small">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> escolher
          </span>
          <span>
            <kbd>
              <CornerDownLeft size={11} />
            </kbd>{' '}
            abrir
          </span>
          <span>
            <kbd>Esc</kbd> fechar
          </span>
        </footer>
      </div>
    </dialog>
  )
}
