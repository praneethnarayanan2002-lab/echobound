import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/almendra/400.css'
import '@fontsource/almendra/400-italic.css'
import '@fontsource/almendra/700.css'
import '@fontsource/alegreya/400.css'
import '@fontsource/alegreya/400-italic.css'
import '@fontsource/alegreya/500.css'
import '@fontsource/alegreya/700.css'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
