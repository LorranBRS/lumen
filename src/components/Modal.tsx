// Janela modal usando o elemento nativo <dialog> do HTML.
// O navegador já cuida de escurecer o fundo, prender o foco e fechar com Esc.

import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'

interface ModalProps {
  title: string
  children: ReactNode
  /** Texto do botão principal. */
  submitLabel: string
  busy?: boolean
  error?: string | null
  submitDisabled?: boolean
  onSubmit(): void
  onClose(): void
}

export function Modal({ title, children, submitLabel, busy, error, submitDisabled, onSubmit, onClose }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!busy) onSubmit()
  }

  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={(e) => {
        e.preventDefault() // Esc: deixamos o React decidir (não fecha no meio de uma operação)
        if (!busy) onClose()
      }}
    >
      <form onSubmit={handleSubmit}>
        <h2>{title}</h2>
        {children}
        {error && <p className="error small">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="button" disabled={busy || submitDisabled}>
            {busy ? 'Aguarde…' : submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  )
}
