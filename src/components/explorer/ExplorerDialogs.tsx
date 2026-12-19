// Diálogos do explorador: pedir um nome, escolher uma pasta, confirmar exclusão.
// Todos recebem um `onSubmit` assíncrono que devolve uma mensagem de erro (ou null
// se deu certo). Em caso de erro, o diálogo continua aberto mostrando a mensagem.

import { useState, type ReactNode } from 'react'
import { Modal } from '../Modal.tsx'

type Submit = () => Promise<string | null>

function useSubmit(onSubmit: Submit, onClose: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async () => {
    setBusy(true)
    setError(null)
    const message = await onSubmit()
    setBusy(false)
    if (message) setError(message)
    else onClose()
  }
  return { busy, error, submit }
}

export function NameDialog({
  title,
  label,
  initial = '',
  suffix,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string
  label: string
  initial?: string
  /** Texto fixo depois do campo (ex.: ".png"), quando a extensão não pode mudar. */
  suffix?: string
  submitLabel: string
  onSubmit(name: string): Promise<string | null>
  onClose(): void
}) {
  const [name, setName] = useState(initial)
  const { busy, error, submit } = useSubmit(() => onSubmit(name), onClose)
  return (
    <Modal title={title} submitLabel={submitLabel} busy={busy} error={error} submitDisabled={!name.trim()} onSubmit={submit} onClose={onClose}>
      <label className="field">
        <span>{label}</span>
        <span className="input-with-suffix">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onFocus={(e) => e.target.select()}
            spellCheck={false}
          />
          {suffix && <span className="muted">{suffix}</span>}
        </span>
      </label>
    </Modal>
  )
}

export function FolderPickerDialog({
  title,
  folders,
  disabled,
  initial,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string
  /** Pastas disponíveis ("" = raiz do projeto). */
  folders: string[]
  /** Pastas que não podem ser escolhidas (ex.: a própria pasta sendo movida). */
  disabled(folder: string): boolean
  initial: string
  submitLabel: string
  onSubmit(folder: string): Promise<string | null>
  onClose(): void
}) {
  const [selected, setSelected] = useState(initial)
  const [filter, setFilter] = useState('')
  const { busy, error, submit } = useSubmit(() => onSubmit(selected), onClose)
  const visible = ['', ...folders].filter((f) => !filter || f.toLowerCase().includes(filter.toLowerCase()))

  return (
    <Modal title={title} submitLabel={submitLabel} busy={busy} error={error} onSubmit={submit} onClose={onClose}>
      <input type="search" placeholder="Filtrar pastas…" value={filter} onChange={(e) => setFilter(e.target.value)} autoFocus />
      <ul className="folder-picker" role="listbox" aria-label="Pasta de destino">
        {visible.map((folder) => (
          <li key={folder || '/'}>
            <button
              type="button"
              role="option"
              aria-selected={selected === folder}
              className={selected === folder ? 'selected' : ''}
              disabled={disabled(folder)}
              onClick={() => setSelected(folder)}
              onDoubleClick={() => {
                setSelected(folder)
                void submit()
              }}
            >
              📁 {folder || '(raiz do projeto)'}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}

export function ConfirmDialog({
  title,
  children,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string
  children: ReactNode
  submitLabel: string
  onSubmit: Submit
  onClose(): void
}) {
  const { busy, error, submit } = useSubmit(onSubmit, onClose)
  return (
    <Modal title={title} submitLabel={submitLabel} busy={busy} error={error} onSubmit={submit} onClose={onClose}>
      {children}
    </Modal>
  )
}
