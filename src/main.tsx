import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/literata'
import '@fontsource-variable/source-sans-3'
import './styles.css'
import { App } from './App'
import { restoreTheme } from './lib/theme'

restoreTheme()

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
