// Janela modal usando o elemento nativo <dialog> do HTML.
// O navegador já cuida de escurecer o fundo, prender o foco e fechar com Esc.

import { useEffect, useRef, type FormEvent, type ReactNode } from 'react'
import { LoaderCircle, X } from 'lucide-react'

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
    if (!dialog || dialog.open) return
    dialog.showModal()
    // O navegador foca o primeiro botão (o "fechar"); preferimos o primeiro campo.
    dialog.querySelector<HTMLElement>('input:not([type=radio]):not([type=checkbox]), textarea, [role=listbox] button')?.focus()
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
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="icon-btn sm" onClick={onClose} disabled={busy} aria-label="Fechar">
            <X size={16} />
          </button>
        </header>
        <div className="modal-body">
          {children}
          {error && <p className="error small">{error}</p>}
        </div>
        <div className="modal-actions">
          <button type="button" className="button secondary" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="submit" className="button" disabled={busy || submitDisabled}>
            {busy ? (
              <>
                <LoaderCircle size={16} className="spin" aria-hidden /> Aguarde…
              </>
            ) : (
              submitLabel
            )}
          </button>
        </div>
      </form>
    </dialog>
  )
}
