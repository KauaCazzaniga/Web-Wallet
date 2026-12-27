import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { limparCachesDeDados } from './pwa/limparCaches'
import { acompanharPonteiro } from './motion/ponteiro'

limparCachesDeDados()
acompanharPonteiro()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
