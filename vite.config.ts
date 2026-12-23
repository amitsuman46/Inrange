import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { pagesPlugin } from './scripts/pages-plugin.mjs'
import { chatPlugin } from './server/chat.mjs'

// The empty prefix loads OPENAI_* for the server only. Vite gives the browser nothing that does not start with VITE_.
export default defineConfig(({ mode }) => ({ plugins: [react(), pagesPlugin(), chatPlugin(loadEnv(mode, '.', ''))] }))
