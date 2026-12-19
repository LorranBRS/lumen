import { useParams } from 'react-router-dom'
import { useVault } from '../state/VaultContext.tsx'
import { NoteView } from '../components/NoteView.tsx'
import { NotFoundPage } from './NotFoundPage.tsx'

/** Rota .../note/<id>. O "*" da rota captura o id inteiro, inclusive com "/". */
export function NotePage() {
  const id = useParams()['*'] ?? ''
  const index = useVault()
  if (!index.byId.has(id)) return <NotFoundPage what={`a nota "${id}"`} />
  // key={id}: força o React a recriar o componente ao trocar de nota.
  return <NoteView key={id} id={id} />
}
