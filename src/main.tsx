// Ponto de entrada: o Vite começa por aqui (ver index.html).
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'katex/dist/katex.min.css' // estilos das fórmulas matemáticas
import './styles/global.css'
import './state/theme.ts' // aplica o tema claro/escuro salvo
import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
